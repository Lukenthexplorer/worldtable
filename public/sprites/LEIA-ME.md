# Bonecos (sprites)

Folhas de bonecos em pixel art vindas do projeto do Gabriel: https://github.com/gabriel-vivacqua/velha-era (`site/sprites/`).

- `pecas.json`: a lista completa dele (gente, criaturas, chão, paredes, portas, objetos…), com nome em português e a largura da folha (`fw`).
- `bonecos.json`: só gente, animais e monstros, com os nomes em português (gerada a partir do manifest e da tradução dele).
- Cada boneco ocupa 8 colunas × 4 linhas na folha: linhas = direção (frente, esquerda, direita, costas); colunas 0–3 andando, 4–6 atacando, 7 caído.

**Licença das imagens: falta confirmar com o Gabriel de onde vieram.**
- `../mapas-modelo/`: os 5 mapas de exemplo dele (sem textos), usados como modelos de mapa em blocos.
- `../mundo/mapa.webp`: o mapa do mundo pintado pelo código dele (`site/tiles.js` e `site/world/land.js`) a partir de `example/world.json`; `../mundo/mundo.json` tem as regiões e os lugares públicos, em português, sem segredos.
