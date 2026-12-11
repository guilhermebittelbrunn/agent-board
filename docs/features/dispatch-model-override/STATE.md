---
slug: dispatch-model-override
title: Escolher modelo e esforço ao disparar ou refazer uma etapa
task: -
spec: dispatch-model-override
branch: feat/dispatch-model-override
epic: -
updated: 2026-12-11 12:45
---

# Pipeline: escolher modelo e esforço ao disparar ou refazer uma etapa

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-11 08:16 | analyze/plan.md | `modelOverride` na run e no evento de ação; `model`/`effort` opcionais em `POST .../runs` (só essa rota dispara); campos recolhidos no diálogo; herança em `retry`/`usage_limit`/`answer`; runner e nuvem sem mudança; sem `error.code` novo |
| develop | done    | 2026-12-11 10:05 | develop/handoff.md | `modelOverride` na run e no evento de ação; seção recolhida no diálogo; herança em `retry`/`usage_limit`/`answer`; teste de emulador escrito, não rodado (sem JDK 21) |
| review  | done    | 2026-12-11 10:15 | review/review.md | sem bloqueante; herança, guard e disparos automáticos conferidos por leitura; `DECISIONS.md` corrigido; emulador e UI ficam para o `/test` |
| test    | done    | 2026-12-11 12:50 | test/report.md | Suíte verde (app 1810, api 2380, contrato 767, emulador 202); e2e no app confirma troca, selo e fato; selo que transbordava o painel Atividade corrigido; viewer ao vivo e runner real ficam 🔒 |
| observe | done    | 2026-12-11 12:45 | observacao.md | Escolha de modelo e esforço por disparo, só para a execução; selo na linha do tempo; nuvem mantém o modelo da sessão principal; aviso de QA sobre o selo em 1440 px |

## Notas

- Plano feito em modo board, sem ninguém no teclado. As decisões estão em "Decisões tomadas sem você" no plano; D1 aplica a recomendação da spec (qualquer papel que dispara).
- D2 diverge do texto de risco da spec: a documentação da CLI mostra que nenhuma combinação modelo × esforço falha na API da Anthropic, então não há `error.code` novo.
