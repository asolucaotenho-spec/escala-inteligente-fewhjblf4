import pb from '@/lib/pocketbase/client'

export type Dow = 0 | 1 | 2 | 3 | 4 | 5 | 6
export const DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
export const DAYS_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

export const hm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const toMin = (s: string) => {
  const [h, m] = String(s).split(':').map(Number)
  return h * 60 + (m || 0)
}
export const nf = (v: number | null | undefined, d = 0) =>
  v == null
    ? '—'
    : v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })
export const pct = (v: number | null | undefined) => (v == null ? '—' : `${nf(v, 1)}%`)

export function mondayOf(d = new Date()) {
  const x = new Date(d)
  const w = (x.getDay() + 6) % 7
  x.setDate(x.getDate() - w)
  return x
}
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export type Employee = {
  id: string
  nome: string
  matricula: string
  sector: string
  funcao: string
  jornada_semanal_h: number
  jornada_diaria_h: number
  entrada: string
  saida: string
  intervalo_min: number
  folga_fixa: string
  sabado_ok: boolean
  domingo_ok: boolean
  contrato: string
  status: string
  custo_hora?: number
}

export type Sector = {
  id: string
  nome: string
  min_staff: number
  ideal_staff: number
  peak: string
  borrow_ok: boolean
  ordem: number
  demand: Record<string, number[]>
}

export type RuleSet = {
  id: string
  nome: string
  pattern: string
  work_days: number
  max_daily_min: number
  max_week_min: number
  break_min: number
  rest_min: number
  max_consecutive: number
  balance_weekend: boolean
  allow_ot: boolean
  approved: boolean
  notes: string
}

export type ShiftCell = {
  start: number
  brk_start: number
  brk_end: number
  end: number
  work_min: number
}

export type EngineResult = {
  feasible: boolean
  integral: boolean
  elapsed_ms: number
  model: { variables: number; constraints: number; patterns: number }
  work_days: number
  hours: number
  coverage_pct: number
  uncovered_h: number
  total_work_h: number
  total_demand_h: number
  hires: Record<string, number>
  hires_total: number
  deficits: Array<{
    sector: string
    dow: number
    start_min: number
    end_min: number
    need: number
    have: number
    missing: number
    minutes: number
    staff_in_sector: number
    cause: string
  }>
  coverage: Array<{ sector: string; grid: number[][] }>
  employees: Array<{
    id: string
    nome: string
    funcao: string
    sector: string
    days: Record<string, ShiftCell>
  }>
  slots: number[]
  slot_min: number
  day_names: string[]
  verdict: string
  message: string
}

export async function loadAll() {
  const [units, sectors, employees, rules, schedules] = await Promise.all([
    pb.collection('units').getFullList({ sort: 'created' }),
    pb.collection('sectors').getFullList({ sort: 'ordem' }),
    pb.collection('employees').getFullList({ sort: 'nome', filter: 'status != "desligado"' }),
    pb.collection('rule_sets').getFullList({ sort: '-work_days' }),
    pb.collection('schedules').getFullList({ sort: '-created', perPage: 30 }),
  ])
  return {
    unit: units[0] as any,
    sectors: sectors as unknown as Sector[],
    employees: employees as unknown as Employee[],
    rules: rules as unknown as RuleSet[],
    schedules: schedules as any[],
  }
}

export type RunOpts = {
  work_days: number
  max_week_min: number
  max_daily_min: number
  max_consecutive: number
  break_min?: number
  allow_hires?: boolean
  allow_ot?: boolean
  time_limit?: number
}

export async function runEngine(o: RunOpts): Promise<EngineResult> {
  const base = import.meta.env.VITE_POCKETBASE_URL
  const res = await fetch(`${base}/backend/v1/escala/gerar`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: pb.authStore.token,
    },
    body: JSON.stringify({ break_min: 60, time_limit: 120, ...o }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data?.error || 'Falha ao gerar a escala')
  return data as EngineResult
}

export function sectorOf(emp: Employee, sectors: Sector[]) {
  return sectors.find((s) => s.id === emp.sector)?.nome || '—'
}

// custo semanal estimado de horas extras / contratações
export function weeklyCost(employees: Employee[]) {
  return employees.reduce((a, e) => a + (e.custo_hora || 0) * (e.jornada_semanal_h || 0), 0)
}
