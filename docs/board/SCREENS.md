# Telas

O desenho das telas está num canvas do Claude Design:
[Agent Board — Telas](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt). O canvas é privado; quem precisar
ver pede acesso ao dono. A fonte de cada tela também está no repositório, em
[`docs/design/screens/`](../design/README.md), com o guia de leitura e a equivalência com o
`@repo/design-system`.

Cada tela abaixo tem o link do canvas, o arquivo no repositório e a spec que a constrói.

O celular não tem spec própria: cada spec entrega a sua tela responsiva, e o `/test` percorre o fluxo no
celular e nos dois temas (regra de ouro 11 do [`CLAUDE.md`](../../CLAUDE.md)).

## 1 · Entrada

| Tela | Fonte | Specs |
|------|-------|-------|
| Landing (`/{locale}`, pública) | sem tela no desenho; o vídeo sai de [`agent-board.gif`](../design/agent-board.gif) | `app-cleanup` |
| Cabeçalho e menu do avatar (todas as telas com sessão) | o cabeçalho de [`Main`](../design/screens/Main.dc.html) | `app-cleanup` |
| [Entrar](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Login) | [`Login`](../design/screens/Login.dc.html) ([imagem](../design/screenshots/Login.png)) | `github-sign-in` |
| [Meus boards](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Boards) | [`Boards`](../design/screens/Boards.dc.html) ([imagem](../design/screenshots/Boards.png)) | `board-import`; `boards-waiting-overview`; ciclo noturno de `cycle-schedule` |
| [Novo board](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-NewBoard) | [`NewBoard`](../design/screens/NewBoard.dc.html) ([imagem](../design/screenshots/NewBoard.png)) | `board-import`, `github-app-integration`; passo "Preparar repositório" de `board-repo-setup` ([protótipo](../design/prototypes/board-repo-setup.html)) |

## 2 · Quadro, disparo e cards

| Tela | Fonte | Specs |
|------|-------|-------|
| [Quadro](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Main) | [`Main`](../design/screens/Main.dc.html) ([imagem](../design/screenshots/Main.png)) | `card-backlog`, `orchestrator`; coluna Rascunhos de `spec-authoring`; selo de ciclo de `cycle-runs`; coluna Não prontas e altura das colunas de `melhoras-na-visualizacao-do-board`; coluna Descartados (faixa recolhida com a contagem), diálogos Descartar e Reabrir e faixa do motivo no card de `card-discard`; botão de tema de `theme-toggle`; botão e faixa de pausa de `board-dispatch-pause`; barra de filtros e contagem filtrada por coluna de `board-card-filters`; "Ver partes" no rascunho com divisão proposta de `request-split-into-specs`; faixa de falha com a causa e a ação sugerida de `failure-diagnosis` |
| [Disparar etapa](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-TriggerStage) | [`TriggerStage`](../design/screens/TriggerStage.dc.html) ([imagem](../design/screenshots/TriggerStage.png)) | `orchestrator`, `execution-credentials` |
| [Card aguardando você](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CardDetail) | [`CardDetail`](../design/screens/CardDetail.dc.html) ([imagem](../design/screenshots/CardDetail.png)) | `card-timeline`, `orchestrator`; painel das partes, resultado e origem da divisão de `request-split-into-specs`; faixa de falha e causa na lista de execuções de `failure-diagnosis` |
| [Card aguardando PR](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CardPr) | [`CardPr`](../design/screens/CardPr.dc.html) ([imagem](../design/screenshots/CardPr.png)) | `pr-flow`, `card-timeline`; relatório da etapa de `agent-contract` |

## 3 · Administração do board

| Tela | Fonte | Specs |
|------|-------|-------|
| [Membros](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Members) | [`Members`](../design/screens/Members.dc.html) ([imagem](../design/screenshots/Members.png)) | `board-members` |
| Atividade (sem tela no desenho; segue a linha do tempo do card) | `apps/app/.../boards/(pages)/[id]/activity` | `board-activity-log` |
| [Minhas credenciais](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Credentials) | [`Credentials`](../design/screens/Credentials.dc.html) ([imagem](../design/screenshots/Credentials.png)) | `local-runner`, `execution-credentials`, `cloud-routines-runner` |
| [Configuração](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Settings) | [`Settings`](../design/screens/Settings.dc.html) ([imagem](../design/screenshots/Settings.png)) | Etapas: `board-import` e `orchestrator`. Ciclo e agenda: `cycle-runs` e `cycle-schedule`. Specs: `spec-authoring` e `spec-discovery`. Execução: `execution-credentials` e `pr-flow`. Discord (só `owner`, sem tela no desenho): `chat-webhook-notifications` |

## 4 · Estados vazios

