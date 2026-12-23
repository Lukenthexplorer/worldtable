import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { mensagemDeErro } from '../lib/erros'
import { supabase } from '../lib/supabase'
import type { MembroDoGrupo } from '../lib/tipos'

export interface Sussurro {
  id: number
  campanha_id: string
  jogador_id: string
  do_mestre: boolean
  texto: string
  lido: boolean
  criado_em: string
}

interface Props {
  campanhaId: string
  souMestre: boolean
  /** Para o jogador: ele mesmo. Para o mestre: lista de jogadores. */
  usuarioId: string
  grupo: MembroDoGrupo[]
  /** Sobe quando chega um sussurro novo pelo canal. */
  versao: number
}

/**
 * Canal secreto entre o mestre e cada jogador (não há chat geral).
 * O banco só entrega a conversa a quem está nela.
 */
export function Sussurros({ campanhaId, souMestre, usuarioId, grupo, versao }: Props) {
  const [mensagens, setMensagens] = useState<Sussurro[]>([])
  const [com, setCom] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const fimRef = useRef<HTMLLIElement>(null)

  const jogador = souMestre ? (com ?? grupo[0]?.usuario_id ?? null) : usuarioId

  const carregar = useCallback(async () => {
    const { data } = await supabase
      .from('sussurros')
      .select('*')
      .eq('campanha_id', campanhaId)
      .order('criado_em')
      .limit(500)
    setMensagens((data ?? []) as Sussurro[])
  }, [campanhaId])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- busca de dados
    void carregar()
  }, [carregar, versao])

  const conversa = mensagens.filter((m) => m.jogador_id === jogador)
  const naoLidas = (id: string) =>
    mensagens.filter((m) => m.jogador_id === id && !m.lido && m.do_mestre !== souMestre).length

  // Abrir a conversa marca como lido o que veio do outro lado.
  // O mestre só lê quando clica na aba (senão o aviso some antes de ele ver).
  const aberta = souMestre ? com : usuarioId
  const pendentes = aberta ? naoLidas(aberta) : 0
  useEffect(() => {
    if (!aberta || pendentes === 0) return
    void supabase
      .rpc('ler_sussurros', { p_campanha: campanhaId, p_jogador: aberta })
      .then(() =>
        setMensagens((l) => l.map((m) => (m.jogador_id === aberta && m.do_mestre !== souMestre ? { ...m, lido: true } : m))),
      )
  }, [aberta, pendentes, campanhaId, souMestre])

  useEffect(() => {
    fimRef.current?.scrollIntoView({ block: 'nearest' })
  }, [conversa.length])

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!jogador || !texto.trim()) return
    setErro(null)
    const { data, error } = await supabase.rpc('sussurrar', {
      p_campanha: campanhaId,
      p_jogador: jogador,
      p_texto: texto,
    })
    if (error) return setErro(mensagemDeErro(error))
    setTexto('')
    // Respondeu: a conversa está aberta (o que veio dela conta como lido).
    if (souMestre && !com) setCom(jogador)
    setMensagens((l) => (l.some((m) => m.id === data.id) ? l : [...l, data as Sussurro]))
  }

  if (souMestre && grupo.length === 0) return null

  return (
    <section className="lado-secao sussurros">
      <h2>Sussurros</h2>
      <p className="dica">{souMestre ? 'Conversa secreta com cada jogador.' : 'Só você e o mestre leem isto.'}</p>
      {souMestre && (
        <div className="sussurro-abas">
          {grupo.map((m) => {
            const n = naoLidas(m.usuario_id)
            return (
              <button
                key={m.usuario_id}
                type="button"
                className={`mini${m.usuario_id === jogador ? ' ativo' : ''}`}
                onClick={() => setCom(m.usuario_id)}
              >
                {m.personagem_nome}
                {n > 0 && <span className="marcador-novas">{n}</span>}
              </button>
            )
          })}
        </div>
      )}
      <ol className="sussurro-lista">
        {conversa.length === 0 && <li className="dica">Nada ainda.</li>}
        {conversa.map((m) => (
          <li key={m.id} className={m.do_mestre === souMestre ? 'meu' : 'deles'}>
            <span>{m.texto}</span>
            <small>{new Date(m.criado_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small>
          </li>
        ))}
        <li ref={fimRef} aria-hidden="true" />
      </ol>
      <form className="sussurro-form" onSubmit={enviar}>
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={souMestre ? 'Sussurrar…' : 'Sussurrar ao mestre…'}
          maxLength={2000}
          aria-label="Sussurro"
        />
        <button type="submit" className="botao" disabled={!texto.trim()}>
          Enviar
        </button>
      </form>
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}

/** Jogador: o mestre pediu uma rolagem secreta. */
export function PedidosSecretos({ pedidos, onRolado }: { pedidos: { id: number; expressao: string }[]; onRolado: (id: number) => void }) {
  const [erro, setErro] = useState<string | null>(null)
  const atual = pedidos[0]
  if (!atual) return null

  async function rolar() {
    setErro(null)
    const { error } = await supabase.rpc('rolar_pedido_secreto', { p_id: atual.id })
    if (error) return setErro(mensagemDeErro(error))
    onRolado(atual.id)
  }

  return (
    <div className="pedido-secreto" role="alertdialog" aria-label="Rolagem secreta">
      <strong>O mestre pediu uma rolagem secreta</strong>
      <span className="pedido-expressao">{atual.expressao}</span>
      <small>Só o mestre vai ver o resultado.</small>
      <button type="button" className="botao principal" onClick={rolar}>
        Rolar
      </button>
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
