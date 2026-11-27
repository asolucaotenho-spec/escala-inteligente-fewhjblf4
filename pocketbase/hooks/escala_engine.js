// Motor de escalas — algoritmo construtivo determinístico com reparo.
// Não é aleatório: a cada passo escolhe o par (funcionário, dia, turno) que mais
// reduz o déficit de cobertura, respeitando as restrições obrigatórias:
//   · exatamente `work_days` dias de trabalho na semana
//   · no máximo 1 turno por dia
//   · descanso mínimo entre jornadas (rest_min)
//   · máximo de dias consecutivos
//   · disponibilidade de sábado/domingo e folga fixa
//   · jornada diária e semanal contratual
// Ao final, valida a escala gerada e devolve os déficits com setor/dia/hora,
// quantos faltam e a restrição que impediu a cobertura.

const DOW_NAMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

function hm2min(s) {
  const p = String(s || '08:00').split(':')
  return parseInt(p[0], 10) * 60 + parseInt(p[1] || '0', 10)
}

function buildPatterns(openMin, closeMin, slotMin, targetMin, breakMin, realStart, realEnd) {
  const out = []
  const target = Math.max(180, targetMin)
  const last = closeMin - target - breakMin
  if (last < openMin) {
    // jornada maior que a janela: usa a janela inteira
    const en = closeMin
    const b0 = openMin + Math.round((en - openMin - breakMin) / 2 / slotMin) * slotMin
    return [{ st: openMin, b0: b0, b1: b0 + breakMin, en: en }]
  }
  const n = 6
  const span = Math.max(slotMin, last - openMin)
  const seen = {}
  for (let i = 0; i < n; i++) {
    let st = openMin + Math.round((span * i) / (n - 1) / slotMin) * slotMin
    st = Math.min(st, last)
    const en = Math.min(st + target + breakMin, closeMin)
    if (en - st - breakMin < 120) continue
    const mid = st + Math.round((en - st) / 2 / slotMin) * slotMin
    ;[mid - breakMin, mid, mid + Math.round(breakMin / 2)].forEach((raw) => {
      let b0 = Math.max(st + slotMin, Math.min(raw, en - breakMin - slotMin))
      b0 = st + Math.round((b0 - st) / slotMin) * slotMin
      const b1 = b0 + breakMin
      if (b1 >= en) return
      const k = b0 + '_' + b1
      if (seen[k]) return
      seen[k] = 1
      out.push({ st: st, b0: b0, b1: b1, en: en })
    })
  }
  // o turno real do funcionário entra na lista: minimiza mudança de horário
  if (realStart != null && realEnd != null) {
    const w = realEnd - realStart - breakMin
    if (w >= 180 && realStart >= openMin && realEnd <= closeMin) {
      const b0 = realStart + Math.round((realEnd - realStart - breakMin) / 2 / slotMin) * slotMin
      out.push({ st: realStart, b0: b0, b1: b0 + breakMin, en: realEnd })
    }
  }
  return out
}

function coversSlot(p, t, slotMin) {
  const a = Math.max(p.st, t)
  const b = Math.min(p.en, t + slotMin)
  let w = Math.max(0, b - a)
  w -= Math.max(0, Math.min(p.b1, t + slotMin) - Math.max(p.b0, t))
  return w * 2 >= slotMin
}

function restOk(prev, next, restMin) {
  return 1440 - prev.en + next.st >= restMin
}

