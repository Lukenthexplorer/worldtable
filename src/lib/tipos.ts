export interface Personagem {
  id: string
  dono_id: string
  nome: string
  historia: string
  retrato_caminho: string | null
  criado_em: string
  atualizado_em: string
}

export interface Campanha {
  id: string
  nome: string
  codigo: string
  mestre_id: string
  criado_em: string
}

export interface MembroDoGrupo {
  usuario_id: string
  usuario: string
  personagem_id: string
  personagem_nome: string
  retrato_caminho: string | null
}
