import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  LayoutDashboard,
  Users,
  Boxes,
  CalendarRange,
  Grid3x3,
  FileText,
  Settings,
  LogOut,
  Menu,
  X,
  Loader2,
  ArrowLeftRight,
} from 'lucide-react'

const APP_NAME = 'Escala Inteligente Antônio'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, group: 'Operação' },
  { to: '/funcionarios', label: 'Funcionários', icon: Users, group: 'Operação' },
  { to: '/setores', label: 'Setores e demanda', icon: Boxes, group: 'Operação' },
  { to: '/gerador', label: 'Gerador de escalas', icon: CalendarRange, group: 'Motor' },
  { to: '/simulador', label: 'Simulador 6x1 → 5x2', icon: ArrowLeftRight, group: 'Motor' },
  { to: '/mapa', label: 'Mapa de calor', icon: Grid3x3, group: 'Motor' },
  { to: '/relatorios', label: 'Relatórios', icon: FileText, group: 'Análise' },
  { to: '/config', label: 'Configurações', icon: Settings, group: 'Análise' },
]

function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#0f172a" />
      <rect x="14" y="38" width="9" height="12" rx="2" fill="#2dd4a0" />
      <rect x="27" y="29" width="9" height="21" rx="2" fill="#60a5fa" />
      <rect x="40" y="19" width="9" height="31" rx="2" fill="#fbbf24" />
    </svg>
  )
}

function Login() {
  const [email, setEmail] = useState('admin@escala.app')
  const [pass, setPass] = useState('escala123')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await pb.collection('users').authWithPassword(email.trim(), pass)
    } catch {
      setErr('E-mail ou senha inválidos.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen grid place-items-center bg-slate-50 p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border bg-white p-7 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <Logo size={44} />
          <div className="min-w-0">
            <h1 className="text-[17px] font-semibold leading-tight tracking-tight">{APP_NAME}</h1>
            <p className="text-xs text-slate-500">Gestão e otimização de escalas</p>
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
            />
          </div>
          <div>
            <Label htmlFor="pass">Senha</Label>
            <Input
              id="pass"
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Entrar'}
          </Button>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
          Acesso: <b>admin@escala.app</b> (administrador) ou <b>gestor@escala.app</b> (gerente),
          senha <b>escala123</b>.
        </p>
      </form>
    </div>
  )
}

export default function Layout() {
  const [user, setUser] = useState(pb.authStore.model)
  const [open, setOpen] = useState(false)
  const loc = useLocation()

  useEffect(() => {
    const unsub = () => setUser(pb.authStore.model)
    pb.authStore.onChange(unsub)
    return () => pb.authStore.onChange(() => {})
  }, [])

  useEffect(() => setOpen(false), [loc.pathname])

  if (!user) return <Login />

  const groups = [...new Set(NAV.map((n) => n.group))]
  const role = (user as any).role as string | undefined
  const roleLabel: Record<string, string> = {
    admin: 'Administrador geral',
    rh: 'Recursos Humanos',
    gerente: 'Gerente de unidade',
    supervisor: 'Supervisor de setor',
    funcionario: 'Funcionário',
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 border-r bg-white transition-transform lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-[68px] items-center gap-2.5 border-b px-4">
          <Logo size={34} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold leading-tight">
              Escala Inteligente
            </div>
            <div className="truncate text-[11px] leading-tight text-slate-500">Antônio</div>
          </div>
          <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Fechar menu">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto p-3">
          {groups.map((g) => (
            <div key={g} className="mb-4">
              <div className="mb-1 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {g}
              </div>
              {NAV.filter((n) => n.group === g).map((n) => {
                const Icon = n.icon
                const active = loc.pathname === n.to
                return (
                  <Link
                    key={n.to}
                    to={n.to}
                    className={`mb-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition ${
                      active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{n.label}</span>
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="border-t p-3">
          <div className="mb-2 rounded-lg bg-slate-50 px-3 py-2">
            <div className="truncate text-xs font-medium">{user?.email}</div>
            <div className="text-[11px] text-slate-500">{roleLabel[role || ''] || 'Usuário'}</div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-center text-slate-600"
            onClick={() => {
              pb.authStore.clear()
            }}
          >
            <LogOut className="mr-2 h-4 w-4" /> Sair
          </Button>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setOpen(false)} />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[68px] items-center gap-3 border-b bg-white/90 px-4 backdrop-blur">
          <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold">
              {NAV.find((n) => n.to === loc.pathname)?.label || APP_NAME}
            </h1>
            <p className="truncate text-[11px] text-slate-500">
              69 posições · 7 setores · horário 08h–22h · todos os dias
            </p>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
