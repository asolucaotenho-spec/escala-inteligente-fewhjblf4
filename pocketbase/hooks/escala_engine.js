// Motor de escalas — construtivo determinístico com reparo.
// A demanda de cada setor é medida dos próprios turnos dos funcionários
// (6 de 7 dias de presença), exatamente como no motor validado: esse é o piso
// operacional que a loja já cumpre hoje. Se existir demanda customizada no setor
// e ela for legível, ela tem prioridade.
routerAdd(
  'POST',
  '/backend/v1/escala/gerar',
  (e) => {
    const t0 = Date.now()
    const DOW = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

    const hm2min = (s) => {
      const p = String(s || '08:00').split(':')
      return parseInt(p[0], 10) * 60 + parseInt(p[1] || '0', 10)
    }
    const coversSlot = (c, t, slotMin) => {
      const a = Math.max(c.start, t)
      const b = Math.min(c.end, t + slotMin)
      let w = Math.max(0, b - a)
      if (c.brk_start != null) {
        w -= Math.max(0, Math.min(c.brk_end, t + slotMin) - Math.max(c.brk_start, t))
      }
      return w * 2 >= slotMin
    }
    const restOk = (prev, next, restMin) => 1440 - prev.end + next.start >= restMin
    const toNums = (v, n) => {
      const out = []
      let o = v
      if (typeof o === 'string') {
        try {
          o = JSON.parse(o)
        } catch (_) {
          o = null
        }
      }
      const keys = o == null ? [] : Object.keys(o)
      for (let i = 0; i < n; i++) {
        let raw
        if (o != null) {
          if (o[i] !== undefined) raw = o[i]
          else if (keys[i] !== undefined) raw = o[keys[i]]
        }
        const x = Number(raw || 0)
        out.push(isFinite(x) && x > 0 ? Math.round(x) : 0)
      }
      return out
    }

    const body = e.body || {}
    const workDays = Math.min(7, Math.max(1, Number(body.work_days || 5)))
    const maxDailyMin = Number(body.max_daily_min || 480)
    const maxWeekMin = Number(body.max_week_min || 2400)
    const breakMin = Number(body.break_min || 60)
    const restMin = Number(body.rest_min || 660)
    const maxConsec = Number(body.max_consecutive || 5)
    const capacity = Number(body.capacity || 0)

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

    const sectors = $app.findRecordsByFilter('sectors', 'active = true', 'ordem,nome', 100, 0)
    if (!sectors.length) return e.json(400, { error: 'Nenhum setor cadastrado.' })
    const empRecs = $app.findRecordsByFilter('employees', "status = 'ativo'", 'nome', 500, 0)
    if (!empRecs.length) return e.json(400, { error: 'Nenhum funcionário ativo.' })

    const secName = []
    const secIdx = {}
    for (let i = 0; i < sectors.length; i++) {
      secName.push(sectors[i].get('nome'))
      secIdx[sectors[i].id] = i
    }
    const S = sectors.length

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
    const staff = []
    for (let i = 0; i < empRecs.length; i++) {
      const r = empRecs[i]
      const secId = r.get('sector')
      const st = hm2min(r.get('entrada'))
      const en = hm2min(r.get('saida'))
      const brk = Number(r.get('intervalo_min') || 0)
      const fixed = String(r.get('folga_fixa') || '')
      staff.push({
        id: r.id,
        nome: r.get('nome'),
        funcao: r.get('funcao') || '',
        sec: secIdx[secId] === undefined ? 0 : secIdx[secId],
        entry: st,
        exit: en,
        brk: brk,
        daily: Number(r.get('jornada_diaria_h') || 8) * 60,
        fixedOff: dayMap[fixed] === undefined ? -1 : dayMap[fixed],
        sabado: r.get('sabado_ok') !== false,
        domingo: r.get('domingo_ok') !== false,
      })
    }
    const E = staff.length

    // ---------- demanda: piso medido dos turnos reais (6 de 7 dias) ----------
    const measured = []
    for (let s = 0; s < S; s++) measured.push(new Array(T).fill(0))
    for (let i = 0; i < E; i++) {
      const emp = staff[i]
      const b0 =
        emp.brk > 0
          ? emp.entry + Math.round((emp.exit - emp.entry - emp.brk) / 2 / slotMin) * slotMin
          : null
      const cell = {
        start: emp.entry,
        end: emp.exit,
        brk_start: b0,
        brk_end: b0 != null ? b0 + emp.brk : null,
      }
      for (let t = 0; t < T; t++) {
        if (coversSlot(cell, slots[t], slotMin)) measured[emp.sec][t]++
      }
    }
    const presence = 6 / 7
    const secDemand = []
    const demandSource = []
    for (let s = 0; s < S; s++) {
      // tenta a demanda customizada do setor
      const raw = sectors[s].get('demand')
      let prof = null
      try {
        let w = raw
        if (typeof w === 'string') w = JSON.parse(w)
        if (w != null) {
          const first = w['0'] !== undefined ? w['0'] : w[0] !== undefined ? w[0] : null
          let cand = null
          if (first !== undefined && first !== null && typeof first === 'object')
            cand = toNums(first, T)
          else if (Object.keys(w).length >= T) cand = toNums(w, T)
          if (cand && cand.reduce((a, b) => a + b, 0) > 0) prof = cand
        }
      } catch (_) {
        prof = null
      }
      if (!prof) {
        prof = measured[s].map((v) => Math.max(0, Math.round(v * presence)))
        demandSource.push('medida dos turnos')
      } else {
        demandSource.push('configurada')
      }
      secDemand.push(prof)
    }
    const demandSum = secDemand.reduce((a, row) => a + row.reduce((x, y) => x + y, 0), 0)
    if (demandSum === 0) {
      return e.json(400, { error: 'Sem demanda e sem turnos cadastrados para medir a operação.' })
    }

    const buildPatterns = (targetMin, rs, re) => {
      const out = []
      const target = Math.max(180, targetMin)
      const last = closeMin - target - breakMin
      const seen = {}
      const push = (st, en, b0) => {
        const b1 = b0 + breakMin
        if (b1 >= en || b0 <= st) return
        const k = st + '_' + b0
        if (seen[k]) return
        seen[k] = 1
        out.push({ start: st, brk_start: b0, brk_end: b1, end: en, work_min: en - st - breakMin })
      }
      if (last < openMin) {
        const en = closeMin
        const b0 = openMin + Math.round((en - openMin - breakMin) / 2 / slotMin) * slotMin
        push(openMin, en, b0)
      } else {
        const n = 6
        const span = Math.max(slotMin, last - openMin)
        for (let i = 0; i < n; i++) {
          let st = openMin + Math.round((span * i) / (n - 1) / slotMin) * slotMin
          st = Math.min(st, last)
          const en = Math.min(st + target + breakMin, closeMin)
          if (en - st - breakMin < 120) continue
          const mid = st + Math.round((en - st) / 2 / slotMin) * slotMin
          const cands = [mid - breakMin, mid, mid + Math.round(breakMin / 2)]
          for (let c = 0; c < cands.length; c++) {
            let b0 = Math.max(st + slotMin, Math.min(cands[c], en - breakMin - slotMin))
            b0 = st + Math.round((b0 - st) / slotMin) * slotMin
            push(st, en, b0)
          }
        }
      }
      if (
        rs != null &&
        re != null &&
        re - rs - breakMin >= 180 &&
        rs >= openMin &&
        re <= closeMin
      ) {
        const b0 = rs + Math.round((re - rs - breakMin) / 2 / slotMin) * slotMin
        push(rs, re, b0)
      }
      return out
    }

    for (let i = 0; i < E; i++) {
      const emp = staff[i]
      const target = Math.max(
        240,
        Math.min(emp.daily, maxDailyMin, Math.floor(maxWeekMin / workDays)),
      )
      const pats = buildPatterns(target, emp.entry, emp.exit)
      const covers = []
      const patWork = []
      for (let p = 0; p < pats.length; p++) {
        const row = []
        for (let t = 0; t < T; t++) row.push(coversSlot(pats[p], slots[t], slotMin) ? 1 : 0)
        covers.push(row)
        patWork.push(pats[p].work_min)
      }
      emp.pats = pats
      emp.covers = covers
      emp.patWork = patWork
    }

    const assigned = []
    const dayCount = []
    for (let i = 0; i < E; i++) {
      assigned.push({})
      dayCount.push(0)
    }
    const remaining = []
    for (let s = 0; s < S; s++) {
      const days = []
      for (let d = 0; d < D; d++) days.push(secDemand[s].slice())
      remaining.push(days)
    }

    const canTake = (i, d, pi) => {
      const emp = staff[i]
      if (assigned[i][d]) return false
      if (d === emp.fixedOff) return false
      if (d === 5 && !emp.sabado) return false
      if (d === 6 && !emp.domingo) return false
      if (dayCount[i] >= workDays + capacity) return false
      let run = 0
      for (let k = d - 1; k >= 0 && assigned[i][k]; k--) run++
      if (run + 1 > maxConsec) return false
      let fwd = 0
      for (let k = d + 1; k < D && assigned[i][k]; k++) fwd++
      if (run + 1 + fwd > maxConsec) return false
      const p = emp.pats[pi]
      if (assigned[i][d - 1] && !restOk(assigned[i][d - 1].cell, p, restMin)) return false
      if (assigned[i][d + 1] && !restOk(p, assigned[i][d + 1].cell, restMin)) return false
      let week = 0
      const keys = Object.keys(assigned[i])
      for (let k = 0; k < keys.length; k++) week += assigned[i][keys[k]].cell.work_min
      if (week + emp.patWork[pi] > maxWeekMin) return false
      return true
    }

    const gainOf = (i, d, pi) => {
      const emp = staff[i]
      const rem = remaining[emp.sec][d]
      const cv = emp.covers[pi]
      let g = 0
      for (let t = 0; t < T; t++) if (cv[t] && rem[t] > 0) g++
      return g
    }

    const place = (i, d, pi) => {
      const emp = staff[i]
      const p = emp.pats[pi]
      assigned[i][d] = {
        pi: pi,
        cell: {
          start: p.start,
          brk_start: p.brk_start,
          brk_end: p.brk_end,
          end: p.end,
          work_min: p.work_min,
        },
      }
      dayCount[i]++
      const rem = remaining[emp.sec][d]
      const cv = emp.covers[pi]
      for (let t = 0; t < T; t++) if (cv[t] && rem[t] > 0) rem[t]--
    }

    const maxMoves = E * (workDays + capacity) + 10
    const guard = t0 + 45000
    let moves = 0
    while (moves < maxMoves && Date.now() < guard) {
      let best = null
      for (let i = 0; i < E; i++) {
        if (dayCount[i] >= workDays + capacity) continue
        for (let d = 0; d < D; d++) {
          if (assigned[i][d]) continue
          for (let pi = 0; pi < staff[i].pats.length; pi++) {
            if (!canTake(i, d, pi)) continue
            const g = gainOf(i, d, pi)
            if (g === 0 && moves > 0) continue
            const p = staff[i].pats[pi]
            const same = p.start === staff[i].entry && p.end === staff[i].exit ? 0.6 : 0
            const score = g * 10 + same
            if (!best || score > best.score) best = { i: i, d: d, pi: pi, score: score }
          }
        }
      }
      if (!best) break
      place(best.i, best.d, best.pi)
      moves++
    }

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < E; i++) {
        if (dayCount[i] >= workDays) continue
        let placed = true
        while (placed && dayCount[i] < workDays) {
          placed = false
          for (let d = 0; d < D; d++) {
            if (assigned[i][d]) continue
            let bestPi = -1
            let bestG = -1
            for (let pi = 0; pi < staff[i].pats.length; pi++) {
              if (!canTake(i, d, pi)) continue
              const g = gainOf(i, d, pi)
              if (g > bestG) {
                bestG = g
                bestPi = pi
              }
            }
            if (bestPi >= 0) {
              place(i, d, bestPi)
              placed = true
              break
            }
          }
        }
      }
    }

    const coverage = []
    const rawDef = []
    let totalNeed = 0
    let totalCovered = 0
    for (let s = 0; s < S; s++) {
      const grid = []
      let headcount = 0
      let peak = 0
      for (let i = 0; i < E; i++) if (staff[i].sec === s) headcount++
      for (let t = 0; t < T; t++) if (secDemand[s][t] > peak) peak = secDemand[s][t]
      for (let d = 0; d < D; d++) {
        const row = []
        for (let t = 0; t < T; t++) {
          const need = secDemand[s][t]
          let have = 0
          if (need > 0) {
            for (let i = 0; i < E; i++) {
              if (staff[i].sec !== s) continue
              const a = assigned[i][d]
              if (a && coversSlot(a.cell, slots[t], slotMin)) have++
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
                staff_in_sector: headcount,
                peak: peak,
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
    rawDef.sort((a, b) =>
      a.sector < b.sector
        ? -1
        : a.sector > b.sector
          ? 1
          : a.dow - b.dow || a.start_min - b.start_min,
    )
    for (let k = 0; k < rawDef.length; k++) {
      const x = rawDef[k]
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
    }
    for (let k = 0; k < blocks.length; k++) {
      const b = blocks[k]
      if (b.staff_in_sector === 0) b.cause = 'Setor sem funcionários ativos.'
      else if (b.peak > b.staff_in_sector)
        b.cause =
          'Quadro insuficiente: ' +
          b.staff_in_sector +
          ' no setor, pico de ' +
          b.peak +
          ' simultâneos.'
      else
        b.cause = 'Folga, descanso de 11 h e limite de dias seguidos impedem reunir o efetivo aqui.'
      b.missing_hours = Math.round((b.minutes / 60) * b.missing * 100) / 100
    }

    const covPct = totalNeed ? Math.round((10000 * totalCovered) / totalNeed) / 100 : 100
    const uncoveredH = Math.round(((totalNeed - totalCovered) * slotMin * 100) / 60) / 100

    let totalWork = 0
    const employeesOut = []
    const shortfall = []
    for (let i = 0; i < E; i++) {
      const days = {}
      const keys = Object.keys(assigned[i])
      for (let k = 0; k < keys.length; k++) {
        days[keys[k]] = assigned[i][keys[k]].cell
        totalWork += assigned[i][keys[k]].cell.work_min
      }
      if (keys.length !== workDays)
        shortfall.push({ nome: staff[i].nome, dias: keys.length, esperado: workDays })
      employeesOut.push({
        id: staff[i].id,
        nome: staff[i].nome,
        funcao: staff[i].funcao,
        sector: secName[staff[i].sec],
        days: days,
      })
    }

    const bySector = {}
    for (let k = 0; k < blocks.length; k++) {
      bySector[blocks[k].sector] = (bySector[blocks[k].sector] || 0) + blocks[k].missing_hours
    }
    const critical = []
    const sk = Object.keys(bySector)
    for (let k = 0; k < sk.length; k++)
      critical.push({ sector: sk[k], missing_hours: Math.round(bySector[sk[k]] * 10) / 10 })
    critical.sort((a, b) => b.missing_hours - a.missing_hours)

    const elapsed = Date.now() - t0
    return e.json(200, {
      ok: true,
      engine: 'construtivo-deterministico',
      demand_source: demandSource,
      elapsed_ms: elapsed,
      work_days: workDays,
      hours: Math.round(maxWeekMin / 60),
      headcount: E,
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
      day_names: DOW,
      verdict: covPct >= 99.5 ? 'viável' : covPct >= 85 ? 'parcialmente viável' : 'inviável',
      message:
        covPct >= 99.5
          ? 'Cobertura completa gerada em ' + elapsed + ' ms.'
          : 'Cobertura de ' + covPct + '% — faltam ' + uncoveredH + ' h/semana.',
    })
  },
  $apis.requireAuth(),
)
