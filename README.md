# PSN Daily Tracker (GitHub Actions)

📊 **Relatório público (GitHub Pages):** https://masterlxds.github.io/jotinha-tracker/

Coleta diariamente às **04:00 (horário de Brasília)** o estado acumulado de jogos, horas jogadas, número de sessões e troféus (resumo do perfil + progresso por jogo) de um usuário da PSN via **GitHub Actions**, salvando os snapshots em JSON no próprio repositório e publicando o **relatório HTML interativo com gráficos** automaticamente no GitHub Pages.

## 1. Pré-requisitos

1. **Perfil público:** o jogador monitorado precisa estar com o **Histórico de Jogos** visível publicamente na PSN (ou ser amigo da conta usada na autenticação).
2. **Token `PSN_NPSSO`** *(recomenda-se usar uma conta PSN secundária)*:
   - Faça login em https://www.playstation.com no navegador.
   - Na mesma sessão, abra https://ca.account.sony.com/api/v1/ssocookie.
   - Copie o valor do campo `"npsso"`.
   - *Obs.:* o token `npsso` costuma expirar a cada ~60 dias. Quando expirar, o workflow falhará com uma mensagem clara e o GitHub enviará e-mail de alerta — basta atualizar o Secret.

## 2. Configurar no GitHub

1. Suba este projeto para um repositório **privado** no GitHub.
2. Em **Settings → Secrets and variables → Actions**:
   - Em **Secrets**, crie:
     - `PSN_NPSSO`: seu token `npsso`
   - Em **Variables** (ou em **Secrets**), crie:
     - `PSN_ONLINE_ID`: o PSN Online ID do jogador monitorado
     - *(Opcional)* `PSN_ACCOUNT_ID`: o `accountId` numérico (evita 1 chamada de busca; você pode copiar do 1º snapshot salvo)
3. Vá na aba **Actions → Coleta Diária PSN (04:00 BRT) → Run workflow** para testar manualmente e criar o 1º snapshot (baseline).

Os snapshots serão salvos automaticamente em:
```text
data/snapshots/<PSN_ONLINE_ID>/YYYY-MM-DD.json
```

> **Nota sobre o cron do GitHub Actions:** `0 7 * * *` (07:00 UTC = 04:00 BRT). O agendador do GitHub pode ter alguns minutos de atraso em horários cheios, mas isso não afeta o cálculo diário.

## 3. Rodar localmente

```bash
npm install
```

### Coletar um snapshot manual
```bash
PSN_NPSSO="seu_token" PSN_ONLINE_ID="NomeDoPlayer" npm run collect
```

### Gerar o relatório com diff e gráficos (HTML)
Depois de ter pelo menos **2 snapshots** (dia 1 = baseline, dia 2+ = atividade):

```bash
# Gera reports/<onlineId>-report.html automaticamente
npm run report

# Filtrando por período ou escolhendo o caminho de saída
npm run report -- --player NomeDoPlayer --from 2026-12-01 --to 2026-12-31 --out ./meu-relatorio.html

# Exportar o diff em JSON (para integrar com sua plataforma de tracking)
npm run report -- --json
```

## 4. Testes e validação

```bash
npm run typecheck
npm test
```

## 5. Dashboard Next.js & Deploy na Vercel

Além do relatório HTML estático no GitHub Pages, o projeto inclui um dashboard **Next.js (App Router)** em estética Vice City que lê diretamente os arquivos em `data/snapshots/`.

### Rodar o dashboard localmente

```bash
# Ambiente de desenvolvimento
npm run dev

# Build de produção e servidor local
npm run build
npm start
```

O dashboard ficará disponível em `http://localhost:3000`.

### Deploy na Vercel (zero banco de dados e zero secrets)

O deploy na Vercel não exige banco de dados nem variáveis/secrets da PSN:

1. Importe este repositório na Vercel.
2. O build padrão (`npm run build`) empacota automaticamente os arquivos de `data/snapshots/` e `assets/`.
3. A cada push diário feito pelo GitHub Actions em `data/snapshots/`, a Vercel dispara um novo deploy automático atualizando o dashboard e o feed RSS.
4. *(Opcional)* Defina `NEXT_PUBLIC_SITE_URL` caso use um domínio customizado para os links canônicos do feed RSS.

