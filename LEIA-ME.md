# Velha Era

O site em que o nosso grupo joga: mapa do mundo com campanhas, fichas, mapas para andar, dados, combates e cenas. O guia completo está no [README](README.md), em inglês.

## O que mudamos no projeto do Gabriel

Esta versão é o jogo do Gabriel (https://github.com/gabriel-vivacqua/velha-era) com poucas mudanças nossas:

- **Só `lukenthemaster` é mestre.** A conta de mestre só pode ter esse nome, e nenhum jogador pode usá-lo (`cloud/src/accounts.js`). Na tela de criar a conta do mestre o nome já vem preenchido.
- **Português por padrão.** O botão English continua trocando o idioma.
- **Testes no Mac:** `tests/chrome-path.js` usa o Chrome instalado no Mac e abre os testes em inglês, como foram escritos.

A versão anterior (React + Supabase) continua guardada no ramo `main` do git.

## Rodar no seu computador

1. Instale o [Node.js](https://nodejs.org) 22 ou mais novo.
2. Nesta pasta, rode `npm install` uma vez.
3. Rode `npm start` e abra o endereço que aparecer. Você é o mestre de um pequeno mundo de exemplo.

Salve um arquivo e recarregue a página para ver a mudança. A sua cópia é separada do site de verdade: nada que você fizer nela estraga o mundo do grupo. Para recomeçar, apague a pasta `.local`.

## Onde mexer na jogabilidade

- Regras e números (classes, perícias, armas, vida, ataques): `site/rules.js`
- Ordem dos turnos: `site/guide/turns.js`
- Combate na tela e dicas: `site/guide/guide.js`
- Clicar num inimigo e atacar, testes pedidos pelo mestre: `site/look/table.js`
- Andar nos mapas, portas, editor de mapas: `site/maps.js`
- Começar e conduzir a sessão: `site/play.js`
- Criar personagem: `site/guide/make.js`
- Dados: `site/dice/dice.js`
- Fichas: `site/app.js`
- O que um jogador **pode fazer**: `playerDo` em `cloud/src/index.js`
- O que um jogador **pode ver**: `cloud/src/view.js`

## Enviar uma mudança

Trabalhe em um branch e abra um pull request. Salvar aqui **não** muda o site de verdade: quem publica é o dono da conta Cloudflare.

Nunca coloque aqui senhas, links de entrada, tokens ou backups do mundo de verdade.
