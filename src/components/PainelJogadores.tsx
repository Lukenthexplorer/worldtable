import { useState, type FormEvent } from 'react'
import { mensagemDeErro } from '../lib/erros'
import {
  MOCHILAS,
  espacosOcupados,
  formatarOuro,
  mochila,
  podeSubir,
  type Ficha,
  type Item,
  type ItemNaMochila,
  type TipoMochila,
} from '../lib/ficha'
import { supabase } from '../lib/supabase'
import type { MembroDoGrupo } from '../lib/tipos'
import { Barra, BarraDeXp, Mochila, RetratoComMoldura } from './Ficha'

// ---------------------------------------------------------------------
// Jogadores: um cartão por pessoa e as ações do mestre
// ---------------------------------------------------------------------
interface PropsJogadores {
  campanhaId: string
  grupo: MembroDoGrupo[]
  fichas: Ficha[]
  inventario: ItemNaMochila[]
  catalogo: Item[]
  nomeDoMapa: (mapaId: string | null) => string | undefined
}

type Acao = { campo: 'vida' | 'mana' | 'xp' | 'ouro'; sinal: 1 | -1; rotulo: string; classe?: string }

const ACOES: Acao[] = [
  { campo: 'vida', sinal: -1, rotulo: 'Dano', classe: 'perigo' },
  { campo: 'vida', sinal: 1, rotulo: 'Cura' },
  { campo: 'mana', sinal: -1, rotulo: 'Mana −' },
  { campo: 'mana', sinal: 1, rotulo: 'Mana +' },
  { campo: 'xp', sinal: 1, rotulo: 'XP +' },
  { campo: 'ouro', sinal: 1, rotulo: 'Ouro +' },
  { campo: 'ouro', sinal: -1, rotulo: 'Ouro −' },
]

