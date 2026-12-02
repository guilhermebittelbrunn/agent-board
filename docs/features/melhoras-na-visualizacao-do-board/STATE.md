---
slug: melhoras-na-visualizacao-do-board
title: "Não prontas" vira coluna do board
task: -
spec: melhoras-na-visualizacao-do-board
branch: feat/melhoras-na-visualizacao-do-board
epic: -
updated: 2026-11-30 13:08
---

# Pipeline: "Não prontas" vira coluna do board

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-30 12:30 | analyze/plan.md | Coluna derivada `NotReadyColumn` (`lane: "notReady"`) em `groupCardsByColumn`, entre Rascunhos e Tarefas e só com card; seção de baixo removida; seção aberta no modo lista; altura máxima com rolagem interna a partir de `md`; sem mudança em contrato, SDK ou API |
| develop | done    | 2026-11-30 12:40 | develop/handoff.md | Coluna Não prontas derivada, seção de baixo removida, altura máxima com rolagem a partir de `md`; typecheck, `pnpm check` e 804 testes do app passando |
| review  | done    | 2026-11-30 12:48 | review/review.md | Sem bloqueante e sem correção de código; corte de MVP conferido no código; typecheck, `pnpm check` (959 arquivos) e `apiErrorCodes` (2 testes) limpos; 8 itens para o `/test`, a começar pelo arraste até o fim de Tarefas em 1280×600 |
| test    | done    | 2026-11-30 13:08 | test/criterios-aceite.md | 806 testes do app, 1232 da api e pnpm test raiz (14/14, emulador 145) passando; e2e em light/dark/375px sem defeito; auto-rolagem do arraste medida; observação: desconto de 18rem curto com aviso acima (report.md não gravado pela ferramenta, texto no retorno) |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Card disparado pelo board dentro de um ciclo: as 13 decisões foram tomadas pela escada da política e estão
  em "Decisões tomadas sem você" no plano. As de produto são a 3 (coluna também no board sem card pronto),
  a 5 (rolagem interna só a partir de `md`), a 8 (subtítulo curto no lugar do `hint` longo) e a 9 (contagem
  igual às outras colunas). Nenhuma pergunta em aberto.
- O `/test` precisa provar o arraste até o fim de Tarefas com a coluna cheia (janela de 1280×600). Se a
  auto-rolagem nativa não acontecer e soltar no cabeçalho também falhar, o retorno é retrabalho com um
  `onDragOver` que rola o corpo da coluna.
