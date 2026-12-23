import { useRef, useState } from 'react'
import { atributosBase, atributosFinais, bonusDeAntecedente, comSinal, modificador, valoresDisponiveis } from '../lib/criacao'
import type { Escolhas } from '../lib/criacao'
import { caixaDeDados, notacao } from '../lib/dados3d'
import { mensagemDeErro } from '../lib/erros'
import { ATRIBUTOS, VALORES_PADRAO, antecedente, classe, nomeDoAtributo, type AtributoId } from '../lib/regras'
import { supabase } from '../lib/supabase'
import { Dica } from './Dica'

export interface Rolagem {
  dados: number[]
  valores: number[]
}

interface Props {
  e: Escolhas
  mudar: (parcial: Partial<Escolhas>) => void
  personagemId: string
  rolagem: Rolagem | null
  setRolagem: (r: Rolagem) => void
}

export const ID_CENA_CRIACAO = 'cena-dados-criacao'

/** Passo 2: gerar os atributos, distribuir e somar o bônus do antecedente. */
export function PassoAtributos({ e, mudar, personagemId, rolagem, setRolagem }: Props) {
  // Quantos grupos de 4d6 já apareceram na tela (a animação revela um por vez).
  const [revelados, setRevelados] = useState(rolagem ? 6 : 0)
  const [rolando, setRolando] = useState(false)
  // O botão "pular" precisa ser lido dentro do laço assíncrono.
  const pular = useRef(false)
  const [erro, setErro] = useState<string | null>(null)

  const c = classe(e.classe)
  const ant = antecedente(e.antecedente)
  const rolados = rolagem && revelados >= 6 ? rolagem.valores : null
  const valores = valoresDisponiveis(e, rolados)
  const base = atributosBase(e, rolados)
  const bonus = bonusDeAntecedente(e)
  const finais = atributosFinais(e, rolados)

  async function rolar() {
    setErro(null)
    setRolando(true)
    const { data, error } = await supabase.rpc('rolar_atributos', { p_personagem: personagemId })
    if (error || !data) {
      setRolando(false)
      return setErro(mensagemDeErro(error))
    }
    const r: Rolagem = { dados: data.dados, valores: data.valores }
    setRolagem(r)
    const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (semMovimento) {
      setRevelados(6)
      return setRolando(false)
    }
    try {
      const caixa = await caixaDeDados(ID_CENA_CRIACAO)
      for (let i = 0; i < 6; i++) {
        if (pular.current) break
        await caixa.roll(notacao(6, r.dados.slice(i * 4, i * 4 + 4)))
        setRevelados(i + 1)
        await new Promise((ok) => setTimeout(ok, 700))
      }
      caixa.clearDice()
    } catch (falha) {
      console.warn('Dados 3D indisponíveis:', falha)
    }
    setRevelados(6)
    setRolando(false)
  }

  function escolherMetodo(metodo: Escolhas['metodo']) {
    mudar({ metodo, atribuicao: [null, null, null, null, null, null] })
  }

  function atribuir(indiceAtributo: number, valor: string) {
    const atribuicao = [...e.atribuicao]
    atribuicao[indiceAtributo] = valor === '' ? null : Number(valor)
    mudar({ atribuicao })
  }

  function digitar(indiceAtributo: number, valor: string) {
    const digitados = [...e.digitados]
    digitados[indiceAtributo] = Number(valor)
    mudar({ digitados })
  }

  function distribuirSugerido() {
    // Coloca os maiores valores nos atributos que a classe mais usa.
    const ordem: Record<string, AtributoId[]> = {
      barbaro: ['FOR', 'CON', 'DES', 'SAB', 'CAR', 'INT'],
      guerreiro: ['FOR', 'CON', 'DES', 'SAB', 'INT', 'CAR'],
      ladino: ['DES', 'CON', 'INT', 'SAB', 'CAR', 'FOR'],
      monge: ['DES', 'SAB', 'CON', 'FOR', 'INT', 'CAR'],
    }
    const prioridade = ordem[e.classe ?? 'guerreiro']
    const indices = valores.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v)
    const atribuicao: (number | null)[] = [null, null, null, null, null, null]
    prioridade.forEach((id, n) => {
      atribuicao[ATRIBUTOS.findIndex((a) => a.id === id)] = indices[n]?.i ?? null
    })
    mudar({ atribuicao })
  }

  return (
    <div className="passo">
      <p className="passo-intro">
        Os seis atributos dizem do que o corpo e a mente do personagem são capazes. Cada um vai de 3 a 20, e
        quanto maior, melhor. O que conta no jogo é o <strong>modificador</strong>: +2 com 14, +3 com 16.
        <Dica>Modificador = (valor − 10) ÷ 2, arredondado para baixo. Ele entra em quase toda rolagem.</Dica>
      </p>
      {c && (
        <p className="dica">
          O {c.nome.toLowerCase()} usa mais: <strong>{c.principal}</strong>.
        </p>
      )}

      <h3>Como gerar os valores</h3>
      <div className="cartas cartas-3">
        <button
          type="button"
          className="carta-escolha"
          aria-pressed={e.metodo === 'rolado'}
          onClick={() => escolherMetodo('rolado')}
        >
          <strong>Rolar os dados</strong>
          <span>4d6 seis vezes; descarta o menor dado de cada vez. O servidor rola, e só uma vez.</span>
        </button>
        <button
          type="button"
          className="carta-escolha"
          aria-pressed={e.metodo === 'padrao'}
          onClick={() => escolherMetodo('padrao')}
        >
          <strong>Valores padrão</strong>
          <span>{VALORES_PADRAO.join(', ')}. Equilibrado, sem sorte nem azar.</span>
        </button>
        <button
          type="button"
          className="carta-escolha"
          aria-pressed={e.metodo === 'digitado'}
          onClick={() => escolherMetodo('digitado')}
        >
          <strong>Digitar</strong>
          <span>Para quem rolou na mesa ou combinou com o mestre. O mestre vê que foi digitado.</span>
        </button>
      </div>

      {e.metodo === 'rolado' && (
        <div className="rolagem-atributos">
          {!rolagem && (
            <button type="button" className="botao principal grande" onClick={rolar} disabled={rolando}>
              {rolando ? 'Rolando…' : 'Rolar agora'}
            </button>
          )}
          {rolagem && (
            <ol className="grupos-4d6">
              {Array.from({ length: 6 }, (_, i) => {
                const grupo = rolagem.dados.slice(i * 4, i * 4 + 4)
                const menor = grupo.indexOf(Math.min(...grupo))
                return (
                  <li key={i} className={i < revelados ? 'revelado' : 'escondido'}>
                    {i < revelados ? (
                      <>
                        {grupo.map((d, n) => (
                          <span key={n} className={`dado-mini${n === menor ? ' descartado' : ''}`}>
                            {d}
                          </span>
                        ))}
                        <strong>= {rolagem.valores[i]}</strong>
                      </>
                    ) : (
                      <span className="dica">…</span>
                    )}
                  </li>
                )
              })}
            </ol>
          )}
          {rolando && revelados < 6 && (
            <button type="button" className="botao discreto" onClick={() => (pular.current = true)}>
              Pular animação
            </button>
          )}
        </div>
      )}
      {erro && <p className="erro">{erro}</p>}

      {e.metodo && (e.metodo !== 'rolado' || rolados) && (
        <>
          <h3>
            Distribua
            <Dica>
              Cada valor vai para um atributo. Coloque os maiores nos atributos que sua classe mais usa.
            </Dica>
          </h3>
          {e.metodo !== 'digitado' && (
            <button type="button" className="botao" onClick={distribuirSugerido}>
              Distribuir para mim
            </button>
          )}
          <table className="tabela-atributos">
            <thead>
              <tr>
                <th>Atributo</th>
                <th>Valor</th>
                <th>Antecedente</th>
                <th>Total</th>
                <th>Mod.</th>
              </tr>
            </thead>
            <tbody>
              {ATRIBUTOS.map((a, i) => (
                <tr key={a.id}>
                  <th scope="row">
                    {a.nome}
                    <Dica>{a.dica}</Dica>
                  </th>
                  <td>
                    {e.metodo === 'digitado' ? (
                      <input
                        type="number"
                        min={3}
                        max={18}
                        value={e.digitados[i]}
                        onChange={(ev) => digitar(i, ev.target.value)}
                        aria-label={`Valor de ${a.nome}`}
                      />
                    ) : (
                      <select
                        value={e.atribuicao[i] ?? ''}
                        onChange={(ev) => atribuir(i, ev.target.value)}
                        aria-label={`Valor de ${a.nome}`}
                      >
                        <option value="">—</option>
                        {valores.map((v, n) => {
                          const usado = e.atribuicao.some((x, j) => x === n && j !== i)
                          return (
                            <option key={n} value={n} disabled={usado}>
                              {v}
                            </option>
                          )
                        })}
                      </select>
                    )}
                  </td>
                  <td>{bonus[i] ? `+${bonus[i]}` : ''}</td>
                  <td>
                    <strong>{base[i] === null ? '—' : finais[a.id]}</strong>
                  </td>
                  <td>{base[i] === null ? '' : comSinal(modificador(finais[a.id]))}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {ant && (
            <>
              <h3>
                Bônus do antecedente
                <Dica>
                  O que o personagem fazia antes deixou marcas. {ant.nome} pode subir{' '}
                  {ant.atributos.map(nomeDoAtributo).join(', ')}. Nenhum atributo passa de 20.
                </Dica>
              </h3>
              <div className="bonus-modos">
                <label className="opcao-linha">
                  <input
                    type="radio"
                    name="bonus"
                    checked={e.bonusModo === '2-1'}
                    onChange={() => mudar({ bonusModo: '2-1' })}
                  />
                  +2 em um e +1 em outro
                </label>
                {e.bonusModo === '2-1' && (
                  <div className="bonus-escolhas">
                    <label className="campo-mini">
                      <span>+2 em</span>
                      <select value={e.mais2 ?? ''} onChange={(ev) => mudar({ mais2: ev.target.value as AtributoId })}>
                        <option value="">—</option>
                        {ant.atributos.map((id) => (
                          <option key={id} value={id}>
                            {nomeDoAtributo(id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="campo-mini">
                      <span>+1 em</span>
                      <select value={e.mais1 ?? ''} onChange={(ev) => mudar({ mais1: ev.target.value as AtributoId })}>
                        <option value="">—</option>
                        {ant.atributos
                          .filter((id) => id !== e.mais2)
                          .map((id) => (
                            <option key={id} value={id}>
                              {nomeDoAtributo(id)}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                )}
                <label className="opcao-linha">
                  <input
                    type="radio"
                    name="bonus"
                    checked={e.bonusModo === '1-1-1'}
                    onChange={() => mudar({ bonusModo: '1-1-1' })}
                  />
                  +1 em cada: {ant.atributos.map(nomeDoAtributo).join(', ')}
                </label>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
