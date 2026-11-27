import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import Index from './pages/Index'
import Funcionarios from './pages/Funcionarios'
import Setores from './pages/Setores'
import Gerador from './pages/Gerador'
import Simulador from './pages/Simulador'
import Mapa from './pages/Mapa'
import Relatorios from './pages/Relatorios'
import Config from './pages/Config'
import NotFound from './pages/NotFound'
import Layout from './components/Layout'

const App = () => (
  <BrowserRouter>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Index />} />
          <Route path="/funcionarios" element={<Funcionarios />} />
          <Route path="/setores" element={<Setores />} />
          <Route path="/gerador" element={<Gerador />} />
          <Route path="/simulador" element={<Simulador />} />
          <Route path="/mapa" element={<Mapa />} />
          <Route path="/relatorios" element={<Relatorios />} />
          <Route path="/config" element={<Config />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </TooltipProvider>
  </BrowserRouter>
)

export default App
