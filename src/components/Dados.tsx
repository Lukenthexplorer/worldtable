import { useEffect, useState } from 'react'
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
            <strong>{r.autor}</strong> {r.expressao}: <span className="total">{r.total}</span>
            <small>
              {' '}
              [{r.dados.join(', ')}]{r.bonus ? (r.bonus > 0 ? ` +${r.bonus}` : ` ${r.bonus}`) : ''}
            </small>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Rolagem em destaque no meio da tela, com os números girando antes do resultado. */
export function RolagemAnimada({ rolagem }: { rolagem: Rolagem | null }) {
  const [visivel, setVisivel] = useState<Rolagem | null>(null)
  const [girando, setGirando] = useState<number | null>(null)

  useEffect(() => {
    if (!rolagem) return
    const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const faces = Number(rolagem.expressao.split('d')[1]?.split(/[+-]/)[0]) || 20
    const maximo = rolagem.dados.length * faces + rolagem.bonus
    const minimo = rolagem.dados.length + rolagem.bonus

    let giro: number | undefined
    const inicio = window.setTimeout(() => {
      setVisivel(rolagem)
      if (!semMovimento) {
        setGirando(minimo)
        giro = window.setInterval(() => {
          setGirando(minimo + Math.floor(Math.random() * (maximo - minimo + 1)))
        }, 60)
      }
    }, 0)
    const parar = window.setTimeout(() => {
      window.clearInterval(giro)
      setGirando(null)
    }, semMovimento ? 0 : 800)
    const sumir = window.setTimeout(() => setVisivel(null), 3200)

    return () => {
      window.clearTimeout(inicio)
      window.clearInterval(giro)
      window.clearTimeout(parar)
      window.clearTimeout(sumir)
    }
  }, [rolagem])

  if (!visivel) return null
  return (
    <div className="rolagem-destaque" role="status" aria-live="polite">
      <span className="rolagem-autor">{visivel.autor}</span>
      <span className="rolagem-expressao">{visivel.expressao}</span>
      <span className={`rolagem-total${girando !== null ? ' girando' : ''}`}>{girando ?? visivel.total}</span>
      {girando === null && (
        <small>
          [{visivel.dados.join(', ')}]
          {visivel.bonus ? (visivel.bonus > 0 ? ` +${visivel.bonus}` : ` ${visivel.bonus}`) : ''}
        </small>
      )}
    </div>
  )
}
