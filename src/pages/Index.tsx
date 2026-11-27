import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { loadAll, nf, type Employee, type Sector } from '@/lib/escala'
import { Users, Boxes, Clock, ArrowRight, Loader2, TrendingDown } from 'lucide-react'

export default function Index() {
  const [data, setData] = useState<{ employees: Employee[]; sectors: Sector[] } | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    loadAll()
      .then(setData)
      .catch((e) => setErr(e.message))
  }, [])

  const stats = useMemo(() => {
    if (!data) return null
    const rows = data.sectors.map((s) => {
      const head = data.employees.filter((e) => e.sector === s.id)
      const capacity = head.reduce((a, e) => a + (e.jornada_semanal_h || 0), 0)
      const w: any = s.demand || {}
      const prof: number[] = (w['0'] !== undefined ? w['0'] : w[0]) || []
      // o perfil gravado é de UM dia; a semana tem 7 dias
      const demandDay = prof.reduce((a, b) => a + (b || 0), 0) * 0.5
      const demand = demandDay * 7
      const peak = prof.length ? Math.max(...prof) : 0
      return {
        id: s.id,
        nome: s.nome,
        head: head.length,
        capacity,
        demand,
        demandDay,
        peak,
        gap: capacity - demand,
      }
    })
    const capacity = rows.reduce((a, r) => a + r.capacity, 0)
    const demand = rows.reduce((a, r) => a + r.demand, 0)
    return { rows, capacity, demand, total: data.employees.length }
  }, [data])

  if (err)
    return (
      <Card>
        <CardContent className="p-6 text-sm text-red-600">{err}</CardContent>
      </Card>
    )
  if (!data || !stats) {
    return (
      <div className="flex h-64 items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Carregando os dados da loja…
      </div>
    )
  }

  const { rows, capacity, demand, total } = stats
  const surplus = capacity - demand
  const worst = [...rows].sort((a, b) => a.gap - b.gap)[0]

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Funcionários ativos"
          value={String(total)}
          foot={`${data.sectors.length} setores`}
          tone="blue"
        />
        <Kpi
          label="Horas contratadas"
          value={`${nf(capacity, 0)} h`}
          foot="por semana"
          tone="green"
        />
        <Kpi
          label="Horas necessárias"
          value={`${nf(demand, 0)} h`}
          foot="por semana (demanda)"
          tone="amber"
        />
        <Kpi
          label="Saldo de horas"
          value={`${surplus >= 0 ? '+' : ''}${nf(surplus, 0)} h`}
          foot={surplus >= 0 ? 'capacidade acima da demanda' : 'capacidade abaixo da demanda'}
          tone={surplus >= 0 ? 'green' : 'red'}
        />
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Saldo por setor</CardTitle>
          <p className="text-xs text-slate-500">
            Capacidade contratada contra a demanda medida dos turnos atuais, na semana inteira (7
            dias).
          </p>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 text-left">Setor</th>
                <th className="px-3 py-2 text-right">Equipe</th>
                <th className="px-3 py-2 text-right">Capacidade</th>
                <th className="px-3 py-2 text-right">Demanda</th>
                <th className="px-3 py-2 text-right">Pico</th>
                <th className="px-3 py-2 text-right">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="px-4 py-2 font-medium">{r.nome}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.head}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{nf(r.capacity, 0)} h</td>
                  <td className="px-3 py-2 text-right tabular-nums">{nf(r.demand, 0)} h</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.peak}</td>
                  <td
                    className={`px-3 py-2 text-right font-semibold tabular-nums ${r.gap < 0 ? 'text-red-600' : 'text-emerald-700'}`}
                  >
                    {r.gap >= 0 ? '+' : ''}
                    {nf(r.gap, 0)} h
                  </td>
                </tr>
              ))}
              <tr className="border-t bg-slate-50 font-semibold">
                <td className="px-4 py-2">Total</td>
                <td className="px-3 py-2 text-right tabular-nums">{total}</td>
                <td className="px-3 py-2 text-right tabular-nums">{nf(capacity, 0)} h</td>
                <td className="px-3 py-2 text-right tabular-nums">{nf(demand, 0)} h</td>
                <td className="px-3 py-2"></td>
                <td
                  className={`px-3 py-2 text-right tabular-nums ${surplus < 0 ? 'text-red-600' : 'text-emerald-700'}`}
                >
                  {surplus >= 0 ? '+' : ''}
                  {nf(surplus, 0)} h
                </td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">A pergunta central</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed">
            <p>
              A equipe entrega <b>{nf(capacity, 0)} h</b> por semana e a operação pede{' '}
              <b>{nf(demand, 0)} h</b>. Saldo:{' '}
              <b className={surplus < 0 ? 'text-red-600' : 'text-emerald-700'}>
                {surplus >= 0 ? '+' : ''}
                {nf(surplus, 0)} h
              </b>
              .
            </p>
            <p className="text-slate-600">
              O quadro já está no limite. O setor mais apertado é <b>{worst?.nome}</b> (
              {worst?.gap >= 0 ? '+' : ''}
              {nf(worst?.gap, 0)} h). A 5x2 ainda corta ~9% da capacidade ao passar de 44 h para 40
              h semanais — rode o simulador para ver quantas contratações fecham a conta em cada
              jornada.
            </p>
            <Button asChild size="sm">
              <Link to="/simulador">
                Simular 6x1 → 5x2 <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Ações</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            <Button asChild variant="outline" className="justify-start">
              <Link to="/gerador">
                <Clock className="mr-2 h-4 w-4" /> Gerar a escala da semana
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link to="/funcionarios">
                <Users className="mr-2 h-4 w-4" /> Ver os {total} funcionários
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link to="/setores">
                <Boxes className="mr-2 h-4 w-4" /> Demanda por setor e horário
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-start">
              <Link to="/mapa">
                <TrendingDown className="mr-2 h-4 w-4" /> Mapa de calor da cobertura
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function Kpi({
  label,
  value,
  foot,
  tone,
}: {
  label: string
  value: string
  foot: string
  tone: string
}) {
  const map: Record<string, string> = {
    blue: 'border-l-4 border-l-blue-500',
    green: 'border-l-4 border-l-emerald-500',
    amber: 'border-l-4 border-l-amber-500',
    red: 'border-l-4 border-l-red-500',
  }
  return (
    <Card className={map[tone]}>
      <CardContent className="p-4">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </div>
        <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
        <div className="text-[11px] text-slate-500">{foot}</div>
      </CardContent>
    </Card>
  )
}
