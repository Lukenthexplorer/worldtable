// Dicas de regra que aparecem na hora em que a regra acontece.
// Cada jogador liga ou desliga as suas (guardado neste navegador).

export type DicaId =
  | 'combate'
  | 'iniciativa'
  | 'minha_vez'
  | 'ataque'
  | 'critico'
  | 'disparada'
  | 'caido'
  | 'estabilizar'
  | 'efeito'

export const DICAS: Record<Exclude<DicaId, 'efeito'>, { titulo: string; texto: string }> = {
  combate: {
    titulo: 'Combate!',
    texto: 'Agora o jogo anda em turnos. Primeiro todos rolam a iniciativa; a ordem aparece na barra no alto do mapa.',
  },
  iniciativa: {
    titulo: 'Iniciativa',
    texto: 'É um d20 + o seu modificador de Destreza (o talento Alerta soma também a proficiência). Quem tira mais age primeiro.',
  },
  minha_vez: {
    titulo: 'Sua vez',
    texto:
      'Você pode andar até o seu deslocamento, fazer uma ação (atacar, disparada, ajudar…) e, se tiver, uma ação bônus. A reação serve fora da sua vez, como no ataque de oportunidade.',
  },
  ataque: {
    titulo: 'Ataque',
    texto:
      'O sistema rola d20 + o bônus da arma. Se igualar ou passar a defesa (CA) do alvo, acerta e rola o dano. 1 natural sempre erra.',
  },
  critico: {
    titulo: 'Crítico',
    texto: 'Um 20 natural sempre acerta e rola os dados de dano duas vezes.',
  },
  disparada: {
    titulo: 'Disparada',
    texto: 'Gasta a sua ação e dobra o movimento neste turno.',
  },
  caido: {
    titulo: 'Com 0 de vida',
    texto:
      'Você cai inconsciente. No começo de cada vez, role um teste contra a morte: 10 ou mais é sucesso. Três sucessos estabilizam; três falhas matam. Um 1 vale duas falhas; um 20 devolve 1 de vida. Levar dano caído soma uma falha.',
  },
  estabilizar: {
    titulo: 'Estabilizar',
    texto: 'Gasta a sua ação: teste de Medicina (Sabedoria), dificuldade 10. Quem fica estável para de rolar testes contra a morte.',
  },
}

const CHAVE = 'velhaera:dicas-desligadas'

export const dicasLigadas = () => localStorage.getItem(CHAVE) !== '1'
export const ligarDicas = (ligar: boolean) => {
  if (ligar) localStorage.removeItem(CHAVE)
  else localStorage.setItem(CHAVE, '1')
}
