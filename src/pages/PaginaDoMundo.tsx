import { useNavigate } from 'react-router'
import { MapaDoMundo } from '../components/MapaDoMundo'

/** O mapa do mundo fora de uma campanha (pelo menu). */
export function PaginaDoMundo() {
  const navegar = useNavigate()
  return <MapaDoMundo onFechar={() => navegar('/menu')} />
}
