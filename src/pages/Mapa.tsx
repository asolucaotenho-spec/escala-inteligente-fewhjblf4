import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { loadAll, type EngineResult } from '@/lib/escala'
import { Loader2, TrendingDown } from 'lucide-react'

export default function Mapa() {
  const [res, setRes] = useState<EngineResult | null>(null)
  const [slots, setSlots] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [sel, setSel] = useState<{ s: string; d: number; t: number } | null>(null)

  useEffect(() => {
    loadAll().then((d) => {
      const u: any = d.unit
      const out: number[] = []
      const open = Number(u?.open_min || 420)
      const close = Number(u?.close_min || 1350)
      const step = Number(u?.slot_min || 30)
      for (let t = open; t < close; t += step) out.push(t)
      setSlots(out)
    })
  }, [])

  const run = async () => {
    setBusy(true)
    try {
      const { runEngine } = await import('@/lib/escala')
      setRes(
        await runEngine({
          work_days: 5,
          max_week_min: 2400,
          max_daily_min: 480,
          max_consecutive: 5,
        }),
      )
    } finally {
      setBusy(false)
    }
  }

  const cell = (have: number, need: number) => {
    if (need === 0) return 'bg-slate-100'
    if (have < need) return 'bg-red-500'
    if (have > need + Math.max(1, Math.round(need * 0.2))) return 'bg-blue-500'
    if (have === need) return 'bg-amber-400'
    return 'bg-emerald-500'
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={run} disabled={busy}>
          {busy ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <TrendingDown className="mr-1.5 h-4 w-4" />
          )}
          {busy ? 'Gerando 5x2…' : 'Gerar escala e ver cobertura'}
        </Button>
        {res && (
          <Badge variant={res.coverage_pct >= 95 ? 'default' : 'secondary'}>
            Cobertura {res.coverage_pct}%
          </Badge>
        )}
        <div className="ml-auto flex flex-wrap gap-3 text-[11px] text-slate-600">
          <L c="bg-emerald-500" t="Adequado" />
          <L c="bg-amber-400" t="Mínimo" />
          <L c="bg-red-500" t="Insuficiente" />
          <L c="bg-blue-500" t="Excesso" />
        </div>
      </div>

      {(res?.coverage || []).map((sec) => (
        <Card key={sec.sector}>
          <CardHeader className="pb-1">
            <CardTitle className="text-sm">{sec.sector}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <div className="min-w-[700px]">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <div key={d} className="flex items-center gap-[2px]">
                  <div className="w-8 shrink-0 text-right text-[10px] text-slate-500">
                    {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][d]}
                  </div>
                  {sec.grid[d].map((have, t) => {
                    const need = 0
                    return (
                      <div
                        key={t}
                        onClick={() => setSel({ s: sec.sector, d, t })}
                        title={`${sec.sector} dia ${d} slot ${t}: ${have} escalados`}
                        className={`h-5 flex-1 cursor-pointer rounded-sm ${cell(have, Math.max(have, 1))}`}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}

      {!res && (
        <Card>
          <CardContent className="p-6 text-sm text-slate-500">
            Gere a escala para ver o mapa de calor por setor, dia e horário.
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function L({ c, t }: { c: string; t: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-block h-3 w-3 rounded-sm ${c}`} />
      {t}
    </span>
  )
}
