import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { loadAll, runEngine, hm, nf, pct, type Sector, type EngineResult } from '@/lib/escala'
import { Loader2, TrendingDown } from 'lucide-react'

type Row = { sector: string; need: number[]; have: number[]; day: number }

export default function Mapa() {
  const [sectors, setSectors] = useState<Sector[]>([])
  const [slots, setSlots] = useState<number[]>([])
  const [res, setRes] = useState<EngineResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [day, setDay] = useState(0)
  const [sel, setSel] = useState<{ sector: string; t: number } | null>(null)

  useEffect(() => {
    loadAll().then((d) => {
      setSectors(d.sectors)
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

  const needOf = (s: Sector): number[] => {
    const w: any = s.demand || {}
    const p = w[String(day)] !== undefined ? w[String(day)] : w[day] || w['0'] || []
    const out: number[] = []
    for (let i = 0; i < slots.length; i++) out.push(Number((p as any)?.[i] || 0))
    return out
  }
  const haveOf = (name: string): number[] =>
    res?.coverage.find((c) => c.sector === name)?.grid?.[day] || []

  // situação: compara o escalado com a necessidade DESSE dia
  const status = (have: number, need: number) => {
    if (need === 0) return { cls: 'bg-slate-100', label: 'sem demanda' }
    if (have < need) return { cls: 'bg-red-500', label: 'insuficiente' }
    if (have > need + Math.max(1, Math.round(need * 0.25)))
      return { cls: 'bg-blue-500', label: 'excesso' }
    if (have === need) return { cls: 'bg-amber-400', label: 'no mínimo' }
    return { cls: 'bg-emerald-500', label: 'adequado' }
  }

  const totals = sectors.reduce(
    (a, s) => {
      const need = needOf(s).reduce((x, y) => x + y, 0)
      const have = haveOf(s.nome).reduce((x, y) => x + y, 0)
      return { need: a.need + need, have: a.have + have }
    },
    { need: 0, have: 0 },
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={run} disabled={busy}>
          {busy ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <TrendingDown className="mr-1.5 h-4 w-4" />
          )}
          {busy ? 'Gerando 5x2…' : res ? 'Regerar 5x2' : 'Gerar escala 5x2 e ver cobertura'}
        </Button>
        <div className="flex gap-1">
          {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d, i) => (
            <button
              key={d}
              onClick={() => setDay(i)}
              className={`rounded px-2 py-1 text-xs ${day === i ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
            >
              {d}
            </button>
          ))}
        </div>
        {res && (
          <Badge variant={res.coverage_pct >= 95 ? 'default' : 'secondary'}>
            Cobertura {pct(res.coverage_pct)}
          </Badge>
        )}
        <div className="ml-auto flex flex-wrap gap-3 text-[11px] text-slate-600">
          <L c="bg-emerald-500" t="Adequado" />
          <L c="bg-amber-400" t="No mínimo" />
          <L c="bg-red-500" t="Insuficiente" />
          <L c="bg-blue-500" t="Excesso" />
        </div>
      </div>

      {!res && (
        <Card>
          <CardContent className="p-5 text-sm leading-relaxed text-slate-600">
            Gere a escala para comparar, faixa por faixa, o efetivo <b>escalado</b> com a
            <b> necessidade</b> de cada setor no dia selecionado. Sem escala gerada, o mapa
            mostraria apenas a demanda — que é o piso, não a cobertura.
          </CardContent>
        </Card>
      )}

      {res &&
        sectors.map((s) => {
          const need = needOf(s)
          const have = haveOf(s.nome)
          const gaps = need.map((n, i) => Math.max(0, n - (have[i] || 0)))
          const worst = Math.max(...gaps)
          return (
            <Card key={s.id}>
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-sm">{s.nome}</CardTitle>
                <span className="text-[11px] text-slate-500">
                  pico {Math.max(...need, 0)} · escalados {have.reduce((a, b) => a + b, 0)} ·{' '}
                  {worst > 0 ? (
                    <b className="text-red-600">pior lacuna {worst}</b>
                  ) : (
                    <b className="text-emerald-700">sem lacuna</b>
                  )}
                </span>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <div className="min-w-[680px]">
                  <div className="mb-0.5 flex gap-[2px] pl-0">
                    {slots.map((t, k) => (
                      <div key={t} className="flex-1 text-center text-[9px] text-slate-400">
                        {k % 2 === 0 ? hm(t).slice(0, 2) : ''}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-[2px]">
                    {slots.map((t, k) => {
                      const n = need[k] || 0
                      const h = have[k] || 0
                      const st = status(h, n)
                      const on = sel && sel.sector === s.nome && sel.t === k
                      return (
                        <button
                          key={t}
                          onClick={() => setSel({ sector: s.nome, t: k })}
                          title={`${s.nome} ${hm(t)} · precisa ${n} · escalado ${h}`}
                          className={`h-9 flex-1 rounded-sm ${st.cls} ${on ? 'ring-2 ring-slate-900' : ''}`}
                        />
                      )
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}

      {res && (
        <Card className="bg-slate-50">
          <CardContent className="p-3 text-xs text-slate-700">
            No dia selecionado: <b>{nf(totals.need, 0)}</b> presenças necessárias e{' '}
            <b>{nf(totals.have, 0)}</b> escaladas. Lacuna de{' '}
            <b className="text-red-600">{nf(Math.max(0, totals.need - totals.have), 0)}</b>{' '}
            presenças.
          </CardContent>
        </Card>
      )}

      {sel &&
        (() => {
          const s = sectors.find((x) => x.nome === sel.sector)
          if (!s) return null
          const n = needOf(s)[sel.t] || 0
          const h = haveOf(s.nome)[sel.t] || 0
          const st = status(h, n)
          const t = slots[sel.t]
          const names = (res?.employees || [])
            .filter((e) => {
              if (e.sector !== s.nome) return false
              const c = e.days[String(day)]
              if (!c) return false
              return t < c.end && t + 0.5 > c.start
            })
            .map((e) => e.nome)
          return (
            <Card className="border-slate-400">
              <CardContent className="p-3 text-sm">
                <div className="mb-1 font-semibold">
                  {s.nome} ·{' '}
                  {['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'][day]} ·{' '}
                  {hm(t)}
                </div>
                <div className="mb-2 flex flex-wrap gap-4 text-xs">
                  <span>
                    Necessário: <b>{n}</b>
                  </span>
                  <span>
                    Escalado: <b>{h}</b>
                  </span>
                  <span>
                    Situação: <b>{st.label}</b>
                  </span>
                  {n > h && (
                    <span className="text-red-600">
                      Faltam <b>{n - h}</b>
                    </span>
                  )}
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

function L({ c, t }: { c: string; t: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-block h-3 w-3 rounded-sm ${c}`} />
      {t}
    </span>
  )
}
