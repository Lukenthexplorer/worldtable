import { Boneco, EscolherBoneco } from './Boneco'
import { useMemo, useState, type FormEvent } from 'react'
import { BESTIARIO, CATEGORIAS, type Categoria, type Criatura } from '../lib/bestiario'
import { EFEITOS, lerDano, textoDoDano, type Combate, type Npc } from '../lib/combate'
import { comSinal } from '../lib/criacao'
import { mensagemDeErro } from '../lib/erros'
import { supabase } from '../lib/supabase'
import type { Ferramenta } from './VistaMapa'

// ---------------------------------------------------------------------
// Bestiário (mestre): busca, categorias e NPC rápido
// ---------------------------------------------------------------------
interface PropsBestiario {
  campanhaId: string
  setFerramenta: (f: Ferramenta) => void
}

export function Bestiario({ campanhaId, setFerramenta }: PropsBestiario) {
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState<Categoria | null>(null)
  const [aberta, setAberta] = useState<string | null>(null)
  const [rapido, setRapido] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return BESTIARIO.filter(
      (c) => (!categoria || c.categoria === categoria) && (!termo || c.nome.toLowerCase().includes(termo)),
    )
  }, [busca, categoria])

  function porNoMapa(c: Omit<Criatura, 'id' | 'nd'>) {
    setErro(null)
    setAviso(null)
    setFerramenta({
      tipo: 'clique',
      instrucao: `Clique no mapa onde fica: ${c.nome}`,
      aoClicar: async (mapaId, x, y) => {
        setFerramenta(null)
        // Vários do mesmo tipo ganham número: Lobo, Lobo 2, Lobo 3…
        const { count } = await supabase
          .from('npcs')
          .select('id', { count: 'exact', head: true })
          .eq('campanha_id', campanhaId)
          .like('nome', `${c.nome}%`)
        const { error } = await supabase.from('npcs').insert({
          campanha_id: campanhaId,
          mapa_id: mapaId,
          x,
          y,
          nome: count ? `${c.nome} ${count + 1}` : c.nome,
          categoria: c.categoria,
          ca: c.ca,
          vida: c.pv,
          vida_max: c.pv,
          iniciativa: c.iniciativa,
          deslocamento: c.deslocamento,
          ataques: c.ataques,
          notas: c.notas,
          boneco: c.boneco,
          escondido: true,
        })
        if (error) setErro(mensagemDeErro(error))
        else setAviso(`${c.nome} está no mapa, escondido. Clique nele para revelar.`)
      },
    })
  }

  return (
    <section className="lado-secao">
      <h2>Bestiário</h2>
      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar criatura…"
        aria-label="Buscar criatura"
      />
      <div className="chips">
        <button type="button" className={`chip${categoria === null ? ' ativo' : ''}`} onClick={() => setCategoria(null)}>
          Todas
        </button>
        {CATEGORIAS.map((c) => (
          <button
            key={c}
            type="button"
            className={`chip${categoria === c ? ' ativo' : ''}`}
            onClick={() => setCategoria(categoria === c ? null : c)}
          >
            {c}
          </button>
        ))}
      </div>
      <ul className="bestiario">
        {lista.map((c) => (
          <li key={c.id}>
            <button type="button" className="bestiario-linha" onClick={() => setAberta(aberta === c.id ? null : c.id)}>
              <strong>{c.nome}</strong>
              <small>
                ND {c.nd} · CA {c.ca} · {c.pv} PV
              </small>
            </button>
            {aberta === c.id && (
              <div className="bestiario-ficha">
                <p>
                  {c.categoria} · iniciativa {comSinal(c.iniciativa)} · {c.deslocamento} m
                </p>
                <ul>
                  {c.ataques.map((a) => (
                    <li key={a.nome}>
                      {a.nome} {comSinal(a.bonus)} ({textoDoDano(a)})
                    </li>
                  ))}
                </ul>
                {c.notas && <p className="dica">{c.notas}</p>}
                <button type="button" className="botao principal" onClick={() => porNoMapa(c)}>
                  Pôr no mapa
                </button>
              </div>
            )}
          </li>
        ))}
        {lista.length === 0 && <li className="dica">Nada encontrado.</li>}
      </ul>
      <button type="button" className="mini" onClick={() => setRapido(!rapido)}>
        {rapido ? 'fechar NPC rápido' : '+ NPC rápido'}
      </button>
      {rapido && <NpcRapido onPronto={(c) => porNoMapa(c)} />}
      {aviso && <p className="dica">{aviso}</p>}
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}

