import { useCallback, useEffect, useRef, useState } from 'react'
import { mensagemDeErro } from '../lib/erros'
import { linkDaImagem } from '../lib/mapas'
import { urlDoRetrato } from '../lib/retratos'
import { supabase } from '../lib/supabase'
import { useCanal } from '../lib/tempoReal'
import type { Mapa, MembroDoGrupo, Token } from '../lib/tipos'
import { MapaPixi, type TokenNoMapa } from './MapaPixi'

interface Props {
  campanhaId: string
  mapaId: string
  grupo: MembroDoGrupo[]
  usuarioId: string
  souMestre: boolean
  /** Apareceu alguém que ainda não está na lista do grupo. */
  onDesconhecido: () => void
}

const INTERVALO_ENVIO_MS = 100

/**
 * Um mapa com seus tokens, ao vivo.
 * Só é montado para mapas que a pessoa pode ver: o banco também garante isso.
 */
export function VistaMapa({ campanhaId, mapaId, grupo, usuarioId, souMestre, onDesconhecido }: Props) {
  const [mapa, setMapa] = useState<Mapa | null>(null)
  const [imagemUrl, setImagemUrl] = useState<string | null>(null)
  const [tokens, setTokens] = useState<Record<string, Token>>({})
  const [erro, setErro] = useState<string | null>(null)
  // Arraste em andamento: posição a enviar, temporizador e quem está sendo arrastado.
  const pendenteRef = useRef<{ id: string; x: number; y: number } | null>(null)
  const timerRef = useRef<number | undefined>(undefined)
  const enviandoRef = useRef<string | null>(null)

  // Dados do mapa e link da imagem.
  useEffect(() => {
    let ativo = true
    supabase
      .from('mapas')
      .select('*')
      .eq('id', mapaId)
      .maybeSingle()
      .then(async ({ data, error }) => {
        if (!ativo) return
        if (error || !data) return setErro(error ? mensagemDeErro(error) : 'Mapa não encontrado.')
        setMapa(data)
        try {
          const url = await linkDaImagem(data.imagem_caminho)
          if (ativo) setImagemUrl(url)
        } catch (e) {
          if (ativo) setErro(mensagemDeErro(e))
        }
      })
    return () => {
      ativo = false
    }
  }, [mapaId])

  const carregarTokens = useCallback(async () => {
    const { data, error } = await supabase.from('tokens').select('*').eq('mapa_id', mapaId)
    if (error) return setErro(mensagemDeErro(error))
    setTokens(Object.fromEntries(data.map((t: Token) => [t.usuario_id, t])))
  }, [mapaId])

  // Posições ao vivo. Ao (re)conectar, recarrega tudo para não perder nada.
  useCanal(
    `mapa:${mapaId}`,
    {
      token: (p: { usuario_id: string; x: number; y: number }) => {
        if (p.usuario_id === enviandoRef.current) return // o meu arraste manda aqui
        setTokens((t) => ({
          ...t,
          [p.usuario_id]: { ...(t[p.usuario_id] ?? { campanha_id: campanhaId, usuario_id: p.usuario_id }), mapa_id: mapaId, x: p.x, y: p.y },
        }))
        if (!grupo.some((g) => g.usuario_id === p.usuario_id)) onDesconhecido()
      },
      saiu: (p: { usuario_id: string }) => {
        setTokens((t) => {
          const resto = { ...t }
          delete resto[p.usuario_id]
          return resto
        })
      },
    },
    carregarTokens,
  )

  // Envio do arraste: no máximo a cada 100 ms, e sempre a posição final.

  const enviar = useCallback(async () => {
    window.clearTimeout(timerRef.current)
    timerRef.current = undefined
    const p = pendenteRef.current
    pendenteRef.current = null
    if (!p) return
    const { error } = await supabase
      .from('tokens')
      .update({ x: p.x, y: p.y })
      .eq('campanha_id', campanhaId)
      .eq('usuario_id', p.id)
    if (error) setErro(mensagemDeErro(error))
  }, [campanhaId])

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  function mover(id: string, x: number, y: number, final: boolean) {
    pendenteRef.current = { id, x, y }
    enviandoRef.current = final ? null : id
    if (final) {
      setTokens((t) => (t[id] ? { ...t, [id]: { ...t[id], x, y } } : t))
      void enviar()
    } else if (timerRef.current === undefined) {
      timerRef.current = window.setTimeout(enviar, INTERVALO_ENVIO_MS)
    }
  }

  if (erro) return <p className="mapa-aviso erro">{erro}</p>
  if (!mapa || !imagemUrl) return <p className="mapa-aviso">Carregando o mapa…</p>

  const visuais: TokenNoMapa[] = Object.values(tokens).flatMap((t) => {
    const membro = grupo.find((g) => g.usuario_id === t.usuario_id)
    if (!membro) return []
    return [
      {
        id: t.usuario_id,
        nome: membro.personagem_nome,
        retratoUrl: urlDoRetrato(membro.retrato_caminho),
        x: t.x,
        y: t.y,
        meu: t.usuario_id === usuarioId,
        podeMover: souMestre || t.usuario_id === usuarioId,
      },
    ]
  })
  // O meu token fica por cima dos outros.
  visuais.sort((a, b) => Number(a.meu) - Number(b.meu))

  return (
    <>
      <div className="mapa-titulo">{mapa.nome}</div>
      <MapaPixi
        imagemUrl={imagemUrl}
        largura={mapa.largura}
        altura={mapa.altura}
        tokens={visuais}
        onMover={mover}
      />
    </>
  )
}
