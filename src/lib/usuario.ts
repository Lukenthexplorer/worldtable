/**
 * Login só com nome de usuário.
 * O Supabase Auth exige e-mail, então criamos um e-mail interno que ninguém vê.
 * Nenhuma mensagem é enviada para ele (a confirmação de e-mail fica desligada).
 */
const DOMINIO_INTERNO = 'velhaera.local'

export const REGRA_USUARIO = 'De 3 a 20 caracteres: letras sem acento, números ou _'
export const SENHA_MINIMA = 8

export function normalizarUsuario(bruto: string): string {
  return bruto.trim().toLowerCase()
}

export function usuarioValido(usuario: string): boolean {
  return /^[a-z0-9_]{3,20}$/.test(usuario)
}

export function emailInterno(usuario: string): string {
  return `${usuario}@${DOMINIO_INTERNO}`
}
