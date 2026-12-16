---
slug: base-ci-after-merge
title: Card concluído avisa quando o CI da base quebra depois do merge
task: -
spec: base-ci-after-merge
branch: feat/base-ci-after-merge
epic: -
updated: 2026-12-16 00:47
---

# Pipeline — Card concluído avisa quando o CI da base quebra depois do merge

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-16 00:02 | analyze/plan.md | O merge guarda `mergeCommitSha`; uma `check_suite` com falha na base, no mesmo sha e em até 24h, grava `baseCheckFailure`, escreve evento, mostra selo e notifica quem disparou a última etapa; o botão abre o diálogo de rascunho preenchido. Sem rota, índice ou `error.code` novo |
| develop | done    | 2026-12-16 00:17 | develop/handoff.md | O merge guarda `mergeCommitSha`; `check_suite` com falha na base grava `baseCheckFailure`, evento, selo, notificação e botão que abre o rascunho preenchido; gates verdes |
| review  | done    | 2026-12-16 00:24 | review/review.md | Sem bloqueante; JSDoc do parser e texto da notificação corrigidos; suite da base com PR de release aberta fica como decisão em aberto; gates estáticos verdes |
| test    | done    | 2026-12-16 00:46 | test/report.md  | Sem defeito de código; falha medida no emulador por webhook assinado (selo, bloco, botão, sino, idempotência); 3 testes novos; merge pelo botão no GitHub real 🔒; `test:emulator` da raiz barrado por emulador alheio em 8080, passa em pilha própria |
| observe | done    | 2026-12-16 00:47 | observacao.md   | Card concluído mostra selo e aviso quando o CI da branch principal falha no commit do merge (até 24h), com notificação e rascunho de correção; PR de release aberta não avisa |

## Notas

- Análise rodada dentro de um ciclo: as 12 decisões adotadas sem pergunta estão em "Decisões tomadas sem
  você" do plano, com a regra usada. As de produto são a 1, 6, 7 e 12.
- `pull-request-webhook.ts` é arquivo disputado com outras specs; conferir conflito no `parseCheckSuite`.