export function PainelJogadores({ campanhaId, grupo, fichas, inventario, catalogo, nomeDoMapa }: PropsJogadores) {
  const [escolhidos, setEscolhidos] = useState<string[]>([])
  const [valor, setValor] = useState(1)
  const [itemId, setItemId] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  if (grupo.length === 0)
    return (
      <section className="lado-secao">
        <h2>Jogadores</h2>
        <p className="dica">Ninguém entrou ainda.</p>
      </section>
    )

  const fichaDe = (id: string) => fichas.find((f) => f.usuario_id === id)
  const todos = escolhidos.length === grupo.length

  function alternar(id: string) {
    setEscolhidos((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]))
  }

  async function aplicar(acao: Acao) {
    setErro(null)
    setAviso(null)
    setOcupado(true)
    const { error } = await supabase.rpc('ajustar_ficha', {
      p_campanha: campanhaId,
      p_usuarios: escolhidos,
      p_campo: acao.campo,
      p_valor: acao.sinal * valor,
    })
    setOcupado(false)
    if (error) setErro(mensagemDeErro(error))
  }

  async function darItem() {
    setErro(null)
    setAviso(null)
    setOcupado(true)
    const { data, error } = await supabase.rpc('dar_item', {
      p_campanha: campanhaId,
      p_usuarios: escolhidos,
      p_item: itemId,
    })
    setOcupado(false)
    if (error) return setErro(mensagemDeErro(error))
    const semEspaco = (data as string[] | null) ?? []
    if (semEspaco.length > 0) setAviso(`Não coube na mochila de: ${semEspaco.join(', ')}.`)
  }

  const nada = escolhidos.length === 0 || ocupado

  return (
    <section className="lado-secao">
      <h2>Jogadores</h2>
      <ul className="cartoes-jogadores">
        {grupo.map((m) => {
          const f = fichaDe(m.usuario_id)
          const escolhido = escolhidos.includes(m.usuario_id)
          return (
            <li key={m.usuario_id} className={`cartao-jogador${escolhido ? ' escolhido' : ''}`}>
              <label className="cartao-topo">
                <input type="checkbox" checked={escolhido} onChange={() => alternar(m.usuario_id)} />
                <RetratoComMoldura
                  caminho={m.retrato_caminho}
                  nome={m.personagem_nome}
                  nivel={f?.nivel ?? 1}
                  tamanho={44}
                />
                <span className="cartao-nome">
                  <strong>{m.personagem_nome}</strong>
                  <small>
                    {m.usuario} · {nomeDoMapa(m.mapa_id) ?? 'lugar nenhum'}
                  </small>
                </span>
              </label>
              {f && (
                <>
                  <Barra tipo="vida" atual={f.vida} max={f.vida_max} />
                  <Barra tipo="mana" atual={f.mana} max={f.mana_max} />
                  <BarraDeXp ficha={f} />
                  <div className="cartao-rodape">
                    <span>
                      {formatarOuro(f.ouro)} ouro · {espacosOcupados(inventario, m.usuario_id)}/
                      {mochila(f.mochila).espacos} espaços
                    </span>
                    {podeSubir(f) && <span className="etiqueta subir">pode subir de nível</span>}
                    <button
                      type="button"
                      className="mini"
                      onClick={() => setAberto(aberto === m.usuario_id ? null : m.usuario_id)}
                    >
                      {aberto === m.usuario_id ? 'fechar' : 'ficha'}
                    </button>
                  </div>
                  {aberto === m.usuario_id && (
                    <div className="cartao-ficha">
                      <EditarFicha key={`${f.nivel}-${f.vida_max}-${f.mochila}`} campanhaId={campanhaId} ficha={f} />
                      <Mochila ficha={f} itens={inventario} souMestre />
                    </div>
                  )}
                </>
              )}
            </li>
          )
        })}
      </ul>

      <div className="acoes-mestre">
        <div className="acoes-quem">
          <span>{escolhidos.length === 0 ? 'Marque quem recebe' : `${escolhidos.length} marcado(s)`}</span>
          <button
            type="button"
            className="mini"
            onClick={() => setEscolhidos(todos ? [] : grupo.map((m) => m.usuario_id))}
          >
            {todos ? 'nenhum' : 'grupo todo'}
          </button>
        </div>
        <label className="acoes-valor">
          Quanto
          <input
            type="number"
            min={1}
            max={100000}
            value={valor}
            onChange={(e) => setValor(Math.max(1, Math.min(100000, Math.floor(Number(e.target.value)) || 1)))}
          />
        </label>
        <div className="acoes-botoes">
          {ACOES.map((a) => (
            <button
              key={a.rotulo}
              type="button"
              className={`botao${a.classe ? ` ${a.classe}` : ''}`}
              disabled={nada}
              onClick={() => aplicar(a)}
            >
              {a.rotulo}
            </button>
          ))}
        </div>
        <div className="acoes-item">
          <select value={itemId} onChange={(e) => setItemId(e.target.value)} aria-label="Item para dar">
            <option value="">{catalogo.length === 0 ? 'Crie itens abaixo' : 'Dar item…'}</option>
            {catalogo.map((i) => (
              <option key={i.id} value={i.id}>
                {i.nome} ({i.espacos})
              </option>
            ))}
          </select>
          <button type="button" className="botao principal" disabled={nada || !itemId} onClick={darItem}>
            Dar
          </button>
        </div>
        {aviso && <p className="aviso">{aviso}</p>}
        {erro && <p className="erro">{erro}</p>}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------
// Nível, vida máxima e mochila de um jogador
// ---------------------------------------------------------------------
function EditarFicha({ campanhaId, ficha }: { campanhaId: string; ficha: Ficha }) {
  const [nivel, setNivel] = useState(ficha.nivel)
  const [vidaMax, setVidaMax] = useState(ficha.vida_max)
  const [tipo, setTipo] = useState<TipoMochila>(ficha.mochila)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const mudou = nivel !== ficha.nivel || vidaMax !== ficha.vida_max || tipo !== ficha.mochila

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setSalvando(true)
    const { error } = await supabase.rpc('definir_ficha', {
      p_campanha: campanhaId,
      p_usuario: ficha.usuario_id,
      p_nivel: nivel,
      p_vida_max: vidaMax,
      p_mochila: tipo,
    })
    setSalvando(false)
    if (error) setErro(mensagemDeErro(error))
  }

  return (
    <form className="editar-ficha" onSubmit={salvar}>
      <label>
        Nível
        <input
          type="number"
          min={1}
          max={20}
          value={nivel}
          onChange={(e) => setNivel(Math.max(1, Math.min(20, Math.floor(Number(e.target.value)) || 1)))}
        />
      </label>
      <label>
        Vida máx.
        <input
          type="number"
          min={1}
          max={999}
          value={vidaMax}
          onChange={(e) => setVidaMax(Math.max(1, Math.min(999, Math.floor(Number(e.target.value)) || 1)))}
        />
      </label>
      <label className="largo">
        Mochila
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoMochila)}>
          {MOCHILAS.map((m) => (
            <option key={m.tipo} value={m.tipo}>
              {m.nome} ({m.espacos})
            </option>
          ))}
        </select>
      </label>
      <button className="botao principal largo" type="submit" disabled={!mudou || salvando}>
        {salvando ? 'Salvando…' : 'Salvar ficha'}
      </button>
      {erro && <p className="erro largo">{erro}</p>}
    </form>
  )
}

