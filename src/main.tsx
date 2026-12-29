import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { notePresenceEdit } from '@/utils/presence'
import App from './App'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { ApiError } from '@/api'
import { i18nReady } from './i18n/config'
import { installCrashReporting } from '@/utils/reportCrash'
import { installToastTouch } from '@/utils/toastTouch'
import './styles/fonts.css'
import './styles/globals.css'

// A crash in someone's browser reaches the server's log (utils/reportCrash).
installCrashReporting()
installToastTouch()

// After an update, a tab that was open from before still asks for the old
// build's page chunks (each page is loaded on demand, see App.tsx), and
// those files are gone: opening another page would fail into the error
// screen. Vite reports that here; reload once to pick up the new build.
// The timestamp stops a reload loop if the files are missing for some
// other reason: then the error screen shows as before.
window.addEventListener('vite:preloadError', (event) => {
  // A page fetched in the background (App.tsx's usePrefetchPages), not one
  // being opened: stop that quietly; opening it later reloads as below.
  if ('prefetching' in document.documentElement.dataset) {
    event.preventDefault()
    return
  }
  try {
    const last = Number(sessionStorage.getItem('kma-reloaded-for-update') || 0)
    if (Date.now() - last < 60_000) return
    sessionStorage.setItem('kma-reloaded-for-update', String(Date.now()))
  } catch {
    return // storage blocked: can't guard against a loop, so don't reload
  }
  event.preventDefault()
  window.location.reload()
})

const queryClient = new QueryClient({
  // A saved change marks the invoice, delivery or order open in this tab as
  // being edited, for the others who have it open (utils/presence), and
  // brings the change history on screen up to date.
  mutationCache: new MutationCache({
    onSuccess: () => {
      notePresenceEdit()
      queryClient.invalidateQueries({ queryKey: ['history'] })
    },
  }),
  defaultOptions: {
    // Without a connection a save fails there and then, and says so. Left to
    // its default it waited, unseen, and went through when the signal came
    // back, even one whose form had been closed with Cancel.
    mutations: { networkMode: 'always' },
    queries: {
      staleTime: 30_000,
      // Others' saves arrive within a second (utils/liveUpdates); this is
      // the safety net for when that connection is down, so two people on
      // the same order, Kas Bon or DO still see each other's saves within a
      // minute. Only while the tab is visible, so a page left open in the
      // background costs nothing.
      refetchInterval: 60_000,
      refetchIntervalInBackground: false,
      // One more try for a dropped connection or a server hiccup (5xx), but
      // not for an answer that won't change: a 404 (a record deleted
      // elsewhere) or a 401/403 showed its error a second later than it
      // needed to, after asking again for nothing.
      retry: (failures, error) => {
        const status = error instanceof ApiError ? error.status : undefined
        if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) return false
        return failures < 1
      },
    },
  },
})

// Drawn once the language's strings are in (i18n/config). If they can't be
// fetched, draw anyway: the error and retry screens still work.
const root = ReactDOM.createRoot(document.getElementById('root')!)
i18nReady.finally(() => root.render(
  <React.StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        {/* Outermost safety net, for errors outside the routes' own boundary; recovery
           is a reload. */}
        <ErrorBoundary fullPage>
          <App />
        </ErrorBoundary>
      </QueryClientProvider>
    </BrowserRouter>
  </React.StrictMode>
))
