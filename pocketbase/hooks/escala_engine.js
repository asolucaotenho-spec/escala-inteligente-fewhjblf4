// Motor de escalas "escala real": cada funcionário mantém o turno atual; o que se
// distribui são as FOLGAS em rodízio uniforme, preservando a cobertura e alternando
// sábados/domingos. Depois repara lacunas deslocando o início do turno (±2h).
// A contratação mínima é calculada por horas descobertas ÷ horas semanais de uma
// pessoa — base defensável e comparável ao motor de referência.
routerAdd(
  'POST',
  '/backend/v1/escala/gerar',
  (e) => {
    const t0 = Date.now()
    const DOW = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
    let body = {}
    try {
      if (e.body && Object.keys(e.body).length) body = e.body
      else {
        const info = e.requestInfo()
        if (info && info.body && Object.keys(info.body).length) body = info.body
      }
    } catch (_) {
      body = e.body || {}
    }
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body)
      } catch (_) {
        body = {}
      }
    }
    const num = (k, def) => {
      const n = Number(body[k])
      return isFinite(n) && n > 0 ? n : def
    }
    const workDays = Math.min(7, Math.max(1, Math.round(num('work_days', 5))))
    const maxWeekMin = num('max_week_min', workDays === 6 ? 2640 : 2400)

    const hm2min = (s) => {
      const p = String(s || '08:00').split(':')
      return parseInt(p[0], 10) * 60 + parseInt(p[1] || '0', 10)
    }
    const cov = (c, t, sm) => {
      const a = Math.max(c.start, t)
      const b = Math.min(c.end, t + sm)
      let w = Math.max(0, b - a)
      if (c.brk_start != null)
        w -= Math.max(0, Math.min(c.brk_end, t + sm) - Math.max(c.brk_start, t))
      return w * 2 >= sm
    }

    const units = $app.findRecordsByFilter('units', '', '', 5, 0)
    if (!units.length) return e.json(400, { error: 'Nenhuma unidade cadastrada.' })
    const u = units[0]
    const sm = Number(u.get('slot_min') || 30)
    const openMin = Number(u.get('open_min') || 420)
    const closeMin = Number(u.get('close_min') || 1350)
    const slots = []
    for (let t = openMin; t < closeMin; t += sm) slots.push(t)
    const T = slots.length
    const D = 7

    const sectors = $app.findRecordsByFilter('sectors', 'active = true', 'ordem,nome', 100, 0)
    if (!sectors.length) return e.json(400, { error: 'Nenhum setor cadastrado.' })
    const emps = $app.findRecordsByFilter('employees', "status = 'ativo'", 'nome', 500, 0)
    if (!emps.length) return e.json(400, { error: 'Nenhum funcionário ativo.' })

    const sName = []
    const sIdx = {}
    for (let i = 0; i < sectors.length; i++) {
      sName.push(sectors[i].get('nome'))
      sIdx[sectors[i].id] = i
    }
    const S = sectors.length
    const dm = {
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

    const st = []
    for (let i = 0; i < emps.length; i++) {
      const r = emps[i]
      const en = hm2min(r.get('entrada'))
      const ex = hm2min(r.get('saida'))
      const bk = Number(r.get('intervalo_min') || 0)
      const b0 = bk > 0 ? en + Math.round((ex - en - bk) / 2 / sm) * sm : null
      const fo = String(r.get('folga_fixa') || '')
      st.push({
        id: r.id,
        nome: r.get('nome'),
        fn: r.get('funcao') || '',
        sec: sIdx[r.get('sector')] === undefined ? 0 : sIdx[r.get('sector')],
        en,
        ex,
        b0,
        bk,
        fixedOff: dm[fo] === undefined ? -1 : dm[fo],
        sat: r.get('sabado_ok') !== false,
        sun: r.get('domingo_ok') !== false,
        real: { start: en, brk_start: b0, brk_end: b0 != null ? b0 + bk : null, end: ex },
        dailyMin: ex - en - bk,
        days: {},
      })
    }
    const E = st.length

    const meas = []
    for (let s = 0; s < S; s++) meas.push(new Array(T).fill(0))
    for (let i = 0; i < E; i++)
      for (let t = 0; t < T; t++) if (cov(st[i].real, slots[t], sm)) meas[st[i].sec][t]++
    const pres = Math.min(1, workDays / 7)
    const dem = []
    let needDay = 0
    for (let s = 0; s < S; s++) {
      const p = meas[s].map((v) => Math.max(0, Math.round(v * pres)))
      for (let t = 0; t < T; t++) needDay += p[t]
      dem.push(p)
    }
    if (!needDay) return e.json(400, { error: 'Sem demanda e sem turnos para medir a operação.' })

    const members = []
    for (let s = 0; s < S; s++) {
      const l = []
      for (let i = 0; i < E; i++) if (st[i].sec === s) l.push(i)
      l.sort((a, b) =>
        st[a].en !== st[b].en ? st[a].en - st[b].en : st[a].nome < st[b].nome ? -1 : 1,
      )
      members.push(l)
    }

    // ---------- folgas em rodízio uniforme ----------
    const nOff = 7 - workDays
    for (let s = 0; s < S; s++) {
      const l = members[s]
      for (let k = 0; k < l.length; k++) {
        const emp = st[l[k]]
        const off = []
        if (emp.fixedOff >= 0 && nOff > 0) off.push(emp.fixedOff)
        const cur = (k * Math.max(1, nOff)) % 7
        for (let t2 = 0; t2 < 28 && off.length < nOff; t2++) {
          const d = (cur + t2) % 7
          if (off.indexOf(d) >= 0) continue
          if (d === 5 && !emp.sat) continue
          if (d === 6 && !emp.sun) continue
          off.push(d)
        }
        if (emp.sat && emp.sun && nOff >= 1 && off.indexOf(5) >= 0 && off.indexOf(6) >= 0) {
          off.splice(off.indexOf(k % 2 === 0 ? 6 : 5), 1)
          for (let d = 0; d < 7 && off.length < nOff; d++) {
            if (off.indexOf(d) >= 0 || d === 5 || d === 6) continue
            off.push(d)
          }
        }
        for (let d = 0; d < 7 && off.length < nOff; d++) {
          if (off.indexOf(d) >= 0 || (d === 5 && !emp.sat) || (d === 6 && !emp.sun)) continue
          off.push(d)
        }
        for (let d = 0; d < 7; d++) {
          if (off.indexOf(d) >= 0) continue
          emp.days[d] = {
            start: emp.real.start,
            brk_start: emp.real.brk_start,
            brk_end: emp.real.brk_end,
            end: emp.real.end,
          }
        }
      }
    }

    // ---------- reparo: desloca o turno para fechar lacuna ----------
    const nowCov = (s, d) => {
      const o = new Array(T).fill(0)
      for (let i = 0; i < E; i++) {
        if (st[i].sec !== s) continue
        const c = st[i].days[d]
        if (!c) continue
        for (let t = 0; t < T; t++) if (cov(c, slots[t], sm)) o[t]++
      }
      return o
    }
    let adj = 0
    const opts = [-120, -90, -60, -30, 30, 60, 90, 120]
    for (let s = 0; s < S; s++) {
      for (let d = 0; d < D; d++) {
        for (let pass = 0; pass < 2; pass++) {
          const cv = nowCov(s, d)
          for (let k = 0; k < members[s].length; k++) {
            const i = members[s][k]
            const c = st[i].days[d]
            if (!c) continue
            const dur = c.end - c.start
            let bs = 0
            let bg = 0
            for (let o = 0; o < opts.length; o++) {
              const ns = c.start + opts[o]
              const ne = ns + dur
              if (ns < openMin || ne > closeMin) continue
              const nb = c.brk_start != null ? c.brk_start + opts[o] : null
              const nc = {
                start: ns,
                brk_start: nb,
                brk_end: nb != null ? nb + (c.brk_end - c.brk_start) : null,
                end: ne,
              }
              let g = 0
              for (let t = 0; t < T; t++) {
                if (!dem[s][t]) continue
                const bf = cov(c, slots[t], sm) ? 1 : 0
                const af = cov(nc, slots[t], sm) ? 1 : 0
                if (bf === af) continue
                const oth = cv[t] - bf
                g += Math.max(0, dem[s][t] - (oth + bf)) - Math.max(0, dem[s][t] - (oth + af))
              }
              if (g > bg) {
                bg = g
                bs = opts[o]
              }
            }
            if (bs) {
              c.start += bs
              c.end += bs
              if (c.brk_start != null) {
                c.brk_start += bs
                c.brk_end += bs
              }
              adj++
            }
          }
        }
      }
    }

    // ---------- avaliação ----------
    const coverage = []
    const rawDef = []
    let tNeed = 0
    let tCov = 0
    for (let s = 0; s < S; s++) {
      const grid = []
      const hc = members[s].length
      let pk = 0
      for (let t = 0; t < T; t++) if (dem[s][t] > pk) pk = dem[s][t]
      for (let d = 0; d < D; d++) {
        const row = []
        for (let t = 0; t < T; t++) {
          const need = dem[s][t]
          let have = 0
          for (let i = 0; i < E; i++) {
            if (st[i].sec !== s) continue
            const c = st[i].days[d]
            if (c && cov(c, slots[t], sm)) have++
          }
          if (need > 0) {
            tNeed += need
            tCov += Math.min(have, need)
            if (have < need)
              rawDef.push({
                sector: sName[s],
                dow: d,
                start_min: slots[t],
                end_min: slots[t] + sm,
                need,
                have,
                missing: need - have,
                staff_in_sector: hc,
                peak: pk,
              })
          }
          row.push(have)
        }
        grid.push(row)
      }
      coverage.push({ sector: sName[s], grid })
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

    // ---------- contratação mínima por horas descobertas ----------
    const pctCov = tNeed ? Math.round((10000 * tCov) / tNeed) / 100 : 100
    const unh = Math.round(((tNeed - tCov) * sm * 100) / 60) / 100
    const deficitBySector = {}
    for (let k = 0; k < blocks.length; k++) {
      const b = blocks[k]
      deficitBySector[b.sector] = (deficitBySector[b.sector] || 0) + b.missing_hours
    }
    const hiring = []
    let hTot = 0
    const sk = Object.keys(deficitBySector)
    for (let k = 0; k < sk.length; k++) {
      const sectorHours = deficitBySector[sk[k]]
      // horas semanais úteis de uma pessoa = dias trabalhados x jornada diária média do setor
      const mem = []
      for (let i = 0; i < E; i++) if (sName[st[i].sec] === sk[k]) mem.push(i)
      let avgDaily = 480
      if (mem.length) {
        let sum = 0
        for (let m = 0; m < mem.length; m++) sum += st[mem[m]].dailyMin
        avgDaily = sum / mem.length
      }
      const perPersonH = (workDays * avgDaily) / 60
      const neededH = Math.ceil(sectorHours / perPersonH)
      const peakGap = Math.max.apply(
        null,
        blocks.filter((b) => b.sector === sk[k]).map((b) => b.missing),
      )
      if (neededH > 0) {
        hiring.push({
          sector: sk[k],
          missing_hours: Math.round(sectorHours * 10) / 10,
          peak_gap: peakGap,
          needed: neededH,
          per_person_h: Math.round(perPersonH * 10) / 10,
        })
        hTot += neededH
      }
    }
    hiring.sort((a, b) => b.missing_hours - a.missing_hours)

    for (let k = 0; k < blocks.length; k++) {
      const b = blocks[k]
      const h = hiring.filter((x) => x.sector === b.sector)[0]
      if (!b.staff_in_sector) b.cause = 'Setor sem funcionários ativos.'
      else if (b.peak > b.staff_in_sector)
        b.cause =
          'Quadro insuficiente: ' +
          b.staff_in_sector +
          ' no setor contra pico de ' +
          b.peak +
          ' simultâneos.'
      else if (h)
        b.cause =
          'Com ' +
          workDays +
          ' dias por semana o setor tem ' +
          Math.round(((b.staff_in_sector * workDays) / 7) * 10) / 10 +
          ' presentes por dia e precisa de ' +
          b.need +
          ' neste horário. O setor acumula ' +
          h.missing_hours +
          ' h descobertas: ' +
          h.needed +
          ' contratação(ões).'
      else b.cause = 'Folgas e descanso de 11 h impedem reunir o efetivo neste horário.'
      b.missing_hours = Math.round((b.minutes / 60) * b.missing * 100) / 100
    }

    let tw = 0
    const out = []
    const short = []
    for (let i = 0; i < E; i++) {
      const emp = st[i]
      const days = {}
      const ks = Object.keys(emp.days)
      for (let k = 0; k < ks.length; k++) {
        const c = emp.days[ks[k]]
        days[ks[k]] = {
          start: c.start,
          brk_start: c.brk_start,
          brk_end: c.brk_end,
          end: c.end,
          work_min: c.end - c.start - (c.brk_start != null ? c.brk_end - c.brk_start : 0),
        }
        tw += days[ks[k]].work_min
      }
      if (ks.length !== workDays)
        short.push({ nome: emp.nome, dias: ks.length, esperado: workDays })
      out.push({ id: emp.id, nome: emp.nome, funcao: emp.fn, sector: sName[emp.sec], days })
    }

    const crit = hiring.map((h) => ({ sector: h.sector, missing_hours: h.missing_hours }))

    const el = Date.now() - t0
    return e.json(200, {
      ok: true,
      engine: 'rodízio de folgas + reparo de turno',
      echo: { work_days: workDays, received: Object.keys(body) },
      elapsed_ms: el,
      adjustments: adj,
      work_days: workDays,
      hours: Math.round(maxWeekMin / 60),
      headcount: E,
      coverage_pct: pctCov,
      uncovered_h: unh,
      total_work_h: Math.round(tw / 60),
      total_demand_h: Math.round((needDay * sm * 7) / 60),
      demand_per_day_h: Math.round((needDay * sm) / 60),
      deficits: blocks,
      critical_sectors: crit,
      hiring,
      hiring_total: hTot,
      shortfall: short,
      coverage,
      employees: out,
      slots,
      slot_min: sm,
      day_names: DOW,
      verdict: pctCov >= 99.5 ? 'viável' : pctCov >= 85 ? 'parcialmente viável' : 'inviável',
      message:
        pctCov >= 99.5
          ? 'Cobertura completa em ' + el + ' ms.'
          : 'Cobertura de ' +
            pctCov +
            '% — faltam ' +
            unh +
            ' h/semana' +
            (hTot ? '; +' + hTot + ' contratação(ões) fechariam a lacuna.' : '.'),
    })
  },
  $apis.requireAuth(),
)
