import { useState } from 'react'
import { caixaDoCorpo, GRUPOS_DE_GENTE, urlDaFolha } from '../lib/bonecos'
import { useBonecos } from '../lib/useBonecos'

interface Props {
  id: string | null | undefined
  /** Lado do quadrado, em px. */
  tamanho?: number
  nome?: string
  className?: string
}

/** Um boneco recortado da folha, em pixel art nítido, num quadrado. */
export function Boneco({ id, tamanho = 64, nome, className }: Props) {
  const bonecos = useBonecos()
  const b = id ? bonecos?.get(id) : undefined
  if (!b) return <span className={`boneco boneco-vazio ${className ?? ''}`} style={{ width: tamanho, height: tamanho }} />
  const [cx, cy, lado] = caixaDoCorpo(b)
  const escala = tamanho / lado
  return (
    <span
      className={`boneco ${className ?? ''}`}
      role="img"
      aria-label={nome ?? b.nome}
      title={nome ?? b.nome}
      style={{
        width: tamanho,
        height: tamanho,
        backgroundImage: `url(${urlDaFolha(b)})`,
        backgroundPosition: `${-(b.x + cx) * escala}px ${-(b.y + cy) * escala}px`,
        backgroundSize: `${b.fw * escala}px auto`,
      }}
    />
  )
}

interface PropsEscolha {
  valor: string | null | undefined
  onEscolher: (id: string) => void
  /** Grupo aberto primeiro. */
  grupoInicial?: string
  /** Só estes grupos (o jogador vê gente; o mestre, tudo). */
  grupos?: string[]
}

/** Grade para escolher um boneco, por grupo e por nome. */
export function EscolherBoneco({ valor, onEscolher, grupoInicial, grupos }: PropsEscolha) {
  const bonecos = useBonecos()
  const atual = valor ? bonecos?.get(valor) : undefined
  const todos = GRUPOS_DE_GENTE.filter((g) => !grupos || grupos.includes(g))
  const [grupo, setGrupo] = useState(grupoInicial ?? atual?.grupo ?? todos[0])
  const [busca, setBusca] = useState('')
  if (!bonecos) return <p className="dica">Carregando os bonecos…</p>
  const termo = busca.trim().toLowerCase()
  const lista = [...bonecos.values()].filter((b) =>
    termo ? todos.includes(b.grupo) && b.nome.toLowerCase().includes(termo) : b.grupo === grupo,
  )
  return (
    <div className="escolher-boneco">
      <div className="chips" role="tablist" aria-label="Grupos de bonecos">
        {todos.map((g) => (
          <button
            key={g}
            type="button"
            role="tab"
            aria-selected={!termo && g === grupo}
            className={`chip${!termo && g === grupo ? ' ativo' : ''}`}
            onClick={() => {
              setBusca('')
              setGrupo(g)
            }}
          >
            {g}
          </button>
        ))}
      </div>
      <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar pelo nome" aria-label="Procurar boneco" />
      <div className="grade-bonecos">
        {lista.map((b) => (
          <button
            key={b.id}
            type="button"
            className={`opcao-boneco${b.id === valor ? ' ativo' : ''}`}
            aria-pressed={b.id === valor}
            onClick={() => onEscolher(b.id)}
          >
            <Boneco id={b.id} tamanho={72} />
            <small>{b.nome}</small>
          </button>
        ))}
        {lista.length === 0 && <p className="dica">Nenhum boneco com esse nome.</p>}
      </div>
    </div>
  )
}
