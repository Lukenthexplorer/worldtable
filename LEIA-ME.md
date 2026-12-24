# Velha Era

Mesa de RPG online do grupo. As decisões do projeto estão em [plano-do-jogo.md](plano-do-jogo.md).

## Rodar no seu computador

Precisa do Node 20 ou mais novo (`node -v` para conferir).

```bash
cd ~/WorldTable
npm install          # só na primeira vez, ou quando mudarem as dependências
npm run dev          # abre em http://localhost:5173
```

Para parar, aperte `Ctrl + C` no terminal.

## Supabase local (o que usamos agora)

Por enquanto o banco roda no seu Mac, dentro do Docker. A conta grátis já tem 2 projetos ativos na nuvem.

1. Abra o **Docker Desktop** e espere a baleia parar de se mexer.
2. No terminal, dentro da pasta do projeto:
   ```bash
   npx supabase start    # liga o banco (o .env já aponta para ele)
   npm run dev           # liga o site
   ```
3. Painel do banco (tabelas, usuários, arquivos): http://127.0.0.1:55323
4. Para desligar o banco: `npx supabase stop`. Os dados ficam guardados para a próxima vez.

As portas são 553xx para não brigar com o outro projeto local (`ia-quest`), que usa 543xx.

Para apagar tudo e recomeçar do zero (cuidado, apaga contas e personagens): `npx supabase db reset`.

## Supabase na nuvem (para jogar com o grupo, mais tarde)

