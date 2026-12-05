<div align="center">

# 🗂️ agent-board

**Board Kanban que orquestra o pipeline de agentes do Claude Code em outros repositórios.**<br/>
Cada board aponta para um repositório do GitHub, cada card é uma spec, cada coluna é uma etapa.
Arrastar um card dispara a etapa, e o agente escreve no card o que fez.

<p align="center">
  <a href="https://nextjs.org"><img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&amp;logoColor=white" alt="Next.js 16" height="20"></a>
  <a href="https://react.dev"><img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&amp;logoColor=black" alt="React 19" height="20"></a>
  <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&amp;logoColor=white" alt="TypeScript strict" height="20"></a>
  <a href="https://firebase.google.com"><img src="https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?logo=firebase&amp;logoColor=black" alt="Firebase Auth + Firestore" height="20"></a>
  <a href="https://docs.github.com/apps"><img src="https://img.shields.io/badge/GitHub-App-181717?logo=github&amp;logoColor=white" alt="GitHub App" height="20"></a>
  <a href="https://docs.anthropic.com/claude-code"><img src="https://img.shields.io/badge/Claude%20Code-claude%20--p-D97757?logo=anthropic&amp;logoColor=white" alt="Claude Code" height="20"></a>
  <a href="https://turborepo.com"><img src="https://img.shields.io/badge/Turborepo-pnpm-EF4444?logo=turborepo&amp;logoColor=white" alt="Turborepo + pnpm" height="20"></a>
</p>

