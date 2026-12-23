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
| `src/lib/` | Conexão com o Supabase, login, retratos |
| `src/mundo/` | Imagens e trilha do menu |
| `supabase/migrations/` | Tabelas e regras de acesso, em ordem |
