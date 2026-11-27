// Motor de otimização de escalas (MILP real: simplex + branch-and-bound).
// Cada requisição resolve o modelo inteiro: dias de trabalho, cobertura mínima
// por setor/dia/slot, descanso, dias consecutivos e folgas de fim de semana.
// @deps javascript-lp-solver ^0.4.24

routerAdd(
  'POST',
  '/backend/v1/escala/gerar',
  (e) => {
    const mod = require('javascript-lp-solver')
    const solver = mod && mod.Solve ? mod : (mod && mod.default) || mod
    if (!solver || !solver.Solve) {
      return e.json(500, { error: 'Solver indisponível.' })
    }

    const body = e.body || {}
    const workDays = Number(body.work_days || 5)
    const maxDailyMin = Number(body.max_daily_min || 480)
    const maxWeekMin = Number(body.max_week_min || 2400)
    const breakMin = Number(body.break_min || 60)
    const maxConsec = Number(body.max_consecutive || 5)
    const allowHires = body.allow_hires === true
    const allowOt = body.allow_ot === true
    const t0 = Date.now()

    const unitList = $app.findRecordsByFilter('units', '', '', 5, 0)
    if (!unitList.length) return e.json(400, { error: 'Nenhuma unidade cadastrada.' })
    const unit = unitList[0]
    const slotMin = Number(unit.get('slot_min') || 30)
    const openMin = Number(unit.get('open_min') || 420)
    const closeMin = Number(unit.get('close_min') || 1350)
    const slots = []
    for (let t = openMin; t < closeMin; t += slotMin) slots.push(t)
    const T = slots.length
    const D = 7

    const sectors = $app.findRecordsByFilter('sectors', 'active = true', 'ordem', 200, 0)
    if (!sectors.length) return e.json(400, { error: 'Nenhum setor cadastrado.' })
    const sectorName = {}
    const sectorIdx = {}
    const demand = []
    sectors.forEach((s, i) => {
      sectorName[s.id] = s.get('nome')
      sectorIdx[s.id] = i
      const week = s.get('demand') || {}
      demand.push(week['0'] || [])
    })
    const S = sectors.length

    const empRecs = $app.findRecordsByFilter('employees', "status = 'ativo'", 'nome', 500, 0)
    const E = empRecs.length
    if (!E) return e.json(400, { error: 'Nenhum funcionário ativo.' })

    const hm = (s) => parseInt(s.slice(0, 2), 10) * 60 + parseInt(s.slice(3, 5), 10)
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
      const entry = String(r.get('entrada') || '08:00')
      const exit = String(r.get('saida') || '16:20')
      const daily = Number(r.get('jornada_diaria_h') || 8) * 60
      const fixed = String(r.get('folga_fixa') || '')
      return {
        id: r.id,
        nome: r.get('nome'),
        funcao: r.get('funcao') || '',
        sec: sectorIdx[secId] === undefined ? 0 : sectorIdx[secId],
        entry,
        exit,
        start: hm(entry),
        end: hm(exit),
        daily: Math.max(240, Math.min(daily, maxDailyMin)),
        fixedOff: dayMap[fixed] === undefined ? -1 : dayMap[fixed],
        sabado: r.get('sabado_ok') !== false,
        domingo: r.get('domingo_ok') !== false,
      }
    })

    // padrões de turno na grade, com intervalo descontado
    const buildPats = (target, brk, st0, en0) => {
      const out = []
      const targetMin = Math.max(180, target)
      const last = closeMin - targetMin - brk
      const n = 5
      for (let i = 0; i < n; i++) {
        const span = Math.max(slotMin, last - openMin)
        let st = openMin + Math.round((span * i) / (n - 1) / slotMin) * slotMin
        st = Math.min(st, last)
        const en = Math.min(st + targetMin + brk, closeMin)
        if (en - st - brk < 120) continue
        const mid = st + Math.round((en - st) / 2 / slotMin) * slotMin
        const cands = [mid - brk, mid, mid + Math.round(brk / 2)]
        const seen = {}
        cands.forEach((raw) => {
          let b0 = Math.max(st, Math.min(raw, en - brk))
          b0 = st + Math.round((b0 - st) / slotMin) * slotMin
          const b1 = b0 + brk
          if (b1 >= en) return
          const key = b0 + '_' + b1
          if (seen[key]) return
          seen[key] = 1
          out.push({ st, b0, b1, en })
        })
      }
      // turno real do funcionário (se cabe) para minimizar mudança
      if (st0 !== undefined && en0 !== undefined) {
        const w = en0 - st0 - brk
        if (w >= 180 && w <= maxDailyMin + 1 && st0 >= openMin && en0 <= closeMin) {
          const b0 = st0 + Math.round((en0 - st0 - brk) / 2 / slotMin) * slotMin
          out.push({ st: st0, b0, b1: b0 + brk, en: en0 })
        }
      }
      return out
    }

    const coversSlot = (p, t) => {
      const a = Math.max(p.st, t)
      const b = Math.min(p.en, t + slotMin)
      let w = Math.max(0, b - a)
      w -= Math.max(0, Math.min(p.b1, t + slotMin) - Math.max(p.b0, t))
      return w * 2 >= slotMin
    }

    const allPats = []
    const patKeys = {}
    const patsByEmp = staff.map((s) => {
      const target = Math.max(
        240,
        Math.min(s.daily, maxDailyMin, Math.floor(maxWeekMin / workDays)),
      )
      const list = buildPats(target, breakMin, s.start, s.end)
      const idxs = []
      list.forEach((p) => {
        const k = p.st + '_' + p.b0 + '_' + p.en
        if (patKeys[k] === undefined) {
          patKeys[k] = allPats.length
          allPats.push(p)
        }
        idxs.push(patKeys[k])
      })
      return [...new Set(idxs)]
    })
    const P = allPats.length
    const cov = allPats.map((p) => slots.map((t) => (coversSlot(p, t) ? 1 : 0)))

    const model = { optimize: 'cost', opType: 'min', constraints: {}, variables: {}, ints: {} }
    const addC = (k, v) => {
      model.constraints[k] = v
    }

    for (let i = 0; i < E; i++) {
      for (let d = 0; d < D; d++) addC('o' + i + '_' + d, { max: 1 })
      addC('w' + i, allowOt ? { min: workDays, max: workDays + 1 } : { equal: workDays })
    }
    const covRows = []
    for (let s = 0; s < S; s++) {
      for (let d = 0; d < D; d++) {
        const prof = demand[s] || []
        for (let t = 0; t < T; t++) {
          const need = Number(prof[t] || 0)
          if (need > 0) {
            addC('c' + s + '_' + d + '_' + t, { min: need })
            covRows.push([s, d, t, need])
          }
        }
      }
    }
    for (let i = 0; i < E; i++) {
      for (let start = 0; start + maxConsec + 1 <= D; start++)
        addC('k' + i + '_' + start, { max: maxConsec })
    }

    for (let i = 0; i < E; i++) {
      const emp = staff[i]
      const sec = emp.sec
      const prof = demand[sec] || []
      for (let d = 0; d < D; d++) {
        if (d === emp.fixedOff) continue
        if (d === 5 && !emp.sabado) continue
        if (d === 6 && !emp.domingo) continue
        patsByEmp[i].forEach((pi) => {
          const v = { cost: 1 }
          v['o' + i + '_' + d] = 1
          v['w' + i] = 1
          for (let start = 0; start + maxConsec + 1 <= D; start++) {
            if (d >= start && d < start + maxConsec + 1) v['k' + i + '_' + start] = 1
          }
          for (let t = 0; t < T; t++) {
            if (cov[pi][t] && Number(prof[t] || 0) > 0) v['c' + sec + '_' + d + '_' + t] = 1
          }
          model.variables['x' + i + '_' + d + '_' + pi] = v
          model.ints['x' + i + '_' + d + '_' + pi] = 1
        })
      }
    }
    if (allowOt) {
      for (let i = 0; i < E; i++) {
        const emp = staff[i]
        for (let d = 0; d < D; d++) {
          if (d === emp.fixedOff) continue
          const w = { cost: 400 }
          w['o' + i + '_' + d] = 1
          w['w' + i] = -1
          for (let start = 0; start + maxConsec + 1 <= D; start++) {
            if (d >= start && d < start + maxConsec + 1) w['k' + i + '_' + start] = 1
          }
          model.variables['ot' + i + '_' + d] = w
          model.ints['ot' + i + '_' + d] = 1
        }
      }
    }
    for (const [s, d, t] of covRows) {
      model.variables['u' + s + '_' + d + '_' + t] = {
        cost: 10000,
        ['c' + s + '_' + d + '_' + t]: 1,
      }
      model.ints['u' + s + '_' + d + '_' + t] = 1
    }
    if (allowHires) {
      for (let s = 0; s < S; s++) {
        addC('h' + s, { max: 40 })
        const prof = demand[s] || []
        const pats = buildPats(Math.min(maxDailyMin, Math.floor(maxWeekMin / workDays)), breakMin)
        const cv = pats.map((q) => slots.map((t) => (coversSlot(q, t) ? 1 : 0)))
        for (let d = 0; d < D; d++) {
          pats.forEach((p, pi) => {
            const v = { cost: 600 }
            v['h' + s] = -workDays
            for (let t = 0; t < T; t++) {
              if (cv[pi][t] && Number(prof[t] || 0) > 0) v['c' + s + '_' + d + '_' + t] = 1
            }
            model.variables['z' + s + '_' + d + '_' + pi] = v
            model.ints['z' + s + '_' + d + '_' + pi] = 1
          })
        }
      }
    }

    let res
    try {
      res = solver.Solve(model)
    } catch (err) {
      return e.json(500, { error: 'Solver falhou: ' + err.message })
    }
    const elapsed = Date.now() - t0

    const byEmp = {}
    let totalWork = 0
    for (let i = 0; i < E; i++) {
      const emp = staff[i]
      byEmp[emp.id] = {}
      for (let d = 0; d < D; d++) {
        patsByEmp[i].forEach((pi) => {
          if ((res['x' + i + '_' + d + '_' + pi] || 0) > 0.5) {
            const p = allPats[pi]
            const wk = p.en - p.st - (p.b1 - p.b0)
            totalWork += wk
            byEmp[emp.id][String(d)] = {
              start: p.st,
              brk_start: p.b0,
              brk_end: p.b1,
              end: p.en,
              work_min: wk,
            }
          }
        })
      }
    }

    const coverage = []
    const rawDef = []
    let totalNeed = 0
    let totalCovered = 0
    for (let s = 0; s < S; s++) {
      const grid = []
      for (let d = 0; d < D; d++) {
        const row = []
        for (let t = 0; t < T; t++) {
          const need = Number((demand[s] || [])[t] || 0)
          let have = 0
          if (need > 0) {
            for (let i = 0; i < E; i++) {
              if (staff[i].sec !== s) continue
              const cell = byEmp[staff[i].id][String(d)]
              if (!cell) continue
              if (slots[t] < cell.end && slots[t] + slotMin > cell.start) {
                let w = Math.min(cell.end, slots[t] + slotMin) - Math.max(cell.start, slots[t])
                w -= Math.max(
                  0,
                  Math.min(cell.brk_end, slots[t] + slotMin) - Math.max(cell.brk_start, slots[t]),
                )
                if (w * 2 >= slotMin) have++
              }
            }
            totalNeed += need
            totalCovered += Math.min(have, need)
            if (have < need) {
              rawDef.push({
                sector: sectorName[sectors[s].id],
                dow: d,
                start_min: slots[t],
                end_min: slots[t] + slotMin,
                need,
                have,
                missing: need - have,
                staff_in_sector: staff.filter((x) => x.sec === s).length,
              })
            }
          }
          row.push(have)
        }
        grid.push(row)
      }
      coverage.push({ sector: sectorName[sectors[s].id], grid })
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
        blocks.push({ ...x, minutes: x.end_min - x.start_min })
      }
    })
    blocks.forEach((b) => {
      const peak = b.need
      b.cause =
        b.staff_in_sector === 0
          ? 'Setor sem funcionários ativos.'
          : peak > b.staff_in_sector
            ? 'Quadro insuficiente: ' +
              b.staff_in_sector +
              ' pessoas no setor, pico de ' +
              peak +
              ' simultâneos.'
            : 'Folgas e descanso impedem reunir o efetivo neste horário.'
    })

    const covPct = totalNeed ? Math.round((10000 * totalCovered) / totalNeed) / 100 : 100
    const uncoveredH = Math.round(((totalNeed - totalCovered) * slotMin * 100) / 60) / 100
    const hires = {}
    if (allowHires) {
      for (let s = 0; s < S; s++) {
        const h = Math.round(res['h' + s] || 0)
        if (h > 0) hires[sectorName[sectors[s].id]] = h
      }
    }
    const hiresTotal = Object.keys(hires).reduce((a, k) => a + hires[k], 0)
    const capHit = Object.keys(hires).some((k) => hires[k] >= 40)
    const integral = res.isIntegral !== false
    let verdict = covPct >= 99.5 ? 'viável' : covPct >= 85 ? 'parcialmente viável' : 'inviável'
    if (!integral || capHit) verdict = 'não conclusivo'

    return e.json(200, {
      feasible: res.feasible === true,
      integral,
      elapsed_ms: elapsed,
      model: {
        variables: Object.keys(model.variables).length,
        constraints: Object.keys(model.constraints).length,
        patterns: P,
      },
      work_days: workDays,
      hours: Math.round(maxWeekMin / 60),
      coverage_pct: covPct,
      uncovered_h: uncoveredH,
      total_work_h: Math.round(totalWork / 6) / 10,
      total_demand_h: Math.round((totalNeed * slotMin) / 6) / 10,
      hires,
      hires_total: hiresTotal,
      deficits: blocks,
      coverage,
      employees: staff.map((s) => ({
        id: s.id,
        nome: s.nome,
        funcao: s.funcao,
        sector: sectorName[sectors[s.sec].id],
        days: byEmp[s.id],
      })),
      slots,
      slot_min: slotMin,
      day_names: ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'],
      verdict,
      message:
        covPct >= 99.5
          ? 'Cobertura completa em ' + Math.round(elapsed / 100) / 10 + 's'
          : 'Cobertura de ' + covPct + '% — faltam ' + uncoveredH + ' h/semana',
    })
  },
  $apis.requireAuth(),
)
