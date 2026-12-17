---
slug: pr-preview-link
title: Link do deploy de preview da PR no card
task: -
spec: pr-preview-link
branch: feat/pr-preview-link
epic: -
updated: 2026-12-14 16:36
---

# Pipeline: link do deploy de preview da PR no card

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-14 15:51 | analyze/plan.md | Webhook `deployment_status` casado pela cabeça da PR aberta grava um preview por ambiente em `pullRequest.previews`; o DTO só expõe os da cabeça atual; seção "Preview" no detalhe e linha no card de Aguardando PR; sem `error.code` novo |
| develop | done    | 2026-12-14 16:03 | develop/handoff.md | Contrato, SDK, webhook `deployment_status`, mapper, script do emulador, seção Preview no detalhe e linha no card, i18n e docs; typecheck, `pnpm check` e testes passam |
| review  | done    | 2026-12-14 16:10 | review/review.md | Sem bloqueante; `inactive` deixou de apagar o preview, porque o GitHub o manda quando outra PR publica no mesmo ambiente; typecheck, `pnpm check` e cobertura do `apiErrors` passam |
| test    | done    | 2026-12-14 16:40 | test/report.md  | 12 critérios passam; 7 testes novos; typecheck e check limpos; e2e em claro, escuro e 375 px; `api#test:emulator` falhou no `pnpm test` da raiz só por porta 8080 ocupada por terceiro e passou no `stack:run`; payload real do GitHub 🔒 |
| observe | done    | 2026-12-14 16:36 | observacao.md | Preview da PR aparece no card de Aguardando PR e no detalhe; dono do GitHub App precisa assinar o evento e dar permissão de leitura de deployments |

## Notas

- Análise feita dentro de um ciclo do board: as decisões D1 a D10 do plano foram tomadas pela spec, pelo padrão do repositório ou pelo menor impacto, sem pergunta. D2, D6 e D7 são de produto.
- O formato do `deployment_status` foi conferido no schema REST do GitHub que está no lockfile (`@octokit/openapi-types@12.11.0`), porque a página de webhooks não pôde ser lida nesta sessão. O `/test` registra um payload real se houver um repositório com Vercel no App de dev.
- Pendências de infra (evento `Deployment status` e permissão `Deployments: Read-only` no GitHub App) estão no fim do plano e não foram escritas em `docs/PRE-PRODUCTION.md`.
