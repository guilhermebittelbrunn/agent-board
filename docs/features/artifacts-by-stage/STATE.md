---
slug: artifacts-by-stage
title: Artefatos do card agrupados por etapa, com resumo
task: -
spec: artifacts-by-stage
branch: feat/artifacts-by-stage
epic: -
updated: 2026-12-09 02:07
---

# Pipeline: Artefatos do card agrupados por etapa, com resumo

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-09 01:22 | analyze/plan.md | `summary` opcional (até 280) no `attach_artifact`, gravado no mapa `artifact` do evento; função pura `groupArtifactsByStage` (ordem das colunas, prints no grupo, recolhido antes da última reabertura); prévia `html` em `iframe` com `sandbox=""` e `srcdoc`; kit pede o resumo e sobe para a versão 6 |
| develop | done    | 2026-12-09 01:41 | develop/handoff.md | `summary` no contrato, API, DTO e mapper; aba agrupada por etapa com recolhido da reabertura; prévia `html` em `iframe` isolado; kit na versão 6; gates verdes, sem smoke |
| review  | done    | 2026-12-09 01:47 | review/review.md | sem bloqueante; resumo exposto ao leitor de tela com `aria-describedby`; `sandbox` vazio, texto puro e limites de 280 caracteres e 1 MiB conferidos por leitura; gates estáticos verdes; 8 itens para medir no `/test` |
| test    | done    | 2026-12-09 02:10 | test/report.md | suítes verdes (app 1739, api 2322, contract 727, i18n 33, emulador 197); 2 testes novos; 5 itens do review medidos no browser (sandbox, ordem, recolhido, tema, 390 px); 3 em 🔒 (contrato real, viewer, HTML > 1 MiB); achado médio: anel de foco cortado no recolhido |
| observe | done    | 2026-12-09 02:07 | observacao.md   | texto da observação do card: agrupamento por etapa, resumo opcional e prévia de HTML isolada; imagens externas da prévia não carregam |

## Notas

- Análise feita em modo board, dentro de um ciclo, sem perguntas. As 12 decisões estão na seção 11 do plano,
  com a regra usada e a marca de produto.
- Sem índice, regra do Firestore, variável de ambiente ou mudança de CSP. Evento antigo é lido com
  `summary: null`, sem migração.
- A CSP do board bloqueia imagem, fonte e CSS externos dentro do `iframe` do HTML, o que é mais restrito do que
  a spec previa (decisão D6).
