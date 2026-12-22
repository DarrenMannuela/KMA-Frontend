import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import i18n from '@/i18n/config'
import { reportCrash } from '@/utils/reportCrash'

interface Props {
  children: ReactNode
  // Recover (remount) when any of these change, e.g. [location.pathname].
  resetKeys?: unknown[]
  // Swap in a smaller fallback for boundaries nested inside the page shell
  // (Sidebar/Topbar survive either way, since only the routed content below
  // is wrapped) — the default is sized for that inline case.
  fullPage?: boolean
}

interface State {
  error: Error | null
}

// Only a class component can implement getDerivedStateFromError /
// componentDidCatch — there's no hook equivalent, so this stays a class
// even though everything else in the codebase is function components.
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info.componentStack)
    // So it's in the server's log too, not only on this screen.
    reportCrash('render', error, info.componentStack)
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.error && this.props.resetKeys?.some((key, i) => key !== prevProps.resetKeys?.[i])) {
      this.setState({ error: null })
    }
  }

  render() {
    if (!this.state.error) return this.props.children
    // A class component can't use the hook; the shared instance follows the
    // same language setting.
    const t = i18n.t.bind(i18n)

    return (
      // Dark mode too: the routed boundary shows inside the dark app shell.
      // role=alert so a screen reader says the page broke, not just silence.
      <div className={this.props.fullPage ? 'min-h-screen flex items-center justify-center bg-slate-100 px-4 dark:bg-navy-950' : 'flex items-center justify-center py-24 px-4'}>
        <div role="alert" className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-6 w-full max-w-sm text-center dark:bg-navy-900 dark:border-navy-800">
          <AlertTriangle className="w-8 h-8 text-red-500 mx-auto mb-3" aria-hidden />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-100">{t('errorScreen.title')}</p>
          <p className="text-xs text-slate-500 mt-1 mb-4 dark:text-slate-400">{t('errorScreen.body')}</p>
          {/* Reloading a page that breaks every time just breaks again, so
             there's always a way back to the dashboard too. */}
          <div className="flex flex-wrap justify-center gap-2">
            <button className="btn-primary btn-sm" onClick={() => window.location.reload()}>
              {t('errorScreen.reload')}
            </button>
            <button className="btn-secondary btn-sm" onClick={() => window.location.assign('/')}>
              {t('errorScreen.home')}
            </button>
          </div>
          {/* What broke, to pass on when reporting it. */}
          <details className="mt-4 text-left">
            <summary className="cursor-pointer py-2 text-xs text-slate-500 dark:text-slate-400">{t('errorScreen.details')}</summary>
            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-100 p-2 text-[11px] text-slate-600 select-all dark:bg-navy-950 dark:text-slate-300">{this.state.error.message || String(this.state.error)}</pre>
          </details>
        </div>
      </div>
    )
  }
}
