/// Escala Inteligente — quadro real da Loja JVargas: 69 posicoes, 7 setores.
/// O perfil (prof) e a cobertura que a escala 6x1 atual entrega em cada fatia de
/// 30 min, com 6 de 7 dias de presenca. Esse e o piso operacional que a loja ja
/// cumpre hoje — e o alvo que a 5x2 precisa manter para a comparacao ser honesta.
migrate(
  (app) => {
    const SEED = {
      sec: [
        'Administrativo',
        'Açougue',
        'Depósito',
        'Frente de Caixa',
        'Limpeza',
        'Padaria',
        'Reposição',
      ],
      prof: {
        Administrativo: [
          0, 1, 3, 3, 3, 3, 3, 3, 3, 3, 0, 0, 3, 3, 4, 4, 4, 4, 3, 3, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1,
          1,
        ],
        Açougue: [
          1, 1, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 6, 7, 6, 6, 5, 4, 4, 3, 3, 3, 5, 4, 4, 4, 4, 3,
          3,
        ],
        Depósito: [
          1, 1, 3, 3, 3, 3, 3, 3, 3, 3, 0, 0, 0, 0, 3, 3, 3, 3, 3, 3, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0,
          0,
        ],
        'Frente de Caixa': [
          0, 1, 11, 11, 11, 12, 12, 12, 12, 12, 10, 9, 9, 9, 9, 10, 10, 10, 12, 12, 21, 12, 12, 12,
          12, 12, 10, 9, 9, 9, 9,
        ],
        Limpeza: [
          1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 2, 2, 2, 2, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
          1,
        ],
        Padaria: [
          2, 2, 5, 5, 5, 5, 5, 5, 3, 3, 3, 3, 6, 6, 6, 6, 5, 5, 5, 3, 8, 4, 4, 4, 4, 4, 4, 4, 4, 4,
          4,
        ],
        Reposição: [
          1, 2, 6, 6, 6, 6, 6, 6, 6, 6, 2, 1, 4, 4, 9, 10, 9, 9, 7, 6, 5, 2, 3, 3, 4, 4, 4, 4, 4, 3,
          3,
        ],
      },
      emp: [
        ['Atendente de Padaria', 5, '08:00', '17:20', 120, ''],
        ['Atendente de Padaria', 5, '08:00', '17:20', 120, ''],
        ['Atendente de Padaria', 5, '08:00', '17:20', 120, ''],
        ['Atendente de Padaria', 5, '08:00', '17:20', 120, ''],
        ['Atendente de Padaria', 5, '13:00', '22:20', 120, ''],
        ['Atendente de Padaria', 5, '13:00', '22:20', 120, ''],
        ['Atendente de Padaria', 5, '13:00', '22:20', 120, ''],
        ['Atendente de Padaria', 5, '13:00', '22:20', 120, ''],
        ['Confeiteiro', 5, '07:00', '16:20', 120, ''],
        ['Aux. Confeiteiro', 5, '07:00', '16:20', 120, ''],
        ['Confeiteiro', 5, '13:00', '22:20', 120, ''],
        ['Aux. De Açogue', 1, '08:00', '17:20', 120, ''],
        ['Aux. De Açogue', 1, '10:00', '19:20', 120, ''],
        ['Aux. De Açogue', 1, '13:00', '22:20', 120, ''],
        ['Aux. De Açogue', 1, '13:00', '22:20', 120, ''],
        ['Aux. De Açogue', 1, '13:00', '22:20', 120, ''],
        ['Açougueiro', 1, '07:00', '16:20', 120, ''],
        ['Açougueiro', 1, '12:00', '21:20', 120, ''],
        ['Açougueiro', 1, '12:00', '21:20', 120, ''],
        ['Lider de açougue', 1, '08:00', '17:20', 120, ''],
        ['Repositor', 6, '08:00', '17:20', 120, ''],
        ['Repositor', 6, '08:00', '17:20', 120, ''],
        ['Repositor', 6, '08:00', '17:20', 120, ''],
        ['Repositor', 6, '12:00', '21:20', 120, ''],
        ['Repositor', 6, '13:00', '22:20', 120, ''],
        ['Repositor', 6, '13:00', '22:20', 120, ''],
        ['LIder de loja', 6, '08:00', '17:20', 120, ''],
        ['Repositor F.L.V', 6, '07:00', '16:20', 120, ''],
        ['Repositor F.L.V', 6, '08:00', '17:20', 120, ''],
        ['Repositor F.L.V', 6, '13:00', '22:20', 120, ''],
        ['Repositor Frios', 6, '07:30', '16:50', 120, ''],
        ['Repositor Frios', 6, '13:00', '21:50', 90, ''],
        ['Chefe de depósito', 2, '07:00', '17:00', 120, ''],
        ['Conferente', 2, '08:00', '18:00', 120, ''],
        ['Armazenista', 2, '08:00', '18:00', 120, ''],
        ['Caixa', 3, '08:00', '17:20', 120, ''],
        ['Caixa', 3, '08:00', '17:20', 120, ''],
        ['Caixa', 3, '08:00', '17:20', 120, ''],
        ['Caixa', 3, '08:00', '17:20', 120, ''],
        ['Caixa', 3, '08:00', '17:20', 120, ''],
        ['Caixa', 3, '08:00', '17:20', 120, ''],
        ['Caixa', 3, '08:00', '17:20', 120, ''],
        ['Caixa', 3, '08:00', '17:20', 120, ''],
        ['Caixa', 3, '08:00', '17:20', 120, ''],
        ['Caixa', 3, '13:00', '22:20', 120, ''],
        ['Caixa', 3, '13:00', '22:20', 120, ''],
        ['Caixa', 3, '13:00', '22:20', 120, ''],
        ['Caixa', 3, '13:00', '22:20', 120, ''],
        ['Caixa', 3, '13:00', '22:20', 120, ''],
        ['Caixa', 3, '13:00', '22:20', 120, ''],
        ['Caixa', 3, '13:00', '22:20', 120, ''],
        ['Caixa', 3, '13:00', '22:20', 120, ''],
        ['Caixa', 3, '13:00', '22:20', 120, ''],
        ['Fiscal', 3, '07:30', '16:50', 120, ''],
        ['Fiscal', 3, '08:00', '17:20', 120, ''],
        ['Fiscal', 3, '13:00', '22:20', 120, ''],
        ['Lider fiscal', 3, '13:00', '22:20', 120, ''],
        ['Empacotador', 3, '08:00', '12:00', 0, ''],
        ['Empacotador', 3, '08:00', '12:00', 0, ''],
        ['Empacotador', 3, '16:00', '20:00', 0, ''],
        ['Empacotador', 3, '16:00', '20:00', 0, ''],
        ['Motorista', 3, '09:30', '20:30', 120, ''],
        ['Agente de prevenção (Segurança)', 0, '13:00', '22:20', 120, ''],
        ['Digitador de notas (TI)', 0, '07:30', '17:30', 120, ''],
        ['Auxiliar de Limpeza', 4, '07:00', '16:20', 120, 'Quarta'],
        ['Auxiliar de Limpeza', 4, '13:00', '22:20', 120, 'Segunda'],
        ['Gerente', 0, '08:00', '17:00', 60, ''],
        ['Analista Adm/ RH', 0, '08:00', '17:00', 60, ''],
        ['Comprador', 0, '08:00', '17:00', 60, ''],
      ],
    }

    const users = app.findCollectionByNameOrId('_pb_users_auth_')

    const mkUser = (email, nome, role) => {
      try {
        app.findAuthRecordByEmail('_pb_users_auth_', email)
      } catch (_) {
        const u = new Record(users)
        u.set('email', email)
        u.set('password', 'escala123')
        u.set('passwordConfirm', 'escala123')
        u.set('name', nome)
        u.set('nome_completo', nome)
        u.set('role', role)
        u.set('verified', true)
        app.save(u)
      }
    }
    mkUser('admin@beluga.com', 'Administrador', 'admin')
    mkUser('gestor@beluga.com', 'Gestor da Loja', 'gerente')

    try {
      app.findFirstRecordByData('units', 'nome', 'Loja JVargas')
      return
    } catch (_) {}

    const unit = new Record(app.findCollectionByNameOrId('units'))
    unit.set('nome', 'Loja JVargas')
    unit.set('empresa', 'Beluga Piscinas')
    unit.set('open_min', 420)
    unit.set('close_min', 1350)
    unit.set('slot_min', 30)
    app.save(unit)

    const secCol = app.findCollectionByNameOrId('sectors')
    const ids = {}
    SEED.sec.forEach((nome, i) => {
      const prof = SEED.prof[nome]
      const week = {}
      for (let k = 0; k < 7; k++) week[String(k)] = prof
      const r = new Record(secCol)
      r.set('nome', nome)
      r.set('unit', unit.id)
      r.set('open_min', 420)
      r.set('close_min', 1350)
      r.set('min_staff', 0)
      r.set('ideal_staff', Math.max.apply(null, prof))
      r.set('peak', String(Math.max.apply(null, prof)))
      r.set('borrow_ok', true)
      r.set('ordem', i)
      r.set('active', true)
      r.set('demand', week)
      app.save(r)
      ids[nome] = r.id
    })

    const ruleCol = app.findCollectionByNameOrId('rule_sets')
    const mkRule = (o) => {
      const r = new Record(ruleCol)
      Object.keys(o).forEach((k) => r.set(k, o[k]))
      app.save(r)
    }
    mkRule({
      nome: 'Escala atual 6x1 (44h)',
      vigencia: '2026-11-01',
      pattern: '6x1',
      work_days: 6,
      max_daily_min: 528,
      max_week_min: 2640,
      break_min: 60,
      rest_min: 660,
      max_consecutive: 6,
      balance_weekend: false,
      allow_ot: false,
      approved: true,
      notes: 'Configuracao vigente, importada do quadro real da loja.',
    })
    mkRule({
      nome: 'Transicao 5x2 (40h)',
      vigencia: '2026-11-01',
      pattern: '5x2',
      work_days: 5,
      max_daily_min: 480,
      max_week_min: 2400,
      break_min: 60,
      rest_min: 660,
      max_consecutive: 5,
      balance_weekend: true,
      allow_ot: false,
      approved: true,
      notes: 'Pretendido: 5 dias de trabalho e 2 folgas, 8h/dia, descanso de 11h.',
    })

    const empCol = app.findCollectionByNameOrId('employees')
    const seq = {}
    SEED.emp.forEach((e) => {
      const funcao = e[0]
      seq[funcao] = (seq[funcao] || 0) + 1
      const r = new Record(empCol)
      r.set('nome', funcao + ' ' + String(seq[funcao]).padStart(2, '0'))
      r.set('matricula', String(seq[funcao]).padStart(2, '0') + String(e[1] + 1).padStart(2, '0'))
      r.set('unit', unit.id)
      r.set('sector', ids[SEED.sec[e[1]]])
      r.set('funcao', funcao)
      const t = (s) => parseInt(s.slice(0, 2), 10) * 60 + parseInt(s.slice(3, 5), 10)
      r.set('entrada', e[2])
      r.set('saida', e[3])
      r.set('intervalo_min', e[4])
      const liq = (t(e[3]) - t(e[2]) - e[4]) / 60
      r.set('jornada_diaria_h', Math.round(liq * 100) / 100)
      r.set('jornada_semanal_h', Math.round(liq * 6 * 100) / 100)
      r.set('folga_fixa', e[5])
      r.set('sabado_ok', true)
      r.set('domingo_ok', true)
      r.set('contrato', 'CLT')
      r.set('status', 'ativo')
      app.save(r)
    })
  },
  (app) => {
    for (const name of ['employees', 'sectors', 'rule_sets']) {
      app.findRecordsByFilter(name, '', '', 500, 0).forEach((r) => app.delete(r))
    }
    try {
      app.delete(app.findFirstRecordByData('units', 'nome', 'Loja JVargas'))
    } catch (_) {}
  },
)
