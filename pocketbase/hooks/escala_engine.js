// Motor de escalas — guloso por setor com reparo.
// Os setores são independentes (cada funcionário cobre só o próprio setor), então o
// problema se decompõe em 7 problemas pequenos: rápido e determinístico.
// Para cada setor e cada dia, escolhe o turno que cobre mais slots descobertos e o
// funcionário com disponibilidade que mais se beneficia (preferindo o turno atual).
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
    const covSlot = (c, t, slotMin) => {
      const a = Math.max(c.start, t)
      const b = Math.min(c.end, t + slotMin)
      let w = Math.max(0, b - a)
      if (c.brk_start != null) {
        w -= Math.max(0, Math.min(c.brk_end, t + slotMin) - Math.max(c.brk_start, t))
      }
      return w * 2 >= slotMin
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
      const fixed = String(r.get('folga_fixa') || '')
      staff.push({
        id: r.id,
        nome: r.get('nome'),
        funcao: r.get('funcao') || '',
        sec: secIdx[secId] === undefined ? 0 : secIdx[secId],
        entry: st,
        exit: en,
        brk: Number(r.get('intervalo_min') || 0),
        daily: Number(r.get('jornada_diaria_h') || 8) * 60,
        fixedOff: dayMap[fixed] === undefined ? -1 : dayMap[fixed],
        sabado: r.get('sabado_ok') !== false,
        domingo: r.get('domingo_ok') !== false,
        days: {},
        count: 0,
        weekMin: 0,
        pats: null,
      })
    }
    const E = staff.length

    // ---------- demanda: um dia medido dos turnos reais (6/7 de presença) ----------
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
      for (let t = 0; t < T; t++) if (covSlot(cell, slots[t], slotMin)) measured[emp.sec][t]++
    }
    const presence = 6 / 7
    const demand = []
    let needPerDay = 0
    for (let s = 0; s < S; s++) {
      const p = measured[s].map((v) => Math.max(0, Math.round(v * presence)))
      for (let t = 0; t < T; t++) needPerDay += p[t]
      demand.push(p)
    }
    if (needPerDay === 0)
      return e.json(400, { error: 'Sem demanda e sem turnos para medir a operação.' })

    // ---------- pool de padrões (grade de 30 min, ~45 por jornada) ----------
    const poolCache = {}
    const getPool = (targetMin, entry, exit) => {
      const key = targetMin + '_' + entry + '_' + exit
      if (poolCache[key]) return poolCache[key]
      const target = Math.max(180, targetMin)
      const out = []
      const seen = {}
      const push = (st, en, b0) => {
        const b1 = b0 + breakMin
        if (b1 >= en || b0 <= st || en > closeMin || st < openMin) return
        const k = st + '_' + b0 + '_' + en
        if (seen[k]) return
        seen[k] = 1
        const p = {
          start: st,
          brk_start: b0,
          brk_end: b1,
          end: en,
          work_min: en - st - breakMin,
          covers: [],
        }
        for (let t = 0; t < T; t++) p.covers.push(covSlot(p, slots[t], slotMin) ? 1 : 0)
        out.push(p)
      }
      const last = closeMin - target - breakMin
      const step = Math.max(slotMin, Math.round((last - openMin) / 14 / slotMin) * slotMin)
      for (let st = openMin; st <= last; st += step) {
        const en = st + target + breakMin
        const cands = [
          st + 90,
          st + Math.round((target * 0.45) / slotMin) * slotMin,
          st + Math.round((target * 0.6) / slotMin) * slotMin,
        ]
        for (let c = 0; c < cands.length; c++) {
          let b0 = Math.max(st + slotMin, Math.min(cands[c], en - breakMin - slotMin))
          b0 = st + Math.round((b0 - st) / slotMin) * slotMin
          push(st, en, b0)
        }
      }
      // turno atual do funcionário: menor mudança possível
      if (exit - entry - breakMin >= 180 && entry >= openMin && exit <= closeMin) {
        const b0 = entry + Math.round((exit - entry - breakMin) / 2 / slotMin) * slotMin
        push(entry, exit, b0)
      }
      poolCache[key] = out
      return out
    }

    for (let i = 0; i < E; i++) {
      const emp = staff[i]
      const target = Math.max(
        240,
        Math.min(emp.daily, maxDailyMin, Math.floor(maxWeekMin / workDays)),
      )
      emp.pats = getPool(target, emp.entry, emp.exit)
    }

    const restOkPair = (a, b) => 1440 - a.end + b.start >= restMin
    const canDay = (i, d) => {
      const emp = staff[i]
      if (emp.days[d]) return false
      if (d === emp.fixedOff) return false
      if (d === 5 && !emp.sabado) return false
      if (d === 6 && !emp.domingo) return false
      if (emp.count >= workDays + capacity) return false
      let run = 0
      for (let k = d - 1; k >= 0 && emp.days[k]; k--) run++
      if (run + 1 > maxConsec) return false
      let fwd = 0
      for (let k = d + 1; k < D && emp.days[k]; k++) fwd++
      if (run + 1 + fwd > maxConsec) return false
      return true
    }
    const patOk = (i, d, p) => {
      const emp = staff[i]
      if (emp.weekMin + p.work_min > maxWeekMin) return false
      if (emp.days[d - 1] && !restOkPair(emp.days[d - 1], p)) return false
      if (emp.days[d + 1] && !restOkPair(p, emp.days[d + 1])) return false
      return true
    }
    const put = (i, d, p) => {
      const emp = staff[i]
      emp.days[d] = {
        start: p.start,
        brk_start: p.brk_start,
        brk_end: p.brk_end,
        end: p.end,
        work_min: p.work_min,
        pi: p.pi,
      }
      emp.count++
      emp.weekMin += p.work_min
    }

    const guard = t0 + 35000
    let placements = 0

    // ---------- por setor: cobrir a demanda dia a dia ----------
    for (let s = 0; s < S && Date.now() < guard; s++) {
      const members = []
      for (let i = 0; i < E; i++) if (staff[i].sec === s) members.push(i)
      if (!members.length) continue
      const rem = []
      for (let d = 0; d < D; d++) rem.push(demand[s].slice())

      for (let d = 0; d < D && Date.now() < guard; d++) {
        let uncovered = []
        for (let t = 0; t < T; t++) if (rem[d][t] > 0) uncovered.push(t)
        while (uncovered.length) {
          // melhor turno para os slots descobertos deste dia
          let bestPat = null
          let bestCover = 0
          for (let m = 0; m < members.length; m++) {
            const emp = staff[members[m]]
            if (!canDay(members[m], d)) continue
            for (let pi = 0; pi < emp.pats.length; pi++) {
              const p = emp.pats[pi]
              if (!patOk(members[m], d, p)) continue
              let g = 0
              for (let k = 0; k < uncovered.length; k++) if (p.covers[uncovered[k]]) g++
              if (g > bestCover) {
                bestCover = g
                bestPat = { m: members[m], p: p }
              }
            }
          }
          if (!bestPat || bestCover === 0) break
          put(bestPat.m, d, bestPat.p)
          placements++
          const nxt = []
          for (let k = 0; k < uncovered.length; k++) {
            const t = uncovered[k]
            if (!bestPat.p.covers[t]) nxt.push(t)
            else rem[d][t]--
          }
          uncovered = nxt
        }
        // ninguém pode ficar com 2 turnos no mesmo dia
        for (let m = 0; m < members.length; m++) {
          const emp = staff[members[m]]
          if (emp.days[d]) continue
        }
      }
    }

    // ---------- completar os dias contratuais (mesmo sem ganho de cobertura) ----------
    for (let i = 0; i < E; i++) {
      const emp = staff[i]
      let guard2 = 0
      while (emp.count < workDays + capacity && guard2++ < 10) {
        let placed = false
        for (let d = 0; d < D; d++) {
          if (!canDay(i, d)) continue
          let best = null
          for (let pi = 0; pi < emp.pats.length; pi++) {
            const p = emp.pats[pi]
            if (!patOk(i, d, p)) continue
            const same = p.start === emp.entry && p.end === emp.exit ? 1000 : 0
            const score = same + p.work_min
            if (!best || score > best.score) best = { p: p, score: score }
          }
          if (best) {
            put(i, d, best.p)
            placements++
            placed = true
            break
          }
        }
        if (!placed) break
      }
    }

    // ---------- avaliação ----------
    const coverage = []
    const rawDef = []
    let totalNeed = 0
    let totalCovered = 0
    for (let s = 0; s < S; s++) {
      const grid = []
      let headcount = 0
      let peak = 0
      for (let i = 0; i < E; i++) if (staff[i].sec === s) headcount++
      for (let t = 0; t < T; t++) if (demand[s][t] > peak) peak = demand[s][t]
      for (let d = 0; d < D; d++) {
        const row = []
        for (let t = 0; t < T; t++) {
          const need = demand[s][t]
          let have = 0
          for (let i = 0; i < E; i++) {
            if (staff[i].sec !== s) continue
            const c = staff[i].days[d]
            if (c && covSlot(c, slots[t], slotMin)) have++
          }
          if (need > 0) {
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
      const emp = staff[i]
      const days = {}
      const keys = Object.keys(emp.days)
      for (let k = 0; k < keys.length; k++) {
        const c = emp.days[keys[k]]
        days[keys[k]] = {
          start: c.start,
          brk_start: c.brk_start,
          brk_end: c.brk_end,
          end: c.end,
          work_min: c.work_min,
        }
        totalWork += c.work_min
      }
      if (keys.length !== workDays)
        shortfall.push({ nome: emp.nome, dias: keys.length, esperado: workDays })
      employeesOut.push({
        id: emp.id,
        nome: emp.nome,
        funcao: emp.funcao,
        sector: secName[emp.sec],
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
      engine: 'guloso por setor (determinístico)',
      elapsed_ms: elapsed,
      placements: placements,
      patterns: staff[0] ? staff[0].pats.length : 0,
      work_days: workDays,
      hours: Math.round(maxWeekMin / 60),
      headcount: E,
      coverage_pct: covPct,
      uncovered_h: uncoveredH,
      total_work_h: Math.round(totalWork / 60),
      total_demand_h: Math.round((needPerDay * slotMin * 7) / 60),
      demand_per_day_h: Math.round((needPerDay * slotMin) / 60),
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