function NpcRapido({ onPronto }: { onPronto: (c: Omit<Criatura, 'id' | 'nd'>) => void }) {
  const [nome, setNome] = useState('')
  const [ca, setCa] = useState(12)
  const [pv, setPv] = useState(10)
  const [arma, setArma] = useState('Adaga')
  const [bonus, setBonus] = useState(3)
  const [dano, setDano] = useState('1d4+1 perfurante')

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    onPronto({
      nome: nome.trim(),
      categoria: 'Humanoides',
      boneco: 'villager-m',
      ca,
      pv,
      iniciativa: 0,
      deslocamento: 9,
      ataques: arma.trim() ? [{ nome: arma.trim(), bonus, ...lerDano(dano) }] : [],
      notas: '',
    })
  }

  return (
    <form className="npc-rapido" onSubmit={enviar}>
      <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (ex.: Peter, o taverneiro)" maxLength={60} />
      <div className="linha">
        <label className="campo-mini">
          <span>CA</span>
          <input type="number" min={1} max={40} value={ca} onChange={(e) => setCa(Number(e.target.value) || 10)} />
        </label>
        <label className="campo-mini">
          <span>Vida</span>
          <input type="number" min={1} max={9999} value={pv} onChange={(e) => setPv(Number(e.target.value) || 1)} />
        </label>
      </div>
      <div className="linha">
        <input value={arma} onChange={(e) => setArma(e.target.value)} placeholder="Ataque" aria-label="Nome do ataque" />
        <label className="campo-mini">
          <span>Bônus</span>
          <input type="number" min={-5} max={20} value={bonus} onChange={(e) => setBonus(Number(e.target.value) || 0)} />
        </label>
      </div>
      <input value={dano} onChange={(e) => setDano(e.target.value)} placeholder="Dano (ex.: 1d6+2 cortante)" aria-label="Dano" />
      <button type="submit" className="botao principal" disabled={!nome.trim()}>
        Pôr no mapa
      </button>
    </form>
  )
}

// ---------------------------------------------------------------------
// Uma criatura no mapa (mestre): nome visível, revelar, vida, efeitos, ataques
// ---------------------------------------------------------------------
interface PropsEditarNpc {
  npc: Npc
  campanhaId: string
  combate: Combate | null
  setFerramenta?: (f: Ferramenta) => void
  onFechar: () => void
}

