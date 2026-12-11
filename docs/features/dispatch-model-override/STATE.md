---
slug: dispatch-model-override
title: Escolher modelo e esforço ao disparar ou refazer uma etapa
task: -
spec: dispatch-model-override
branch: feat/dispatch-model-override
epic: -
updated: 2026-12-11 08:16
---

# Pipeline: escolher modelo e esforço ao disparar ou refazer uma etapa

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-11 08:16 | analyze/plan.md | `modelOverride` na run e no evento de ação; `model`/`effort` opcionais em `POST .../runs` (só essa rota dispara); campos recolhidos no diálogo; herança em `retry`/`usage_limit`/`answer`; runner e nuvem sem mudança; sem `error.code` novo |
| develop | pending | -                | -               | -                |
| review  | pending | -                | -               | -                |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito em modo board, sem ninguém no teclado. As decisões estão em "Decisões tomadas sem você" no plano; D1 aplica a recomendação da spec (qualquer papel que dispara).
- D2 diverge do texto de risco da spec: a documentação da CLI mostra que nenhuma combinação modelo × esforço falha na API da Anthropic, então não há `error.code` novo.
