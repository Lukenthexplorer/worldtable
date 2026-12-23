import { useEffect, useState } from 'react'
import { caixaDeDados, notacao } from '../lib/dados3d'
import { mensagemDeErro } from '../lib/erros'
import { supabase } from '../lib/supabase'
import type { Rolagem } from '../lib/tipos'

const FACES = [4, 6, 8, 10, 12, 20, 100] as const

interface Props {
  campanhaId: string
  rolagens: Rolagem[]
}

/** Painel para rolar dados. O resultado vem do servidor; ninguém escolhe o número. */
export function Dados({ campanhaId, rolagens }: Props) {
  const [quantidade, setQuantidade] = useState(1)
  const [bonus, setBonus] = useState(0)
  const [rolando, setRolando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function rolar(faces: number) {
    setErro(null)
    setRolando(true)
    const { error } = await supabase.rpc('rolar', {
      p_campanha: campanhaId,
      p_quantidade: quantidade,
      p_faces: faces,
      p_bonus: bonus,
    })
    setRolando(false)
    if (error) setErro(mensagemDeErro(error))
    // O resultado chega pelo canal da campanha, para todos ao mesmo tempo.
  }

  return (
    <section className="lado-secao">
      <h2>Dados</h2>
      <div className="dados-opcoes">
        <label className="campo-mini">
          <span>Quantos</span>
          <input
            type="number"
            min={1}
            max={20}
            value={quantidade}
            onChange={(e) => setQuantidade(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
          />
        </label>
        <label className="campo-mini">
          <span>Bônus</span>
          <input
            type="number"
            min={-99}
            max={99}
            value={bonus}
            onChange={(e) => setBonus(Math.max(-99, Math.min(99, Number(e.target.value) || 0)))}
          />
        </label>
      </div>
      <div className="dados-botoes">
        {FACES.map((f) => (
          <button key={f} type="button" className="botao dado" disabled={rolando} onClick={() => rolar(f)}>
            d{f}
          </button>
        ))}
      </div>
      {erro && <p className="erro">{erro}</p>}

      <ol className="dados-historico" aria-label="Últimas rolagens">
        {rolagens.slice(0, 15).map((r) => (
          <li key={r.id}>
            <strong>{r.autor}</strong> {r.expressao}: <span className="total">{r.secreta ? '?' : r.total}</span>
            {r.secreta ? (
              <small> (em segredo)</small>
            ) : (
              <small>
                {' '}
                [{r.dados.join(', ')}]{r.bonus ? (r.bonus > 0 ? ` +${r.bonus}` : ` ${r.bonus}`) : ''}
              </small>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

/**
 * Rolagem em destaque: os dados 3D rolam por cima do mapa e caem no resultado
 * que o servidor sorteou; depois aparece o total.
 * Com "reduzir movimento" ligado no sistema, mostra só o total.
 */
export function RolagemAnimada({ rolagem }: { rolagem: Rolagem | null }) {
  const [visivel, setVisivel] = useState<Rolagem | null>(null)

  useEffect(() => {
    if (!rolagem) return
    let cancelado = false
    const timers: number[] = []
    const depois = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms))

    const mostrarTotal = () => {
      if (cancelado) return
      setVisivel(rolagem)
      depois(3000, () => setVisivel((v) => (v === rolagem ? null : v)))
    }

    const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const faces = rolagem.faces ?? (Number(rolagem.expressao.split('d')[1]?.split(/[+-]/)[0]) || 20)

    depois(0, () => setVisivel(null))
    if (semMovimento) {
      depois(0, mostrarTotal)
    } else {
      caixaDeDados(ID_DA_CENA)
        .then(async (caixa) => {
          if (cancelado) return
          // Secreta: os dados caem em qualquer número; o resultado de verdade fica com o mestre.
          await caixa.roll(rolagem.secreta ? `${rolagem.dados.length}d${faces}` : notacao(faces, rolagem.dados))
          if (cancelado) return
          mostrarTotal()
          depois(3200, () => caixa.clearDice())
        })
        .catch((e) => {
          console.warn('Dados 3D indisponíveis:', e)
          mostrarTotal()
        })
    }

    return () => {
      cancelado = true
      timers.forEach((t) => window.clearTimeout(t))
    }
  }, [rolagem])

  return (
    <>
      <div id={ID_DA_CENA} className="cena-dados" aria-hidden="true" />
      {visivel && (
        <div className="rolagem-destaque" role="status" aria-live="polite">
          <span className="rolagem-autor">{visivel.autor}</span>
          <span className="rolagem-expressao">{visivel.expressao}</span>
          <span className="rolagem-total">{visivel.secreta ? '?' : visivel.total}</span>
          {visivel.detalhe && <strong className="rolagem-detalhe">{visivel.detalhe}</strong>}
          {visivel.secreta ? (
            <small>rolagem secreta</small>
          ) : (
            <small>
              [{visivel.dados.join(', ')}]
              {visivel.bonus ? (visivel.bonus > 0 ? ` +${visivel.bonus}` : ` ${visivel.bonus}`) : ''}
            </small>
          )}
        </div>
      )}
    </>
  )
}

const ID_DA_CENA = 'cena-dos-dados'
