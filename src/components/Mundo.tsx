import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { FichaCalculada } from '../lib/criacao'
import { comSinal } from '../lib/criacao'
import { mensagemDeErro } from '../lib/erros'
import { formatarOuro, type Ficha, type Item } from '../lib/ficha'
import { supabase } from '../lib/supabase'
import type { Mapa } from '../lib/tipos'

// ---------------------------------------------------------------------
// Lojas (mestre): criar, abrir para quem está no mapa, preços e estoque
// ---------------------------------------------------------------------
interface Loja {
  id: string
  campanha_id: string
  mapa_id: string | null
  nome: string
  aberta: boolean
}

interface ItemDaLoja {
  id: string
  loja_id: string
  item_id: string
  preco: number
  estoque: number | null
}

interface PropsLojas {
  campanhaId: string
  mapas: Mapa[]
  mapaVisto: string | null
  catalogo: Item[]
  versao: number
}

export function PainelLojas({ campanhaId, mapas, mapaVisto, catalogo, versao }: PropsLojas) {
  const [lojas, setLojas] = useState<Loja[]>([])
  const [itens, setItens] = useState<ItemDaLoja[]>([])
  const [nome, setNome] = useState('')
  const [aberta, setAberta] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const { data } = await supabase.from('lojas').select('*').eq('campanha_id', campanhaId).order('criado_em')
    const lista = (data ?? []) as Loja[]
    setLojas(lista)
    if (lista.length) {
      const r = await supabase.from('loja_itens').select('*').in('loja_id', lista.map((l) => l.id))
      setItens((r.data ?? []) as ItemDaLoja[])
    } else setItens([])
  }, [campanhaId])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- busca de dados
    void carregar()
  }, [carregar, versao])

  async function chamar(promessa: PromiseLike<{ error: unknown }>) {
    setErro(null)
    const { error } = await promessa
    if (error) setErro(mensagemDeErro(error))
    void carregar()
  }

  async function criar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    await chamar(supabase.from('lojas').insert({ campanha_id: campanhaId, nome: nome.trim(), mapa_id: mapaVisto }))
    setNome('')
  }

  const nomeDoItem = (id: string) => catalogo.find((i) => i.id === id)?.nome ?? '?'

  return (
    <section className="lado-secao">
      <h2>Lojas</h2>
      <p className="dica">Uma loja aberta aparece para quem está no mapa dela. Comprar desconta o ouro na hora.</p>
      <ul className="lista-lojas">
        {lojas.map((l) => {
          const daLoja = itens.filter((i) => i.loja_id === l.id)
          return (
            <li key={l.id}>
              <div className="loja-cabeca">
                <button type="button" className="link-mapa" onClick={() => setAberta(aberta === l.id ? null : l.id)}>
                  {l.nome}
                </button>
                <span className={`etiqueta${l.aberta ? ' subir' : ''}`}>{l.aberta ? 'aberta' : 'fechada'}</span>
              </div>
              {aberta === l.id && (
                <div className="loja-editor">
                  <div className="cena-linha">
                    <select
                      value={l.mapa_id ?? ''}
                      onChange={(e) => chamar(supabase.from('lojas').update({ mapa_id: e.target.value || null }).eq('id', l.id))}
                      aria-label="Mapa da loja"
                    >
                      <option value="">Sem mapa</option>
                      {mapas.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nome}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={`mini${l.aberta ? ' ativo' : ''}`}
                      onClick={() => chamar(supabase.from('lojas').update({ aberta: !l.aberta }).eq('id', l.id))}
                      disabled={!l.mapa_id}
                    >
                      {l.aberta ? 'fechar a loja' : 'abrir a loja'}
                    </button>
                  </div>
                  <ul className="loja-itens">
                    {daLoja.map((i) => (
                      <li key={i.id}>
                        <span>{nomeDoItem(i.item_id)}</span>
                        <label className="campo-mini em-linha">
                          <span>ouro</span>
                          <input
                            type="number"
                            min={0}
                            defaultValue={i.preco}
                            onBlur={(e) =>
                              Number(e.target.value) !== i.preco &&
                              chamar(supabase.from('loja_itens').update({ preco: Math.max(0, Number(e.target.value) || 0) }).eq('id', i.id))
                            }
                            aria-label={`Preço de ${nomeDoItem(i.item_id)}`}
                          />
                        </label>
                        <label className="campo-mini em-linha">
                          <span>estoque</span>
                          <input
                            type="number"
                            min={0}
                            placeholder="∞"
                            defaultValue={i.estoque ?? ''}
                            onBlur={(e) => {
                              const v = e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0)
                              if (v !== i.estoque) void chamar(supabase.from('loja_itens').update({ estoque: v }).eq('id', i.id))
                            }}
                            aria-label={`Estoque de ${nomeDoItem(i.item_id)}`}
                          />
                        </label>
                        <button
                          type="button"
                          className="mini perigo"
                          onClick={() => chamar(supabase.from('loja_itens').delete().eq('id', i.id))}
                          aria-label={`Tirar ${nomeDoItem(i.item_id)} da loja`}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                  <select
                    value=""
                    onChange={(e) =>
                      e.target.value &&
                      chamar(supabase.from('loja_itens').insert({ loja_id: l.id, item_id: e.target.value, preco: 1 }))
                    }
                    aria-label="Pôr item à venda"
                  >
                    <option value="">{catalogo.length ? 'Pôr item à venda…' : 'Crie itens no catálogo'}</option>
                    {catalogo
                      .filter((c) => !daLoja.some((i) => i.item_id === c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    className="mini perigo"
                    onClick={() => window.confirm(`Apagar a loja "${l.nome}"?`) && chamar(supabase.from('lojas').delete().eq('id', l.id))}
                  >
                    apagar a loja
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <form className="linha form-loja" onSubmit={criar}>
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da loja" maxLength={60} aria-label="Nome da loja" />
        <button type="submit" className="botao" disabled={!nome.trim()}>
          Criar
        </button>
      </form>
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}

// ---------------------------------------------------------------------
// Lojas (jogador): as abertas no mapa em que ele está
// ---------------------------------------------------------------------
interface Vitrine {
  id: string
  nome: string
  itens: { id: string; nome: string; descricao: string; espacos: number; comida: boolean; preco: number; estoque: number | null }[]
}

export function LojasDoMapa({ campanhaId, ficha, versao }: { campanhaId: string; ficha: Ficha; versao: number }) {
  const [lojas, setLojas] = useState<Vitrine[]>([])
  const [aberta, setAberta] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const { data } = await supabase.rpc('lojas_abertas', { p_campanha: campanhaId })
    setLojas((data ?? []) as Vitrine[])
  }, [campanhaId])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- busca de dados
    void carregar()
  }, [carregar, versao])

  async function comprar(item: Vitrine['itens'][number]) {
    setErro(null)
    setAviso(null)
    const { error } = await supabase.rpc('comprar', { p_loja_item: item.id })
    if (error) return setErro(mensagemDeErro(error))
    setAviso(`Comprou ${item.nome}.`)
    void carregar()
  }

  const loja = lojas.find((l) => l.id === aberta)
  if (lojas.length === 0) return null

  return (
    <>
      <div className="botoes-loja">
        {lojas.map((l) => (
          <button key={l.id} type="button" className="botao" onClick={() => setAberta(l.id)}>
            🛒 {l.nome}
          </button>
        ))}
      </div>
      {loja && (
        <div className="fundo-modal" onClick={() => setAberta(null)}>
          <div className="loja-modal" role="dialog" aria-label={loja.nome} onClick={(e) => e.stopPropagation()}>
            <header>
              <h2>{loja.nome}</h2>
              <span className="loja-ouro">
                <span className="moeda" aria-hidden="true" /> {formatarOuro(ficha.ouro)}
              </span>
              <button type="button" className="mini" onClick={() => setAberta(null)} aria-label="Fechar">
                ×
              </button>
            </header>
            <ul className="vitrine">
              {loja.itens.map((i) => {
                const semEstoque = i.estoque === 0
                const caro = i.preco > ficha.ouro
                return (
                  <li key={i.id}>
                    <div>
                      <strong>
                        {i.comida ? '🍞 ' : ''}
                        {i.nome}
                      </strong>
                      <small>
                        {i.espacos} {i.espacos === 1 ? 'espaço' : 'espaços'}
                        {i.estoque !== null && ` · ${i.estoque} em estoque`}
                      </small>
                      {i.descricao && <p>{i.descricao}</p>}
                    </div>
                    <button
                      type="button"
                      className="botao principal"
                      disabled={semEstoque || caro}
                      onClick={() => comprar(i)}
                      title={caro ? 'Ouro insuficiente' : undefined}
                    >
                      {semEstoque ? 'esgotado' : `${formatarOuro(i.preco)} ouro`}
                    </button>
                  </li>
                )
              })}
              {loja.itens.length === 0 && <li className="dica">Nada à venda ainda.</li>}
            </ul>
            {aviso && <p className="dica">{aviso}</p>}
            {erro && <p className="erro">{erro}</p>}
          </div>
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------------
// Descanso curto (jogador): gastar dados de vida
// ---------------------------------------------------------------------
export function DescansoCurto({ campanhaId, ficha, calc }: { campanhaId: string; ficha: Ficha; calc: FichaCalculada | null }) {
  const [erro, setErro] = useState<string | null>(null)
  const [rolando, setRolando] = useState(false)
  const restam = ficha.nivel - ficha.dados_de_vida_usados
  const faces = Number(calc?.dadoDeVida.split('d')[1]) || 8
  const con = calc?.mods.CON ?? 0

  async function gastar() {
    setErro(null)
    setRolando(true)
    const { error } = await supabase.rpc('gastar_dado_de_vida', { p_campanha: campanhaId, p_faces: faces, p_con: con })
    setRolando(false)
    if (error) setErro(mensagemDeErro(error))
  }

  return (
    <div className="meu-turno descanso" role="region" aria-label="Descanso curto">
      <strong>Descanso curto</strong>
      <span>
        Gaste dados de vida para se curar. Restam {restam} de {ficha.nivel}.
      </span>
      <button
        type="button"
        className="botao principal"
        disabled={rolando || restam <= 0 || ficha.vida >= ficha.vida_max}
        onClick={gastar}
      >
        {ficha.vida >= ficha.vida_max ? 'Vida cheia' : `🎲 1d${faces}${con ? comSinal(con) : ''}`}
      </button>
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
