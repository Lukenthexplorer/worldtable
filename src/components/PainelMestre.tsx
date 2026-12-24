import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { LT, blocosVazios, type BlocosSalvos } from '../lib/blocos'
import { mensagemDeErro } from '../lib/erros'
import {
  MAPA_MAX_BYTES,
  MAPA_MAX_LADO,
  MAPA_TIPOS,
  apagarImagemDeMapa,
  enviarImagemDeMapa,
  medirImagem,
} from '../lib/mapas'
import { supabase } from '../lib/supabase'
import type { Campanha, Mapa, MembroDoGrupo } from '../lib/tipos'

// ---------------------------------------------------------------------
// Mapas da campanha
// ---------------------------------------------------------------------
interface PropsMapas {
  campanha: Campanha
  mapas: Mapa[]
  mapaVisto: string | null
  onVer: (mapaId: string) => void
  onMudou: () => void
}

export function PainelMapas({ campanha, mapas, mapaVisto, onVer, onMudou }: PropsMapas) {
  const [nome, setNome] = useState('')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [chaveInput, setChaveInput] = useState(0)

  function escolher(evento: ChangeEvent<HTMLInputElement>) {
    setErro(null)
    const f = evento.target.files?.[0] ?? null
    if (f && !MAPA_TIPOS.includes(f.type)) return setErro('Use uma imagem PNG, JPG ou WEBP.')
    if (f && f.size > MAPA_MAX_BYTES) return setErro('A imagem passa de 10 MB.')
    setArquivo(f)
    if (f && !nome) setNome(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '))
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!arquivo) return
    setErro(null)
    setEnviando(true)
    let caminho: string | null = null
    try {
      const { largura, altura } = await medirImagem(arquivo)
      if (largura > MAPA_MAX_LADO || altura > MAPA_MAX_LADO)
        throw new Error(`A imagem pode ter no máximo ${MAPA_MAX_LADO} pixels de lado.`)
      caminho = await enviarImagemDeMapa(campanha.id, arquivo)
      const { data, error } = await supabase
        .from('mapas')
        .insert({ campanha_id: campanha.id, nome: nome.trim(), imagem_caminho: caminho, largura, altura })
        .select('id')
        .single()
      if (error) throw error
      // O primeiro mapa vira o mapa inicial automaticamente.
      if (!campanha.mapa_inicial_id) {
        await supabase.rpc('definir_mapa_inicial', { p_campanha: campanha.id, p_mapa: data.id })
      }
      setNome('')
      setArquivo(null)
      setChaveInput((k) => k + 1)
      onMudou()
      onVer(data.id)
    } catch (e) {
      if (caminho) await apagarImagemDeMapa(caminho)
      setErro(mensagemDeErro(e))
    } finally {
      setEnviando(false)
    }
  }

  async function tornarInicial(mapa: Mapa) {
    setErro(null)
    const { error } = await supabase.rpc('definir_mapa_inicial', { p_campanha: campanha.id, p_mapa: mapa.id })
    if (error) setErro(mensagemDeErro(error))
    onMudou()
  }

  async function apagar(mapa: Mapa) {
    if (!window.confirm(`Apagar o mapa "${mapa.nome}"? Quem estiver nele fica sem lugar.`)) return
    setErro(null)
    const { error } = await supabase.from('mapas').delete().eq('id', mapa.id)
    if (error) return setErro(mensagemDeErro(error))
    if (mapa.imagem_caminho) await apagarImagemDeMapa(mapa.imagem_caminho)
    onMudou()
  }

  return (
    <section className="lado-secao">
      <h2>Mapas</h2>
      {mapas.length === 0 && <p className="dica">Envie o primeiro mapa. Ele vira o ponto de chegada do grupo.</p>}
      <ul className="lista-mapas">
        {mapas.map((m) => (
          <li key={m.id} className={m.id === mapaVisto ? 'ativo' : undefined}>
            <button type="button" className="link-mapa" onClick={() => onVer(m.id)}>
              {m.nome}
            </button>
            {m.id === campanha.mapa_inicial_id ? (
              <span className="etiqueta" title="Quem entra na campanha chega aqui">
                inicial
              </span>
            ) : (
              <button type="button" className="mini" onClick={() => tornarInicial(m)} title="Tornar mapa inicial">
                ★
              </button>
            )}
            <button type="button" className="mini perigo" onClick={() => apagar(m)} aria-label={`Apagar ${m.nome}`}>
              ×
            </button>
          </li>
        ))}
      </ul>

      <form className="form-mapa" onSubmit={enviar}>
        <input
          key={chaveInput}
          type="file"
          accept={MAPA_TIPOS.join(',')}
          onChange={escolher}
          aria-label="Imagem do mapa"
        />
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Nome do mapa"
          maxLength={80}
          aria-label="Nome do mapa"
        />
        <button className="botao principal" type="submit" disabled={enviando || !arquivo || !nome.trim()}>
          {enviando ? 'Enviando…' : 'Enviar mapa'}
        </button>
        <small>PNG, JPG ou WEBP, até 10 MB e {MAPA_MAX_LADO} px de lado.</small>
      </form>
      <NovoMapaEmBlocos campanha={campanha} onCriado={(id) => (onMudou(), onVer(id))} />
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}

interface ModeloDeMapa {
  id: string
  nome: string
  w: number
  h: number
  light: string
  descricao: string
}

const LUZ_DO_MODELO: Record<string, Mapa['luz']> = { day: 'claro', dusk: 'penumbra', night: 'escuro', dark: 'escuro' }

/** Mapa em blocos: começa de um dos modelos (do projeto do Gabriel) ou em branco. */
function NovoMapaEmBlocos({ campanha, onCriado }: { campanha: Campanha; onCriado: (id: string) => void }) {
  const [modelos, setModelos] = useState<ModeloDeMapa[]>([])
  const [modelo, setModelo] = useState('town')
  const [nome, setNome] = useState('')
  const [largura, setLargura] = useState(24)
  const [altura, setAltura] = useState(18)
  const [criando, setCriando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}mapas-modelo/lista.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setModelos)
      .catch(() => setModelos([]))
  }, [])

  const escolhido = modelos.find((m) => m.id === modelo)

  async function criar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setCriando(true)
    try {
      let blocos: BlocosSalvos
      let luz: Mapa['luz'] = 'claro'
      if (modelo === 'branco') {
        blocos = blocosVazios(Math.max(4, Math.min(160, largura)), Math.max(4, Math.min(160, altura)))
      } else {
        const r = await fetch(`${import.meta.env.BASE_URL}mapas-modelo/${modelo}.json`)
        if (!r.ok) throw new Error('Não consegui abrir o modelo.')
        const m = await r.json()
        blocos = { w: m.w, h: m.h, fp: m.fp, floor: m.floor, wp: m.wp, wall: m.wall, on: m.on ?? [], things: m.things ?? [], start: m.start }
        luz = LUZ_DO_MODELO[m.light] ?? 'claro'
      }
      const { data, error } = await supabase
        .from('mapas')
        .insert({
          campanha_id: campanha.id,
          nome: nome.trim() || escolhido?.nome || 'Mapa novo',
          blocos,
          largura: blocos.w * LT,
          altura: blocos.h * LT,
          quadrado: LT,
          luz,
        })
        .select('id')
        .single()
      if (error) throw error
      if (!campanha.mapa_inicial_id) {
        await supabase.rpc('definir_mapa_inicial', { p_campanha: campanha.id, p_mapa: data.id })
      }
      setNome('')
      onCriado(data.id)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setCriando(false)
    }
  }

  return (
    <form className="form-mapa" onSubmit={criar}>
      <strong className="form-mapa-titulo">Ou monte um mapa em blocos</strong>
      <select value={modelo} onChange={(e) => setModelo(e.target.value)} aria-label="Modelo do mapa">
        {modelos.map((m) => (
          <option key={m.id} value={m.id}>
            {m.nome} ({m.w}×{m.h})
          </option>
        ))}
        <option value="branco">Em branco</option>
      </select>
      {escolhido && <small>{escolhido.descricao}</small>}
      {modelo === 'branco' && (
        <div className="form-mapa-tamanho">
          <label>
            Largura
            <input type="number" min={4} max={160} value={largura} onChange={(e) => setLargura(+e.target.value)} />
          </label>
          <label>
            Altura
            <input type="number" min={4} max={160} value={altura} onChange={(e) => setAltura(+e.target.value)} />
          </label>
        </div>
      )}
      <input
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        placeholder={escolhido?.nome ?? 'Nome do mapa'}
        maxLength={80}
        aria-label="Nome do mapa em blocos"
      />
      <button className="botao" type="submit" disabled={criando}>
        {criando ? 'Criando…' : 'Criar mapa em blocos'}
      </button>
      {erro && <p className="erro">{erro}</p>}
    </form>
  )
}