### Banners situacionais (`assets/`)

O banner do topo muda dinamicamente de acordo com a atividade diária usando as imagens na pasta `assets/` (com resolução case-insensitive e suporte automático a `.jpg` e `.jpeg`):

- `Jota-01` — humor `chill` (sessões leves / descanso)
- `jota-02` *(ou `Jota-02`)* — humor `grind` (ritmo forte de gameplay)
- `Jota-03` — humor `marathon` (maratona pesada)
- `Jota-plat` — humor `plat` (nova platina conquistada)

As imagens são servidas via Route Handler em `/api/banner/[slot]`.

Para pré-visualizar qualquer estado sem alterar os snapshots, use o parâmetro de query `preview`:

- `/?preview=chill`
- `/?preview=grind`
- `/?preview=marathon`
- `/?preview=plat`

### Feed RSS (`/rss.xml`)

O projeto expõe um feed RSS 2.0 em **`/rss.xml`** com **autodiscovery** configurado nos metadados HTML (`<link rel="alternate" type="application/rss+xml" href="/rss.xml" />`), permitindo assinar as atualizações diárias de gameplay, troféus e platinas diretamente em qualquer leitor RSS.

## 6. Alertas Diários (Discord & Bot Grátis do Telegram)

O painel permite cadastrar webhooks do **Discord** e chats do **Telegram** (usando o bot oficial grátis do projeto ou um bot próprio) para receber o resumo diário, novas platinas, recordes pessoais e ressurreições do cemitério.

### Upstash Redis (plano grátis)

As inscrições ficam salvas via REST no **Upstash Redis**. O plano gratuito (*Free Tier*, sem necessidade de cartão de crédito para começar) comporta com folga o limite de inscrições e o histórico de idempotência diária.

### Variáveis de ambiente na Vercel

- `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` *(ou `KV_REST_API_URL` / `KV_REST_API_TOKEN`)* — obrigatórias para salvar e gerenciar inscrições
- `NEXT_PUBLIC_SITE_URL` — URL pública HTTPS do painel (ex.: `https://jotinha-tracker.vercel.app`)
- `TELEGRAM_BOT_TOKEN` *(opcional)* — token do bot oficial criado no `@BotFather`
- `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` *(opcional)* — `@username` do bot oficial (sem `@`) para exibir atalho no painel
- `TELEGRAM_WEBHOOK_SECRET` *(opcional)* — segredo validado no header `x-telegram-bot-api-secret-token`
- `WEBHOOK_DISPATCH_SECRET` *(opcional)* — Bearer token exigido para disparos manuais via `POST /api/webhooks/dispatch`

### Secrets / Variables no GitHub Actions

O workflow separado `daily-alerts.yml` executa `npm run notify` diariamente às **09:15 BRT** (`15 12 * * *` UTC) — ou manualmente via `workflow_dispatch` (com opção `force` para reenviar) — usando:

- **Secrets:** `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` *(ou `KV_REST_API_URL` / `KV_REST_API_TOKEN`)*, `TELEGRAM_BOT_TOKEN`
- **Variables (ou Secrets):** `NEXT_PUBLIC_SITE_URL`, `PSN_ONLINE_ID`

### Configurar o Bot do Telegram (`@BotFather`)

1. No Telegram, abra **@BotFather**, envie `/newbot`, escolha nome e username e copie o token (`TELEGRAM_BOT_TOKEN`).
2. Configure `TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_SITE_URL` (HTTPS) e opcionalmente `TELEGRAM_WEBHOOK_SECRET` no ambiente/Vercel.
3. Registre o webhook e os comandos (`/start`, `/inscrever`, `/sair`, `/ontem`, `/id`, `/ajuda`) rodando uma única vez:

```bash
TELEGRAM_BOT_TOKEN="seu_token" NEXT_PUBLIC_SITE_URL="https://seu-app.vercel.app" npm run telegram:webhook
```

