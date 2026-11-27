import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { loadAll, runEngine, hm, DAYS, nf, pct, type Sector, type EngineResult } from '@/lib/escala'
import { Loader2 } from 'lucide-react'

export default function Mapa() {
  const [sectors, setSectors] = useState<Sector[]>([])
  const [slots, setSlots] = useState<number[]>([])
  const [res, setRes] = useState<EngineResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [cell, setCell] = useState<{ sec: string; d: number; t: number } | null>(null)

  useEffect(() => {
    loadAll().then((d) => {
      setSectors(d.sectors)
      const u: any = d.unit
      const s: number[] = []
      const open = Number(u?.open_min || 420)
      const close = Number(u?.close_min || 1350)
      const step = Number(u?.slot_min || 30)
      for (let t = open; t < close; t += step) s.push(t)
      setSlots(s)
    })
  }, [])

  const run = async () => {
    setBusy(true)
    try {
      const out = await runEngine({
        work_days: 5,
        max_week_min: 2400,
        max_daily_min: 480,
        max_consecutive: 5,
      })
      setRes(out)
    } finally {
      setBusy(false)
    }
  }

  const gridOf = (name: string) => (res?.coverage || []).find((c) => c.sector === name)?.grid || []
  const needOf = (s: Sector) => {
    const w: any = s.demand || {}
    const p = w['0'] !== undefined ? w['0'] : w[0] || []
    return p as number[]
  }

  const status = (have: number, need: number) => {
    if (need === 0) return { cls: 'bg-slate-100', label: 'sem demanda' }
    if (have < need) return { cls: 'bg-red-500', label: 'insuficiente' }
    if (have > need + Math.max(1, Math.round(need * 0.2)))
      return { cls: 'bg-blue-500', label: 'excesso' }
    if (have === need) return { cls: 'bg-amber-400', label: 'mínimo' }
    return { cls: 'bg-emerald-500', label: 'adequado' }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={run} disabled={busy}>
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
          {busy ? 'Gerando escala 5x2…' : 'Gerar escala e ver cobertura'}
        </Button>
        {res && <Badge variant="outline">Cobertura {pct(res.coverage_pct)}</Badge>}
        <div className="ml-auto flex flex-wrap gap-3 text-[11px] text-slate-600">
          <Legend cls="bg-emerald-500" t="Adequado" />
          <Legend cls="bg-amber-400" t="Mínimo" />
          <Legend cls="bg-red-500" t="Insuficiente" />
          <Legend cls="bg-blue-500" t="Excesso" />
        </div>
      </div>

      {sectors.map((s) => {
        const need = needOf(s)
        const g = gridOf(s.nome)
        return (
          <Card key={s.id}>
            <CardHeader className="pb-1">
              <CardTitle className="text-sm">{s.nome}</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <div className="min-w-[720px]">
                <div className="mb-0.5 flex gap-[2px] pl-9">
                  {slots.map((t, k) => (
                    <div key={t} className="flex-1 text-center text-[9px] text-slate-400">
                      {k % 2 === 0 ? hm(t).slice(0, 2) : ''}
                    </div>
                  ))}
                </div>
                {DAYS.map((dn, d) => (
                  <div key={dn} className="flex items-center gap-[2px]">
                    <div className="w-9 shrink-0 text-right text-[10px] text-slate-500">
                      {dn.slice(0, 3)}
                    </div>
                    {slots.map((t, k) => {
                      const n = Number(need[k] || 0)
                      const have = g[d]?.[k] ?? 0
                      const st = status(have, n)
                      const active = cell && cell.sec === s.id && cell.d === d && cell.t === k
                      return (
                        <button
                          key={t}
                          onClick={() => setCell({ sec: s.id, d, t: k })}
                          title={`${dn} ${hm(t)} · precisa ${n} · escalado ${have}`}
                          className={`h-5 flex-1 rounded-sm ${st.cls} ${active ? 'ring-2 ring-slate-900' : ''}`}
                        />
                      )
                    })}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )
      })}

      {cell &&
        (() => {
          const s = sectors.find((x) => x.id === cell.sec)
          if (!s) return null
          const need = Number(needOf(s)[cell.t] || 0)
          const have = gridOf(s.nome)[cell.d]?.[cell.t] ?? 0
          const st = status(have, need)
          const names = (res?.employees || [])
            .filter((e) => {
              if (e.sector !== s.nome) return false
              const c = e.days[String(cell.d)]
              if (!c) return false
              const t = slots[cell.t]
              return t < c.end && t + 0.5 > c.start
            })
            .map((e) => e.nome)
          return (
            <Card className="border-slate-400">
              <CardContent className="p-3 text-sm">
                <div className="mb-1 font-semibold">
                  {s.nome} · {DAYS[cell.d]} · {hm(slots[cell.t])}
                </div>
                <div className="mb-2 flex gap-4 text-xs">
                  <span>
                    Necessário: <b>{need}</b>
                  </span>
                  <span>
                    Escalado: <b>{have}</b>
                  </span>
                  <span>
                    Situação: <b>{st.label}</b>
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  {names.length
                    ? `Trabalhando: ${names.join(', ')}`
                    : 'Ninguém escalado neste horário.'}
                </div>
              </CardContent>
            </Card>
          )
        })()}
    </div>
  )
}

function Legend({ cls, t }: { cls: string; t: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-block h-3 w-3 rounded-sm ${cls}`} /> {t}
    </span>
  )
}
