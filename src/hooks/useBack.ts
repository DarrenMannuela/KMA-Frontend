import { useLocation, useNavigate } from 'react-router-dom'

/** A print page's Back: the page before it, or `fallback` when the page was
 *  opened straight from a link or refreshed (there's no page before it then,
 *  and going back would leave the app). */
export function useBack(fallback: string) {
  const navigate = useNavigate()
  const location = useLocation()
  return () => (location.key === 'default' ? navigate(fallback) : navigate(-1))
}
