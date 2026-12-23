import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

/** Botão ⓘ que abre um balão curto explicando uma regra. */
export function Dica({ children, titulo = 'O que é isso?' }: { children: ReactNode; titulo?: string }) {
  const [aberta, setAberta] = useState(false)
  const caixa = useRef<HTMLSpanElement>(null)
  const id = useId()

  useEffect(() => {
    if (!aberta) return
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberta(false)
    }
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAberta(false)
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fora)
      document.removeEventListener('keydown', tecla)
    }
  }, [aberta])

  return (
    <span className="dica-caixa" ref={caixa}>
      <button
        type="button"
        className="dica-botao"
        aria-label={titulo}
        aria-expanded={aberta}
        aria-controls={id}
        onClick={() => setAberta((a) => !a)}
      >
        i
      </button>
      {aberta && (
        <span className="dica-balao" id={id} role="note">
          {children}
        </span>
      )}
    </span>
  )
}