1. Em [supabase.com](https://supabase.com), crie um projeto (**New project**). Use a região **South America (São Paulo)** e guarde a senha do banco num lugar seguro.
2. Vá em **Authentication → Sign In / Providers → Email**:
   - deixe o provedor **Email** ligado;
   - **desligue “Confirm email”**, porque o site usa um e-mail interno que não recebe mensagens;
   - deixe **“Allow new users to sign up”** ligado.
3. Vá em **SQL Editor → New query**, cole todo o arquivo `supabase/migrations/0001_etapa1.sql` e clique em **Run**. Deve aparecer “Success”.
4. Vá em **Project Settings → API Keys** e copie a chave **Publishable** (`sb_publishable_...`). A URL do projeto aparece no botão **Connect**, no topo da página, ou em **Project Settings → Data API**.
   **Nunca** use a chave *secret* nem a *service_role* no site.
5. Na pasta do projeto:
   ```bash
   cp .env.example .env
   ```
   Abra o `.env` e cole a URL e a chave. O `.env` fica fora do Git.
6. Reinicie o `npm run dev`.
7. **Crie a conta `lukenthemaster` antes de passar o link para alguém.** Só essa conta pode criar campanhas, e o primeiro a registrar o nome fica com ele.

## A mesa (etapa 2)

- **Mestre:** no painel ao lado do mapa, envie as imagens dos mapas (até 10 MB). O primeiro vira o **mapa inicial**: quem entra na campanha chega nele. A estrela (★) troca o mapa inicial.
- **Salto direto:** marque os jogadores, escolha o destino e clique em **Levar**. Eles chegam juntos no centro do mapa.
- **Andar:** cada jogador arrasta o próprio token; o mestre arrasta qualquer um. Roda do mouse aproxima e afasta; arrastar o fundo move a vista; ⤢ mostra o mapa inteiro.
- **Dados:** escolha quantos e o bônus e clique no dado. O resultado é sorteado no servidor e aparece para todos.
- Cada jogador só recebe a imagem e as posições do mapa em que está. Colegas em outro mapa aparecem apagados, como "em outro lugar".

## Ficha, itens e ouro

- Cada personagem tem uma **ficha por campanha**: vida, mana (4 + 2 por nível), nível, XP, mochila e ouro. Começa no nível 1, com 10 de vida e a mochila básica.
- **Jogador:** vê no topo do mapa o retrato com a moldura do nível e as barras; ao lado, a mochila e o ouro. Clicar num item mostra a descrição e o botão **largar**.
- **Mestre:** em **Jogadores**, marque uma pessoa ou o **grupo todo**, digite o valor e clique em **Dano**, **Cura**, **Mana**, **XP** ou **Ouro**. Para dar um item, crie-o em **Itens** e use **Dar**. Se não couber na mochila, o site avisa.
- O botão **ficha** do cartão muda o nível, a vida máxima e a mochila, e mostra a mochila do jogador para tirar itens.
- Os números só mudam pelo mestre. Os jogadores só veem a própria ficha e os itens que receberam.
- A história do personagem tem a parte de **antes das campanhas** e um capítulo para cada campanha, editáveis na biblioteca.

## Criar a ficha do personagem

- Em **Biblioteca → Novo personagem**, a criação vai em 7 telas: quem é, atributos, perícias, equipamento, combate, aparência e pronto. O **i** ao lado das palavras explica a regra.
- **Atributos:** rolar os dados (4d6 seis vezes, descartando o menor; o servidor rola, uma vez só por personagem), usar os valores padrão ou digitar. O mestre vê no cartão do jogador se foi **rolado**, **padrão** ou **digitado**.
- O site calcula o resto: vida, CA, iniciativa, perícias, salvaguardas e ataques.
- O rascunho fica guardado no navegador. Dá para parar e voltar depois.
- Ao entrar numa campanha, a vida máxima vem da ficha e o equipamento inicial entra sozinho na mochila.
- Depois que o personagem entra numa campanha, a ficha fica travada. Aparência, personalidade e história continuam editáveis.
- Personagens antigos, sem ficha, mostram o botão **Criar a ficha** na página deles.
- Regras: D&D 2024 (SRD 5.2.1, CC-BY-4.0), só com as classes sem magia. A ficha em PDF da raiz serve só de modelo e não vai para o Git.

## Livro do personagem

- O botão **Livro** abre a ficha completa, a história e as páginas que o mestre escreveu para aquele personagem.
- **Mestre:** em **Páginas do livro**, escreva uma página e escolha para quem vai. O jogador recebe um aviso na hora.

## Segredos (etapa 3)

- **Névoa e luz:** o jogador só vê o que o personagem enxerga. Visão no escuro vem da espécie.
- **Ligações:** o mestre liga um ponto de um mapa a outro. Quem chega no ponto pede passagem, e o mestre aceita ou recusa.
- **Sussurros:** conversa particular entre um jogador e o mestre. Ninguém mais lê.
- **Rolagem secreta:** o mestre rola escondido ou pede a um jogador uma rolagem que só o mestre vê.

## Combate (etapa 4)

- **Mestre:** em **Bestiário**, escolha uma criatura (ou faça uma rápida) e clique no mapa para pôr. Clicar no token abre a ficha dela: dano, ataques, efeitos e o nome que os jogadores veem.
- **Começar combate aqui** (painel **Combate**) liga a grade. As criaturas rolam iniciativa em segredo; cada jogador rola a sua.
- Na sua vez, o jogador anda até o deslocamento dele e usa os botões de ação, ação bônus e disparada. Para atacar, escolhe a arma e clica no alvo. O servidor rola e aplica o dano.
- Fora da vez, só se mexe com a reação. Com 0 de vida, o jogador cai e faz os testes contra a morte na própria vez.
- **Dicas de regras** aparecem para os jogadores no primeiro combate. Dá para desligar no painel.

## Clima (etapa 5)

- **Mestre:** em **Música, clima e cutscenes**, envie músicas e escolha a música e o clima (neve, chuva, névoa, brasas, cinzas) de cada mapa.
- **Cutscenes:** título, texto, imagem e música. Mostre para todos ou só para quem está num mapa. A música do mapa pausa durante a cena.
- **Histórico:** tudo o que aconteceu na campanha, por dia e por tipo. Só o mestre vê.

## Mundo (etapa 6)

- **Viagem:** no cartão dos jogadores, **Dia de viagem** gasta 2 de mana (4 no **Dia extremo**). Quem chega a zero ganha 1 nível de exaustão.
- **Exaustão:** cada nível dá −2 nos testes de d20 e −1,5 m de deslocamento. Seis níveis matam.
- **Comida:** marque **É comida** ao criar o item. O jogador come pela mochila: +2 de mana, até duas vezes por dia.
- **Descanso curto:** metade da mana de volta; cada jogador pode gastar dados de vida para se curar. O mestre termina o descanso.
- **Descanso longo:** vida e mana cheias, dados de vida de volta e um nível de exaustão a menos.
- **Lojas:** o mestre cria a loja num mapa, põe itens com preço e estoque (vazio = nunca acaba) e abre. Quem está naquele mapa vê o botão da loja e compra na hora.

## Fusão com o projeto do Gabriel

Base nossa (login, mestre, regras), visual e mapas do projeto do Gabriel (https://github.com/gabriel-vivacqua/velha-era).

- **Visual:** fontes Cinzel, Alegreya e Atkinson Hyperlegible, cores e cantos chanfrados (`src/tema.css`).
- **Bonecos:** cada personagem e criatura tem um boneco em pixel art que anda e vira no mapa. Escolha em **Boneco no mapa**, na ficha.
- **Mapas em blocos:** no painel do mestre, **Ou monte um mapa em blocos** cria um mapa a partir de um dos 5 modelos ou em branco. Cada quadrado tem 48 px (1,5 m).
  - Fora do combate, o jogador clica no chão e o boneco anda pelo caminho mais curto, sem atravessar paredes. No combate, só na sua vez e até o deslocamento.
  - Portas abrem e fecham com um clique (o jogador precisa estar ao lado). Paredes e portas fechadas tapam a vista.
  - Penumbra e escuro escurecem o mapa; fogueiras, tochas de parede e a tocha do jogador iluminam.
  - **Desenhar o mapa** (barra de cena): chão e parede no arraste, porta/janela numa parede, objetos no clique e borracha.
- **Mapa do mundo:** botão **Mapa do mundo** na campanha (e no menu). Regiões e lugares conhecidos; o mestre marca onde o grupo está e todos veem a bandeira. A pintura foi gerada uma vez com o código do próprio Gabriel (`public/mundo/mapa.webp`).

## Imagens e música do menu

Veja [src/mundo/LEIA-ME.md](src/mundo/LEIA-ME.md).

## Esqueceu a senha?

Ainda não existe “esqueci a senha”. O mestre redefine pelo painel do Supabase: **Authentication → Users**, clique no usuário e use **Reset password** (ou **Update password**).
O usuário aparece lá como `nome@velhaera.local`.

## Onde fica cada coisa

| Pasta | O quê |
| --- | --- |
| `src/pages/` | Telas: entrada, menu, personagens, campanhas |
| `src/components/` | Peças reaproveitadas, como o fundo animado e o retrato |
| `src/lib/` | Conexão com o Supabase, login, retratos, regras, combate, sons |
| `src/mundo/` | Imagens e trilha do menu |
| `supabase/migrations/` | Tabelas e regras de acesso, em ordem |
