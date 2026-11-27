import { useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { loadAll, hm, DAYS, DAYS_SHORT, nf, type Sector } from '@/lib/escala'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'

export default function Setores() {
  const [sectors, setSectors] = useState<Sector[]>([])
  const [slots, setSlots] = useState<number[]>([])
  const [cur, setCur] = useState<string>('')
  const [grid, setGrid] = useState<number[][]>([])
  const [dirty, setDirty] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = async () => {
    const d = await loadAll()
    setSectors(d.sectors)
    const unit: any = d.unit
    const open = Number(unit?.open_min || 420)
    const close = Number(unit?.close_min || 1350)
    const step = Number(unit?.slot_min || 30)
    const s: number[] = []
    for (let t = open; t < close; t += step) s.push(t)
    setSlots(s)
    const first = d.sectors[0]
    if (first) {
      setCur(first.id)
      setGrid(profileOf(first, s.length))
    }
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  const profileOf = (s: Sector, n: number) => {
    const w: any = s.demand || {}
    const p = w['0'] !== undefined ? w['0'] : w[0]
    const out: number[][] = []
    for (let d = 0; d < 7; d++) {
      const row: number[] = []
      for (let k = 0; k < n; k++) row.push(Number((p as any)?.[k] || 0))
      out.push(row)
    }
    return out
  }

  const select = (id: string) => {
    const s = sectors.find((x) => x.id === id)
    if (!s) return
    setCur(id)
    setGrid(profileOf(s, slots.length))
    setDirty(false)
  }

  const setCell = (d: number, k: number, v: string) => {
    const n = Math.max(0, Math.min(99, Number(v) || 0))
    setGrid((g) => g.map((row, i) => (i === d ? row.map((x, j) => (j === k ? n : x)) : row)))
    setDirty(true)
  }

  const copyDay = (from: number) => {
    setGrid((g) => g.map((row, i) => (i === from ? row : g[from].slice())))
    setDirty(true)
  }

  const save = async () => {
    const week: Record<string, number[]> = {}
    for (let d = 0; d < 7; d++) week[String(d)] = grid[d]
    const flat: Record<string, number[]> = {}
    for (let d = 0; d < 7; d++) flat[`${d}`] = grid[d]
    await pb.collection('sectors').update(cur, { demand: flat as any })
    toast.success('Demanda salva.')
    setDirty(false)
    await load()
  }

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando…
      </div>
    )
  }

  const sec = sectors.find((s) => s.id === cur)
  const tot = grid.reduce((a, row) => a + row.reduce((x, y) => x + y, 0), 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {sectors.map((s) => (
          <Button
            key={s.id}
            size="sm"
            variant={s.id === cur ? 'default' : 'outline'}
            onClick={() => select(s.id)}
          >
            {s.nome}
          </Button>
        ))}
        {dirty && (
          <Badge variant="secondary" className="ml-1">
            alterações não salvas
          </Badge>
        )}
        <Button className="ml-auto" size="sm" onClick={save} disabled={!dirty}>
          <Save className="mr-1.5 h-4 w-4" /> Salvar demanda
        </Button>
      </div>

      {sec && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {sec.nome} — necessidade mínima de pessoas por faixa
            </CardTitle>
            <p className="text-xs text-slate-500">
              Edite os valores por dia e horário. Total de {tot} presenças na semana. Use “copiar”
              para repetir um dia.
            </p>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-white px-2 py-1 text-left">Dia</th>
                  {slots.map((t) => (
                    <th key={t} className="px-0.5 py-1 text-center font-medium text-slate-500">
                      {t % 60 === 0 ? hm(t).slice(0, 2) : ''}
                    </th>
                  ))}
                  <th className="px-2 py-1 text-right">Total</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {DAYS.map((dn, d) => (
                  <tr key={dn} className="border-t">
                    <td className="sticky left-0 z-10 bg-white px-2 py-0.5 font-medium">
                      {DAYS_SHORT[d]}
                    </td>
                    {slots.map((t, k) => (
                      <td key={t} className="px-0.5 py-0.5">
                        <input
                          className="w-8 rounded border border-slate-200 px-0.5 py-0.5 text-center tabular-nums focus:border-slate-400 focus:outline-none"
                          value={grid[d]?.[k] ?? 0}
                          onChange={(e) => setCell(d, k, e.target.value)}
                        />
                      </td>
                    ))}
                    <td className="px-2 py-0.5 text-right tabular-nums text-slate-600">
                      {grid[d]?.reduce((a, b) => a + b, 0)}
                    </td>
                    <td className="px-1">
                      <button
                        className="text-[10px] text-blue-600 hover:underline"
                        onClick={() => copyDay(d)}
                      >
                        copiar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Resumo dos setores</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 text-left">Setor</th>
                <th className="px-3 py-2 text-right">Pico</th>
                <th className="px-3 py-2 text-right">Presenças/semana</th>
                <th className="px-3 py-2 text-right">Horas/semana</th>
              </tr>
            </thead>
            <tbody>
              {sectors.map((s) => {
                const p = profileOf(s, slots.length)
                const sum = p.reduce((a, row) => a + row.reduce((x, y) => x + y, 0), 0)
                const peak = Math.max(...p.flat())
                return (
                  <tr key={s.id} className="border-t">
                    <td className="px-4 py-2 font-medium">{s.nome}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{peak}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{sum}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{nf(sum * 0.5, 0)} h</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
