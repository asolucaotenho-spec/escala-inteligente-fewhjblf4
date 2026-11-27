/// Corrige matrículas duplicadas: o seed antigo montava a matrícula como
/// (sequência da função) + (índice do setor), o que gerava colisões entre funções
/// diferentes do mesmo setor. Aqui cada funcionário recebe um número único e estável,
/// ordenado por setor e nome, no formato 0001..000N. Idempotente.
migrate(
  (app) => {
    const sectors = app.findRecordsByFilter('sectors', '', 'ordem,nome', 200, 0)
    const order = {}
    for (let i = 0; i < sectors.length; i++) order[sectors[i].id] = i

    const emps = app.findRecordsByFilter('employees', '', 'nome', 1000, 0)
    // ordena por setor, depois nome
    const list = emps.slice().sort((a, b) => {
      const sa = order[a.get('sector')] === undefined ? 99 : order[a.get('sector')]
      const sb = order[b.get('sector')] === undefined ? 99 : order[b.get('sector')]
      if (sa !== sb) return sa - sb
      const na = String(a.get('nome') || '')
      const nb = String(b.get('nome') || '')
      return na < nb ? -1 : na > nb ? 1 : 0
    })

    let n = 0
    const used = {}
    for (let i = 0; i < list.length; i++) {
      const r = list[i]
      n++
      let mat = String(n).padStart(4, '0')
      // segurança contra colisão acidental
      while (used[mat]) {
        n++
        mat = String(n).padStart(4, '0')
      }
      used[mat] = true
      if (String(r.get('matricula') || '') !== mat) {
        r.set('matricula', mat)
        app.save(r)
      }
    }
  },
  (app) => {
    // sem volta: a numeração anterior era ambígua
  },
)
