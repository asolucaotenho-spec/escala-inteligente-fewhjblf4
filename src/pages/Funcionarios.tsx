import { useEffect, useMemo, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { loadAll, nf, DAYS, type Employee, type Sector } from '@/lib/escala'
import { Loader2, Search } from 'lucide-react'

export default function Funcionarios() {
  const [emps, setEmps] = useState<Employee[]>([])
  const [sectors, setSectors] = useState<Sector[]>([])
  const [q, setQ] = useState('')
  const [sec, setSec] = useState('all')
  const [st, setSt] = useState('all')
  const [edit, setEdit] = useState<Employee | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = () =>
    loadAll()
      .then((d) => {
        setEmps(d.employees)
        setSectors(d.sectors)
      })
      .finally(() => setLoading(false))

  useEffect(() => {
    load()
  }, [])

  const filtered = useMemo(
    () =>
      emps.filter((e) => {
        const okQ =
          !q || `${e.nome} ${e.matricula} ${e.funcao}`.toLowerCase().includes(q.toLowerCase())
        const okS = sec === 'all' || e.sector === sec
        const okT = st === 'all' || e.status === st
        return okQ && okS && okT
      }),
    [emps, q, sec, st],
  )

  const save = async () => {
    if (!edit) return
    setSaving(true)
    try {
      await pb.collection('employees').update(edit.id, {
        nome: edit.nome,
        matricula: edit.matricula,
        sector: edit.sector,
        funcao: edit.funcao,
        entrada: edit.entrada,
        saida: edit.saida,
        intervalo_min: Number(edit.intervalo_min) || 0,
        jornada_diaria_h: Number(edit.jornada_diaria_h) || 8,
        jornada_semanal_h: Number(edit.jornada_semanal_h) || 44,
        folga_fixa: edit.folga_fixa || '',
        status: edit.status,
        sabado_ok: edit.sabado_ok,
        domingo_ok: edit.domingo_ok,
      })
      setEdit(null)
      await load()
    } finally {
      setSaving(false)
    }
  }

  const secName = (id: string) => sectors.find((s) => s.id === id)?.nome || '—'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            className="w-64 pl-8"
            placeholder="Buscar nome, matrícula ou função"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select value={sec} onValueChange={setSec}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Setor" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os setores</SelectItem>
            {sectors.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={st} onValueChange={setSt}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="ativo">Ativo</SelectItem>
            <SelectItem value="ferias">Férias</SelectItem>
            <SelectItem value="afastado">Afastado</SelectItem>
            <SelectItem value="desligado">Desligado</SelectItem>
          </SelectContent>
        </Select>
        <span className="ml-auto text-xs text-slate-500">
          {filtered.length} de {emps.length}
        </span>
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          {loading ? (
            <div className="flex h-40 items-center justify-center text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando…
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Nome</th>
                  <th className="px-3 py-2 text-left">Matrícula</th>
                  <th className="px-3 py-2 text-left">Setor</th>
                  <th className="px-3 py-2 text-left">Função</th>
                  <th className="px-3 py-2 text-right">Jornada</th>
                  <th className="px-3 py-2 text-center">Turno</th>
                  <th className="px-3 py-2 text-center">Sáb/Dom</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id} className="border-t hover:bg-slate-50">
                    <td className="px-4 py-2 font-medium">{e.nome}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">{e.matricula || '—'}</td>
                    <td className="px-3 py-2">{secName(e.sector)}</td>
                    <td className="px-3 py-2 text-slate-600">{e.funcao}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {nf(e.jornada_semanal_h, 1)} h
                    </td>
                    <td className="px-3 py-2 text-center tabular-nums text-slate-600">
                      {e.entrada}–{e.saida}
                    </td>
                    <td className="px-3 py-2 text-center text-slate-600">
                      {e.sabado_ok ? 'S' : '–'} / {e.domingo_ok ? 'D' : '–'}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={e.status === 'ativo' ? 'default' : 'secondary'}>
                        {e.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button size="sm" variant="ghost" onClick={() => setEdit(e)}>
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar funcionário</DialogTitle>
          </DialogHeader>
          {edit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nome">
                <Input
                  value={edit.nome}
                  onChange={(e) => setEdit({ ...edit, nome: e.target.value })}
                />
              </Field>
              <Field label="Matrícula">
                <Input
                  value={edit.matricula || ''}
                  onChange={(e) => setEdit({ ...edit, matricula: e.target.value })}
                />
              </Field>
              <Field label="Setor">
                <Select value={edit.sector} onValueChange={(v) => setEdit({ ...edit, sector: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {sectors.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Função">
                <Input
                  value={edit.funcao}
                  onChange={(e) => setEdit({ ...edit, funcao: e.target.value })}
                />
              </Field>
              <Field label="Entrada">
                <Input
                  value={edit.entrada}
                  onChange={(e) => setEdit({ ...edit, entrada: e.target.value })}
                  placeholder="08:00"
                />
              </Field>
              <Field label="Saída">
                <Input
                  value={edit.saida}
                  onChange={(e) => setEdit({ ...edit, saida: e.target.value })}
                  placeholder="16:20"
                />
              </Field>
              <Field label="Intervalo (min)">
                <Input
                  type="number"
                  value={edit.intervalo_min}
                  onChange={(e) => setEdit({ ...edit, intervalo_min: Number(e.target.value) })}
                />
              </Field>
              <Field label="Jornada diária (h)">
                <Input
                  type="number"
                  step="0.25"
                  value={edit.jornada_diaria_h}
                  onChange={(e) => setEdit({ ...edit, jornada_diaria_h: Number(e.target.value) })}
                />
              </Field>
              <Field label="Folga fixa">
                <Select
                  value={edit.folga_fixa || 'none'}
                  onValueChange={(v) => setEdit({ ...edit, folga_fixa: v === 'none' ? '' : v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Rotativa</SelectItem>
                    {DAYS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Status">
                <Select value={edit.status} onValueChange={(v) => setEdit({ ...edit, status: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="ferias">Férias</SelectItem>
                    <SelectItem value="afastado">Afastado</SelectItem>
                    <SelectItem value="desligado">Desligado</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-xs text-slate-500">{label}</Label>
      {children}
    </div>
  )
}
