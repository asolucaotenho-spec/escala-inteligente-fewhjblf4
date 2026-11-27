migrate(
  (app) => {
    const auth = '@request.auth.id != ""'
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    if (!users.fields.getByName('role')) {
      users.fields.add(
        new SelectField({
          name: 'role',
          values: ['admin', 'rh', 'gerente', 'supervisor', 'funcionario'],
          maxSelect: 1,
        }),
      )
      users.fields.add(new TextField({ name: 'nome_completo' }))
      users.fields.add(new TextField({ name: 'employee' }))
    }
    app.save(users)

    const units = new Collection({
      name: 'units',
      type: 'base',
      listRule: auth,
      viewRule: auth,
      createRule: auth,
      updateRule: auth,
      deleteRule: auth,
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'empresa', type: 'text' },
        { name: 'open_min', type: 'number', min: 0, max: 1440 },
        { name: 'close_min', type: 'number', min: 0, max: 1440 },
        { name: 'slot_min', type: 'number', min: 15, max: 60 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(units)

    const sectors = new Collection({
      name: 'sectors',
      type: 'base',
      listRule: auth,
      viewRule: auth,
      createRule: auth,
      updateRule: auth,
      deleteRule: auth,
      fields: [
        { name: 'nome', type: 'text', required: true },
        {
          name: 'unit',
          type: 'relation',
          collectionId: units.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'open_min', type: 'number', min: 0, max: 1440 },
        { name: 'close_min', type: 'number', min: 0, max: 1440 },
        { name: 'min_staff', type: 'number', min: 0, max: 100 },
        { name: 'ideal_staff', type: 'number', min: 0, max: 100 },
        { name: 'peak', type: 'text' },
        { name: 'notes', type: 'text' },
        { name: 'borrow_ok', type: 'bool' },
        { name: 'ordem', type: 'number' },
        { name: 'active', type: 'bool' },
        { name: 'demand', type: 'json' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(sectors)

    const employees = new Collection({
      name: 'employees',
      type: 'base',
      listRule: auth,
      viewRule: auth,
      createRule: auth,
      updateRule: auth,
      deleteRule: auth,
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'matricula', type: 'text' },
        {
          name: 'unit',
          type: 'relation',
          collectionId: units.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'sector',
          type: 'relation',
          collectionId: sectors.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'funcao', type: 'text' },
        { name: 'funcoes_secundarias', type: 'text' },
        { name: 'jornada_semanal_h', type: 'number', min: 1, max: 60 },
        { name: 'jornada_diaria_h', type: 'number', min: 1, max: 12 },
        { name: 'entrada', type: 'text' },
        { name: 'saida', type: 'text' },
        { name: 'intervalo_min', type: 'number', min: 0, max: 240 },
        { name: 'folga_fixa', type: 'text' },
        { name: 'sabado_ok', type: 'bool' },
        { name: 'domingo_ok', type: 'bool' },
        { name: 'contrato', type: 'text' },
        {
          name: 'status',
          type: 'select',
          values: ['ativo', 'ferias', 'afastado', 'desligado'],
          maxSelect: 1,
        },
        { name: 'custo_hora', type: 'number', min: 0 },
        { name: 'obs', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_emp_sector ON employees (sector)'],
    })
    app.save(employees)

    const rules = new Collection({
      name: 'rule_sets',
      type: 'base',
      listRule: auth,
      viewRule: auth,
      createRule: auth,
      updateRule: auth,
      deleteRule: auth,
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'vigencia', type: 'text' },
        { name: 'pattern', type: 'select', values: ['6x1', '5x2'], maxSelect: 1 },
        { name: 'work_days', type: 'number', min: 1, max: 7 },
        { name: 'max_daily_min', type: 'number' },
        { name: 'max_week_min', type: 'number' },
        { name: 'break_min', type: 'number' },
        { name: 'rest_min', type: 'number' },
        { name: 'max_consecutive', type: 'number' },
        { name: 'balance_weekend', type: 'bool' },
        { name: 'allow_ot', type: 'bool' },
        { name: 'approved', type: 'bool' },
        { name: 'notes', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(rules)

    const schedules = new Collection({
      name: 'schedules',
      type: 'base',
      listRule: auth,
      viewRule: auth,
      createRule: auth,
      updateRule: auth,
      deleteRule: auth,
      fields: [
        {
          name: 'unit',
          type: 'relation',
          collectionId: units.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'week_start', type: 'text', required: true },
        {
          name: 'rule',
          type: 'relation',
          collectionId: rules.id,
          maxSelect: 1,
          cascadeDelete: false,
        },
        { name: 'kind', type: 'select', values: ['escala', 'simulacao'], maxSelect: 1 },
        {
          name: 'status',
          type: 'select',
          values: ['rascunho', 'aprovada', 'publicada'],
          maxSelect: 1,
        },
        { name: 'scenario', type: 'text' },
        { name: 'coverage_pct', type: 'number' },
        { name: 'uncovered_h', type: 'number' },
        { name: 'hires', type: 'number' },
        { name: 'work_hours', type: 'number' },
        { name: 'ot_hours', type: 'number' },
        { name: 'message', type: 'text' },
        { name: 'assignments', type: 'json' },
        { name: 'deficits', type: 'json' },
        { name: 'coverage', type: 'json' },
        { name: 'created_by', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_sched_week ON schedules (week_start)'],
    })
    app.save(schedules)

    const absences = new Collection({
      name: 'absences',
      type: 'base',
      listRule: auth,
      viewRule: auth,
      createRule: auth,
      updateRule: auth,
      deleteRule: auth,
      fields: [
        {
          name: 'employee',
          type: 'relation',
          collectionId: employees.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'tipo',
          type: 'select',
          values: ['falta', 'atestado', 'afastamento', 'ferias', 'demissao', 'atraso'],
          maxSelect: 1,
        },
        { name: 'data_ini', type: 'text', required: true },
        { name: 'data_fim', type: 'text', required: true },
        { name: 'obs', type: 'text' },
        { name: 'status', type: 'select', values: ['registrado', 'cancelado'], maxSelect: 1 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(absences)

    const requests = new Collection({
      name: 'requests',
      type: 'base',
      listRule: auth,
      viewRule: auth,
      createRule: auth,
      updateRule: auth,
      deleteRule: auth,
      fields: [
        {
          name: 'employee',
          type: 'relation',
          collectionId: employees.id,
          maxSelect: 1,
          cascadeDelete: true,
        },
        {
          name: 'user',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
          cascadeDelete: true,
        },
        { name: 'tipo', type: 'select', values: ['folga', 'troca'], maxSelect: 1 },
        { name: 'dow', type: 'number', min: 0, max: 6 },
        { name: 'obs', type: 'text' },
        {
          name: 'status',
          type: 'select',
          values: ['pendente', 'aprovada', 'recusada'],
          maxSelect: 1,
        },
        { name: 'decided_by', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(requests)

    const audits = new Collection({
      name: 'audits',
      type: 'base',
      listRule: auth,
      viewRule: auth,
      createRule: auth,
      updateRule: '',
      deleteRule: '',
      fields: [
        { name: 'action', type: 'text' },
        { name: 'entity', type: 'text' },
        { name: 'detail', type: 'text' },
        { name: 'user_email', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(audits)
  },
  (app) => {
    for (const name of [
      'audits',
      'requests',
      'absences',
      'schedules',
      'rule_sets',
      'employees',
      'sectors',
      'units',
    ]) {
      try {
        app.delete(app.findCollectionByNameOrId(name))
      } catch (_) {}
    }
  },
)
