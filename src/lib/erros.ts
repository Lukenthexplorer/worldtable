/** Traduz as mensagens mais comuns do Supabase para português. */
export function mensagemDeErro(erro: unknown): string {
  const msg =
    typeof erro === 'object' && erro !== null && 'message' in erro
      ? String((erro as { message: unknown }).message)
      : String(erro)

  if (/invalid login credentials/i.test(msg)) return 'Usuário ou senha incorretos.'
  if (/already registered|already been registered|user_already_exists/i.test(msg))
    return 'Esse nome de usuário já existe. Escolha outro.'
  if (/password should be at least/i.test(msg)) return 'A senha é curta demais.'
  if (/email not confirmed/i.test(msg))
    return 'A confirmação de e-mail está ligada no Supabase. Desligue-a (veja as instruções).'
  if (/signups not allowed|signup.*disabled/i.test(msg)) return 'O cadastro está desligado no Supabase.'
  if (/email address .* is invalid|email_address_invalid/i.test(msg))
    return 'O Supabase recusou o e-mail interno. Avise o Claude para trocar o domínio interno.'
  if (/rate limit/i.test(msg)) return 'Muitas tentativas seguidas. Espere um pouco e tente de novo.'
  if (/failed to fetch|networkerror/i.test(msg)) return 'Sem conexão com o Supabase. Confira a internet e o .env.'
  if (/violates foreign key constraint.*campanha_membros/i.test(msg))
    return 'Este personagem está numa campanha e não pode ser apagado.'
  if (/payload too large|exceeded the maximum allowed size/i.test(msg))
    return 'A imagem passa de 10 MB.'
  if (/row-level security.*campanhas/i.test(msg)) return 'Só o mestre da Velha Era pode criar campanhas.'
  return msg
}