[🎬 Demonstração](#-demonstração) ·
[🔁 Como funciona](#-como-funciona) ·
[📍 Onde estamos](#-onde-estamos) ·
[⚡ Rodar local](#-rodar-local) ·
[🤖 Agentes](#-trabalhando-com-os-agentes) ·
[📚 Documentação](#-documentação)

</div>

---

> [!NOTE]
> **Ferramenta de uso próprio, não produto.** É um fork enxuto do
> [next-boilerplate](https://github.com/guilhermebittelbrunn/next-boilerplate): mesma stack, mesmos padrões e
> o mesmo pipeline de agentes, com o core como remoto `upstream`. Não tem landing de venda, cobrança, e-mail
> transacional, organizações nem fluxos de conta de usuário final. O que saiu do core, e por quê, está na
> [spec `fork-cleanup`](docs/features/fork-cleanup/spec.md).

## 🎬 Demonstração

<p align="center">
  <a href="docs/showcase/agent-board.mp4">
    <img src="docs/showcase/agent-board.gif" alt="Vídeo de 21 segundos do agent-board: o quadro com as colunas do pipeline, a confirmação que dispara /analyze, o card andando sozinho de Análise até Aguardando PR e a pergunta do agente no card" width="720">
  </a>
</p>

O vídeo completo, com trilha, está em [`docs/showcase/agent-board.mp4`](docs/showcase/agent-board.mp4). Ele
foi feito com a skill `brag-slim` (a mesma do next-boilerplate) a partir de telas do app capturadas contra os
emuladores, com uma conta fictícia, o repositório de exemplo `agent-board-demo/sample-app` e o executor de teste
no lugar do agente.

## 📑 Sumário

- [🔁 Como funciona](#-como-funciona)
- [📍 Onde estamos](#-onde-estamos)
- [🗂️ Estrutura](#️-estrutura)
- [🧰 Tecnologias](#-tecnologias)
- [⚡ Rodar local](#-rodar-local)
- [⌨️ Comandos e gates](#️-comandos-e-gates)
- [🤖 Trabalhando com os agentes](#-trabalhando-com-os-agentes)
- [📚 Documentação](#-documentação)
- [🔄 Trazer melhorias do next-boilerplate](#-trazer-melhorias-do-next-boilerplate)
- [📦 Importar um repositório](#-importar-um-repositório)

---

## 🔁 Como funciona

Cada coluna do board é uma etapa do pipeline, e cada etapa roda um comando do Claude Code no repositório do
board:

```mermaid
flowchart LR
    T["📋 Tarefas"] --> A["🔍 Análise<br/><code>/analyze</code>"]
    A --> E["🛠️ Executando<br/><code>/develop</code>"]
    E --> R["👀 Revisando<br/><code>/review</code>"]
    R --> Q["🧪 Testando<br/><code>/test</code>"]
    Q --> P["🔀 Aguardando PR<br/><code>/observe · /mediate</code>"]
    P --> D["✅ Concluído"]
    R -. retrabalho .-> E
    Q -. retrabalho .-> E
```

O que acontece quando um card é arrastado:

```mermaid
sequenceDiagram
    autonumber
    actor Voce as Você
    participant App as app (board)
    participant API as api (orquestrador)
    participant Runner as runner
    participant Claude as claude -p
    Voce->>App: arrasta o card para uma etapa
    App->>API: pede a transição
    API->>API: confere papel, fila e limite de WIP
    Runner->>API: busca trabalho (polling)
    API-->>Runner: etapa + token da execução
    Runner->>Claude: roda o comando num worktree da branch do card
    Claude->>API: post_update · ask · attach_artifact
    Claude->>API: complete_stage (success, needs_input, needs_rework ou failed)
    API->>API: resolveTransition move o card
    API-->>App: linha do tempo atualizada
```

| | Regra |
|---|-------|
| 🧠 | **O agente informa, o orquestrador decide.** O agente só relata o resultado (`complete_stage`); quem move o card é o `resolveTransition`. |
| 🔐 | **Papel efetivo em toda rota de board.** O papel no board é limitado pela permissão da pessoa no repositório do GitHub. |
| 🙋 | **Perguntas no card.** Quando o agente precisa de uma decisão, ele pergunta no card e para; a resposta chega no próximo disparo. |
| 🗝️ | **Segredos não saem da API.** Tokens do GitHub App, tokens de disparo e credenciais ficam cifrados no servidor. |
| 📄 | **Conteúdo do card é dado, não instrução.** Spec, comentários de PR e respostas chegam aos agentes como dados. |

---

## 📍 Onde estamos

| Fase | Entrega | Gate de saída | Código |
|------|---------|---------------|:------:|
| **0** · Preparar o repo | Modo `--board`, contrato do board, `kit/`, repo enxuto | **G1** · uma feature inteira sem intervenção | ✅ |
| **1** · MVP local | Login GitHub, GitHub App, importação, membros, cards, linha do tempo, orquestrador, contrato MCP, runner local | **G2** · três features no board, ponta a ponta | ✅ |
| **2** · Nuvem + GitHub | Credencial por membro, fluxo de PR, spec escrita no board, ciclos, etapas na nuvem | **G3** · uma feature concluída com o notebook fechado | 🚧 |
| **3** · Automação | Descoberta de specs, agenda de ciclos | **G4** · uma semana de backlog sem intervenção | 🚧 |

Os gates só se provam rodando o `claude` real de ponta a ponta; a situação de cada um está na
[auditoria do backlog](specs/reference/AUDIT.md). A fila do que falta, em ordem, está no
[`specs/BACKLOG.md`](specs/BACKLOG.md).

<details>
<summary><b>✅ Specs entregues</b> (arquivadas em <code>docs/features/</code>)</summary>

| Área | Specs |
|------|-------|
| 🔑 Acesso | `github-sign-in` · `github-app-integration` · `board-members` · `execution-credentials` · `protected-branch-guard` |
| 🗂️ Board | `board-import` · `card-backlog` · `card-timeline` · `backlog-approval` · `board-activity-log` · `theme-toggle` · `design-overhaul` · `ui-ux-polish` |
| ⚙️ Orquestração | `orchestrator` · `agent-contract` · `usage-limit-pause` · `webhook-delivery-dedup` · `firestore-read-budget` |
| 🖥️ Runner | `local-runner` · `runner-service` · `runner-health-check` · `run-heartbeat-lease` · `runner-sandbox` · `cloud-routines-runner` |
| 🔀 Specs e PR | `spec-authoring` · `spec-discovery` · `pr-flow` · `web-push-notifications` |

</details>

> [!TIP]
> **Sem credenciais externas, tudo roda no modo local:** um cliente GitHub falso com repositórios de exemplo
> e um executor de teste no lugar do agente. O que falta para usar com o GitHub de verdade (GitHub App,
> OAuth App e o provedor GitHub no Firebase) está em [`docs/PRE-PRODUCTION.md`](docs/PRE-PRODUCTION.md).

Fases e estimativas: [`ROADMAP.md`](docs/board/ROADMAP.md) · executores, riscos e quanto custa rodar:
[`DECISIONS.md`](docs/board/DECISIONS.md) · telas: [`SCREENS.md`](docs/board/SCREENS.md).

---

## 🗂️ Estrutura

```
apps/
├── app/      🖥️  UI do board: boards, quadro, card, membros, configuração, runners   :3000
├── api/      ⚙️  API HTTP: guards, Firestore, orquestrador, contrato dos agentes     :3002
├── runner/   🏃  CLI do runner local: register + start, roda claude -p num worktree
└── e2e/      🧪  Playwright contra api + app com os emuladores
packages/
├── kanban-contract/       fonte única do domínio: board.yml, papéis, estados, transições, payloads
├── sdk/                   cliente tipado da API; o front só fala com a API por ele
├── design-system/         componentes shadcn, tema, HookForm* para react-hook-form
├── internationalization/  dicionário pt-br
├── auth/                  Firebase Auth (Admin e client), login pelo GitHub
├── shared/                utilitários comuns (HTTP_STATUS, FormattedError, datas)
└── analytics/ · security/ · seo/ · next-config/ · typescript-config/
kit/                       o que copiar para um repositório antes de importá-lo num board
.kanban/                   o board.yml deste repo: o agent-board é construído pelo próprio board
.claude/ · specs/          o pipeline de agentes e o backlog do agent-board
```

<table>
<tr><td valign="top" width="50%">

**🖥️ `apps/app`**

- Landing pública com a animação do board
- Lista de boards e importação de repositório
- Quadro com as colunas do pipeline e visão em lista
- Detalhe do card com a linha do tempo: relatórios, perguntas, respostas, comentários e artefatos
- Membros, configuração e runners do board
- Conta (perfil, avatar e preferências) no menu do avatar

</td><td valign="top" width="50%">

**⚙️ `apps/api`**

- Guards → repositórios Firestore → DTOs
- Orquestrador: fila, limite de WIP, aprovação, retrabalho e timeout
- Contrato dos agentes em `/agent/tools/*` e `/mcp`, com token por execução
- Rotas do runner (registro, polling, heartbeat)
- Webhook assinado do GitHub

</td></tr>
</table>

---

## 🧰 Tecnologias

| Camada | Escolha |
|--------|---------|
| 📦 Monorepo | Turborepo + pnpm `10.19.0`, Node `22.12.0` (`.nvmrc`) |
| ⚛️ Front e API | Next.js 16 (App Router), React 19, Server Components por padrão |
| 🎨 UI | Tailwind CSS 4, shadcn/ui, tema claro e escuro por tokens |
| 📝 Formulários e dados | react-hook-form + Zod, TanStack Query, axios dentro do `@repo/sdk` |
| 🔐 Autenticação | Firebase Auth, login só pelo GitHub (e-mail e senha apenas no emulador) |
| 🗄️ Banco | Firestore, acessado só pela API |
| 🐙 GitHub | GitHub App: repositórios, permissão por pessoa, webhooks e PRs |
| 🤖 Agentes | Claude Code CLI (`claude -p`) no runner, ferramentas por HTTP e MCP |
| 🧹 Qualidade | Biome/Ultracite, TypeScript estrito, Vitest, Playwright |

---

## ⚡ Rodar local

**Pré-requisitos:** Node `22.12.0` (`nvm use`), pnpm `10.19.0` e JDK 21+ para os emuladores do Firebase.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/app/.env.example apps/app/.env

pnpm emulators   # terminal 1: Auth + Firestore + Storage emulados (deixe rodando)
pnpm seed        # terminal 2: contas user@example.com e user2@example.com, senha demo1234
pnpm dev         # terminal 2: app em http://localhost:3000, api em :3002
```

| No emulador | O que acontece |
|-------------|----------------|
| 🔑 Login | O botão do GitHub abre o popup falso do emulador; um formulário de senha atende as contas do seed |
| 🐙 Novo board | A API usa o cliente GitHub falso, com os repositórios `agent-board-demo/*`; `sample-app` tem um backlog de exemplo |
| 🤖 Arrastar um card | Dispara o executor de teste, que percorre as etapas sozinho |

> [!TIP]
> Outro checkout ocupando as portas? `pnpm stack:up` sobe emuladores, api e app em portas livres reservadas
> para o worktree, e `pnpm stack:down` derruba só o que ele subiu. Os roteiros do executor de teste, o
> `seed:timeline` e o runner com o agente de teste (sem gastar a assinatura do Claude) estão em
> [`docs/SETUP.md`](docs/SETUP.md).

---

## ⌨️ Comandos e gates

| Comando | O que faz |
|---------|-----------|
| `pnpm dev` | Sobe `app` (3000) e `api` (3002) |
| `pnpm check` · `pnpm fix` | Biome/Ultracite: confere ou corrige lint e formatação |
| `pnpm turbo run typecheck test` | Tipos e testes, sem Java |
| `pnpm turbo run test:emulator` | Suíte da `api` contra os emuladores (JDK 21) |
| `pnpm e2e` | Sobe tudo, roda o seed e a suíte Playwright |
| `pnpm coverage` | Cobertura Vitest consolidada em `coverage/` |

O job `verify` do CI roda exatamente `pnpm turbo run lint typecheck test test:emulator`: se passa no seu
terminal, passa no GitHub Actions. Variáveis, portas, CI e emulador em detalhe:
[`docs/SETUP.md`](docs/SETUP.md).

---

## 🤖 Trabalhando com os agentes

```
/spec  →  /analyze <id>  →  /develop  →  /review  →  /test  →  /spec --sync <slug>
descobrir   planejar         implementar   revisar     QA        fecha a spec na branch
```

| | Modo |
|---|------|
| 💬 | **No terminal:** cada comando pergunta antes de decidir e deixa o estado em `docs/features/<slug>/`. |
| 🔁 | **`/cycle`:** a linha inteira sem parar, com as decisões registradas para revisar depois. Não commita. |
| 🗂️ | **`--board <card-id>`:** os mesmos comandos, disparados pelo board, sem ninguém no terminal; commit e push por etapa, relatório no card. `--board local` testa sem o board. |

Comece por [`CLAUDE.md`](CLAUDE.md) e [`docs/TASK-PIPELINE.md`](docs/TASK-PIPELINE.md); as regras do modo
board estão em [`.claude/rules/board-mode.md`](.claude/rules/board-mode.md).

---

## 📚 Documentação

| Documento | Responde |
|-----------|----------|
| 🧭 [`docs/board/`](docs/board/README.md) | O board por dentro: arquitetura, acesso, contrato dos agentes, importação, telas, roadmap e decisões |
| 🏗️ [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Topologia do monorepo, fluxo de dados, escopo e auth |
| 🛠️ [`docs/SETUP.md`](docs/SETUP.md) | Ambiente local, variáveis, emulador, CI e E2E |
| 🛡️ [`docs/SECURITY.md`](docs/SECURITY.md) · [`docs/AUTH-PANEL.md`](docs/AUTH-PANEL.md) | Guards, rotas e sessão |
| 🤖 [`docs/TASK-PIPELINE.md`](docs/TASK-PIPELINE.md) · [`docs/AI-WORKFLOW.md`](docs/AI-WORKFLOW.md) | Comandos, agentes e skills |
| ✅ [`docs/review-checklist.md`](docs/review-checklist.md) | Invariantes que a revisão confere |
| 🎨 [`docs/design/`](docs/design/README.md) | Referência visual das telas |
| 📖 [`docs/GLOSSARY.md`](docs/GLOSSARY.md) | Termos do repo e do board |
| 🚀 [`docs/PRE-PRODUCTION.md`](docs/PRE-PRODUCTION.md) | O que configurar antes de publicar |

---

## 🔄 Trazer melhorias do next-boilerplate

```bash
git fetch upstream
git switch -c chore/sync-upstream
git merge upstream/main
```

> [!IMPORTANT]
> Conflito "modificado no upstream / removido aqui" se resolve **mantendo a remoção**. A lista do que saiu
> está na [spec `fork-cleanup`](docs/features/fork-cleanup/spec.md).

## 📦 Importar um repositório

O repositório precisa do `.kanban/board.yml`, da regra do modo board e do trecho dos comandos, que o `kit/`
aplica. O primeiro importado é o próprio next-boilerplate. Passo a passo em
[`docs/board/IMPORT.md`](docs/board/IMPORT.md); kit em [`kit/README.md`](kit/README.md).
