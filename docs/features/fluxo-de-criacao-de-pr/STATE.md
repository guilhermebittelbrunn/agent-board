---
slug: fluxo-de-criacao-de-pr
title: PR do card sincronizada com o GitHub e com ações (atualizar, conflitos, merge)
task: -
spec: fluxo-de-criacao-de-pr
branch: feat/fluxo-de-criacao-de-pr
epic: -
updated: 2026-11-29 19:15
---

# Pipeline — PR do card sincronizada com o GitHub e com ações

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-29 19:15 | analyze/plan.md | Conferência da PR no `tickSafely` (60 s por card, até 5 por leitura) e "Sincronizar agora"; mergeabilidade no contrato; marcar pronta (GraphQL), `update-branch` e merge com `sha` pela API, papel `operator`; gatilho `pr_conflict` com `onConflict` e `/resolve-conflicts` no kit |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Rodada autônoma dentro de um ciclo: as 12 decisões adotadas sem pergunta estão em "Perguntas em aberto" do
  plano, três marcadas como produto.
- Pendência de infra que não bloqueia a entrega: GitHub App com Contents read & write. Até cada instalação
  aceitar, merge e atualização respondem `GITHUB_APP_PERMISSION_MISSING`. Vai para o `docs/PRE-PRODUCTION.md`.
