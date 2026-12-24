---
slug: draft-revision-request
title: Pedir mudança num rascunho de spec já pronto
task: -
spec: draft-revision-request
branch: feat/draft-revision-request
epic: -
updated: 2026-12-24 15:31
---

# Pipeline: pedir mudança num rascunho de spec já pronto

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 14:12 | analyze/plan.md | Botão "Pedir mudança" no detalhe do rascunho pronto, com texto obrigatório no diálogo existente; a API recusa vazio com `CARD_DRAFT_FEEDBACK_REQUIRED` dentro da transação; o pedido passa a acompanhar a run que volta do limite de uso ou continua a sessão; trecho do `/spec` para ajustar spec existente e kit 10 |
| develop | done    | 2026-12-24 15:00 | develop/handoff.md | "Pedir mudança" no rascunho pronto; corrigido o rótulo do Aprovar cortado (botões seguem a largura do painel e o rótulo quebra linha); `pnpm check`, typecheck e testes do rascunho passam; layout a medir no `/test` |
| review  | done    | 2026-12-24 15:05 | review/review.md | Segunda passada: a correção do rótulo do Aprovar resolve a causa por leitura e o teste do repasse de `feedback` fecha a lacuna; sem bloqueante e sem mudança de código; gates passam; larguras a medir no `/test` |
| test    | done    | 2026-12-24 15:29 | test/report.md  | Segunda passada aprovada: rótulo do Aprovar inteiro nos três modos, claro, escuro e 390 px; suítes e e2e (25) passam; agente real, limite de uso e "Continuar" sem verificação no produto |
| observe | done    | 2026-12-24 15:31 | observacao.md   | Observação final: pedido de mudança num rascunho pronto (botão, texto obrigatório, Aprovar travado durante a rodada) e aviso de atualizar a configuração do agente nos repositórios importados |

## Notas
- Planejado em modo board dentro de um ciclo: as decisões estão em "Decisões tomadas sem você" no plano, sem perguntas pendentes.
