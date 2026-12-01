---
slug: cloud-routines-runner
title: Executor na nuvem com tarefas agendadas do Claude Code
task: -
spec: cloud-routines-runner
branch: feat/cloud-routines-runner
epic: -
updated: 2026-11-30 23:42
---

# Pipeline: Executor na nuvem com tarefas agendadas do Claude Code

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-30 22:50 | analyze/plan.md | Executor `cloud` escolhido quando não há runner capaz online e existe tarefa agendada da etapa; adapter chama o `/fire` com texto de campos fixos e header beta isolado, grava `run.sessionUrl`; 401 e 429 viram `cloud_unauthorized` e `cloud_rate_limited` no card; cadastro da etapa `spec` por `stageRunnersOf`; guia com prompt padrão em Minhas credenciais; a sessão fala com o board por HTTP com o token de execução |
| develop | done    | 2026-11-30 23:14 | develop/handoff.md | Executor `cloud` ligado do contrato ao app: adapter do `/fire`, escolha com credencial, `sessionUrl` e `endReason` no `pumpBoard`, etapa `spec`, guia, badge "Recusada" e motivos no card; testes e gates verdes, disparo real fica para o `/test` |
| review  | done    | 2026-11-30 23:21 | review/review.md | Sem bloqueante; formulário de descoberta deixa de aceitar `executor: "cloud"` (a API recusaria) e o guia usa a própria chave `copyFailed`; gates estáticos verdes; disparo real e telas ficam para o `/test` |
| test    | done    | 2026-11-30 23:42 | test/report.md | Gates e `pnpm test` verdes (app 1044, api 1711, contrato 381); telas conferidas em light, dark e mobile; disparo real na Anthropic fica 🔒 sem credencial; copy lateral sem menção à nuvem anotada |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise no modo board, em duas rodadas. Na primeira ficou uma pergunta de escopo (P1). Ela foi respondida
  no board: a sessão na nuvem fala com o board por HTTP, com o token de execução no texto de disparo.
- Na segunda rodada o plano foi conferido contra a `main` depois do PR #28 (`board-flow-reliability`). A
  seção 12 do plano lista o que muda: `runner_outdated` na escolha do executor, retries com espera, fase
  `running` para o `run` da nuvem no card e envio de prints por `curl`.
- Os números de linha citados no plano são da base anterior ao PR #28. O `/develop` traz a `main` antes de
  começar.
