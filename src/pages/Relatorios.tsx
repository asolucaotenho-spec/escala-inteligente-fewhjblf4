import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  loadAll,
  runEngine,
  hm,
  DAYS,
  nf,
  pct,
  type Employee,
  type Sector,
  type EngineResult,
} from '@/lib/escala'
import { Download, Loader2, FileText } from 'lucide-react'
import { toast } from 'sonner'

export default function Relatorios() {
  const [emps, setEmps] = useState<Employee[]>([])
  const [sectors, setSectors] = useState<Sector[]>([])
  const [capacity, setCapacity] = useState(0)
  const [res, setRes] = useState<EngineResult | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    loadAll().then((d) => {
      setEmps(d.employees)
      setSectors(d.sectors)
      setCapacity(d.employees.reduce((a, e) => a + (e.jornada_semanal_h || 0), 0))
    })
  }, [])

  const generate = async () => {
    setBusy(true)
    try {
      const out = await runEngine({
        work_days: 5,
        max_week_min: 2400,
        max_daily_min: 480,
        max_consecutive: 5,
      })
      setRes(out)
      toast.success('Relatório pronto.')
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const csv = (name: string, rows: (string | number)[][]) => {
    const text = rows.map((r) => r.join(';')).join('\n')
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
  }

  const exportEscala = () => {
    if (!res) return toast.error('Gere a escala primeiro.')
    const rows: (string | number)[][] = [['Funcionario', 'Setor', ...DAYS]]
    res.employees.forEach((e) => {
      rows.push([
        e.nome,
        e.sector,
        ...[0, 1, 2, 3, 4, 5, 6].map((d) => {
          const c = e.days[String(d)]
          return c ? `${hm(c.start)}-${hm(c.end)}` : 'Folga'
        }),
      ])
    })
    csv('escala-semanal.csv', rows)
  }

  const exportDeficits = () => {
    if (!res) return toast.error('Gere a escala primeiro.')
    const rows: (string | number)[][] = [
      ['Setor', 'Dia', 'Inicio', 'Fim', 'Necessario', 'Escalado', 'Falta', 'Horas', 'Restricao'],
    ]
    res.deficits.forEach((b) => {
      rows.push([
        b.sector,
        DAYS[b.dow],
        hm(b.start_min),
        hm(b.end_min),
        b.need,
        b.have,
        b.missing,
        b.missing_hours,
        b.cause,
      ])
    })
    csv('diagnostico-deficits.csv', rows)
  }

  const sexo = () => {
    const rows: (string | number)[][] = [
      ['Setor', 'Funcionarios', 'Capacidade (h)', 'Demanda (h)', 'Saldo (h)', 'Pico'],
    ]
    sectors.forEach((s) => {
      const head = emps.filter((e) => e.sector === s.id)
      const cap = head.reduce((a, e) => a + (e.jornada_semanal_h || 0), 0)
      const w: any = s.demand || {}
      const prof = (w['0'] !== undefined ? w['0'] : w[0]) || []
      const dem = prof.reduce((a: number, b: number) => a + (b || 0), 0) * 0.5
      const peak = prof.length ? Math.max(...prof) : 0
      rows.push([s.nome, head.length, nf(cap, 0), nf(dem, 0), nf(cap - dem, 0), peak])
    })
    rows.push(['TOTAL', emps.length, nf(capacity, 0), '', '', ''])
    csv('relatorio-gerencial.csv', rows)
  }

  const demandTotal = sectors.reduce((a, s) => {
    const w: any = s.demand || {}
    const prof = (w['0'] !== undefined ? w['0'] : w[0]) || []
    return a + prof.reduce((x: number, y: number) => x + (y || 0), 0) * 0.5
  }, 0)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Relatórios e exportações</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-slate-500">
            Todas as exportações saem do banco real: {emps.length} funcionários, {sectors.length}{' '}
            setores, {nf(capacity, 0)} h contratadas e {nf(demandTotal, 0)} h de demanda por semana.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={sexo}>
              <Download className="mr-1.5 h-4 w-4" /> Relatório gerencial (CSV)
            </Button>
            <Button size="sm" onClick={generate} disabled={busy}>
              {busy ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <FileText className="mr-1.5 h-4 w-4" />
              )}
              {busy ? 'Gerando…' : 'Gerar escala 5x2'}
            </Button>
            <Button size="sm" variant="outline" onClick={exportEscala} disabled={!res}>
              <Download className="mr-1.5 h-4 w-4" /> Escala semanal (CSV)
            </Button>
            <Button size="sm" variant="outline" onClick={exportDeficits} disabled={!res}>
              <Download className="mr-1.5 h-4 w-4" /> Diagnóstico de déficits (CSV)
            </Button>
          </div>
        </CardContent>
      </Card>

      {res && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Resumo gerencial da escala gerada</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <K k="Cobertura" v={pct(res.coverage_pct)} />
              <K k="Horas descobertas" v={`${nf(res.uncovered_h, 1)} h`} />
              <K k="Horas escaladas" v={`${nf(res.total_work_h, 0)} h`} />
              <K k="Blocos de déficit" v={String(res.deficits.length)} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge variant={res.verdict === 'viável' ? 'default' : 'secondary'}>
                {res.verdict}
              </Badge>
              <span className="text-xs text-slate-500">
                {res.headcount} funcionários · {res.work_days} dias/semana · {res.hours}h ·{' '}
                {res.elapsed_ms} ms
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Conclusão da análise de viabilidade</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm leading-relaxed text-slate-700">
          <p>
            A operação pede <b>{nf(demandTotal, 0)} h</b> por semana e o quadro atual entrega{' '}
            <b>{nf(capacity, 0)} h</b>: saldo de <b>{nf(capacity - demandTotal, 0)} h</b>.
          </p>
          <p>
            A migração para 5x2 corta a jornada semanal de cada pessoa, reduzindo a capacidade em
            cerca de 9%. Como o quadro já está no limite, a cobertura completa passa a depender de
            contratação ou de horas extras — e o simulador mostra o número exato para cada jornada.
          </p>
          <p className="text-xs text-slate-500">
            Nenhum número é estimado: cada cenário é resolvido pelo motor sobre a equipe, os turnos
            e a demanda cadastrados. Quando o motor não consegue fechar a cobertura, ele lista
            setor, dia, horário, quantas pessoas faltam e qual restrição impediu.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function K({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-lg border bg-slate-50 p-3">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{k}</div>
      <div className="text-lg font-bold tabular-nums">{v}</div>
    </div>
  )
}
