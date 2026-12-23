import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Painel } from '../components/Painel'
import { Retrato } from '../components/Retrato'
import { useAuth } from '../lib/auth'
import { mensagemDeErro } from '../lib/erros'
import { supabase } from '../lib/supabase'
import type { Personagem } from '../lib/tipos'

export function EntrarCampanha() {
  const { usuarioId } = useAuth()
  const navegar = useNavigate()
  const [codigo, setCodigo] = useState('')
  const [personagens, setPersonagens] = useState<Personagem[] | null>(null)
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (!usuarioId) return
    supabase
      .from('personagens')
      .select('*')
      .eq('dono_id', usuarioId)
      .order('criado_em', { ascending: false })
      .then(({ data, error }) => {
        if (error) setErro(mensagemDeErro(error))
        else {
          setPersonagens(data)
          if (data.length === 1) setEscolhido(data[0].id)
        }
      })
  }, [usuarioId])

  async function entrar(evento: FormEvent) {
    evento.preventDefault()
    if (!escolhido) return setErro('Escolha um personagem.')
    setErro(null)
    setEnviando(true)
    // A busca pelo código acontece no servidor: o navegador nunca vê a lista de campanhas.
    const { data, error } = await supabase.rpc('entrar_campanha', {
      p_codigo: codigo,
      p_personagem: escolhido,
    })
    setEnviando(false)
    if (error) return setErro(mensagemDeErro(error))
    navegar(`/campanhas/${data as string}`)
  }

  return (
    <Painel titulo="Entrar na campanha" voltarPara="/menu" largo>
      {personagens?.length === 0 ? (
        <p>
          Você precisa de um personagem antes de entrar.{' '}
          <Link to="/personagens/novo">Criar personagem</Link>.
        </p>
      ) : (
        <form className="cartao" onSubmit={entrar}>
          <label className="campo">
            <span>Código da campanha</span>
            <input
              className="codigo"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              maxLength={6}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              required
            />
          </label>

          <fieldset className="escolha-personagem">
            <legend>Quem você leva?</legend>
            {personagens === null && <p>Carregando…</p>}
            {personagens?.map((p) => (
              <label key={p.id} className={escolhido === p.id ? 'opcao ativa' : 'opcao'}>
                <input
                  type="radio"
                  name="personagem"
                  value={p.id}
                  checked={escolhido === p.id}
                  onChange={() => setEscolhido(p.id)}
                />
                <Retrato caminho={p.retrato_caminho} boneco={p.boneco} nome={p.nome} tamanho={72} />
                <span>{p.nome}</span>
              </label>
            ))}
          </fieldset>

          {erro && (
            <p className="erro" role="alert">
              {erro}
            </p>
          )}
          <button
            className="botao principal"
            type="submit"
            disabled={enviando || codigo.length < 6 || !escolhido}
          >
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      )}
    </Painel>
  )
}