// ---------------------------------------------------------------------
// Salto direto: levar jogadores para outro mapa
// ---------------------------------------------------------------------
interface PropsSalto {
  campanhaId: string
  grupo: MembroDoGrupo[]
  mapas: Mapa[]
}

export function Salto({ campanhaId, grupo, mapas }: PropsSalto) {
  const [escolhidos, setEscolhidos] = useState<string[]>([])
  const [destino, setDestino] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [levando, setLevando] = useState(false)

  if (grupo.length === 0 || mapas.length === 0) return null

  function alternar(id: string) {
    setEscolhidos((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]))
  }

  async function levar() {
    setErro(null)
    setLevando(true)
    const { error } = await supabase.rpc('saltar', {
      p_campanha: campanhaId,
      p_usuarios: escolhidos,
      p_mapa: destino === 'nenhum' ? null : destino,
    })
    setLevando(false)
    if (error) return setErro(mensagemDeErro(error))
    setEscolhidos([])
  }

  return (
    <section className="lado-secao">
      <h2>Salto direto</h2>
      <div className="salto-quem">
        {grupo.map((m) => (
          <label key={m.usuario_id} className="caixinha">
            <input
              type="checkbox"
              checked={escolhidos.includes(m.usuario_id)}
              onChange={() => alternar(m.usuario_id)}
            />
            {m.personagem_nome}
          </label>
        ))}
        <button
          type="button"
          className="mini"
          onClick={() => setEscolhidos(escolhidos.length === grupo.length ? [] : grupo.map((m) => m.usuario_id))}
        >
          {escolhidos.length === grupo.length ? 'nenhum' : 'todos'}
        </button>
      </div>
      <div className="salto-destino">
        <select value={destino} onChange={(e) => setDestino(e.target.value)} aria-label="Destino">
          <option value="">Para onde?</option>
          {mapas.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome}
            </option>
          ))}
          <option value="nenhum">Lugar nenhum (tirar do mapa)</option>
        </select>
        <button
          type="button"
          className="botao principal"
          disabled={levando || escolhidos.length === 0 || !destino}
          onClick={levar}
        >
          Levar
        </button>
      </div>
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}
