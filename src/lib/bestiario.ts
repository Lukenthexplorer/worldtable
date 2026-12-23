// Bestiário: criaturas do SRD 5.2.1 (CC-BY-4.0), traduzidas e resumidas.
// Os números são o ponto de partida; o mestre pode mudar cada criatura no mapa.
import type { AtaqueDeNpc } from './combate'

export interface Criatura {
  id: string
  nome: string
  categoria: Categoria
  nd: string
  ca: number
  pv: number
  iniciativa: number
  deslocamento: number
  ataques: AtaqueDeNpc[]
  notas: string
}

export const CATEGORIAS = ['Humanoides', 'Feras', 'Mortos-vivos', 'Monstros', 'Gigantes'] as const
export type Categoria = (typeof CATEGORIAS)[number]

const a = (nome: string, bonus: number, q: number, f: number, b: number, tipo: string): AtaqueDeNpc => ({
  nome,
  bonus,
  q,
  f,
  b,
  tipo,
})

export const BESTIARIO: Criatura[] = [
  // Humanoides
  { id: 'bandido', nome: 'Bandido', categoria: 'Humanoides', nd: '1/8', ca: 12, pv: 11, iniciativa: 1, deslocamento: 9,
    ataques: [a('Cimitarra', 3, 1, 6, 1, 'cortante'), a('Besta leve', 3, 1, 8, 1, 'perfurante')], notas: '' },
  { id: 'capitao-bandido', nome: 'Capitão Bandido', categoria: 'Humanoides', nd: '2', ca: 15, pv: 52, iniciativa: 3, deslocamento: 9,
    ataques: [a('Cimitarra', 5, 1, 6, 3, 'cortante'), a('Adaga', 5, 1, 4, 3, 'perfurante')],
    notas: 'Multiataque: dois ataques por turno. Reação: aparar (+2 na CA contra um ataque).' },
  { id: 'guarda', nome: 'Guarda', categoria: 'Humanoides', nd: '1/8', ca: 16, pv: 11, iniciativa: 1, deslocamento: 9,
    ataques: [a('Lança', 3, 1, 6, 1, 'perfurante')], notas: '' },
  { id: 'batedor', nome: 'Batedor', categoria: 'Humanoides', nd: '1/2', ca: 13, pv: 16, iniciativa: 2, deslocamento: 9,
    ataques: [a('Espada curta', 4, 1, 6, 2, 'perfurante'), a('Arco longo', 4, 1, 8, 2, 'perfurante')],
    notas: 'Multiataque: dois ataques. Vantagem em Percepção pela visão e audição.' },
  { id: 'cultista', nome: 'Cultista', categoria: 'Humanoides', nd: '1/8', ca: 12, pv: 9, iniciativa: 1, deslocamento: 9,
    ataques: [a('Foice ritual', 3, 1, 4, 1, 'cortante')], notas: '' },
  { id: 'valentao', nome: 'Valentão', categoria: 'Humanoides', nd: '1/2', ca: 12, pv: 32, iniciativa: 1, deslocamento: 9,
    ataques: [a('Maça', 4, 1, 6, 2, 'contundente'), a('Besta pesada', 2, 1, 10, 0, 'perfurante')],
    notas: 'Táticas de bando: vantagem no ataque se um aliado está perto do alvo.' },
  { id: 'veterano', nome: 'Veterano Guerreiro', categoria: 'Humanoides', nd: '3', ca: 17, pv: 65, iniciativa: 3, deslocamento: 9,
    ataques: [a('Montante', 5, 2, 6, 3, 'cortante'), a('Besta pesada', 3, 1, 10, 1, 'perfurante')],
    notas: 'Multiataque: dois ataques.' },
  { id: 'goblin', nome: 'Goblin Guerreiro', categoria: 'Humanoides', nd: '1/4', ca: 15, pv: 10, iniciativa: 2, deslocamento: 9,
    ataques: [a('Cimitarra', 4, 1, 6, 2, 'cortante'), a('Arco curto', 4, 1, 6, 2, 'perfurante')],
    notas: 'Fuga ágil: pode se esconder ou desengajar como ação bônus.' },
  { id: 'chefe-goblin', nome: 'Chefe Goblin', categoria: 'Humanoides', nd: '1', ca: 17, pv: 21, iniciativa: 2, deslocamento: 9,
    ataques: [a('Cimitarra', 4, 1, 6, 2, 'cortante'), a('Arco curto', 4, 1, 6, 2, 'perfurante')],
    notas: 'Multiataque: dois ataques. Reação: troca de lugar com um goblin perto para ele levar o ataque.' },
  { id: 'hobgoblin', nome: 'Hobgoblin Guerreiro', categoria: 'Humanoides', nd: '1/2', ca: 18, pv: 11, iniciativa: 1, deslocamento: 9,
    ataques: [a('Espada longa', 3, 1, 10, 1, 'cortante'), a('Arco longo', 3, 1, 8, 1, 'perfurante')],
    notas: 'Táticas de bando.' },

  // Feras
  { id: 'lobo', nome: 'Lobo', categoria: 'Feras', nd: '1/4', ca: 12, pv: 11, iniciativa: 2, deslocamento: 12,
    ataques: [a('Mordida', 4, 1, 6, 2, 'perfurante')],
    notas: 'Táticas de bando. Ao acertar, um alvo Médio ou menor fica Caído.' },
  { id: 'lobo-atroz', nome: 'Lobo Atroz', categoria: 'Feras', nd: '1', ca: 14, pv: 22, iniciativa: 2, deslocamento: 15,
    ataques: [a('Mordida', 5, 1, 10, 3, 'perfurante')], notas: 'Táticas de bando. Ao acertar, derruba (Caído).' },
  { id: 'urso-pardo', nome: 'Urso-pardo', categoria: 'Feras', nd: '1', ca: 11, pv: 22, iniciativa: 1, deslocamento: 12,
    ataques: [a('Mordida', 5, 1, 8, 3, 'perfurante'), a('Garras', 5, 1, 4, 3, 'cortante')],
    notas: 'Multiataque: mordida e garras.' },
  { id: 'urso-polar', nome: 'Urso-polar', categoria: 'Feras', nd: '2', ca: 12, pv: 42, iniciativa: 2, deslocamento: 12,
    ataques: [a('Dilacerar', 7, 1, 8, 5, 'cortante')], notas: 'Multiataque: dois ataques. Nada a 9 m.' },
  { id: 'aranha-gigante', nome: 'Aranha Gigante', categoria: 'Feras', nd: '1', ca: 14, pv: 26, iniciativa: 3, deslocamento: 9,
    ataques: [a('Mordida', 5, 1, 8, 3, 'perfurante')],
    notas: 'A mordida também causa 2d8 de veneno. Teia (recarga 5–6): prende o alvo (Contido).' },
  { id: 'rato-gigante', nome: 'Rato Gigante', categoria: 'Feras', nd: '1/8', ca: 13, pv: 7, iniciativa: 3, deslocamento: 9,
    ataques: [a('Mordida', 5, 1, 4, 3, 'perfurante')], notas: 'Táticas de bando.' },
  { id: 'javali', nome: 'Javali', categoria: 'Feras', nd: '1/4', ca: 11, pv: 13, iniciativa: 0, deslocamento: 12,
    ataques: [a('Presa', 3, 1, 6, 1, 'perfurante')], notas: 'Investida: +1d6 se correr 6 m em linha reta antes.' },

  // Mortos-vivos
  { id: 'esqueleto', nome: 'Esqueleto', categoria: 'Mortos-vivos', nd: '1/4', ca: 14, pv: 13, iniciativa: 3, deslocamento: 9,
    ataques: [a('Espada curta', 5, 1, 6, 3, 'perfurante'), a('Arco curto', 5, 1, 6, 3, 'perfurante')],
    notas: 'Vulnerável a dano contundente. Imune a veneno.' },
  { id: 'zumbi', nome: 'Zumbi', categoria: 'Mortos-vivos', nd: '1/4', ca: 8, pv: 15, iniciativa: -2, deslocamento: 6,
    ataques: [a('Pancada', 3, 1, 8, 1, 'contundente')],
    notas: 'Fortitude de morto-vivo: ao cair a 0, salvaguarda de CON (CD 5 + dano) para ficar com 1 de vida.' },
  { id: 'carnical', nome: 'Carniçal', categoria: 'Mortos-vivos', nd: '1', ca: 12, pv: 22, iniciativa: 2, deslocamento: 9,
    ataques: [a('Mordida', 4, 1, 6, 2, 'perfurante'), a('Garra', 4, 1, 4, 2, 'cortante')],
    notas: 'A garra paralisa (salvaguarda de CON CD 10) quem não é elfo nem morto-vivo.' },

  // Monstros
  { id: 'lobo-invernal', nome: 'Lobo Invernal', categoria: 'Monstros', nd: '3', ca: 13, pv: 75, iniciativa: 1, deslocamento: 15,
    ataques: [a('Mordida', 6, 2, 6, 4, 'perfurante')],
    notas: 'Sopro gélido (recarga 5–6): cone de 4,5 m, 4d8 de frio (salvaguarda de DES CD 12, metade). Imune a frio.' },
  { id: 'corujurso', nome: 'Corujurso', categoria: 'Monstros', nd: '3', ca: 13, pv: 59, iniciativa: 1, deslocamento: 12,
    ataques: [a('Dilacerar', 7, 2, 8, 5, 'cortante')], notas: 'Multiataque: dois ataques.' },

  // Gigantes
  { id: 'ogro', nome: 'Ogro', categoria: 'Gigantes', nd: '2', ca: 11, pv: 68, iniciativa: -1, deslocamento: 12,
    ataques: [a('Clava grande', 6, 2, 8, 4, 'contundente'), a('Azagaia', 6, 2, 6, 4, 'perfurante')], notas: '' },
  { id: 'troll', nome: 'Troll', categoria: 'Gigantes', nd: '5', ca: 15, pv: 94, iniciativa: 1, deslocamento: 9,
    ataques: [a('Garras', 7, 2, 6, 4, 'cortante')],
    notas: 'Multiataque: três ataques. Regenera 15 de vida no começo da vez, a menos que leve dano de fogo ou ácido.' },
]
