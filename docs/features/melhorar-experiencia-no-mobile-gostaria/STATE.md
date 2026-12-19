---
slug: melhorar-experiencia-no-mobile-gostaria
title: Melhorar a experiência no celular
task: -
spec: melhorar-experiencia-no-mobile-gostaria
branch: feat/melhorar-experiencia-no-mobile-gostaria
epic: -
updated: 2026-12-19 11:22
---

# Pipeline: Melhorar a experiência no celular

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-19 11:06 | analyze/plan.md | Só front, abaixo de `md`: folha do menu de 72 px com seções em ícone e itens da conta empilhados; prop `stackOnMobile` no `Table` para etapas, membros e métricas; coluna do kanban com rolagem própria mantendo o snap; toggle e ordenação com 40 px; botões de execução à esquerda; coluna fixa no progresso do ciclo |
| develop | done    | 2026-12-19 11:16 | develop/handoff.md | Prop `stackOnMobile` no `Table`, folha do menu de 72 px com ícones, coluna do kanban com rolagem própria, 40 px de toque, ciclo com coluna fixa; sem i18n/SDK/API; gates verdes |
| review  | done    | 2026-12-19 11:22 | review/review.md | Tabela de etapas sem `stackOnMobile` (corrigido) e `class=""` no `Table` sem a prop (corrigido); desktop e tabelas sem a prop inalterados por leitura; gates estáticos verdes; 12 itens para o `/test` medir |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

Próximo passo: `/test melhorar-experiencia-no-mobile-gostaria`.

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas: a spec já trazia as decisões de produto. As decisões técnicas e as de produto tomadas pela escada do ciclo estão na seção 11 do plano.
- Sem rota nova, código de erro, chave de i18n, índice, regra do Firestore ou variável de ambiente.
