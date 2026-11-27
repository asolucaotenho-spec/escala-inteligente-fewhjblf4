import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  loadAll,
  runEngine,
  hm,
  DAYS_SHORT,
  DAYS,
  nf,
  pct,
  type EngineResult,
  type RuleSet,
} from '@/lib/escala'
import { Loader2, Play, Download } from 'lucide-react'
import { toast } from 'sonner'

export default function Gerador() {
  const [rules, setRules] = useState<RuleSet[]>([])
  const [ruleId, setRuleId] = useState('')
  const [res, setRes] = useState<EngineResult | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    loadAll().then((d) => {
      setRules(d.rules)
      const r = d.rules.find((x) => x.work_days === 5) || d.rules[0]
      if (r) setRuleId(r.id)
    })
  }, [])

  const run = async () => {
    const r = rules.find((x) => x.id === ruleId)
    if (!r) return
    setBusy(true)
    setRes(null)
    try {
      const out = await runEngine({
        work_days: r.work_days,
        max_week_min: r.max_week_min,
        max_daily_min: r.max_daily_min,
        max_consecutive: r.max_consecutive,
        break_min: r.break_min,
      })
      setRes(out)
      toast.success(out.message)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const exportCsv = () => {
    if (!res) return
    const head = ['Funcionario', 'Setor', ...DAYS]
    const lines = [head.join(';')]
    res.employees.forEach((e) => {
      const cells = [0, 1, 2, 3, 4, 5, 6].map((d) => {
        const c = e.days[String(d)]
        return c ? `${hm(c.start)}-${hm(c.end)}` : 'Folga'
      })
      lines.push([e.nome, e.sector, ...cells].join(';'))
    })
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `escala-${res.work_days}x${7 - res.work_days}.csv`
    a.click()
  }

  const rule = rules.find((r) => r.id === ruleId)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Gerar escala otimizada</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-xs text-slate-500">Regras de jornada</label>
            <Select value={ruleId} onValueChange={setRuleId}>
              <SelectTrigger className="w-64">
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent>
                {rules.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.nome} · {r.work_days} dias · {Math.round(r.max_week_min / 60)}h
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={run} disabled={busy || !ruleId}>
            {busy ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Play className="mr-1.5 h-4 w-4" />
            )}
            {busy ? 'Resolvendo…' : 'Gerar escala'}
          </Button>
          {res && (
            <Button variant="outline" onClick={exportCsv}>
              <Download className="mr-1.5 h-4 w-4" /> Exportar CSV
            </Button>
          )}
          {rule && (
            <div className="ml-auto text-[11px] leading-relaxed text-slate-500">
              {rule.work_days} dias/semana · {Math.round(rule.max_week_min / 60)}h · descanso{' '}
              {rule.rest_min / 60}h · máx. {rule.max_consecutive} dias seguidos
            </div>
          )}
        </CardContent>
      </Card>

      {res && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Box
              label="Cobertura"
              value={pct(res.coverage_pct)}
              tone={res.coverage_pct >= 99.5 ? 'green' : res.coverage_pct >= 85 ? 'amber' : 'red'}
            />
            <Box
              label="Horas descobertas"
              value={`${nf(res.uncovered_h, 1)} h`}
              tone={res.uncovered_h === 0 ? 'green' : 'red'}
            />
            <Box label="Horas escaladas" value={`${nf(res.total_work_h, 0)} h`} tone="blue" />
            <Box
              label="Veredito"
              value={res.verdict}
              tone={res.verdict === 'viável' ? 'green' : 'amber'}
            />
          </div>

          {res.shortfall.length > 0 && (
            <Card className="border-amber-300 bg-amber-50">
              <CardContent className="p-3 text-xs text-amber-900">
                <b>{res.shortfall.length} funcionário(s)</b> ficaram abaixo dos {res.work_days} dias
                contratados por causa das regras de folga/descanso. O sistema informa em vez de
                esconder.
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Escala semanal — {res.headcount} funcionários, {res.engine}, {res.elapsed_ms} ms
              </CardTitle>
            </CardHeader>
            <CardContent className="max-h-[60vh] overflow-auto p-0">
              <table className="w-full text-[11px]">
                <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Funcionário</th>
                    <th className="px-2 py-2 text-left">Setor</th>
                    {DAYS_SHORT.map((d) => (
                      <th key={d} className="px-1 py-2 text-center">
                        {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {res.employees.map((e) => (
                    <tr key={e.id} className="border-t">
                      <td className="px-3 py-1 font-medium">{e.nome}</td>
                      <td className="px-2 py-1 text-slate-500">{e.sector}</td>
                      {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                        const c = e.days[String(d)]
                        return (
                          <td key={d} className="px-1 py-1 text-center">
                            {c ? (
                              <span className="inline-block rounded bg-emerald-50 px-1 py-0.5 tabular-nums text-emerald-800">
                                {hm(c.start)}
                                <br />
                                {hm(c.end)}
                              </span>
                            ) : (
                              <span className="inline-block rounded bg-slate-100 px-1 py-0.5 text-slate-500">
                                Folga
                              </span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {res.deficits.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Diagnóstico — onde falta gente</CardTitle>
              </CardHeader>
              <CardContent className="max-h-80 overflow-auto p-0">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">Setor</th>
                      <th className="px-2 py-2">Dia</th>
                      <th className="px-2 py-2">Horário</th>
                      <th className="px-2 py-2 text-right">Nec.</th>
                      <th className="px-2 py-2 text-right">Esc.</th>
                      <th className="px-2 py-2 text-right">Falta</th>
                      <th className="px-3 py-2 text-left">Restrição</th>
                    </tr>
                  </thead>
                  <tbody>
                    {res.deficits.slice(0, 60).map((b, i) => (
                      <tr key={i} className="border-t">
                        <td className="px-3 py-1 font-medium">{b.sector}</td>
                        <td className="px-2 py-1 text-center">{DAYS_SHORT[b.dow]}</td>
                        <td className="px-2 py-1 text-center tabular-nums">
                          {hm(b.start_min)}–{hm(b.end_min)}
                        </td>
                        <td className="px-2 py-1 text-right tabular-nums">{b.need}</td>
                        <td className="px-2 py-1 text-right tabular-nums">{b.have}</td>
                        <td className="px-2 py-1 text-right font-semibold text-red-600 tabular-nums">
                          {b.missing}
                        </td>
                        <td className="px-3 py-1 text-[10px] text-slate-500">{b.cause}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}

export function Box({ label, value, tone }: { label: string; value: string; tone: string }) {
  const map: Record<string, string> = {
    green: 'border-l-4 border-l-emerald-500',
    amber: 'border-l-4 border-l-amber-500',
    red: 'border-l-4 border-l-red-500',
    blue: 'border-l-4 border-l-blue-500',
  }
  return (
    <Card className={map[tone]}>
      <CardContent className="p-3">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </div>
        <div className="mt-0.5 text-xl font-bold tabular-nums">{value}</div>
      </CardContent>
    </Card>
  )
}
