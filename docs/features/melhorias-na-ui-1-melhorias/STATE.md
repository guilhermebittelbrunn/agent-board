---
slug: melhorias-na-ui-1-melhorias
title: Navegação na barra superior, colunas com cor, detalhe com histórico lateral e guia de uso
task: -
spec: melhorias-na-ui-1-melhorias
branch: feat/melhorias-na-ui-1-melhorias
epic: -
updated: 2026-12-03 15:43
---

# Pipeline: navegação na barra superior, colunas com cor, detalhe com histórico lateral e guia de uso

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-03 14:37 | analyze/plan.md | Sete frentes em 16 commits (contrato → SDK → API → design-system → app → i18n → e2e); cor por coluna num mapa `columnColors` por id de coluna, gravado pelo mesmo `PATCH stage-settings`; barra global lê o board por `useParams` |
| develop | done    | 2026-12-03 15:12 | develop/handoff.md | Sete frentes implementadas (contrato, SDK, API, tokens, app, i18n, e2e); typecheck, lint e testes passam, nada verificado no navegador |
| review  | done    | 2026-12-03 15:22 | review/review.md | Sem bloqueante; bloco da PR voltou ao detalhe em modal; merge da `main` pendente (conflito em `BoardClient.tsx`, `countRuns` precisa voltar) |
| test    | blocked | 2026-12-03 15:43 | test/criterios-aceite.md | Testes passam (app 1434, api 1948, contract 474, i18n 33, root 14/14); navegador derrubou 2 critérios: `--board-top` velho após mudança de layout e painel do celular que não fecha pelo menu do perfil; report.md não gravado (Write recusado), conteúdo no retorno |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, dentro de um ciclo: as decisões estão em "Decisões tomadas sem você" no plano (D1 a D15), com seis de produto listadas para revisão.
- Única mudança em `apps/api`: `colors` opcional no `PATCH /boards/[id]/stage-settings`, mesmo guard `requireBoardApi("configure")`. Sem env, índice ou regra nova.
- O print do ClickUp citado na spec não estava acessível; o desenho do detalhe segue a descrição em texto.
