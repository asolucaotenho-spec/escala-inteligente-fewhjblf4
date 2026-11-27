import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { loadAll, runEngine, hm, DAYS_SHORT, nf, pct, type EngineResult } from '@/lib/escala'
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
    const runs = [
      {
        label: '6x1 atual — 44h (referência)',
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
    try {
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

  const ref = items[0]
  const best = items.slice(1).sort((a, b) => b.coverage_pct - a.coverage_pct)[0]

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Simulador de transição 6x1 → 5x2</CardTitle>
          <p className="text-xs leading-relaxed text-slate-500">
            Roda o motor sobre o quadro e a demanda reais desta loja em quatro jornadas.
            <b> Cenário simulado:</b> cada funcionário mantém o seu turno e o que se redistribui são
            as folgas — é a mudança mínima possível, que o escopo pede como prioridade. A demanda é
            fixa (medida da operação atual) e não muda entre as jornadas; o que muda é quantas
            pessoas são necessárias para cobri-la.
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
            4 cenários · cada um resolve a escala inteira
          </span>
        </CardContent>
      </Card>

      {items.length > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          {items.map((it, i) => {
            const delta = ref && i > 0 ? it.hiring_total - ref.hiring_total : null
            return (
              <Card key={i} className={i === 0 ? 'border-slate-400 bg-slate-50' : ''}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-sm">{it.label}</CardTitle>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {it.work_days} dias · {it.limit_daily_h}h/dia · {it.hours}h semanais
                        {it.adjusted_turns > 0 && ` · ${it.adjusted_turns} turnos encurtados`}
                      </div>
                    </div>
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
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded bg-slate-200">
                      <div
                        className={`h-full ${it.coverage_pct >= 99.5 ? 'bg-emerald-500' : it.coverage_pct >= 85 ? 'bg-amber-500' : 'bg-red-500'}`}
                        style={{ width: `${Math.max(2, Math.min(100, it.coverage_pct))}%` }}
                      />
                    </div>
                    <span className="w-14 text-right text-xs font-semibold tabular-nums">
                      {pct(it.coverage_pct)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <Stat k="Descobertas" v={`${nf(it.uncovered_h, 1)} h`} />
                    <Stat k="Escaladas" v={`${nf(it.total_work_h, 0)} h`} />
                    <Stat k="Capacidade" v={`${nf(it.capacity_h, 0)} h`} />
                    <Stat k="Demanda" v={`${nf(it.total_demand_h, 0)} h`} />
                    <Stat k="Contratações" v={`+${it.hiring_total}`} />
                    <Stat k="Déficits" v={String(it.deficits.length)} />
                  </div>
                  {delta !== null && (
                    <div className="text-[11px] text-slate-600">
                      {delta === 0
                        ? 'Mesmo número de contratações da 6x1 atual.'
                        : `${delta > 0 ? '+' : ''}${delta} contratação(ões) em relação à 6x1 atual.`}
                    </div>
                  )}
                  {it.hiring.length > 0 && (
                    <div className="rounded bg-slate-100 p-2 text-[11px] text-slate-700">
                      <b>Por setor:</b>{' '}
                      {it.hiring.map((h) => `${h.sector} +${h.needed}`).join(' · ')}
                    </div>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setOpen(open === i ? null : i)}
                  >
                    {open === i ? 'Ocultar escala' : 'Ver escala proposta'}
                  </Button>
                  {open === i && (
                    <div className="max-h-64 overflow-auto rounded border bg-white">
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
            )
          })}
        </div>
      )}

      {best && (
        <Card className="border-blue-300 bg-blue-50">
          <CardContent className="p-4 text-sm leading-relaxed text-blue-950">
            <b>Leitura do resultado:</b> a 6x1 atual cobre {pct(ref.coverage_pct)} da demanda com{' '}
            {ref.headcount} funcionários. Na melhor jornada 5x2 simulada ({best.label}), a cobertura
            fica em {pct(best.coverage_pct)} e são necessárias <b>+{best.hiring_total}</b>{' '}
            contratações para fechar a lacuna. Como a jornada menor reduz a capacidade de cada
            pessoa, quanto menor o limite semanal, maior o número de contratações.
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded bg-white/70 px-2 py-1">
      <div className="text-[10px] text-slate-500">{k}</div>
      <div className="font-semibold tabular-nums">{v}</div>
    </div>
  )
}
