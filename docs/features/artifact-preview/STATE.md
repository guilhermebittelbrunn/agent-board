---
slug: artifact-preview
title: Ler os artefatos da etapa no próprio board
task: -
spec: artifact-preview
branch: feat/artifact-preview
epic: -
updated: 2026-12-08 01:20
---

# Pipeline: ler os artefatos da etapa no próprio board

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-08 00:23 | analyze/plan.md | Rota `GET .../cards/[slug]/artifacts/[eventId]` (`view`) lê no `commitSha` do evento, com `?path=` opcional preso ao mesmo commit para link relativo; `readFileUpTo` no cliente do GitHub, teto de 1 MiB e tipos no contrato, cache por sha; diálogo de prévia no detalhe (markdown, texto, CSV até 200 linhas), "Copiar link" com `?artifact=` e aviso de versão mais nova |
| develop | done    | 2026-12-08 00:42 | develop/handoff.md | Rota de leitura no commit do evento, `readFileUpTo`, cache por sha, prévia em diálogo (markdown, texto, CSV até 200 linhas), link relativo, aviso de versão nova e "Copiar link"; gates e testes verdes, sem smoke visual |
| review  | done    | 2026-12-08 00:50 | review/review.md | Sem bloqueante; cache de conteúdo limitado a 64 entradas e diálogo em largura cheia entre 640 e 767 px; o teste `cardArtifactsPreview` citado no handoff não existe e o ramo botão/link virou lacuna para o `/test` |
| test    | done    | 2026-12-08 01:12 | test/report.md | Fluxo medido no app (md, csv, json, limite, versão nova, link relativo, Copiar link, 3 modos, claro/escuro/390 px); 24 testes novos fecham as lacunas do review; sem defeito bloqueante |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board, dentro de um ciclo: nenhuma pergunta feita. As decisões estão em "Decisões tomadas" no plano (D1 a D12), com a regra usada; D1, D4, D9 e D12 são de produto.
- Sem coleção, campo do Firestore ou variável de ambiente novos.
- A `preciso-que-voce-faca-melhorias` está com `test: blocked`, mas o overlay de detalhe (modal e painel) que a prévia usa já está em `main`.
