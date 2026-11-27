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

// perfil de UM dia gravado no setor (o mesmo vale para os 7 dias)
const dayProfile = (s: Sector): number[] => {
  const w: any = s.demand || {}
  const p = w['0'] !== undefined ? w['0'] : w[0]
  return (p as number[]) || []
}

export default function Relatorios() {
  const [emps, setEmps] = useState<Employee[]>([])
  const [sectors, setSectors] = useState<Sector[]>([])
  const [res, setRes] = useState<EngineResult | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    loadAll().then((d) => {
      setEmps(d.employees)
      setSectors(d.sectors)
    })
  }, [])

  const capacity = emps.reduce((a, e) => a + (e.jornada_semanal_h || 0), 0)
  // demanda SEMANAL = soma do dia × 7 dias
  const demandDay = sectors.reduce(
    (a, s) => a + dayProfile(s).reduce((x, y) => x + (y || 0), 0) * 0.5,
    0,
  )
  const demandWeek = demandDay * 7
  const surplus = capacity - demandWeek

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
    const blob = new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
  }

  const exportEscala = () => {
    if (!res) return toast.error('Gere a escala primeiro.')
    const rows: (string | number)[][] = [['Funcionário', 'Setor', ...DAYS]]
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
      [
        'Setor',
        'Dia',
        'Início',
        'Fim',
        'Necessário',
        'Escalado',
        'Falta',
        'Horas descobertas',
        'Restrição',
      ],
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

  const exportGerencial = () => {
    const rows: (string | number)[][] = [
      [
        'Setor',
        'Funcionários',
        'Capacidade semanal (h)',
        'Demanda semanal (h)',
        'Saldo (h)',
        'Pico simultâneo',
      ],
    ]
    sectors.forEach((s) => {
      const head = emps.filter((e) => e.sector === s.id)
      const cap = head.reduce((a, e) => a + (e.jornada_semanal_h || 0), 0)
      const prof = dayProfile(s)
      const demWeek = prof.reduce((x, y) => x + (y || 0), 0) * 0.5 * 7
      const peak = prof.length ? Math.max(...prof) : 0
      rows.push([s.nome, head.length, nf(cap, 1), nf(demWeek, 1), nf(cap - demWeek, 1), peak])
    })
    rows.push([])
    rows.push(['TOTAL', emps.length, nf(capacity, 1), nf(demandWeek, 1), nf(surplus, 1), ''])
    if (res) {
      rows.push([])
      rows.push(['Cenário 5x2 40h', '', '', '', '', ''])
      rows.push(['Cobertura', `${res.coverage_pct}%`])
      rows.push(['Horas descobertas', nf(res.uncovered_h, 1)])
      rows.push(['Contratações necessárias', res.hiring_total])
      res.hiring.forEach((h) =>
        rows.push([`  ${h.sector}`, `+${h.needed}`, `${h.missing_hours} h descobertas`]),
      )
    }
    csv('relatorio-gerencial.csv', rows)
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Relatórios e exportações</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-slate-500">
            Tudo sai do banco real: {emps.length} funcionários, {sectors.length} setores,{' '}
            {nf(capacity, 0)} h contratadas e {nf(demandWeek, 0)} h de demanda por semana. Os
            arquivos são CSV e abrem direto no Excel.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={exportGerencial}>
              <Download className="mr-1.5 h-4 w-4" /> Relatório gerencial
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
              <Download className="mr-1.5 h-4 w-4" /> Escala semanal
            </Button>
            <Button size="sm" variant="outline" onClick={exportDeficits} disabled={!res}>
              <Download className="mr-1.5 h-4 w-4" /> Diagnóstico de déficits
            </Button>
          </div>
        </CardContent>
      </Card>

      {res && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Resumo da escala gerada</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <K k="Cobertura" v={pct(res.coverage_pct)} />
              <K k="Horas descobertas" v={`${nf(res.uncovered_h, 1)} h`} />
              <K k="Horas escaladas" v={`${nf(res.total_work_h, 0)} h`} />
              <K k="Contratações" v={res.hiring_total ? `+${res.hiring_total}` : '—'} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge variant={res.coverage_pct >= 99.5 ? 'default' : 'secondary'}>
                {res.coverage_pct >= 99.5
                  ? 'cobre a operação'
                  : `cobre com +${res.hiring_total} contratações`}
              </Badge>
              <span className="text-xs text-slate-500">
                {res.headcount} funcionários · {res.work_days} dias · {res.limit_daily_h}h/dia ·{' '}
                {res.hours}h semanais
              </span>
            </div>
            {res.hiring.length > 0 && (
              <div className="mt-3 rounded bg-slate-50 p-2 text-[11px] text-slate-700">
                <b>Contratações por setor:</b>{' '}
                {res.hiring.map((h) => `${h.sector} +${h.needed}`).join(' · ')}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Conclusão da análise</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm leading-relaxed text-slate-700">
          <p>
            A operação pede <b>{nf(demandWeek, 0)} h</b> por semana e o quadro atual entrega{' '}
            <b>{nf(capacity, 0)} h</b>: saldo de{' '}
            <b className={surplus < 0 ? 'text-red-600' : 'text-emerald-700'}>
              {surplus >= 0 ? '+' : ''}
              {nf(surplus, 0)} h
            </b>
            .
          </p>
          <p>
            O saldo não significa folga: a demanda é um <i>piso por horário</i> e as pessoas se
            concentram nos mesmos turnos. A migração para 5x2 ainda corta cerca de 9% da capacidade
            ao passar de 44 h para 40 h semanais. O simulador mostra quantas contratações fecham
            cada cenário.
          </p>
          <p className="text-xs text-slate-500">
            Nenhum número é estimado: cada cenário é resolvido pelo motor sobre a equipe, os turnos
            e a demanda cadastrados. Quando a cobertura não fecha, o diagnóstico lista setor, dia,
            horário, quantas pessoas faltam e a restrição que impediu.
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
