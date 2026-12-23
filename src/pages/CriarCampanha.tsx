import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Painel } from '../components/Painel'
import { useAuth } from '../lib/auth'
import { mensagemDeErro } from '../lib/erros'
import { supabase } from '../lib/supabase'

export function CriarCampanha() {
  const navegar = useNavigate()
  const { usuario, podeMestrar } = useAuth()
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  async function criar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    setSalvando(true)
    // O banco preenche o mestre (quem está logado). O código vem depois, quando estiver pronta.
    const { data, error } = await supabase
      .from('campanhas')
      .insert({ nome: nome.trim() })
      .select('id')
      .single()
    setSalvando(false)
    if (error) return setErro(mensagemDeErro(error))
    navegar(`/campanhas/${data.id}`)
  }

  // Espera o perfil carregar antes de decidir.
  if (!usuario) return <Painel titulo="Criar campanha" voltarPara="/menu"><p>Carregando…</p></Painel>
  if (!podeMestrar)
    return (
      <Painel titulo="Criar campanha" voltarPara="/menu">
        <p>Só o mestre da Velha Era pode criar campanhas. Peça o código a ele para entrar.</p>
      </Painel>
    )

  return (
    <Painel titulo="Criar campanha" voltarPara="/menu">
      <form className="cartao" onSubmit={criar}>
        <p>
          A campanha nasce <strong>em preparação</strong>: monte os mapas e as notas com calma. O código de
          convite só é gerado quando você disser que ela está pronta.
        </p>
        <label className="campo">
          <span>Nome da campanha</span>
          <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} required />
        </label>
        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}
        <button className="botao principal" type="submit" disabled={salvando || !nome.trim()}>
          {salvando ? 'Criando…' : 'Criar campanha'}
        </button>
      </form>
    </Painel>
  )
}
