import { useEffect, useRef, useState } from 'react'
import { mensagemDeErro } from '../lib/erros'
import {
  espacosOcupados,
  faixaDeXp,
  formatarOuro,
  mochila,
  moldura,
  podeSubir,
  type Ficha,
  type ItemNaMochila,
} from '../lib/ficha'
import { supabase } from '../lib/supabase'
import { Retrato } from './Retrato'

// ---------------------------------------------------------------------
// Barra de vida, mana ou XP
// ---------------------------------------------------------------------
interface PropsBarra {
  tipo: 'vida' | 'mana' | 'xp'
  atual: number
  max: number
  /** Texto dentro da barra. Por padrão, "atual / max". */
  texto?: string
  fina?: boolean
}

export function Barra({ tipo, atual, max, texto, fina }: PropsBarra) {
  const ref = useRef<HTMLDivElement>(null)
  const anterior = useRef(atual)
  const pct = max > 0 ? Math.max(0, Math.min(100, (atual / max) * 100)) : 0

  // Pisca quando o valor cai (dano) ou sobe (cura). Mexe só na classe, sem re-render.
  useEffect(() => {
    const el = ref.current
    const antes = anterior.current
    anterior.current = atual
    if (!el || antes === atual) return
    const classe = atual < antes ? 'caiu' : 'subiu'
    el.classList.remove('caiu', 'subiu')
    void el.offsetWidth
    el.classList.add(classe)
  }, [atual])

  return (
    <div
      ref={ref}
      className={`barra barra-${tipo}${fina ? ' fina' : ''}`}
      role="meter"
      aria-label={tipo}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={atual}
    >
      <div className="barra-cheia" style={{ width: `${pct}%` }} />
      {!fina && <span className="barra-texto">{texto ?? `${atual} / ${max}`}</span>}
    </div>
  )
}

/** XP dentro do nível atual: começa vazia a cada nível. */
export function BarraDeXp({ ficha, fina }: { ficha: Ficha; fina?: boolean }) {
  const { de, ate } = faixaDeXp(ficha.nivel)
  if (ate === null) return <Barra tipo="xp" atual={1} max={1} texto={`${ficha.xp} XP · nível máximo`} fina={fina} />
  return (
    <Barra
      tipo="xp"
      atual={Math.min(ficha.xp, ate) - de}
      max={ate - de}
      texto={`${ficha.xp} / ${ate} XP`}
      fina={fina}
    />
  )
}

/** Retrato com a moldura da faixa de nível. */
export function RetratoComMoldura(props: {
  caminho: string | null
  boneco?: string | null
  nome: string
  nivel: number
  tamanho: number
  /** XP completo: a moldura pulsa. */
  pulsando?: boolean
}) {
  const m = moldura(props.nivel)
  return (
    <div
      className={`moldura moldura-${m.classe}${props.pulsando ? ' pulsando' : ''}`}
      title={props.pulsando ? 'XP completo: pode subir de nível' : `Moldura: ${m.nome}`}
    >
      <Retrato caminho={props.caminho} boneco={props.boneco} nome={props.nome} tamanho={props.tamanho} />
      <span className="moldura-nivel">{props.nivel}</span>
    </div>
  )
}

// ---------------------------------------------------------------------
// Topo do jogador: retrato, barras, nível e XP
// ---------------------------------------------------------------------
interface PropsTopo {
  ficha: Ficha
  nome: string
  retrato: string | null
  boneco?: string | null
  /** Abre o livro do personagem. */
  onLivro?: () => void
  /** Páginas novas no livro. */
  novas?: number
}

