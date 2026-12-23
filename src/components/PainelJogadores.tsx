import { useEffect, useState, type FormEvent } from 'react'
import { EFEITOS } from '../lib/combate'
import { fichaDaCriacao, resumoDaFicha, type Aparencia, type CriacaoSalva } from '../lib/criacao'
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
import { FichaCompleta } from './FichaCompleta'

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

type Acao = { campo: 'vida' | 'mana' | 'xp' | 'ouro' | 'exaustao'; sinal: 1 | -1; rotulo: string; classe?: string }

const ACOES: Acao[] = [
  { campo: 'vida', sinal: -1, rotulo: 'Dano', classe: 'perigo' },
  { campo: 'vida', sinal: 1, rotulo: 'Cura' },
  { campo: 'mana', sinal: -1, rotulo: 'Mana −' },
  { campo: 'mana', sinal: 1, rotulo: 'Mana +' },
  { campo: 'xp', sinal: 1, rotulo: 'XP +' },
  { campo: 'ouro', sinal: 1, rotulo: 'Ouro +' },
  { campo: 'ouro', sinal: -1, rotulo: 'Ouro −' },
  { campo: 'exaustao', sinal: 1, rotulo: 'Exaustão +' },
  { campo: 'exaustao', sinal: -1, rotulo: 'Exaustão −' },
]

