# Critérios de Aceite (Checklist)

Legenda: ✅ verificado · ❌ falhou · 🔒 não verificado (motivo na linha). "Meio" diz como foi medido: unit
(Vitest, função pura), rota (rota da API com `vi.mock`), componente/hook (Vitest no app), e2e (app e API
rodando no emulador, dirigidos com `agent-browser` e `curl`).

- [x] **PR mergeada fora do board leva o card a Concluído sem webhook** ✅ (unit/rota)
  Um card em Aguardando PR cuja PR foi mergeada no GitHub vai para Concluído na primeira leitura depois de
  passado o intervalo de 60 s. A linha do tempo recebe a mesma entrada do webhook, uma vez só. Com execução
  ativa, o card só se move quando ela termina. Coberto por `pullRequestSync.test.ts`; o cenário no emulador
  (`qa-pr-merged`) não rodou porque o repositório de exemplo não tem spec com esse slug.

- [x] **PR fechada sem merge devolve o card ao fim de Tarefas** ✅ (unit/rota)
  A conferência que acha a PR fechada sem merge leva o card ao fim de Tarefas com "fechada sem merge por
  @login". PR reaberta volta a aparecer como aberta. Coberto por `pullRequestSync.test.ts` e
  `pullRequest.test.ts`.

- [x] **Card sem PR gravada e PR da branch já fechada** ✅ (unit/rota)
  Card com erro de abertura e PR mergeada na branch vai para Concluído; PR fechada sem merge volta a
  Tarefas; PR aberta é adotada e o erro some; sem PR, o erro e "Tentar de novo" continuam. Coberto por
  `pullRequestSync.test.ts`.

- [x] **Intervalo mínimo e limite por leitura** ✅ (rota)
  Leituras dentro de 60 s não chamam o GitHub de novo, leituras simultâneas não duplicam a chamada, cada
  leitura confere no máximo 5 cards, falha do GitHub não quebra a leitura e falta de cota do Firestore
  responde 503 `FIRESTORE_QUOTA_EXCEEDED`. Coberto por `pullRequestSync.test.ts`, `cardReadBudget.test.ts` e
  `tickSafely.test.ts`. No e2e, `GET /boards/:id/cards` levou cerca de 20 ms dentro da janela e 190 ms na
  primeira leitura fora dela, com o cliente falso do GitHub.

- [x] **Conferência não gasta a cota de leitura** ✅ (rota)
  Board sem etapa de PR, ou lido dentro de 60 s, responde `unchanged` com uma leitura só. Conferência sem
  mudança não move a revisão do board. Coberto por `cardReadBudget.test.ts` e `boardRevisionWrites.test.ts`
  contra o `fakeFirestore`. A parte "a ação feita numa aba aparece na outra em até 15 s" 🔒 não foi dirigida
  com duas abas.

- [x] **Sincronizar agora** ✅ (e2e, componente, rota)
  Qualquer membro, inclusive `viewer`, vê "Sincronizar agora" e "Conferido às …". No e2e, o clique mostrou
  "Conferido às 30 de nov. de 2026, 10:37" e trocou "Ainda não conferido no GitHub" por esse texto; o
  `qa-reader` (viewer) recebeu 200 em `POST …/pull-request/sync`. O piso de 5 s e o toast de
  `GITHUB_RATE_LIMITED` ficaram em unit/rota; o toast não foi visto na tela.

- [x] **Estado de atualização visível** ✅ (e2e, unit)
  Com PR aberta o bloco mostra o estado. No e2e apareceram "Calculando se dá para mergear…" antes da
  primeira conferência (mergeabilidade `unknown`) e "Em dia com main" depois dela. "Atrás de main por N
  commits", "em conflito" e "bloqueada" ficaram só em unit/componente: não há slug `qa-pr-*` no backlog de
  exemplo para levá-los à tela.

- [x] **Marcar como pronta para review** ✅ (e2e, rota)
  Na PR rascunho, o clique em "Marcar como pronta para review" fez `POST …/ready` responder 200, tirou o
  badge "Rascunho", habilitou "Fazer merge" e escreveu "@qa-pr-flow marcou a PR #2147 como pronta para
  review." na linha do tempo. Segunda chamada à rota devolveu o card sem erro. `GITHUB_APP_PERMISSION_MISSING`
  ficou em unit. 🔒 GraphQL real com token de instalação.

- [x] **Atualizar com a base** ✅ (unit/rota)
  `update-branch` com a cabeça esperada, linha do tempo com quem clicou, estado "Calculando…" depois. Em dia
  recusa com `PULL_REQUEST_NOT_BEHIND` (visto por `curl` no e2e), 422 vira `PULL_REQUEST_UPDATE_REJECTED`
  (unit). O fluxo completo `qa-pr-behind` 🔒 não rodou no emulador.

- [x] **Fazer merge com confirmação** ✅ (e2e, rota)
  Com a PR pronta, "Fazer merge" abriu "Fazer merge da PR #2147?" com "O GitHub faz o merge de
  feat/search-cards em main. O card vai para Concluído."; confirmar levou o `POST …/merge` a 200, o card a
  Concluído e a linha do tempo a "PR #2147 mergeada por @qa-pr-flow pelo board (merge)." (uma entrada).
  Rascunho respondeu `PULL_REQUEST_NOT_MERGEABLE`, sha errado `PULL_REQUEST_HEAD_CHANGED`, card já em Concluído
  `CARD_NOT_IN_PULL_REQUEST_STAGE`. Check falhando (`PULL_REQUEST_CHECKS_NOT_PASSING`) e 405 do GitHub só em
  unit. O texto do diálogo não cita o método quando ele é `merge`.

