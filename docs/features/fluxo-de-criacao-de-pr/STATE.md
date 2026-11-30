---
slug: fluxo-de-criacao-de-pr
title: PR do card sincronizada com o GitHub e com ações (atualizar, conflitos, merge)
task: -
spec: fluxo-de-criacao-de-pr
branch: feat/fluxo-de-criacao-de-pr
epic: -
updated: 2026-11-30 10:50
---

# Pipeline — PR do card sincronizada com o GitHub e com ações

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-30 09:30 | analyze/plan.md | Conferência da PR no `tickSafely` com trava de 60 s no documento do board e consulta só da etapa de PR (até 5 cards), escrevendo e movendo a revisão só quando a PR muda; "Sincronizar agora"; mergeabilidade no contrato; marcar pronta (GraphQL), `update-branch` e merge com `sha` pela API, papel `operator`; gatilho `pr_conflict` com `onConflict` e `/resolve-conflicts` no kit |
| develop | done    | 2026-11-30 10:10 | develop/handoff.md | Contrato, SDK, API (sync, ações, `pr_conflict`), app, i18n, kit e docs prontos; gates verdes; falta copiar `kit/.claude/commands/resolve-conflicts.md` para `.claude/commands/` (gravação negada) |
| review  | done    | 2026-11-30 10:14 | review/review.md | Sem bloqueante; corrigidos o merge duplicado na linha do tempo, o webhook que trocava quem mergeou pelo bot do App, o `nodeId` vazio no snapshot e o merge sem `--no-commit` no `/resolve-conflicts`; gates verdes |
| test    | done    | 2026-11-30 10:50 | test/report.md | Suítes verdes (app 847, api 1429, contrato 319, `pnpm test` raiz ok); e2e no emulador: sync, marcar pronta, merge, viewer 403, 375 px light/dark; estados `qa-pr-*`, GitHub App real e duas abas ficam 🔒 |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita em modo board, fora de ciclo. As decisões adotadas sem pergunta estão em "Perguntas em
  aberto" do plano, com a regra usada; nenhuma bloqueia.
- 2026-11-30: plano revalidado contra a `main` depois do merge da `firestore-read-budget` (`f492a92`). A
  conferência passou a respeitar a revisão do board e a leitura incremental de cards (decisões 13 a 17), e
  as referências de linha foram atualizadas.
- Pendência de infra que não bloqueia a entrega: GitHub App com Contents read & write. Até cada instalação
  aceitar, merge e atualização respondem `GITHUB_APP_PERMISSION_MISSING`. Vai para o `docs/PRE-PRODUCTION.md`.
