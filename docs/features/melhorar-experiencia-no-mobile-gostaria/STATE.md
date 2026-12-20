---
slug: melhorar-experiencia-no-mobile-gostaria
title: Melhorar a experiência no celular
task: -
spec: melhorar-experiencia-no-mobile-gostaria
branch: feat/melhorar-experiencia-no-mobile-gostaria
epic: -
updated: 2026-12-19 12:46
---

# Pipeline: Melhorar a experiência no celular

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-19 11:06 | analyze/plan.md | Só front, abaixo de `md`: folha do menu de 72 px com seções em ícone e itens da conta empilhados; prop `stackOnMobile` no `Table` para etapas, membros e métricas; coluna do kanban com rolagem própria mantendo o snap; toggle e ordenação com 40 px; botões de execução à esquerda; coluna fixa no progresso do ciclo |
| develop | done    | 2026-12-19 11:16 | develop/handoff.md | Prop `stackOnMobile` no `Table`, folha do menu de 72 px com ícones, coluna do kanban com rolagem própria, 40 px de toque, ciclo com coluna fixa; sem i18n/SDK/API; gates verdes |
| review  | done    | 2026-12-19 11:22 | review/review.md | Tabela de etapas sem `stackOnMobile` (corrigido) e `class=""` no `Table` sem a prop (corrigido); desktop e tabelas sem a prop inalterados por leitura; gates estáticos verdes; 12 itens para o `/test` medir |
| test    | done    | 2026-12-19 12:45 | test/report.md  | 232 arquivos/2057 testes do app e 176 do design-system passam; critérios medidos a 360/390/1280 px; 1 médio novo (texto cortado em membro pendente); 5 sem verificação (runner, membro ativo, Safari); `pnpm test` da raiz só falha em `api#test:emulator` por java alheio na 8080 |
| observe | done    | 2026-12-19 12:46 | observacao.md   | Resumo para QA/PO/CTO: menu em folha com ícones, tabelas empilhadas, colunas do quadro com rolagem própria; aviso sobre o menu do perfil fora da folha (pré-existente) |

Próximo passo: medir de novo o texto do convite pendente (classe já corrigida em `BoardMembersTable.tsx:212`) e fechar a spec com `/spec --sync melhorar-experiencia-no-mobile-gostaria`.

## Notas

- Análise em modo board, dentro de um ciclo, sem perguntas: a spec já trazia as decisões de produto. As decisões técnicas e as de produto tomadas pela escada do ciclo estão na seção 11 do plano.
- Sem rota nova, código de erro, chave de i18n, índice, regra do Firestore ou variável de ambiente.
