import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../lib/auth'
import { mensagemDeErro } from '../lib/erros'
import { supabaseConfigurado } from '../lib/supabase'
import { REGRA_USUARIO, SENHA_MINIMA, normalizarUsuario, usuarioValido } from '../lib/usuario'

type Modo = 'entrar' | 'cadastrar'

export function Entrada() {
  const { sessao, carregando, entrar, cadastrar } = useAuth()
  const [modo, setModo] = useState<Modo>('entrar')
  const [usuario, setUsuario] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  if (!carregando && sessao) return <Navigate to="/menu" replace />

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)
    const nome = normalizarUsuario(usuario)

    if (modo === 'cadastrar') {
      if (!usuarioValido(nome)) return setErro(`Nome de usuário inválido. ${REGRA_USUARIO}.`)
      if (senha.length < SENHA_MINIMA) return setErro(`A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`)
      if (senha !== confirmacao) return setErro('As senhas não são iguais.')
    }

    setEnviando(true)
    try {
      if (modo === 'entrar') await entrar(nome, senha)
      else await cadastrar(nome, senha)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setEnviando(false)
    }
  }

  function trocarModo(novo: Modo) {
    setModo(novo)
    setErro(null)
    setConfirmacao('')
  }

  return (
    <main className="entrada">
      <h1 className="logo">Velha Era</h1>

      {!supabaseConfigurado && (
        <p className="aviso">
          O Supabase ainda não está configurado. Crie o arquivo <code>.env</code> a partir do{' '}
          <code>.env.example</code> e reinicie o <code>npm run dev</code>.
        </p>
      )}

      <form className="cartao" onSubmit={enviar}>
        <div className="abas" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={modo === 'entrar'}
            className={modo === 'entrar' ? 'aba ativa' : 'aba'}
            onClick={() => trocarModo('entrar')}
          >
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modo === 'cadastrar'}
            className={modo === 'cadastrar' ? 'aba ativa' : 'aba'}
            onClick={() => trocarModo('cadastrar')}
          >
            Criar conta
          </button>
        </div>

        <label className="campo">
          <span>Nome de usuário</span>
          <input
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
          {modo === 'cadastrar' && <small>{REGRA_USUARIO}.</small>}
        </label>

        <label className="campo">
          <span>Senha</span>
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
            required
          />
          {modo === 'cadastrar' && (
            <small>Pelo menos {SENHA_MINIMA} caracteres. Não há “esqueci a senha”: guarde-a bem.</small>
          )}
        </label>

        {modo === 'cadastrar' && (
          <label className="campo">
            <span>Repita a senha</span>
            <input
              type="password"
              value={confirmacao}
              onChange={(e) => setConfirmacao(e.target.value)}
              autoComplete="new-password"
              required
            />
          </label>
        )}

        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}

        <button className="botao principal" type="submit" disabled={enviando}>
          {enviando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>
      </form>
    </main>
  )
}
