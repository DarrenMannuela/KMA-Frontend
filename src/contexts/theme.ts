import { createContext, useContext } from 'react'

/* Light or dark: the context ThemeProvider (ThemeContext.tsx) fills, and the
 * hook that reads it, apart from the provider for React's fast refresh. */

export type Theme = 'light' | 'dark'

export const ThemeContext = createContext<{ theme: Theme; toggleTheme: () => void } | null>(null)

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider')
  return ctx
}