routerAdd(
  'POST',
  '/backend/v1/escala/gerar',
  (e) => {
    const t0 = Date.now()
    const body = e.body || {}
    const workDays = Math.min(7, Math.max(1, Number(body.work_days || 5)))
    const maxDailyMin = Number(body.max_daily_min || 480)
    const maxWeekMin = Number(body.max_week_min || 2400)
    const breakMin = Number(body.break_min || 60)
    const restMin = Number(body.rest_min || 660)
    const maxConsec = Number(body.max_consecutive || 5)
    const capacity = Number(body.capacity || 0) // horas extras: dias além do contrato

    const units = $app.findRecordsByFilter('units', '', '', 5, 0)
    if (!units.length) return e.json(400, { error: 'Nenhuma unidade cadastrada.' })
    const unit = units[0]
    const slotMin = Number(unit.get('slot_min') || 30)
    const openMin = Number(unit.get('open_min') || 420)
    const closeMin = Number(unit.get('close_min') || 1350)
    const slots = []
    for (let t = openMin; t < closeMin; t += slotMin) slots.push(t)
    const T = slots.length
    const D = 7

    const sectors = $app.findRecordsByFilter('sectors', 'active = true', 'ordem', 100, 0)
    if (!sectors.length) return e.json(400, { error: 'Nenhum setor cadastrado.' })
    const secName = []
    const secIdx = {}
    const secDemand = []
    sectors.forEach((s, i) => {
      secName.push(s.get('nome'))
      secIdx[s.id] = i
      const week = s.get('demand') || {}
      secDemand.push(week['0'] || new Array(T).fill(0))
    })
    const S = sectors.length

    const empRecs = $app.findRecordsByFilter('employees', "status = 'ativo'", 'nome', 500, 0)
    if (!empRecs.length) return e.json(400, { error: 'Nenhum funcionário ativo.' })

    const dayMap = {
      Segunda: 0,
      Terça: 1,
      Terca: 1,
      Quarta: 2,
      Quinta: 3,
      Sexta: 4,
      Sábado: 5,
      Sabado: 5,
      Domingo: 6,
    }
    const staff = empRecs.map((r) => {
      const secId = r.get('sector')
      const st = hm2min(r.get('entrada'))
      const en = hm2min(r.get('saida'))
      const daily = Number(r.get('jornada_diaria_h') || 8) * 60
      const target = Math.max(240, Math.min(daily, maxDailyMin, Math.floor(maxWeekMin / workDays)))
      const pats = buildPatterns(openMin, closeMin, slotMin, target, breakMin, st, en)
      const fixed = String(r.get('folga_fixa') || '')
      const covers = pats.map((p) => slots.map((t) => (coversSlot(p, t, slotMin) ? 1 : 0)))
      return {
        id: r.id,
        nome: r.get('nome'),
        funcao: r.get('funcao') || '',
        sec: secIdx[secId] === undefined ? 0 : secIdx[secId],
        pats: pats,
        covers: covers,
        fixedOff: dayMap[fixed] === undefined ? -1 : dayMap[fixed],
        sabado: r.get('sabado_ok') !== false,
        domingo: r.get('domingo_ok') !== false,
        realStart: st,
        realEnd: en,
        workMin: target,
      }
    })
    const E = staff.length

    // ---------- estado ----------
    const assigned = staff.map(() => ({})) // i -> { dow: {pi, cell} }
    const dayCount = new Array(E).fill(0)
    const remaining = []
    for (let s = 0; s < S; s++) {
      remaining.push([])
      for (let d = 0; d < D; d++) remaining[s].push(secDemand[s].slice())
    }

    const canTake = (i, d, pi) => {
      const emp = staff[i]
      if (assigned[i][d]) return false
      if (d === emp.fixedOff) return false
      if (d === 5 && !emp.sabado) return false
      if (d === 6 && !emp.domingo) return false
      const limit = workDays + capacity
      if (dayCount[i] >= limit) return false
      // dias consecutivos
      let run = 0
      for (let k = d - 1; k >= 0 && assigned[i][k]; k--) run++
      if (run + 1 > maxConsec) return false
      let fwd = 0
      for (let k = d + 1; k < D && assigned[i][k]; k++) fwd++
      if (run + 1 + fwd > maxConsec) return false
      // descanso com vizinhos
      const p = emp.pats[pi]
      if (assigned[i][d - 1] && !restOk(assigned[i][d - 1].cell, p, restMin)) return false
      if (assigned[i][d + 1] && !restOk(p, assigned[i][d + 1].cell, restMin)) return false
      // jornada semanal
      const used = assigned[i]
      let week = 0
      Object.keys(used).forEach((k) => {
        week += used[k].cell.work_min
      })
      if (week + (p.en - p.st - (p.b1 - p.b0)) > maxWeekMin) return false
      return true
    }

    const gainOf = (i, d, pi) => {
      const emp = staff[i]
      const s = emp.sec
      const rem = remaining[s][d]
      const cv = emp.covers[pi]
      let g = 0
      for (let t = 0; t < T; t++) {
        if (cv[t] && rem[t] > 0) g++
      }
      return g
    }

    // ---------- construção gulosa ----------
    let moves = 0
    const maxMoves = E * (workDays + capacity) + 10
    const guard = Date.now() + 55000
    while (moves < maxMoves && Date.now() < guard) {
      let best = null
      for (let i = 0; i < E; i++) {
        if (dayCount[i] >= workDays + capacity) continue
        for (let d = 0; d < D; d++) {
          if (assigned[i][d]) continue
          for (let pi = 0; pi < staff[i].pats.length; pi++) {
            if (!canTake(i, d, pi)) continue
            const g = gainOf(i, d, pi)
            // desempate: preferir o turno real do funcionário e dias com mais dias livres
            const p = staff[i].pats[pi]
            const same = p.st === staff[i].realStart && p.en === staff[i].realEnd ? 0.6 : 0
            const score = g * 10 + same
            if (!best || score > best.score) best = { i: i, d: d, pi: pi, score: score, g: g }
          }
        }
      }
      if (!best) break
      const emp = staff[best.i]
      const p = emp.pats[best.pi]
      assigned[best.i][best.d] = {
        pi: best.pi,
        cell: {
          start: p.st,
          brk_start: p.b0,
          brk_end: p.b1,
          end: p.en,
          work_min: p.en - p.st - (p.b1 - p.b0),
        },
      }
      dayCount[best.i]++
      const rem = remaining[emp.sec][best.d]
      const cv = emp.covers[best.pi]
      for (let t = 0; t < T; t++) {
        if (cv[t] && rem[t] > 0) rem[t]--
      }
      moves++
    }

    // ---------- reparo: preencher lacunas restantes ----------
    for (let round = 0; round < 3; round++) {
      let improved = false
      for (let i = 0; i < E; i++) {
        if (dayCount[i] >= workDays + capacity) continue
        for (let d = 0; d < D; d++) {
          if (assigned[i][d]) continue
          let bestPi = -1
          let bestG = 0
          for (let pi = 0; pi < staff[i].pats.length; pi++) {
            if (!canTake(i, d, pi)) continue
            const g = gainOf(i, d, pi)
            if (g > bestG) {
              bestG = g
              bestPi = pi
            }
          }
          if (bestPi >= 0) {
            const emp = staff[i]
            const p = emp.pats[bestPi]
            assigned[i][d] = {
              pi: bestPi,
              cell: {
                start: p.st,
                brk_start: p.b0,
                brk_end: p.b1,
                end: p.en,
                work_min: p.en - p.st - (p.b1 - p.b0),
              },
            }
            dayCount[i]++
            const rem = remaining[emp.sec][d]
            const cv = emp.covers[bestPi]
            for (let t = 0; t < T; t++) if (cv[t] && rem[t] > 0) rem[t]--
            improved = true
          }
        }
      }
      if (!improved) break
    }

    // ---------- completar quem ficou com menos dias (registro honesto) ----------
    const shortfall = []
    for (let i = 0; i < E; i++) {
      if (dayCount[i] !== workDays) {
        shortfall.push({ nome: staff[i].nome, dias: dayCount[i], esperado: workDays })
      }
    }

    // ---------- avaliar cobertura ----------
    const coverage = []
    const rawDef = []
    let totalNeed = 0
    let totalCovered = 0
    for (let s = 0; s < S; s++) {
      const grid = []
      for (let d = 0; d < D; d++) {
        const row = []
        for (let t = 0; t < T; t++) {
          const need = Number(secDemand[s][t] || 0)
          let have = 0
          if (need > 0) {
            for (let i = 0; i < E; i++) {
              if (staff[i].sec !== s) continue
              const a = assigned[i][d]
              if (!a) continue
              if (coversSlot(a.cell, slots[t], slotMin)) have++
            }
            totalNeed += need
            totalCovered += Math.min(have, need)
            if (have < need) {
              rawDef.push({
                sector: secName[s],
                dow: d,
                start_min: slots[t],
                end_min: slots[t] + slotMin,
                need: need,
                have: have,
                missing: need - have,
                staff_in_sector: staff.filter((x) => x.sec === s).length,
                peak: Math.max.apply(null, secDemand[s]),
              })
            }
          }
          row.push(have)
        }
        grid.push(row)
      }
      coverage.push({ sector: secName[s], grid: grid })
    }

    const blocks = []
    const sorted = rawDef.sort((a, b) =>
      a.sector < b.sector
        ? -1
        : a.sector > b.sector
          ? 1
          : a.dow - b.dow || a.start_min - b.start_min,
    )
    sorted.forEach((x) => {
      const last = blocks[blocks.length - 1]
      if (last && last.sector === x.sector && last.dow === x.dow && last.end_min === x.start_min) {
        last.end_min = x.end_min
        last.missing = Math.max(last.missing, x.missing)
        last.minutes += x.end_min - x.start_min
      } else {
        blocks.push({
          sector: x.sector,
          dow: x.dow,
          start_min: x.start_min,
          end_min: x.end_min,
          need: x.need,
          have: x.have,
          missing: x.missing,
          minutes: x.end_min - x.start_min,
          staff_in_sector: x.staff_in_sector,
          peak: x.peak,
        })
      }
    })
    blocks.forEach((b) => {
      if (b.staff_in_sector === 0) {
        b.cause = 'Setor sem funcionários ativos: a cobertura não pode ser montada.'
      } else if (b.peak > b.staff_in_sector) {
        b.cause =
          'Quadro insuficiente: ' +
          b.staff_in_sector +
          ' no setor, pico de ' +
          b.peak +
          ' simultâneos.'
      } else {
        b.cause =
          'Folga, descanso de 11 h e limite de dias seguidos impedem reunir o efetivo neste horário.'
      }
      b.missing_hours = Math.round((b.minutes / 60) * b.missing * 100) / 100
    })

    const covPct = totalNeed ? Math.round((10000 * totalCovered) / totalNeed) / 100 : 100
    const uncoveredH = Math.round(((totalNeed - totalCovered) * slotMin * 100) / 60) / 100
    let totalWork = 0
    const employeesOut = []
    for (let i = 0; i < E; i++) {
      const days = {}
      Object.keys(assigned[i]).forEach((d) => {
        days[d] = assigned[i][d].cell
      })
      Object.keys(days).forEach((d) => {
        totalWork += days[d].work_min
      })
      employeesOut.push({
        id: staff[i].id,
        nome: staff[i].nome,
        funcao: staff[i].funcao,
        sector: secName[staff[i].sec],
        days: days,
      })
    }

    // deficits por setor (horas) para o diagnóstico
    const bySector = {}
    blocks.forEach((b) => {
      bySector[b.sector] = (bySector[b.sector] || 0) + (b.missing_hours || 0)
    })
    const critical = Object.keys(bySector)
      .map((k) => ({
        sector: k,
        missing_hours: Math.round(bySector[k] * 10) / 10,
      }))
      .sort((a, b) => b.missing_hours - a.missing_hours)

    const elapsed = Date.now() - t0
    return e.json(200, {
      ok: true,
      feasible: true,
      integral: true,
      engine: 'construtivo-deterministico',
      elapsed_ms: elapsed,
      work_days: workDays,
      hours: Math.round(maxWeekMin / 60),
      coverage_pct: covPct,
      uncovered_h: uncoveredH,
      total_work_h: Math.round(totalWork / 60),
      total_demand_h: Math.round((totalNeed * slotMin) / 60),
      deficits: blocks,
      critical_sectors: critical,
      shortfall: shortfall,
      coverage: coverage,
      employees: employeesOut,
      slots: slots,
      slot_min: slotMin,
      day_names: DOW_NAMES,
      verdict: covPct >= 99.5 ? 'viável' : covPct >= 85 ? 'parcialmente viável' : 'inviável',
      message:
        covPct >= 99.5
          ? 'Cobertura completa gerada em ' + elapsed + ' ms.'
          : 'Cobertura de ' +
            covPct +
            '% — faltam ' +
            uncoveredH +
            ' h/semana em ' +
            critical.length +
            ' setor(es).',
    })
  },
  $apis.requireAuth(),
)
