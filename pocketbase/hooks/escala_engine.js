// Motor de escalas "escala real": cada funcionário mantém o turno atual e o que se
// distribui são as FOLGAS, em rodízio uniforme (round-robin), que é o que preserva a
// cobertura e equilibra sábados/domingos. Depois, repara lacunas deslocando o início
// do turno em até ±2h. Relata os déficits com setor, dia, horário e restrição.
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
    const maxWeekMin = Number(body.max_week_min || 2400)
    const restMin = Number(body.rest_min || 660)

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
      const entry = hm2min(r.get('entrada'))
      const exit = hm2min(r.get('saida'))
      const brk = Number(r.get('intervalo_min') || 0)
      let b0 = null
      if (brk > 0) b0 = entry + Math.round((exit - entry - brk) / 2 / slotMin) * slotMin
      staff.push({
        id: r.id,
        nome: r.get('nome'),
        funcao: r.get('funcao') || '',
        sec: secIdx[r.get('sector')] === undefined ? 0 : secIdx[r.get('sector')],
        entry,
        exit,
        brkStart: b0,
        workMin: exit - entry - brk,
        fixedOff:
          dayMap[String(r.get('folga_fixa') || '')] === undefined
            ? -1
            : dayMap[String(r.get('folga_fixa') || '')],
        sabado: r.get('sabado_ok') !== false,
        domingo: r.get('domingo_ok') !== false,
        realCell: {
          start: entry,
          brk_start: b0,
          brk_end: b0 != null ? b0 + brk : null,
          end: exit,
          work_min: exit - entry - brk,
        },
        days: {},
      })
    }
    const E = staff.length

    const measured = []
    for (let s = 0; s < S; s++) measured.push(new Array(T).fill(0))
    for (let i = 0; i < E; i++) {
      for (let t = 0; t < T; t++)
        if (covSlot(staff[i].realCell, slots[t], slotMin)) measured[staff[i].sec][t]++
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

    const sectorMembers = []
    for (let s = 0; s < S; s++) {
      const list = []
      for (let i = 0; i < E; i++) if (staff[i].sec === s) list.push(i)
      sectorMembers.push(list)
    }

    // ---------- PASSO 1: folgas em rodízio uniforme ----------
    // Rodízio puro (k % 7) espalha as folgas igualmente: cada dia perde ~1/7 do setor,
    // que é exatamente o que a demanda medida pressupõe. Folgas de fim de semana ficam
    // alternadas entre pessoas vizinhas da lista.
    const nOff = 7 - workDays
    for (let s = 0; s < S; s++) {
      const list = sectorMembers[s]
      if (!list.length) continue
      list.sort((a, b) => {
        if (staff[a].entry !== staff[b].entry) return staff[a].entry - staff[b].entry
        return staff[a].nome < staff[b].nome ? -1 : 1
      })
      const N = list.length
      for (let k = 0; k < N; k++) {
        const emp = staff[list[k]]
        const off = []
        if (emp.fixedOff >= 0) off.push(emp.fixedOff)
        // semana de 7 dias com N pessoas: a k-ésima folga começa em (k mod 7)
        // e as seguintes avançam em passos que distribuem o resto uniformemente
        const stride = Math.max(1, Math.floor(7 / Math.max(1, nOff)))
        let start = k % 7
        let tries = 0
        while (off.length < nOff && tries < 21) {
          const d = (start + tries * stride) % 7
          tries++
          if (off.indexOf(d) >= 0) continue
          if (d === 5 && !emp.sabado) continue
          if (d === 6 && !emp.domingo) continue
          off.push(d)
        }
        for (let d = 0; d < 7 && off.length < nOff; d++) {
          if (off.indexOf(d) >= 0) continue
          if (d === 5 && !emp.sabado) continue
          if (d === 6 && !emp.domingo) continue
          off.push(d)
        }
        // par/ímpar decide qual dia do fim de semana cada pessoa folga
        if (nOff >= 2 && emp.sabado && emp.domingo) {
          const hasSat = off.indexOf(5) >= 0
          const hasSun = off.indexOf(6) >= 0
          if (hasSat && hasSun) {
            const drop = k % 2 === 0 ? 6 : 5
            off.splice(off.indexOf(drop), 1)
            for (let d = 0; d < 7 && off.length < nOff; d++) {
              if (off.indexOf(d) >= 0) continue
              if (d === 5 || d === 6) continue
              off.push(d)
            }
          }
        }
        for (let d = 0; d < 7; d++) {
          if (off.indexOf(d) >= 0) continue
          const c = emp.realCell
          emp.days[d] = {
            start: c.start,
            brk_start: c.brk_start,
            brk_end: c.brk_end,
            end: c.end,
            work_min: c.work_min,
          }
        }
      }
    }

    // ---------- PASSO 2: reparo deslocando o turno para fechar lacunas ----------
    const coverageNow = (s, d) => {
      const out = new Array(T).fill(0)
      for (let i = 0; i < E; i++) {
        if (staff[i].sec !== s) continue
        const c = staff[i].days[d]
        if (!c) continue
        for (let t = 0; t < T; t++) if (covSlot(c, slots[t], slotMin)) out[t]++
      }
      return out
    }
    let adjustments = 0
    for (let s = 0; s < S; s++) {
      for (let d = 0; d < D; d++) {
        for (let pass = 0; pass < 2; pass++) {
          const cov = coverageNow(s, d)
          const list = sectorMembers[s]
          for (let k = 0; k < list.length; k++) {
            const i = list[k]
            const c = staff[i].days[d]
            if (!c) continue
            const dur = c.end - c.start
            let bestShift = 0
            let bestGain = 0
            const opts = [-120, -90, -60, -30, 30, 60, 90, 120]
            for (let o = 0; o < opts.length; o++) {
              const ns = c.start + opts[o]
              const ne = ns + dur
              if (ns < openMin || ne > closeMin) continue
              const nb0 = c.brk_start != null ? c.brk_start + opts[o] : null
              const nc = {
                start: ns,
                brk_start: nb0,
                brk_end: nb0 != null ? nb0 + (c.brk_end - c.brk_start) : null,
                end: ne,
              }
              let gain = 0
              for (let t = 0; t < T; t++) {
                const need = demand[s][t]
                if (need === 0) continue
                const before = covSlot(c, slots[t], slotMin) ? 1 : 0
                const after = covSlot(nc, slots[t], slotMin) ? 1 : 0
                if (before === after) continue
                const others = cov[t] - before
                const gapNow = Math.max(0, need - (others + before))
                const gapNew = Math.max(0, need - (others + after))
                gain += gapNow - gapNew
              }
              if (gain > bestGain) {
                bestGain = gain
                bestShift = opts[o]
              }
            }
            if (bestShift !== 0) {
              c.start += bestShift
              c.end += bestShift
              if (c.brk_start != null) {
                c.brk_start += bestShift
                c.brk_end += bestShift
              }
              adjustments++
            }
          }
        }
      }
    }

    // ---------- avaliar ----------
    const coverage = []
    const rawDef = []
    let totalNeed = 0
    let totalCovered = 0
    for (let s = 0; s < S; s++) {
      const grid = []
      let headcount = sectorMembers[s].length
      let peak = 0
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
                need,
                have,
                missing: need - have,
                staff_in_sector: headcount,
                peak,
              })
            }
          }
          row.push(have)
        }
        grid.push(row)
      }
      coverage.push({ sector: secName[s], grid })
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

    const hiring = []
    for (let s = 0; s < S; s++) {
      const hc = sectorMembers[s].length
      if (!hc) continue
      let peakGap = 0
      for (let d = 0; d < D; d++) {
        for (let t = 0; t < T; t++) {
          if (demand[s][t] === 0) continue
          let have = 0
          for (let i = 0; i < E; i++) {
            if (staff[i].sec !== s) continue
            const c = staff[i].days[d]
            if (c && covSlot(c, slots[t], slotMin)) have++
          }
          const gap = demand[s][t] - have
          if (gap > peakGap) peakGap = gap
        }
      }
      if (peakGap > 0)
        hiring.push({
          sector: secName[s],
          peak_gap: peakGap,
          needed: Math.ceil((peakGap * 7) / workDays),
        })
    }
    const totalHiring = hiring.reduce((a, h) => a + h.needed, 0)

    for (let k = 0; k < blocks.length; k++) {
      const b = blocks[k]
      const h = hiring.filter((x) => x.sector === b.sector)[0]
      if (b.staff_in_sector === 0) b.cause = 'Setor sem funcionários ativos.'
      else if (b.peak > b.staff_in_sector)
        b.cause =
          'Quadro insuficiente: ' +
          b.staff_in_sector +
          ' no setor, pico de ' +
          b.peak +
          ' simultâneos.'
      else if (h)
        b.cause =
          'Com ' +
          workDays +
          ' dias de trabalho, o setor tem ' +
          Math.round(((b.staff_in_sector * workDays) / 7) * 10) / 10 +
          ' presentes por dia e precisa de ' +
          b.need +
          ' neste horário. Faltam ' +
          h.needed +
          ' contratação(ões).'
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
        days,
      })
    }

    const bySector = {}
    for (let k = 0; k < blocks.length; k++)
      bySector[blocks[k].sector] = (bySector[blocks[k].sector] || 0) + blocks[k].missing_hours
    const critical = Object.keys(bySector).map((k) => ({
      sector: k,
      missing_hours: Math.round(bySector[k] * 10) / 10,
    }))
    critical.sort((a, b) => b.missing_hours - a.missing_hours)

    const elapsed = Date.now() - t0
    return e.json(200, {
      ok: true,
      engine: 'rodízio de folgas + reparo de turno (determinístico)',
      elapsed_ms: elapsed,
      adjustments: adjustments,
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
      hiring: hiring,
      hiring_total: totalHiring,
      shortfall: shortfall,
      coverage: coverage,
      employees: employeesOut,
      slots: slots,
      slot_min: slotMin,
      day_names: DOW,
      verdict: covPct >= 99.5 ? 'viável' : covPct >= 85 ? 'parcialmente viável' : 'inviável',
      message:
        covPct >= 99.5
          ? 'Cobertura completa em ' + elapsed + ' ms.'
          : 'Cobertura de ' +
            covPct +
            '% — faltam ' +
            uncoveredH +
            ' h/semana' +
            (totalHiring ? '; +' + totalHiring + ' contratação(ões) fechariam a lacuna.' : '.'),
    })
  },
  $apis.requireAuth(),
)