export function TopoJogador({ ficha, nome, retrato, boneco, onLivro, novas = 0 }: PropsTopo) {
  const subir = podeSubir(ficha)
  return (
    <div className="topo-jogador">
      <button
        type="button"
        className="topo-retrato"
        onClick={onLivro}
        aria-label={`Abrir o livro de ${nome}${novas ? ` (${novas} página nova)` : ''}`}
      >
        <RetratoComMoldura caminho={retrato} boneco={boneco} nome={nome} nivel={ficha.nivel} tamanho={84} pulsando={subir} />
      </button>
      <div className="topo-barras">
        <strong className="topo-nome">{nome}</strong>
        <Barra tipo="vida" atual={ficha.vida} max={ficha.vida_max} />
        <Barra tipo="mana" atual={ficha.mana} max={ficha.mana_max} />
        <BarraDeXp ficha={ficha} />
        {onLivro && (
          <button type="button" className={`botao-livro${novas ? ' tem-novas' : ''}`} onClick={onLivro}>
            Livro{novas > 0 && <span className="marcador-novas">{novas}</span>}
          </button>
        )}
        {subir && <span className="topo-subir">XP completo: o mestre sobe o seu nível</span>}
        {ficha.exaustao > 0 && (
          <span className="topo-exaustao" title="−2 por nível nos testes de d20 e −1,5 m de deslocamento por nível. Seis níveis matam.">
            😓 Exaustão {ficha.exaustao}
          </span>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------
// Mochila: espaços, itens e o lado do ouro
// ---------------------------------------------------------------------
interface PropsMochila {
  ficha: Ficha
  itens: ItemNaMochila[]
  /** Quem está olhando é o mestre (pode tirar) ou o dono (pode largar). */
  souMestre: boolean
}

export function Mochila({ ficha, itens, souMestre }: PropsMochila) {
  const [aberto, setAberto] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const meus = itens.filter((i) => i.usuario_id === ficha.usuario_id)
  const tipo = mochila(ficha.mochila)
  const usados = espacosOcupados(itens, ficha.usuario_id)
  const livres = Math.max(0, tipo.espacos - usados)
  const selecionado = meus.find((i) => i.id === aberto) ?? null

  async function tirar(i: ItemNaMochila) {
    const pergunta = souMestre ? `Tirar "${i.item.nome}" deste personagem?` : `Largar "${i.item.nome}"? Ele some da mochila.`
    if (!window.confirm(pergunta)) return
    setErro(null)
    const { error } = await supabase.from('inventario').delete().eq('id', i.id)
    if (error) setErro(mensagemDeErro(error))
    else setAberto(null)
  }

  async function comer(i: ItemNaMochila) {
    setErro(null)
    const { error } = await supabase.rpc('comer', { p_inventario: i.id })
    if (error) setErro(mensagemDeErro(error))
    else setAberto(null)
  }

  return (
    <div className="mochila">
      <div className="mochila-cabeca">
        <span>{tipo.nome}</span>
        <small>
          {usados} / {tipo.espacos} espaços
        </small>
      </div>
      <div className="mochila-corpo">
        <div className="espaco-ouro" title="Moedas de ouro">
          <span className="moeda" aria-hidden="true" />
          <strong>{formatarOuro(ficha.ouro)}</strong>
          <small>ouro</small>
        </div>
        <div className="mochila-espacos">
          {meus.map((i) => (
            <button
              key={i.id}
              type="button"
              className={`espaco item${i.id === aberto ? ' aberto' : ''}`}
              style={{ gridColumn: `span ${i.item.espacos}` }}
              onClick={() => setAberto(i.id === aberto ? null : i.id)}
              title={i.item.nome}
            >
              {i.item.nome}
            </button>
          ))}
          {Array.from({ length: livres }, (_, n) => (
            <span key={`livre-${n}`} className="espaco livre" />
          ))}
        </div>
      </div>
      {selecionado && (
        <div className="item-detalhe">
          <strong>{selecionado.item.nome}</strong>
          <small>
            {selecionado.item.espacos} {selecionado.item.espacos === 1 ? 'espaço' : 'espaços'}
          </small>
          {selecionado.item.descricao && <p>{selecionado.item.descricao}</p>}
          {!souMestre && selecionado.item.comida && (
            <button type="button" className="mini" onClick={() => comer(selecionado)} disabled={ficha.refeicoes >= 2}>
              {ficha.refeicoes >= 2 ? 'já comeu duas vezes hoje' : `comer (+2 mana · ${ficha.refeicoes}/2 hoje)`}
            </button>
          )}
          <button type="button" className="mini perigo" onClick={() => tirar(selecionado)}>
            {souMestre ? 'tirar do personagem' : 'largar'}
          </button>
        </div>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
