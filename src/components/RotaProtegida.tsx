import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../lib/auth'

/** Só deixa passar quem está logado; os outros voltam para a tela inicial. */
export function RotaProtegida() {
  const { carregando, sessao } = useAuth()
  if (carregando) return <p className="carregando">Carregando…</p>
  if (!sessao) return <Navigate to="/" replace />
  return <Outlet />
}
