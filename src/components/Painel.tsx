import type { ReactNode } from 'react'
import { Link } from 'react-router'

interface Props {
  titulo: string
  voltarPara?: string
  largo?: boolean
  children: ReactNode
}

/** Moldura padrão das telas do menu. */
export function Painel({ titulo, voltarPara, largo, children }: Props) {
  return (
    <main className={`painel${largo ? ' painel-largo' : ''}`}>
      {voltarPara && (
        <Link className="voltar" to={voltarPara}>
          ← Voltar
        </Link>
      )}
      <h1 className="painel-titulo">{titulo}</h1>
      {children}
    </main>
  )
}