export function EditarNpc({ npc, campanhaId, combate, setFerramenta, onFechar }: PropsEditarNpc) {
  const [nome, setNome] = useState(npc.nome)
  const [apelido, setApelido] = useState(npc.apelido)
  const [quanto, setQuanto] = useState(1)
  const [trocarBoneco, setTrocarBoneco] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const noCombate = combate?.combatentes.some((c) => c.npc_id === npc.id)

  async function mudar(campos: Partial<Npc>) {
    setErro(null)
    const { error } = await supabase.from('npcs').update(campos).eq('id', npc.id)
    if (error) setErro(mensagemDeErro(error))
  }

  async function apagar() {
    if (!window.confirm(`Tirar ${npc.nome} do mapa?`)) return
    const { error } = await supabase.from('npcs').delete().eq('id', npc.id)
    if (error) return setErro(mensagemDeErro(error))
    onFechar()
  }

  async function entrarNoCombate() {
    const { error } = await supabase.rpc('entrar_no_combate', {
      p_campanha: campanhaId,
      p_usuario: null,
      p_npc: npc.id,
    })
    if (error) setErro(mensagemDeErro(error))
  }

  function atacar(indice: number) {
    const a = npc.ataques[indice]
    setFerramenta?.({
      tipo: 'clique',
      instrucao: `${npc.nome}: clique no alvo de ${a.nome}`,
      aoClicar: async (_m, _x, _y, alvo) => {
        if (!alvo || alvo === `npc:${npc.id}`) return
        setFerramenta(null)
        const { error } = await supabase.rpc('npc_atacar', {
          p_npc: npc.id,
          p_ataque: indice,
          p_alvo_usuario: alvo.startsWith('npc:') ? null : alvo,
          p_alvo_npc: alvo.startsWith('npc:') ? alvo.slice(4) : null,
        })
        if (error) setErro(mensagemDeErro(error))
      },
    })
  }

  const efeitos = npc.efeitos ?? []

  return (
    <div className="npc-editor" role="dialog" aria-label={`Criatura: ${npc.nome}`}>
      <header>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          onBlur={() => nome.trim() && nome !== npc.nome && mudar({ nome: nome.trim() })}
          aria-label="Nome verdadeiro"
          maxLength={60}
        />
        <button type="button" className="mini" onClick={onFechar} aria-label="Fechar">
          ×
        </button>
      </header>
      <div className="npc-boneco">
        <Boneco id={npc.boneco} tamanho={56} />
        <button type="button" className="mini" onClick={() => setTrocarBoneco(!trocarBoneco)} aria-expanded={trocarBoneco}>
          {trocarBoneco ? 'pronto' : 'trocar boneco'}
        </button>
      </div>
      {trocarBoneco && (
        <EscolherBoneco
          valor={npc.boneco}
          onEscolher={(b) => mudar({ boneco: b })}
          grupoInicial={npc.categoria === 'Humanoides' ? 'Vilões e inimigos' : 'Monstros'}
        />
      )}

      <button
        type="button"
        className={`botao ${npc.escondido ? 'principal' : ''}`}
        onClick={() => mudar({ escondido: !npc.escondido })}
      >
        {npc.escondido ? 'Revelar aos jogadores' : 'Esconder dos jogadores'}
      </button>

      <label className="campo-mini largo">
        <span>Os jogadores veem</span>
        <select value={npc.mostrar} onChange={(e) => mudar({ mostrar: e.target.value as Npc['mostrar'] })}>
          <option value="apelido">nome genérico</option>
          <option value="nome">nome próprio ({npc.nome})</option>
          <option value="oculto">???</option>
        </select>
      </label>
      {npc.mostrar === 'apelido' && (
        <input
          value={apelido}
          onChange={(e) => setApelido(e.target.value)}
          onBlur={() => apelido !== npc.apelido && mudar({ apelido: apelido.trim() })}
          placeholder={`Nome genérico (ex.: Monstro da Neve). Vazio = ${npc.categoria || 'Criatura'}`}
          aria-label="Nome genérico"
          maxLength={60}
        />
      )}

      <div className="npc-vida">
        <span>
          Vida <strong>{npc.vida}</strong>/{npc.vida_max} · CA {npc.ca}
        </span>
        <input
          type="number"
          min={1}
          max={9999}
          value={quanto}
          onChange={(e) => setQuanto(Math.max(1, Number(e.target.value) || 1))}
          aria-label="Quanto"
        />
        <button type="button" className="mini perigo" onClick={() => mudar({ vida: npc.vida - quanto })}>
          dano
        </button>
        <button type="button" className="mini" onClick={() => mudar({ vida: npc.vida + quanto })}>
          cura
        </button>
      </div>

      {npc.ataques.length > 0 && (
        <div className="npc-ataques">
          {npc.ataques.map((a, i) => (
            <button key={i} type="button" className="mini" onClick={() => atacar(i)} disabled={!combate}>
              ⚔ {a.nome} {comSinal(a.bonus)} ({textoDoDano(a)})
            </button>
          ))}
          {!combate && <small className="dica">Ataques valem só em combate.</small>}
        </div>
      )}

      <div className="chips">
        {EFEITOS.filter((e) => !e.automatico).map((e) => {
          const ligado = efeitos.includes(e.id)
          return (
            <button
              key={e.id}
              type="button"
              title={e.texto}
              className={`chip${ligado ? ' ativo' : ''}`}
              onClick={() => mudar({ efeitos: ligado ? efeitos.filter((x) => x !== e.id) : [...efeitos, e.id] })}
            >
              {e.icone} {e.nome}
            </button>
          )
        })}
      </div>

      {npc.notas && <p className="dica">{npc.notas}</p>}

      <div className="ligacao-acoes">
        {combate && !noCombate && (
          <button type="button" className="mini" onClick={entrarNoCombate}>
            pôr no combate
          </button>
        )}
        <button type="button" className="mini perigo" onClick={apagar}>
          tirar do mapa
        </button>
      </div>
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