| Tela | Fonte | Specs |
|------|-------|-------|
| [Primeiro acesso](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-BoardsEmpty) | [`BoardsEmpty`](../design/screens/BoardsEmpty.dc.html) ([imagem](../design/screenshots/BoardsEmpty.png)) | `board-import`, `github-app-integration` |
| [Board recém-criado](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-BoardEmpty) | [`BoardEmpty`](../design/screens/BoardEmpty.dc.html) ([imagem](../design/screenshots/BoardEmpty.png)) | `card-backlog`, `spec-authoring`, `local-runner` |
| [Operador sem credencial](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CredentialsEmpty) | [`CredentialsEmpty`](../design/screens/CredentialsEmpty.dc.html) ([imagem](../design/screenshots/CredentialsEmpty.png)) | `execution-credentials` |

## 5 · Celular

| Tela | Fonte | Specs |
|------|-------|-------|
| [Meus boards](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-MBoards) | [`MBoards`](../design/screens/MBoards.dc.html) ([imagem](../design/screenshots/MBoards.png)) | `board-import` |
| [Quadro](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-MBoard) | [`MBoard`](../design/screens/MBoard.dc.html) ([imagem](../design/screenshots/MBoard.png)) | `card-backlog`, `orchestrator`; "Ver partes" no rascunho com divisão proposta de `request-split-into-specs` |
| [Mover card](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-MMove) | [`MMove`](../design/screens/MMove.dc.html) ([imagem](../design/screenshots/MMove.png)) | `orchestrator`: no celular, mover pelo menu substitui arrastar |
| [Responder perguntas](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-MCard) | [`MCard`](../design/screens/MCard.dc.html) ([imagem](../design/screenshots/MCard.png)) | `card-timeline`, `spec-authoring` |

## 6 · Specs

| Tela | Fonte | Specs |
|------|-------|-------|
| [Nova spec](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-NewSpec) | [`NewSpec`](../design/screens/NewSpec.dc.html) ([imagem](../design/screenshots/NewSpec.png)) | `spec-authoring`; `spec-overlap-warning`: abaixo do pedido, até três tarefas parecidas do board (sem desenho) |
| [Spec em escrita](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-SpecDraft) | [`SpecDraft`](../design/screens/SpecDraft.dc.html) ([imagem](../design/screenshots/SpecDraft.png)) | `spec-authoring`, `draft-revision-request` |
| [Descobrir specs](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-Discover) | [`Discover`](../design/screens/Discover.dc.html) ([imagem](../design/screenshots/Discover.png)) | `spec-discovery` |
| [Propostas de uma descoberta](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-DiscoverResults) | [`DiscoverResults`](../design/screens/DiscoverResults.dc.html) ([imagem](../design/screenshots/DiscoverResults.png)) | `spec-discovery` |
| Números do fluxo | Sem desenho: usa as peças da lista de ciclos (`boards/(pages)/[id]/metrics`); a seção "Cards sem movimento" mostra, por estado, o que está parado em Rascunhos e nas etapas, e "Entregas do período" lista os cards concluídos e copia a lista em markdown | `flow-metrics`, `board-health-view` |

## 7 · Ciclo

| Tela | Fonte | Specs |
|------|-------|-------|
| [Novo ciclo](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CycleStart) | [`CycleStart`](../design/screens/CycleStart.dc.html) ([imagem](../design/screenshots/CycleStart.png)) | `cycle-runs` |
| [Ciclo em andamento](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-CycleRun) | [`CycleRun`](../design/screens/CycleRun.dc.html) ([imagem](../design/screenshots/CycleRun.png)) | `cycle-runs`; coluna Fila e confirmação de retirada de `cycle-queue-edit` |

## 8 · Modo escuro

| Tela | Fonte | Specs |
|------|-------|-------|
| [Quadro](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-DarkMain) · [Spec em escrita](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-DarkSpecDraft) · [Ciclo](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-DarkCycleRun) · [Celular](https://claude.ai/artifact/HmEgc6dwaEXChE9y3ftSEt#artboard-DarkMBoard) | [`DarkMain`](../design/screens/DarkMain.dc.html) ([imagem](../design/screenshots/DarkMain.png)) · [`DarkSpecDraft`](../design/screens/DarkSpecDraft.dc.html) ([imagem](../design/screenshots/DarkSpecDraft.png)) · [`DarkCycleRun`](../design/screens/DarkCycleRun.dc.html) ([imagem](../design/screenshots/DarkCycleRun.png)) · [`DarkMBoard`](../design/screens/DarkMBoard.dc.html) ([imagem](../design/screenshots/DarkMBoard.png)) | `theme-toggle`; "Ver partes" no rascunho com divisão proposta de `request-split-into-specs` |
