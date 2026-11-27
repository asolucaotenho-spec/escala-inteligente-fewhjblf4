/// Rebrand: o app passa a se chamar "Escala Inteligente Antônio".
/// Remove qualquer referência ao nome anterior nos dados (unidade, empresa e
/// e-mails de acesso). Idempotente: roda sem efeito se já estiver aplicado.
migrate(
  (app) => {
    const NOVO_NOME = 'Escala Inteligente Antônio'
    const NOVA_UNIDADE = 'Antônio'

    // ---- unidade ----
    const units = app.findRecordsByFilter('units', '', 'created', 10, 0)
    for (let i = 0; i < units.length; i++) {
      const u = units[i]
      const nome = String(u.get('nome') || '')
      if (nome === 'Loja JVargas' || nome.indexOf('JVargas') >= 0) {
        u.set('nome', NOVA_UNIDADE)
      }
      const emp = String(u.get('empresa') || '')
      if (emp.indexOf('Beluga') >= 0 || emp === '') {
        u.set('empresa', NOVO_NOME)
      }
      app.save(u)
    }

    // ---- e-mails de acesso ----
    const trocas = [
      ['admin@beluga.com', 'admin@escala.app'],
      ['gestor@beluga.com', 'gestor@escala.app'],
      ['funcionario@beluga.com', 'funcionario@escala.app'],
    ]
    for (let t = 0; t < trocas.length; t++) {
      let rec = null
      try {
        rec = app.findAuthRecordByEmail('_pb_users_auth_', trocas[t][0])
      } catch (_) {
        rec = null
      }
      if (rec) {
        rec.set('email', trocas[t][1])
        app.save(rec)
      }
    }

    // ---- nome exibido do usuário administrador ----
    try {
      const adm = app.findAuthRecordByEmail('_pb_users_auth_', 'admin@escala.app')
      if (adm) {
        adm.set('name', 'Administrador')
        adm.set('nome_completo', 'Administrador')
        app.save(adm)
      }
    } catch (_) {}
  },
  (app) => {
    // sem volta: o nome anterior não deve ser reintroduzido
  },
)
