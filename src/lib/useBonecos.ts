import { useEffect, useState } from 'react'
import { carregarBonecos, type Boneco } from './bonecos'

/** Lista dos bonecos, carregada uma vez. Fica vazia até chegar. */
export function useBonecos() {
  const [mapa, setMapa] = useState<Map<string, Boneco> | null>(null)
  useEffect(() => {
    let vivo = true
    void carregarBonecos().then((m) => vivo && setMapa(m))
    return () => {
      vivo = false
    }
  }, [])
  return mapa
}

