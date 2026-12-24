import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../lib/auth'
import { mensagemDeErro } from '../lib/erros'
import { supabase } from '../lib/supabase'
import type { Campanha } from '../lib/tipos'

export function Menu() {
  const { usuario, usuarioId, podeMestrar, sair } = useAuth()
  const [campanhas, setCampanhas] = useState<Campanha[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    // A regra de acesso já devolve só as campanhas em que a pessoa é mestre ou jogador.
    supabase
      .from('campanhas')
      .select('*')
      .order('criado_em', { ascending: false })
      .then(({ data, error }) => {
        if (error) setErro(mensagemDeErro(error))
        else setCampanhas(data)
      })
  }, [])

  return (
    <main className="menu">
      <h1 className="logo">Velha Era</h1>
      {usuario && <p className="saudacao">Bem-vindo, {usuario}.</p>}

      <nav className="menu-opcoes" aria-label="Menu principal">
        <Link className="botao principal grande" to="/personagens/novo">
          Criar personagem
        </Link>
        <Link className="botao grande" to="/personagens">
          Biblioteca de personagens
        </Link>
        <Link className="botao grande" to="/campanhas/entrar">
          Entrar na campanha
        </Link>
        <Link className="botao grande" to="/mundo">
          Mapa do mundo
        </Link>
        {podeMestrar && (
          <Link className="botao grande" to="/campanhas/nova">
            Criar campanha como mestre
          </Link>
        )}
      </nav>

      {erro && <p className="erro">{erro}</p>}
      {campanhas && campanhas.length > 0 && (
        <section className="cartao lista-campanhas">
          <h2>Suas campanhas</h2>
          <ul>
            {campanhas.map((c) => (
              <li key={c.id}>
                <Link to={`/campanhas/${c.id}`}>{c.nome}</Link>
                <span className="etiqueta">{c.mestre_id === usuarioId ? 'Mestre' : 'Jogador'}</span>
                {!c.codigo && <span className="etiqueta preparando">em preparação</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <button className="botao discreto" type="button" onClick={sair}>
        Sair
      </button>
    </main>
  )
}
