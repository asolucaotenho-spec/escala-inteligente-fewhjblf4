import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { loadAll, runEngine, hm, DAYS_SHORT, DAYS, nf, pct, type EngineResult } from '@/lib/escala'
import { Loader2, ArrowLeftRight } from 'lucide-react'
import { toast } from 'sonner'

type Item = EngineResult & { label: string }

export default function Simulador() {
  const [items, setItems] = useState<Item[]>([])
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState('')
  const [open, setOpen] = useState<number | null>(null)

  const run = async () => {
    setBusy(true)
    setItems([])
    const out: Item[] = []
    try {
      const runs: Array<{ label: string; o: any }> = [
        {
          label: '6x1 atual (referência)',
          o: { work_days: 6, max_week_min: 2640, max_daily_min: 528, max_consecutive: 6 },
        },
        {
          label: '5x2 — 44h semanais',
          o: { work_days: 5, max_week_min: 2640, max_daily_min: 528, max_consecutive: 5 },
        },
        {
          label: '5x2 — 40h semanais',
          o: { work_days: 5, max_week_min: 2400, max_daily_min: 480, max_consecutive: 5 },
        },
        {
          label: '5x2 — 36h semanais',
          o: { work_days: 5, max_week_min: 2160, max_daily_min: 432, max_consecutive: 5 },
        },
      ]
      for (const r of runs) {
        setStep(r.label)
        const res = await runEngine(r.o)
        out.push({ ...res, label: r.label })
        setItems([...out])
      }
      toast.success('Simulação concluída.')
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
      setStep('')
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Simulador de transição 6x1 → 5x2</CardTitle>
          <p className="text-xs text-slate-500">
            Roda o motor sobre o quadro e a demanda reais desta loja em quatro jornadas. A
            referência 6x1 mostra o que a operação já entrega hoje.
          </p>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button onClick={run} disabled={busy}>
            {busy ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <ArrowLeftRight className="mr-1.5 h-4 w-4" />
            )}
            {busy ? `Rodando: ${step}` : 'Rodar simulação completa'}
          </Button>
          <span className="text-[11px] text-slate-500">
            4 cenários · cada um resolve o modelo inteiro
          </span>
        </CardContent>
      </Card>

      {items.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          {items.map((it, i) => (
            <Card key={i} className={it.label.startsWith('6x1') ? 'border-slate-400' : ''}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm">{it.label}</CardTitle>
                  <Badge
                    variant={
                      it.verdict === 'viável'
                        ? 'default'
                        : it.verdict === 'parcialmente viável'
                          ? 'secondary'
                          : 'destructive'
                    }
                  >
                    {it.verdict}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="h-2 overflow-hidden rounded bg-slate-100">
                  <div
                    className={`h-full ${it.coverage_pct >= 99.5 ? 'bg-emerald-500' : it.coverage_pct >= 85 ? 'bg-amber-500' : 'bg-red-500'}`}
                    style={{ width: `${Math.max(2, Math.min(100, it.coverage_pct))}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <Stat k="Cobertura" v={pct(it.coverage_pct)} />
                  <Stat k="Descobertas" v={`${nf(it.uncovered_h, 1)} h`} />
                  <Stat k="Escaladas" v={`${nf(it.total_work_h, 0)} h`} />
                  <Stat k="Necessárias" v={`${nf(it.total_demand_h, 0)} h`} />
                  <Stat k="Déficits" v={String(it.deficits.length)} />
                  <Stat k="Tempo" v={`${it.elapsed_ms} ms`} />
                </div>
                {it.deficits.length > 0 && (
                  <div className="rounded bg-red-50 p-2 text-[11px] text-red-800">
                    Maiores gargalos:{' '}
                    {it.deficits
                      .slice()
                      .sort((a, b) => b.missing_hours - a.missing_hours)
                      .slice(0, 3)
                      .map((d) => `${d.sector} (${DAYS_SHORT[d.dow]} ${hm(d.start_min)})`)
                      .join(', ')}
                  </div>
                )}
                <Button size="sm" variant="outline" onClick={() => setOpen(open === i ? null : i)}>
                  {open === i ? 'Ocultar escala' : 'Ver escala proposta'}
                </Button>
                {open === i && (
                  <div className="max-h-64 overflow-auto rounded border">
                    <table className="w-full text-[10px]">
                      <thead className="sticky top-0 bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-2 py-1 text-left">Funcionário</th>
                          {DAYS_SHORT.map((d) => (
                            <th key={d} className="px-1 py-1">
                              {d}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {it.employees.map((e) => (
                          <tr key={e.id} className="border-t">
                            <td className="px-2 py-0.5">{e.nome}</td>
                            {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                              const c = e.days[String(d)]
                              return (
                                <td key={d} className="px-1 py-0.5 text-center tabular-nums">
                                  {c ? `${hm(c.start)}–${hm(c.end)}` : '—'}
                                </td>
                              )
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded bg-slate-50 px-2 py-1">
      <div className="text-[10px] text-slate-500">{k}</div>
      <div className="font-semibold tabular-nums">{v}</div>
    </div>
  )
}
