import { useEffect, useRef, useState } from 'react'
import { criarTrilhaGerada } from '../lib/trilhaGerada'

/**
 * Fundo do menu: imagens do mundo passando devagar e trilha bem baixinha.
 *
 * Para trocar as imagens, coloque arquivos .jpg, .png ou .webp em src/mundo/imagens/.
 * Para a trilha, coloque um arquivo chamado trilha.mp3 (ou .ogg / .m4a) em src/mundo/.
 * Sem imagens, aparecem fundos provisórios; sem trilha, o navegador toca acordes suaves gerados na hora.
 */
const imagens = Object.values(
  import.meta.glob<string>('../mundo/imagens/*.{jpg,jpeg,png,webp,avif}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)

const trilha = Object.values(
  import.meta.glob<string>('../mundo/trilha.{mp3,ogg,m4a}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)[0] as string | undefined

// Cenas provisórias, só até chegarem as imagens do mundo.
const CENAS_PROVISORIAS = [
  'radial-gradient(ellipse at 30% 70%, #3a4f3a 0%, #1a241c 55%, #0c100d 100%)',
  'radial-gradient(ellipse at 70% 30%, #6b5a3e 0%, #2b2218 55%, #100c08 100%)',
  'radial-gradient(ellipse at 50% 80%, #3c4c63 0%, #1a2230 55%, #0a0d12 100%)',
  'radial-gradient(ellipse at 20% 30%, #5a3b3b 0%, #261818 55%, #0f0909 100%)',
]

const VOLUME = 0.12
const TROCA_MS = 9000
const CHAVE_MUDO = 'velhaera:mudo'

export function FundoMundo() {
  const cenas = imagens.length > 0 ? imagens.map((url) => `url("${url}")`) : CENAS_PROVISORIAS
  const [atual, setAtual] = useState(0)
  const [mudo, setMudo] = useState(() => localStorage.getItem(CHAVE_MUDO) === '1')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const geradaRef = useRef<ReturnType<typeof criarTrilhaGerada> | null>(null)

  // Troca de imagem.
  useEffect(() => {
    if (cenas.length < 2) return
    const id = window.setInterval(() => setAtual((i) => (i + 1) % cenas.length), TROCA_MS)
    return () => window.clearInterval(id)
  }, [cenas.length])

  // Saiu do menu: a trilha gerada para.
  useEffect(
    () => () => {
      geradaRef.current?.parar()
      geradaRef.current = null
    },
    [],
  )

  // Música: o navegador só deixa tocar depois do primeiro clique ou tecla.
  useEffect(() => {
    localStorage.setItem(CHAVE_MUDO, mudo ? '1' : '0')
    const audio = audioRef.current
    if (!audio) {
      // Sem arquivo de trilha: acordes gerados no navegador.
      if (mudo) {
        geradaRef.current?.parar()
        geradaRef.current = null
        return
      }
      const tocarGerada = () => {
        geradaRef.current ??= criarTrilhaGerada()
        void geradaRef.current.tocar().catch(() => {})
      }
      if (navigator.userActivation?.hasBeenActive) tocarGerada()
      const eventos = ['pointerdown', 'keydown'] as const
      eventos.forEach((e) => window.addEventListener(e, tocarGerada, { once: true }))
      return () => eventos.forEach((e) => window.removeEventListener(e, tocarGerada))
    }
    if (mudo) {
      audio.pause()
      return
    }
    audio.volume = VOLUME
    const tocar = () => {
      audio.play().catch(() => {})
    }
    tocar()
    const eventos = ['pointerdown', 'keydown'] as const
    eventos.forEach((e) => window.addEventListener(e, tocar, { once: true }))
    return () => eventos.forEach((e) => window.removeEventListener(e, tocar))
  }, [mudo])

  return (
    <>
      <div className="fundo-mundo" aria-hidden="true">
        {cenas.map((cena, i) => (
          <div
            key={cena}
            className={`fundo-cena${i === atual ? ' ativa' : ''}`}
            style={{ backgroundImage: cena }}
          />
        ))}
        <div className="fundo-veu" />
      </div>

      {trilha && <audio ref={audioRef} src={trilha} loop preload="auto" />}

      <button
        type="button"
        className="botao-som"
        onClick={() => setMudo((m) => !m)}
        aria-pressed={mudo}
        aria-label={mudo ? 'Ligar a música' : 'Silenciar a música'}
        title={mudo ? 'Ligar a música' : 'Silenciar a música'}
      >
        {mudo ? <IconeMudo /> : <IconeSom />}
      </button>
    </>
  )
}

function IconeSom() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      <path
        d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function IconeMudo() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      <path
        d="M16.5 9.5l5 5M21.5 9.5l-5 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}