export function PainelJogadores({ campanhaId, grupo, fichas, inventario, catalogo, nomeDoMapa }: PropsJogadores) {
  const [escolhidos, setEscolhidos] = useState<string[]>([])
  const [valor, setValor] = useState(1)
  const [itemId, setItemId] = useState('')
  const [efeitoId, setEfeitoId] = useState('')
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
      // Exaustão anda de um em um.
      p_valor: acao.sinal * (acao.campo === 'exaustao' ? 1 : valor),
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

  async function efeito(ligar: boolean) {
    setErro(null)
    setAviso(null)
    setOcupado(true)
    const { error } = await supabase.rpc('efeito_em_jogadores', {
      p_campanha: campanhaId,
      p_usuarios: escolhidos,
      p_efeito: efeitoId,
      p_ligar: ligar,
    })
    setOcupado(false)
    if (error) setErro(mensagemDeErro(error))
  }

  async function mundo(funcao: string, extra: Record<string, unknown> = {}, pergunta?: string) {
    if (pergunta && !window.confirm(pergunta)) return
    setErro(null)
    setAviso(null)
    setOcupado(true)
    const { data, error } = await supabase.rpc(funcao, { p_campanha: campanhaId, ...extra })
    setOcupado(false)
    if (error) return setErro(mensagemDeErro(error))
    const exaustos = (data as string[] | null) ?? []
    if (funcao === 'dia_de_viagem' && exaustos.length) setAviso(`Ficaram sem mana e ganharam exaustão: ${exaustos.join(', ')}.`)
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
                  boneco={m.boneco}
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
                  {(f.exaustao > 0 || f.descansando) && (
                    <p className="estado-caido">
                      {f.exaustao > 0 && `😓 Exaustão ${f.exaustao} `}
                      {f.descansando && `· descansando (${f.nivel - f.dados_de_vida_usados} dado(s) de vida)`}
                    </p>
                  )}
                  {f.vida === 0 && (
                    <p className="estado-caido">
                      {f.morto
                        ? '💀 Morto'
                        : f.estavel
                          ? '💤 Caído, estável'
                          : `💤 Caído · sucessos ${f.morte_sucessos}/3 · falhas ${f.morte_falhas}/3`}
                    </p>
                  )}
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
                      <FichaDoJogador personagemId={m.personagem_id} nome={m.personagem_nome} jogador={m.usuario} />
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
        <div className="acoes-mundo">
          <button
            type="button"
            className="botao"
            disabled={nada}
            onClick={() => mundo('dia_de_viagem', { p_usuarios: escolhidos, p_extremo: false })}
            title="Gasta 2 de mana. Quem chega a zero ganha exaustão. As refeições do dia voltam."
          >
            Dia de viagem
          </button>
          <button
            type="button"
            className="botao"
            disabled={nada}
            onClick={() => mundo('dia_de_viagem', { p_usuarios: escolhidos, p_extremo: true })}
            title="Clima extremo: gasta 4 de mana."
          >
            Dia extremo
          </button>
          <button
            type="button"
            className="botao"
            disabled={nada}
            onClick={() => mundo('descanso_curto', { p_usuarios: escolhidos })}
            title="1 hora. Recupera metade da mana; cada um pode gastar dados de vida para se curar."
          >
            Descanso curto
          </button>
          <button
            type="button"
            className="botao"
            disabled={nada}
            onClick={() =>
              mundo('descanso_longo', { p_usuarios: escolhidos }, 'Descanso longo (8 horas)? Vida e mana voltam cheias.')
            }
            title="8 horas. Vida e mana cheias, dados de vida de volta, −1 de exaustão."
          >
            Descanso longo
          </button>
          {fichas.some((f) => f.descansando) && (
            <button type="button" className="botao" disabled={ocupado} onClick={() => mundo('terminar_descanso')}>
              Terminar o descanso curto
            </button>
          )}
        </div>
        <div className="acoes-item">
          <select value={efeitoId} onChange={(e) => setEfeitoId(e.target.value)} aria-label="Efeito">
            <option value="">Efeito…</option>
            {EFEITOS.filter((e) => !e.automatico).map((e) => (
              <option key={e.id} value={e.id}>
                {e.icone} {e.nome}
              </option>
            ))}
          </select>
          <button type="button" className="botao" disabled={nada || !efeitoId} onClick={() => efeito(true)}>
            Pôr
          </button>
          <button type="button" className="botao" disabled={nada || !efeitoId} onClick={() => efeito(false)}>
            Tirar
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
/** Para o mestre: a ficha de criação do personagem e como os atributos foram gerados. */
function FichaDoJogador({ personagemId, nome, jogador }: { personagemId: string; nome: string; jogador: string }) {
  const [dados, setDados] = useState<{ criacao: CriacaoSalva | null; aparencia: Aparencia } | null>(null)
  const [inteira, setInteira] = useState(false)

  useEffect(() => {
    supabase
      .from('personagens')
      .select('criacao, aparencia')
      .eq('id', personagemId)
      .maybeSingle()
      .then(({ data }) => setDados({ criacao: data?.criacao ?? null, aparencia: data?.aparencia ?? {} }))
  }, [personagemId])

  useEffect(() => {
    if (!inteira) return
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setInteira(false)
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [inteira])

  if (!dados) return <p className="dica">Carregando ficha…</p>
  const c = dados.criacao
  if (!c) return <p className="dica">Ainda sem ficha de criação.</p>
  const f = fichaDaCriacao(c)
  const metodo = { rolado: 'rolado', padrao: 'padrão', digitado: 'digitado' }[c.metodo]
  return (
    <div className="ficha-do-jogador">
      <p>
        <strong>{resumoDaFicha(c)}</strong> · CA {f.ca}
        <span className={`etiqueta metodo-${c.metodo}`} title="Como os atributos foram gerados">
          {metodo}
        </span>
      </p>
      <button type="button" className="mini" onClick={() => setInteira(true)}>
        ver ficha inteira
      </button>
      {inteira && (
        <div className="janela-fundo" onClick={() => setInteira(false)}>
          <div
            className="janela"
            role="dialog"
            aria-modal="true"
            aria-label={`Ficha de ${nome}`}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="botao janela-fechar" onClick={() => setInteira(false)}>
              Fechar
            </button>
            <FichaCompleta
              nome={nome}
              jogador={jogador}
              escolhas={c.escolhas}
              ficha={f}
              aparencia={dados.aparencia}
              metodo={c.metodo}
            />
          </div>
        </div>
      )}
    </div>
  )
}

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
  const [comida, setComida] = useState(false)
  // Item sendo editado (nulo = criando um novo).
  const [editando, setEditando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  function limpar() {
    setEditando(null)
    setNome('')
    setEspacos(1)
    setDescricao('')
    setComida(false)
  }

  function editar(item: Item) {
    setErro(null)
    setEditando(item.id)
    setNome(item.nome)
    setEspacos(item.espacos)
    setDescricao(item.descricao)
    setComida(item.comida)
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setSalvando(true)
    const dados = { nome: nome.trim(), espacos, descricao: descricao.trim(), comida }
    const { error } = editando
      ? await supabase.from('itens').update(dados).eq('id', editando)
      : await supabase.from('itens').insert({ campanha_id: campanhaId, ...dados })
    setSalvando(false)
    if (error) return setErro(mensagemDeErro(error))
    limpar()
    onMudou()
  }

  async function apagar(item: Item) {
    if (!window.confirm(`Apagar "${item.nome}"? Ele some também das mochilas de quem o carrega.`)) return
    setErro(null)
    const { error } = await supabase.from('itens').delete().eq('id', item.id)
    if (error) setErro(mensagemDeErro(error))
    if (editando === item.id) limpar()
    onMudou()
  }

  return (
    <section className="lado-secao">
      <h2>Itens</h2>
      <p className="dica">Os jogadores só veem os itens que receberem.</p>
      {catalogo.length > 0 && (
        <ul className="lista-mapas">
          {catalogo.map((i) => (
            <li key={i.id} title={i.descricao || undefined} className={i.id === editando ? 'ativo' : undefined}>
              <button type="button" className="link-mapa" onClick={() => editar(i)} title="Editar">
                {i.nome}
              </button>
              <span className="etiqueta">
                {i.comida ? '🍞 ' : ''}
                {i.espacos} esp.
              </span>
              <button type="button" className="mini perigo" onClick={() => apagar(i)} aria-label={`Apagar ${i.nome}`}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {editando && <p className="dica">Editando o item. Quem já o carrega vê a mudança na hora.</p>}
      <form className="form-item" onSubmit={salvar}>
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
        <label className="caixinha">
          <input type="checkbox" checked={comida} onChange={(e) => setComida(e.target.checked)} /> É comida (comer
          recupera 2 de mana, até 2 vezes por dia)
        </label>
        <div className="linha">
          <button className="botao principal" type="submit" disabled={salvando || !nome.trim()}>
            {salvando ? 'Salvando…' : editando ? 'Salvar item' : 'Criar item'}
          </button>
          {editando && (
            <button className="botao" type="button" onClick={limpar}>
              Cancelar
            </button>
          )}
        </div>
      </form>
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}
