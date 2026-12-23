import { Boneco } from './Boneco'
import { useState, type ReactNode } from 'react'
import { lerDano, type Combate, type Combatente } from '../lib/combate'
import { comSinal, type FichaCalculada } from '../lib/criacao'
import { mensagemDeErro } from '../lib/erros'
import type { Ficha } from '../lib/ficha'
import { urlDoRetrato } from '../lib/retratos'
import { supabase } from '../lib/supabase'
import type { Mapa, MembroDoGrupo } from '../lib/tipos'
import type { Ferramenta } from './VistaMapa'

// ---------------------------------------------------------------------
// Barra de iniciativa (no alto do mapa, para todos que estão no combate)
// ---------------------------------------------------------------------
export function BarraDeIniciativa({ combate, usuarioId }: { combate: Combate; usuarioId: string }) {
  return (
    <div className="barra-iniciativa" aria-label="Ordem do combate">
      <span className="rodada">{combate.comecou ? `Rodada ${combate.rodada}` : 'Iniciativa…'}</span>
      <ol>
        {combate.combatentes.map((c) => {
          const retrato = urlDoRetrato(c.retrato_caminho)
          const classes = [
            'iniciativa-item',
            c.id === combate.vez ? 'vez' : '',
            c.npc_id ? 'npc' : '',
            c.usuario_id === usuarioId ? 'eu' : '',
            c.caido ? 'caido' : '',
            c.escondido ? 'escondido' : '',
          ]
          return (
            <li key={c.id} className={classes.filter(Boolean).join(' ')} title={c.nome}>
              <span className="iniciativa-rosto">
                {retrato ? <img src={retrato} alt="" /> : c.boneco ? <Boneco id={c.boneco} tamanho={34} /> : c.nome.charAt(0).toUpperCase()}
              </span>
              <span className="iniciativa-nome">{c.nome}</span>
              <span className="iniciativa-valor">{c.iniciativa ?? '–'}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

// ---------------------------------------------------------------------
// Painel do combate (mestre)
// ---------------------------------------------------------------------
interface PropsPainel {
  campanhaId: string
  combate: Combate | null
  mapaVisto: string | null
  mapas: Mapa[]
  grupo: MembroDoGrupo[]
  onVerMapa: (id: string) => void
}

export function PainelCombate({ campanhaId, combate, mapaVisto, mapas, grupo, onVerMapa }: PropsPainel) {
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function chamar(funcao: string, args: Record<string, unknown>) {
    setErro(null)
    setOcupado(true)
    const { error } = await supabase.rpc(funcao, args)
    setOcupado(false)
    if (error) setErro(mensagemDeErro(error))
  }

  const nomeDoMapa = (id: string | null) => mapas.find((m) => m.id === id)?.nome

  if (!combate)
    return (
      <section className="lado-secao">
        <h2>Combate</h2>
        {mapaVisto ? (
          <>
            <p className="dica">
              Entram todos os jogadores e criaturas de {nomeDoMapa(mapaVisto)}. As criaturas rolam a iniciativa em
              segredo; os jogadores rolam a deles.
            </p>
            <button
              type="button"
              className="botao principal"
              disabled={ocupado}
              onClick={() => chamar('iniciar_combate', { p_campanha: campanhaId, p_mapa: mapaVisto })}
            >
              ⚔ Começar combate aqui
            </button>
          </>
        ) : (
          <p className="dica">Abra um mapa para começar um combate.</p>
        )}
        {erro && <p className="erro">{erro}</p>}
      </section>
    )

  const faltam = combate.combatentes.filter((c) => c.iniciativa === null)
  const foraDoCombate = grupo.filter(
    (m) => m.mapa_id === combate.mapa_id && !combate.combatentes.some((c) => c.usuario_id === m.usuario_id),
  )

  return (
    <section className="lado-secao combate-mestre">
      <h2>
        Combate <small>· {nomeDoMapa(combate.mapa_id)}</small>
      </h2>
      {mapaVisto !== combate.mapa_id && (
        <button type="button" className="mini" onClick={() => onVerMapa(combate.mapa_id)}>
          ver o mapa do combate
        </button>
      )}
      <p className="dica">
        {combate.comecou
          ? `Rodada ${combate.rodada}.`
          : faltam.length
            ? `Esperando a iniciativa de: ${faltam.map((c) => c.nome).join(', ')}.`
            : 'Todos rolaram. Pode começar.'}
      </p>
      <ol className="lista-combate">
        {combate.combatentes.map((c) => (
          <LinhaDoCombate
            key={c.id}
            c={c}
            vez={c.id === combate.vez}
            onTirar={() => chamar('sair_do_combate', { p_combatente: c.id })}
          />
        ))}
      </ol>
      {foraDoCombate.length > 0 && (
        <div className="chips">
          {foraDoCombate.map((m) => (
            <button
              key={m.usuario_id}
              type="button"
              className="chip"
              onClick={() => chamar('entrar_no_combate', { p_campanha: campanhaId, p_usuario: m.usuario_id, p_npc: null })}
            >
              + {m.personagem_nome}
            </button>
          ))}
        </div>
      )}
      <div className="combate-botoes">
        <button
          type="button"
          className="botao principal"
          disabled={ocupado}
          onClick={() => chamar('proximo_turno', { p_campanha: campanhaId })}
        >
          {combate.comecou ? 'Próximo turno' : 'Começar a rodada'}
        </button>
        <button
          type="button"
          className="botao"
          disabled={ocupado}
          onClick={() =>
            window.confirm('Encerrar o combate?') && chamar('encerrar_combate', { p_campanha: campanhaId })
          }
        >
          Encerrar
        </button>
      </div>
      <p className="dica">Clique numa criatura no mapa para revelar, mudar a vida, pôr efeitos ou atacar.</p>
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}

function LinhaDoCombate({ c, vez, onTirar }: { c: Combatente; vez: boolean; onTirar: () => void }) {
  return (
    <li className={`${vez ? 'vez' : ''}${c.caido ? ' caido' : ''}${c.escondido ? ' escondido' : ''}`}>
      <span className="combate-ini">{c.iniciativa ?? '–'}</span>
      <span className="combate-nome">
        {c.nome}
        {c.escondido && <small> (escondido)</small>}
        {c.vida !== undefined && (
          <small>
            {' '}
            · {c.vida}/{c.vida_max} PV · CA {c.ca}
          </small>
        )}
      </span>
      <span className="combate-usos" title="ação · ação bônus · reação">
        {c.acao ? '●' : '○'}
        {c.bonus ? '●' : '○'}
        {c.reacao ? '●' : '○'}
      </span>
      <button type="button" className="mini" onClick={onTirar} aria-label={`Tirar ${c.nome} do combate`}>
        ×
      </button>
    </li>
  )
}

// ---------------------------------------------------------------------
// Jogador: iniciativa, a sua vez, ataques e testes contra a morte
// ---------------------------------------------------------------------
interface PropsMeuTurno {
  campanhaId: string
  combate: Combate
  usuarioId: string
  ficha: Ficha
  calc: FichaCalculada | null
  setFerramenta: (f: Ferramenta) => void
  mirando: boolean
  onDica: (id: 'iniciativa' | 'ataque' | 'disparada' | 'estabilizar' | 'caido') => void
}

export function MeuTurno({ campanhaId, combate, usuarioId, ficha, calc, setFerramenta, mirando, onDica }: PropsMeuTurno) {
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [escolhendoArma, setEscolhendoArma] = useState<'acao' | 'bonus' | 'reacao' | null>(null)
  const eu = combate.combatentes.find((c) => c.usuario_id === usuarioId)
  if (!eu) return null
  const minhaVez = combate.vez === eu.id

  async function chamar(funcao: string, args: Record<string, unknown>) {
    setErro(null)
    setOcupado(true)
    const { error } = await supabase.rpc(funcao, args)
    setOcupado(false)
    if (error) setErro(mensagemDeErro(error))
    return !error
  }

  function mirar(instrucao: string, aoEscolher: (alvo: string) => void) {
    setFerramenta({
      tipo: 'clique',
      instrucao,
      aoClicar: (_m, _x, _y, alvo) => {
        if (!alvo || alvo === usuarioId) return
        setFerramenta(null)
        aoEscolher(alvo)
      },
    })
  }

  function atacarCom(indice: number, usar: 'acao' | 'bonus' | 'reacao') {
    const ataque = calc?.ataques[indice]
    if (!ataque) return
    setEscolhendoArma(null)
    onDica('ataque')
    mirar(`Clique no alvo (${ataque.nome})`, (alvo) => {
      const d = lerDano(ataque.dano)
      void chamar('atacar', {
        p_campanha: campanhaId,
        p_usar: usar,
        p_arma: ataque.nome,
        p_bonus: ataque.bonus,
        p_q: d.q,
        p_f: d.f,
        p_b: d.b,
        p_tipo: d.tipo,
        p_alvo_usuario: alvo.startsWith('npc:') ? null : alvo,
        p_alvo_npc: alvo.startsWith('npc:') ? alvo.slice(4) : null,
      })
    })
  }

  function estabilizar() {
    onDica('estabilizar')
    const medicina = calc?.pericias.find((p) => p.id === 'medicina')?.valor ?? 0
    mirar('Clique no colega caído', (alvo) => {
      if (alvo.startsWith('npc:')) return
      void chamar('estabilizar', { p_campanha: campanhaId, p_alvo: alvo, p_bonus: medicina })
    })
  }

  const painel = (conteudo: ReactNode, classe = '') => (
    <div className={`meu-turno ${classe}`} role="region" aria-label="Combate">
      {conteudo}
      {mirando && (
        <button type="button" className="mini" onClick={() => setFerramenta(null)}>
          cancelar o alvo
        </button>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  )

  // 1. Iniciativa
  if (eu.iniciativa === null)
    return painel(
      <>
        <strong>Role a iniciativa</strong>
        <button
          type="button"
          className="botao principal"
          disabled={ocupado}
          onClick={() => {
            onDica('iniciativa')
            void chamar('rolar_iniciativa', {
              p_campanha: campanhaId,
              p_bonus: calc?.iniciativa ?? 0,
              p_ca: calc?.ca ?? 10,
            })
          }}
        >
          🎲 d20 {comSinal(calc?.iniciativa ?? 0)}
        </button>
      </>,
      'destaque',
    )

  // 2. Caído
  if (ficha.vida === 0) {
    const marcas = (n: number, classe: string) =>
      [0, 1, 2].map((i) => <span key={i} className={`marca ${classe}${i < n ? ' feita' : ''}`} />)
    return painel(
      <>
        <strong>{ficha.morto ? 'Você morreu.' : ficha.estavel ? 'Estável, inconsciente.' : 'Caído!'}</strong>
        <div className="testes-morte" aria-label="Testes contra a morte">
          <span title="Sucessos">{marcas(ficha.morte_sucessos, 'sucesso')}</span>
          <span className="testes-sep">💀</span>
          <span title="Falhas">{marcas(ficha.morte_falhas, 'falha')}</span>
        </div>
        {minhaVez && !ficha.morto && !ficha.estavel && !eu.morte_rolada && (
          <button
            type="button"
            className="botao principal"
            disabled={ocupado}
            onClick={() => {
              onDica('caido')
              void chamar('teste_contra_a_morte', { p_campanha: campanhaId })
            }}
          >
            Rolar teste contra a morte
          </button>
        )}
        {minhaVez && (ficha.morto || ficha.estavel || eu.morte_rolada) && (
          <button
            type="button"
            className="botao"
            disabled={ocupado}
            onClick={() => chamar('proximo_turno', { p_campanha: campanhaId })}
          >
            Terminar a vez
          </button>
        )}
      </>,
      'caido',
    )
  }

  if (!combate.comecou) return painel(<span>Iniciativa: {eu.iniciativa}. Esperando o mestre começar.</span>)

  const listaDeArmas = escolhendoArma && (
    <div className="armas">
      {(calc?.ataques ?? []).map((a, i) => (
        <button key={a.nome} type="button" className="botao" onClick={() => atacarCom(i, escolhendoArma)}>
          {a.nome} <small>{comSinal(a.bonus)} · {a.dano}</small>
        </button>
      ))}
      {!calc && <small className="dica">Sem ficha: crie a ficha do personagem para atacar.</small>}
      <button type="button" className="mini" onClick={() => setEscolhendoArma(null)}>
        voltar
      </button>
    </div>
  )

  // 3. Fora da vez: só a reação.
  if (!minhaVez)
    return painel(
      escolhendoArma ? (
        listaDeArmas
      ) : (
        <>
          <span>Espere a sua vez.</span>
          <button
            type="button"
            className="mini"
            disabled={eu.reacao || ocupado}
            onClick={() => setEscolhendoArma('reacao')}
            title="Ataque de oportunidade: quando um inimigo sai do seu alcance."
          >
            ⚡ reação: atacar
          </button>
        </>
      ),
    )

  // 4. A minha vez
  return painel(
    escolhendoArma ? (
      listaDeArmas
    ) : (
      <>
        <strong>Sua vez</strong>
        <div className="usos">
          <Uso nome="Ação" usada={eu.acao} />
          <Uso nome="Ação bônus" usada={eu.bonus} />
          <Uso nome="Reação" usada={eu.reacao} />
        </div>
        <div className="acoes-turno">
          <button type="button" className="botao principal" disabled={eu.acao || ocupado} onClick={() => setEscolhendoArma('acao')}>
            ⚔ Atacar
          </button>
          <button
            type="button"
            className="botao"
            disabled={eu.acao || ocupado}
            onClick={() => {
              onDica('disparada')
              void chamar('marcar_acao', { p_combatente: eu.id, p_qual: 'disparada', p_usada: true })
            }}
          >
            🏃 Disparada
          </button>
          {combate.combatentes.some((c) => c.usuario_id && c.usuario_id !== usuarioId && c.caido) && (
            <button type="button" className="botao" disabled={eu.acao || ocupado} onClick={estabilizar}>
              ✚ Estabilizar
            </button>
          )}
          <button
            type="button"
            className="botao"
            disabled={eu.acao || ocupado}
            onClick={() => chamar('marcar_acao', { p_combatente: eu.id, p_qual: 'acao', p_usada: true })}
            title="Ajudar, esconder, esquivar, usar um objeto… o mestre narra."
          >
            Outra ação
          </button>
          <button type="button" className="botao" disabled={eu.bonus || ocupado} onClick={() => setEscolhendoArma('bonus')}>
            Ataque bônus
          </button>
          <button
            type="button"
            className="botao"
            disabled={eu.bonus || ocupado}
            onClick={() => chamar('marcar_acao', { p_combatente: eu.id, p_qual: 'bonus', p_usada: true })}
          >
            Outra ação bônus
          </button>
        </div>
        <button
          type="button"
          className="botao terminar"
          disabled={ocupado}
          onClick={() => {
            setFerramenta(null)
            void chamar('proximo_turno', { p_campanha: campanhaId })
          }}
        >
          Terminar a vez
        </button>
      </>
    ),
    'minha-vez',
  )
}

function Uso({ nome, usada }: { nome: string; usada: boolean }) {
  return <span className={`uso${usada ? ' usada' : ''}`}>{nome}</span>
}

// ---------------------------------------------------------------------
// Dica de regra
// ---------------------------------------------------------------------
export function DicaDeRegra({
  dica,
  onFechar,
  onDesligar,
}: {
  dica: { titulo: string; texto: string }
  onFechar: () => void
  onDesligar: () => void
}) {
  return (
    <div className="dica-regra" role="status">
      <strong>💡 {dica.titulo}</strong>
      <p>{dica.texto}</p>
      <div>
        <button type="button" className="mini" onClick={onFechar}>
          entendi
        </button>
        <button type="button" className="mini" onClick={onDesligar}>
          desligar dicas
        </button>
      </div>
    </div>
  )
}
