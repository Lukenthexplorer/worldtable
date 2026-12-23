import { useEffect, useRef } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Eventos = Record<string, (payload: any) => void>

/**
 * Ouve um canal privado do Supabase (campanha:<id> ou mapa:<id>).
 * O banco só deixa entrar quem tem permissão.
 *
 * Importante: uma tentativa de entrar num canal proibido derruba os outros
 * canais da mesma conexão. Por isso só chamamos com tópicos que a pessoa pode
 * ouvir, e abandonamos o canal na hora se ele for recusado.
 *
 * `aoConectar` roda ao entrar (e ao reconectar), para recarregar o estado
 * e não perder nada que aconteceu enquanto a conexão estava fora.
 */
export function useCanal(topico: string | null, eventos: Eventos, aoConectar?: () => void) {
  const eventosRef = useRef(eventos)
  const conectarRef = useRef(aoConectar)
  useEffect(() => {
    eventosRef.current = eventos
    conectarRef.current = aoConectar
  })

  useEffect(() => {
    if (!topico) return
    let ativo = true
    let canal: RealtimeChannel | null = null

    supabase.realtime.setAuth().then(() => {
      if (!ativo) return
      canal = supabase.channel(topico, { config: { private: true } })
      canal.on('broadcast', { event: '*' }, (mensagem) => {
        eventosRef.current[mensagem.event]?.(mensagem.payload)
      })
      canal.subscribe((status) => {
        if (status === 'SUBSCRIBED') conectarRef.current?.()
        if (status === 'CHANNEL_ERROR' && canal) {
          supabase.removeChannel(canal)
          canal = null
        }
      })
    })

    return () => {
      ativo = false
      if (canal) supabase.removeChannel(canal)
    }
  }, [topico])
}
