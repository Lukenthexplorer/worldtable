// Editor dos mapas em blocos (mestre): chão, paredes, enfeites de parede, objetos e borracha.
import { useEffect, useMemo, useState } from 'react'
import { carregarPecas, type Peca } from '../lib/desenhoBlocos'
import type { Ferramenta } from './VistaMapa'

export type CamadaDeBlocos = 'chao' | 'parede' | 'enfeite' | 'objeto' | 'borracha'

const CAMADAS: { id: CamadaDeBlocos; nome: string }[] = [
  { id: 'chao', nome: 'Chão' },
  { id: 'parede', nome: 'Parede' },
  { id: 'enfeite', nome: 'Porta e janela' },
  { id: 'objeto', nome: 'Objeto' },
  { id: 'borracha', nome: 'Borracha' },
]

const TIPOS_DE_OBJETO = new Set(['scenery', 'building', 'vehicle', 'item'])

function daCamada(p: Peca, c: CamadaDeBlocos) {
  if (c === 'chao') return p.k === 'floor'
  if (c === 'parede') return p.k === 'wall'
  if (c === 'enfeite') return p.k === 'wall-overlay' && !p.id.endsWith('-open')
  if (c === 'objeto') return TIPOS_DE_OBJETO.has(p.k)
  return false
}

/** Miniatura de uma peça, recortada da folha. */
export function Miniatura({ peca, lado = 44 }: { peca: Peca; lado?: number }) {
  const w = peca.k === 'floor' ? 48 : peca.w
  const h = peca.k === 'floor' ? 48 : peca.h
  const escala = Math.min(lado / w, lado / h, 2)
  return (
    <span className="miniatura-peca" style={{ width: lado, height: lado }}>
      <span
        style={{
          width: w,
          height: h,
          backgroundImage: `url(${import.meta.env.BASE_URL}sprites/${peca.sheet})`,
          backgroundPosition: `-${peca.x}px -${peca.y}px`,
          backgroundSize: `${peca.fw}px auto`,
          transform: `scale(${escala})`,
        }}
      />
    </span>
  )
}

interface Props {
  ferramenta: Ferramenta
  setFerramenta: (f: Ferramenta) => void
}

export function EditorDeBlocos({ ferramenta, setFerramenta }: Props) {
  const [pecas, setPecas] = useState<Peca[]>([])
  const [camada, setCamada] = useState<CamadaDeBlocos>('chao')
  const [grupo, setGrupo] = useState('')
  const [busca, setBusca] = useState('')
  useEffect(() => {
    carregarPecas().then((m) => setPecas([...m.values()]))
  }, [])

  const ativa = ferramenta?.tipo === 'blocos' ? ferramenta : null
  const daVez = useMemo(() => pecas.filter((p) => daCamada(p, camada)), [pecas, camada])
  const grupos = useMemo(() => [...new Set(daVez.map((p) => p.grupo))], [daVez])
  const grupoAtual = grupos.includes(grupo) ? grupo : (grupos[0] ?? '')
  const termo = busca.trim().toLowerCase()
  const lista = daVez.filter((p) =>
    termo ? p.nome.toLowerCase().includes(termo) || p.id.includes(termo) : camada !== 'objeto' || p.grupo === grupoAtual,
  )

  function escolherCamada(c: CamadaDeBlocos) {
    setCamada(c)
    setBusca('')
    if (c === 'borracha') setFerramenta({ tipo: 'blocos', camada: 'borracha', peca: '' })
    else if (ativa) setFerramenta(null)
  }

  return (
    <div className="editor-blocos">
      <div className="editor-camadas" role="tablist" aria-label="O que desenhar">
        {CAMADAS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={camada === c.id}
            className={`chip${camada === c.id ? ' ativo' : ''}`}
            onClick={() => escolherCamada(c.id)}
          >
            {c.nome}
          </button>
        ))}
      </div>
      {camada === 'borracha' ? (
        <p className="dica">Clique ou arraste no mapa para apagar paredes, portas e objetos.</p>
      ) : (
        <>
          {camada === 'objeto' && (
            <div className="editor-filtros">
              <select value={grupoAtual} onChange={(e) => setGrupo(e.target.value)} aria-label="Grupo de objetos">
                {grupos.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar" aria-label="Procurar peça" />
            </div>
          )}
          <div className="grade-pecas">
            {lista.map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.nome}
                aria-label={p.nome}
                className={`opcao-peca${ativa?.peca === p.id ? ' ativo' : ''}`}
                onClick={() =>
                  setFerramenta(ativa?.peca === p.id ? null : { tipo: 'blocos', camada, peca: p.id })
                }
              >
                <Miniatura peca={p} />
              </button>
            ))}
          </div>
          <p className="dica">
            {camada === 'chao' || camada === 'parede'
              ? 'Escolha e arraste no mapa para pintar.'
              : camada === 'enfeite'
                ? 'Clique numa parede para pôr. Portas abrem e fecham com um clique.'
                : 'Clique no mapa para pôr.'}
          </p>
        </>
      )}
      {ativa && (
        <button type="button" className="mini" onClick={() => setFerramenta(null)}>
          parar de desenhar
        </button>
      )}
    </div>
  )
}
