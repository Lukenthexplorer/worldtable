import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { emailInterno, normalizarUsuario } from './usuario'

interface AuthEstado {
  carregando: boolean
  sessao: Session | null
  usuarioId: string | null
  /** Nome de usuário público (tabela perfis). */
  usuario: string | null
  /** Só a conta do mestre pode criar campanhas (o banco também garante isso). */
  podeMestrar: boolean
  entrar: (usuario: string, senha: string) => Promise<void>
  cadastrar: (usuario: string, senha: string) => Promise<void>
  sair: () => Promise<void>
}

const AuthContexto = createContext<AuthEstado | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [perfil, setPerfil] = useState<{ id: string; usuario: string; podeMestrar: boolean } | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSessao(data.session)
      setCarregando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, novaSessao) => {
      setSessao(novaSessao)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const usuarioId = sessao?.user.id ?? null
  // Só vale o perfil da conta logada agora (evita mostrar o nome da conta anterior).
  const perfilAtual = perfil && perfil.id === usuarioId ? perfil : null
  const usuario = perfilAtual?.usuario ?? null
  const podeMestrar = perfilAtual?.podeMestrar ?? false

  useEffect(() => {
    if (!usuarioId) return
    let ativo = true
    supabase
      .from('perfis')
      .select('usuario, pode_mestrar')
      .eq('id', usuarioId)
      .maybeSingle()
      .then(({ data }) => {
        if (ativo && data)
          setPerfil({ id: usuarioId, usuario: data.usuario, podeMestrar: data.pode_mestrar })
      })
    return () => {
      ativo = false
    }
  }, [usuarioId])

  async function entrar(bruto: string, senha: string) {
    const { error } = await supabase.auth.signInWithPassword({
      email: emailInterno(normalizarUsuario(bruto)),
      password: senha,
    })
    if (error) throw error
  }

  async function cadastrar(bruto: string, senha: string) {
    const nome = normalizarUsuario(bruto)
    const { data, error } = await supabase.auth.signUp({
      email: emailInterno(nome),
      password: senha,
      options: { data: { usuario: nome } },
    })
    if (error) throw error
    // Com a confirmação de e-mail desligada, o cadastro já devolve a sessão.
    // Sem sessão, ou o nome já existe ou a confirmação ainda está ligada.
    if (!data.session) {
      throw new Error(
        data.user?.identities?.length === 0
          ? 'Esse nome de usuário já existe. Escolha outro.'
          : 'email not confirmed',
      )
    }
  }

  async function sair() {
    await supabase.auth.signOut()
  }

  return (
    <AuthContexto.Provider
      value={{ carregando, sessao, usuarioId, usuario, podeMestrar, entrar, cadastrar, sair }}
    >
      {children}
    </AuthContexto.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export function useAuth(): AuthEstado {
  const contexto = useContext(AuthContexto)
  if (!contexto) throw new Error('useAuth precisa estar dentro de <AuthProvider>')
  return contexto
}
