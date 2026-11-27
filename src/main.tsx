/* Main entry point for the application - renders the root React component */
import { Component, ErrorInfo, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './main.css'

// Rede de segurança: se qualquer tela lançar um erro em tempo de execução, o gestor
// vê uma mensagem com o botão de recarregar — nunca uma tela branca.
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Escala Inteligente] erro de renderização:', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#f8fafc',
          fontFamily: 'Inter, system-ui, -apple-system, Segoe UI, sans-serif',
          padding: 24,
        }}
      >
        <div
          style={{
            maxWidth: 460,
            width: '100%',
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: 14,
            padding: 28,
            boxShadow: '0 8px 28px rgba(15,23,42,.08)',
          }}
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: '#0f172a',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 700,
              marginBottom: 16,
            }}
          >
            EI
          </div>
          <h1 style={{ margin: '0 0 6px', fontSize: 18, color: '#0f172a' }}>
            Algo falhou ao abrir esta tela
          </h1>
          <p style={{ margin: '0 0 16px', fontSize: 13, lineHeight: 1.6, color: '#475569' }}>
            Os seus dados estão salvos. Recarregue a página para continuar; se persistir, avise o
            administrador com a mensagem abaixo.
          </p>
          <pre
            style={{
              margin: '0 0 16px',
              padding: 10,
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 8,
              fontSize: 11,
              color: '#991b1b',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              maxHeight: 120,
              overflow: 'auto',
            }}
          >
            {String(this.state.error?.message || this.state.error)}
          </pre>
          <button
            onClick={() => location.reload()}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 9,
              border: 0,
              background: '#0f172a',
              color: '#fff',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Recarregar
          </button>
        </div>
      </div>
    )
  }
}

// @skip-protected: Do not remove. Required for React rendering.
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
)