- [x] **Método de merge no board.yml** ✅ (unit)
  `mergeMethod` aceita `merge`, `squash`, `rebase`, assume `merge` e recusa outro valor. Coberto por
  `boardConfig.test.ts`. O `.kanban/board.yml` do repositório declara `mergeMethod: merge`.

- [x] **Recusa com execução ativa** ✅ (unit)
  As quatro ações recusam com `CARD_RUN_ACTIVE`, e "Sincronizar agora" segue disponível. Coberto por
  `pullRequestActions.test.ts` e `cardPullRequest.test.tsx`.

- [x] **Resolver conflitos com o agente** ✅ (unit) / 🔒 (e2e)
  `onConflict` cria execução `pr_conflict` sem abrir PR e sem contar no limite do `/mediate`; sem comando,
  `PULL_REQUEST_CONFLICT_COMMAND_MISSING`; sem conflito, `PULL_REQUEST_NOT_IN_CONFLICT` (esta vista por `curl`
  no e2e). O pré-visualizador de colunas mostrou "Conflito com a base roda /resolve-conflicts" na importação
  do `sample-app`. O disparo ponta a ponta com `qa-pr-conflict` 🔒 não rodou.

- [ ] **Comando de conflitos nunca dá push parcial** 🔒
  `/resolve-conflicts` é prosa para o agente; nenhum teste o exerce. Revisado só por leitura (merge de
  `origin/<base>` com `--no-commit`, `git merge --abort` e `failed` quando não resolve).

- [x] **Papéis** ✅ (e2e, rota)
  `qa-reader` (viewer, sessão real) viu só "Sincronizar agora" no card; `ready`, `update-branch`, `merge` e
  `resolve-conflicts` responderam 403 `BOARD_ROLE_INSUFFICIENT`; `sync` respondeu 200. O dono viu os botões.

- [x] **Modo degradado sem App ou sem permissão** ✅ (unit) / 🔒 (e2e)
  `GITHUB_APP_NOT_CONFIGURED` (503) e `GITHUB_APP_PERMISSION_MISSING` (503) cobertos em
  `pullRequestActions.test.ts` e `githubRestClient.test.ts`. Sem GitHub App real no ambiente, o toast
  traduzido não foi visto.

- [x] **Layout** ✅ (e2e)
  Em 375 px, light e dark, `scrollWidth` do documento ficou em 360 contra 375 de janela (sem rolagem
  horizontal), e o bloco da PR mostrou estado, conferência e botões legíveis. Só dois botões estavam visíveis
  ("Fazer merge" e "Sincronizar agora"); o caso de quatro botões 🔒 não foi renderizado.

## Roteiro de teste manual

Pré-requisitos: JDK 21 no `PATH`, `apps/api/.env` e `apps/app/.env` copiados de `.env.example`, `pnpm
emulators`, `pnpm seed`, `pnpm dev`. Login por GitHub no popup do emulador com e-mail novo e screen name
`qa-pr-flow` (a senha `demo1234` vale só para as contas do seed, e essas não têm identidade do GitHub).

1. Importar o repositório `agent-board-demo/sample-app` em "Novo board". Esperado: a pré-visualização mostra
   "Conflito com a base roda /resolve-conflicts" na coluna Aguardando PR. "Criar board" leva ao board.
2. "Sincronizar backlog" e levar `search-cards` por Análise, Executando, Revisão, Testando e Aguardando PR
   (arrastar, ou `POST …/runs` com `stageKey`). Esperado: card em Aguardando PR, PR rascunho aberta pelo board.
3. Abrir o card. Esperado: "Calculando se dá para mergear…", "Ainda não conferido no GitHub", "Marcar como
   pronta para review" habilitado, "Fazer merge" desabilitado com "O GitHub não aceita o merge desta PR agora.".
4. "Sincronizar agora". Esperado: "Em dia com main", "Checks passando", "Conferido às <hora>".
5. "Marcar como pronta para review". Esperado: badge "Rascunho" some, "Fazer merge" habilita, linha do tempo
   "@qa-pr-flow marcou a PR #n como pronta para review.".
6. "Fazer merge" → "Fazer merge". Esperado: card em Concluído, "PR #n mergeada por @qa-pr-flow pelo board
   (merge).", uma entrada só.
7. Com outro card em PR, chamar as rotas por `curl` com `expectedHeadSha`: sha errado →
   `PULL_REQUEST_HEAD_CHANGED`; `{}` → `VALIDATION_FAILED`; `update-branch` em dia →
   `PULL_REQUEST_NOT_BEHIND`; `resolve-conflicts` sem conflito → `PULL_REQUEST_NOT_IN_CONFLICT`.
8. Convidar `qa-reader` como `viewer`, entrar com ele (GitHub, screen name `qa-reader`). Esperado: só
   "Sincronizar agora"; as quatro rotas de ação respondem 403 `BOARD_ROLE_INSUFFICIENT`; `sync` responde 200.
9. Repetir o passo 3 em 375 px, light e dark. Esperado: sem rolagem horizontal.
10. Fora do emulador, com GitHub App real e Contents write: repetir 3 a 6 e conferir `behind_by`, check suites
    reais e o toast `GITHUB_APP_PERMISSION_MISSING` com a permissão desligada.