// ---------------------------------------------------------------------
// Catálogo de itens da campanha (só o mestre vê)
// ---------------------------------------------------------------------
export function CatalogoDeItens({
  campanhaId,
  catalogo,
  onMudou,
}: {
  campanhaId: string
  catalogo: Item[]
  onMudou: () => void
}) {
  const [nome, setNome] = useState('')
  const [espacos, setEspacos] = useState(1)
  const [descricao, setDescricao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  async function criar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setSalvando(true)
    const { error } = await supabase
      .from('itens')
      .insert({ campanha_id: campanhaId, nome: nome.trim(), espacos, descricao: descricao.trim() })
    setSalvando(false)
    if (error) return setErro(mensagemDeErro(error))
    setNome('')
    setEspacos(1)
    setDescricao('')
    onMudou()
  }

  async function apagar(item: Item) {
    if (!window.confirm(`Apagar "${item.nome}"? Ele some também das mochilas de quem o carrega.`)) return
    setErro(null)
    const { error } = await supabase.from('itens').delete().eq('id', item.id)
    if (error) setErro(mensagemDeErro(error))
    onMudou()
  }

  return (
    <section className="lado-secao">
      <h2>Itens</h2>
      <p className="dica">Os jogadores só veem os itens que receberem.</p>
      {catalogo.length > 0 && (
        <ul className="lista-mapas">
          {catalogo.map((i) => (
            <li key={i.id} title={i.descricao || undefined}>
              <span className="link-mapa">{i.nome}</span>
              <span className="etiqueta">{i.espacos} esp.</span>
              <button type="button" className="mini perigo" onClick={() => apagar(i)} aria-label={`Apagar ${i.nome}`}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="form-item" onSubmit={criar}>
        <div className="linha">
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome do item"
            maxLength={60}
            aria-label="Nome do item"
          />
          <select value={espacos} onChange={(e) => setEspacos(Number(e.target.value))} aria-label="Espaços">
            <option value={1}>1 espaço</option>
            <option value={2}>2 espaços</option>
            <option value={3}>3 espaços</option>
          </select>
        </div>
        <textarea
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="Descrição (opcional)"
        />
        <button className="botao principal" type="submit" disabled={salvando || !nome.trim()}>
          {salvando ? 'Criando…' : 'Criar item'}
        </button>
      </form>
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}
