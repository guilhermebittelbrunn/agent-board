---
slug: board-card-filters
title: Filtros do quadro por estado, ciclo e PR
task: -
spec: board-card-filters
branch: feat/board-card-filters
epic: -
updated: 2026-12-20 12:30
---

# Pipeline: Filtros do quadro por estado, ciclo e PR

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-20 11:43 | analyze/plan.md | `filterCards` puro no kanban-contract (vez pelo `cardTurn`, estado pelo estado exibido, PR `open`, ciclo pelo selo); barra de `DropdownMenu` acima das colunas; filtro em `?vez=&estado=&ciclo=` com `replaceState`; contagem "N de M" por coluna; reordenar Tarefas bloqueado com filtro; SDK e API sem mudança |
| develop | done    | 2026-12-20 12:05 | develop/handoff.md | `filterCards` no contrato, barra de filtros com URL `?vez=&estado=&ciclo=`, contagem "N de M" por coluna, reordenar Tarefas bloqueado com filtro; typecheck, `pnpm check` e testes verdes, sem smoke |
| review  | done    | 2026-12-20 12:05 | review/review.md | Sem bloqueante; corrigidas a posição real de Tarefas com filtro, a altura de toque da barra no celular e o foco ao limpar; typecheck e `pnpm check` limpos |
| test    | done    | 2026-12-20 12:30 | test/report.md  | 12 de 12 itens do review medidos no navegador (11 confirmados, 1 🔒 multi-membro); 17 critérios PASS; 3 testes novos; app 2138, contrato 936, `turbo run test` verde; `pnpm test` raiz barrado só pelo emulador (porta 8080 de outro processo) |
| observe | done    | 2026-12-20 12:30 | observacao.md   | Observação para o card: filtros de vez, estado e ciclo no quadro e na lista; o recorte fica no link, mostra "N de M" por coluna; aviso ao PO sobre o rótulo "Sua vez" com mais de um membro |

## Notas

- Planejado dentro de um ciclo, sem perguntas. As dez decisões estão na seção 11 do plano, com a regra usada; a
  D1 (parâmetros da URL em pt-br, seguindo a spec e não o `period`/`tab` do app) é a que mais vale revisar.
- O canvas de design não tem tela de filtro. A barra segue os primitivos do design system e o estilo do
  `BoardViewToggle`.
