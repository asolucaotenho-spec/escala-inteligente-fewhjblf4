import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { loadAll, nf, type RuleSet } from '@/lib/escala'
import { ShieldCheck, Save } from 'lucide-react'
import { toast } from 'sonner'

export default function Config() {
  const [rules, setRules] = useState<RuleSet[]>([])
  const [audit, setAudit] = useState<any[]>([])
  const [busy, setBusy] = useState(false)

  const load = async () => {
    const d = await loadAll()
    setRules(d.rules)
    try {
      const a = await pb.collection('audits').getFullList({ sort: '-created', perPage: 20 })
      setAudit(a)
    } catch {
      setAudit([])
    }
  }

  useEffect(() => {
    load()
  }, [])

  const saveRule = async (r: RuleSet) => {
    setBusy(true)
    try {
      await pb.collection('rule_sets').update(r.id, {
        work_days: Number(r.work_days),
        max_week_min: Number(r.max_week_min),
        max_daily_min: Number(r.max_daily_min),
        rest_min: Number(r.rest_min),
        max_consecutive: Number(r.max_consecutive),
        break_min: Number(r.break_min),
        approved: r.approved,
      })
      await pb.collection('audits').create({
        action: 'update',
        entity: 'rule_sets',
        entity_id: r.id,
        detail: r.nome,
        user_email: pb.authStore.model?.email || '',
      })
      toast.success('Regras salvas.')
      await load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const approve = async (r: RuleSet) => {
    await pb.collection('rule_sets').update(r.id, { approved: true })
    await pb.collection('audits').create({
      action: 'approve',
      entity: 'rule_sets',
      entity_id: r.id,
      detail: r.nome,
      user_email: pb.authStore.model?.email || '',
    })
    toast.success('Conjunto aprovado — a publicação fica liberada.')
    await load()
  }

  const warn = (r: RuleSet) => {
    const w: string[] = []
    if (r.max_week_min > 2640)
      w.push('Jornada acima de 44 h semanais: confira o limite legal e a convenção coletiva.')
    if (r.rest_min < 660) w.push('Descanso entre jornadas abaixo de 11 h (art. 66 da CLT).')
    if (r.break_min < 60 && r.max_daily_min > 360)
      w.push('Intervalo menor que 1 h para jornada acima de 6 h.')
    if (r.work_days === 5 && r.max_week_min > 2400)
      w.push('5x2 acima de 40 h exige compensação formal de horas.')
    if (!r.approved)
      w.push('Regras sem aprovação administrativa: a publicação da escala fica bloqueada.')
    return w
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Regras de jornada</CardTitle>
          <p className="text-xs text-slate-500">
            Cada conjunto vale a partir da sua vigência e precisa de aprovação antes de publicar
            escalas. O sistema não presume regras futuras como se já estivessem em vigor.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 lg:grid-cols-2">
          {rules.map((r) => {
            const ws = warn(r)
            return (
              <div key={r.id} className="rounded-lg border p-3">
                <div className="mb-2 flex items-center justify-between">
                  <b className="text-sm">{r.nome}</b>
                  <Badge variant={r.approved ? 'default' : 'secondary'}>
                    {r.approved ? 'aprovado' : 'pendente'}
                  </Badge>
                </div>
                <Row label="Dias por semana">
                  <Input
                    className="h-7 w-20"
                    type="number"
                    value={r.work_days}
                    onChange={(e) =>
                      setRules((rs) =>
                        rs.map((x) =>
                          x.id === r.id ? { ...x, work_days: Number(e.target.value) } : x,
                        ),
                      )
                    }
                  />
                </Row>
                <Row label="Jornada semanal (min)">
                  <Input
                    className="h-7 w-24"
                    type="number"
                    value={r.max_week_min}
                    onChange={(e) =>
                      setRules((rs) =>
                        rs.map((x) =>
                          x.id === r.id ? { ...x, max_week_min: Number(e.target.value) } : x,
                        ),
                      )
                    }
                  />
                </Row>
                <Row label="Jornada diária (min)">
                  <Input
                    className="h-7 w-24"
                    type="number"
                    value={r.max_daily_min}
                    onChange={(e) =>
                      setRules((rs) =>
                        rs.map((x) =>
                          x.id === r.id ? { ...x, max_daily_min: Number(e.target.value) } : x,
                        ),
                      )
                    }
                  />
                </Row>
                <Row label="Descanso entre jornadas (min)">
                  <Input
                    className="h-7 w-24"
                    type="number"
                    value={r.rest_min}
                    onChange={(e) =>
                      setRules((rs) =>
                        rs.map((x) =>
                          x.id === r.id ? { ...x, rest_min: Number(e.target.value) } : x,
                        ),
                      )
                    }
                  />
                </Row>
                <Row label="Máx. dias consecutivos">
                  <Input
                    className="h-7 w-20"
                    type="number"
                    value={r.max_consecutive}
                    onChange={(e) =>
                      setRules((rs) =>
                        rs.map((x) =>
                          x.id === r.id ? { ...x, max_consecutive: Number(e.target.value) } : x,
                        ),
                      )
                    }
                  />
                </Row>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => saveRule(r)} disabled={busy}>
                    <Save className="mr-1.5 h-3.5 w-3.5" /> Salvar
                  </Button>
                  {!r.approved && (
                    <Button size="sm" variant="outline" onClick={() => approve(r)}>
                      <ShieldCheck className="mr-1.5 h-3.5 w-3.5" /> Aprovar
                    </Button>
                  )}
                </div>
                {ws.length > 0 && (
                  <ul className="mt-2 list-inside list-disc space-y-0.5 text-[10px] text-amber-800">
                    {ws.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                )}
                {r.notes && <p className="mt-2 text-[10px] text-slate-500">{r.notes}</p>}
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Perfis de acesso</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 text-left">Perfil</th>
                <th className="px-3 py-2 text-left">Escopo</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Administrador geral', 'Configuração, regras de jornada, aprovação e auditoria'],
                ['Recursos Humanos', 'Funcionários, regras, aprovações e auditoria'],
                ['Gerente de unidade', 'Escalas, aprovação, publicação e relatórios'],
                ['Supervisor de setor', 'Escalas do setor e decisão de solicitações'],
                ['Funcionário', 'Própria escala, folgas e solicitações'],
              ].map(([a, b]) => (
                <tr key={a} className="border-t">
                  <td className="px-4 py-2 font-medium">{a}</td>
                  <td className="px-3 py-2 text-slate-600">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {audit.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Registro de alterações</CardTitle>
          </CardHeader>
          <CardContent className="max-h-64 overflow-auto p-0">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-1.5 text-left">Quando</th>
                  <th className="px-2 py-1.5 text-left">Usuário</th>
                  <th className="px-2 py-1.5 text-left">Ação</th>
                  <th className="px-2 py-1.5 text-left">Detalhe</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="px-3 py-1 tabular-nums text-slate-500">
                      {String(a.created).slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="px-2 py-1">{a.user_email || '—'}</td>
                    <td className="px-2 py-1">
                      <Badge variant="outline">{a.action}</Badge>
                    </td>
                    <td className="px-2 py-1 text-slate-600">{a.detail || a.entity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-dashed py-1 text-xs">
      <span className="text-slate-600">{label}</span>
      {children}
    </div>
  )
}
