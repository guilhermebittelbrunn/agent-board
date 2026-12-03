---
id: runner-health-check
title: Runner avisa o board quando o login do Claude vai expirar
status: in-progress
value: médio
effort: M
audience: dx
phase: 3
area: [apps/runner, packages/kanban-contract, apps/api, apps/app]
depends_on: []
contends_on: [packages/kanban-contract/src/runner.ts]
feature: runner-health-check
updated: 2026-12-02
---

# Runner avisa o board quando o login do Claude vai expirar

> **Resumo**
> - **O quê:** o runner confere login do Claude Code, versões e ferramentas, manda o resultado ao board, e a tela de credenciais avisa antes do problema.
> - **Por quê:** com o runner como serviço, um login expirado só aparece como etapa falha de madrugada.
> - **Status:** `in-progress` · valor médio · esforço M · dx
> - **Próximo passo:** `/develop` (plano em `docs/features/runner-health-check/analyze/plan.md`)

## Problema

O runner instalado como serviço roda sem ninguém olhando. O login interativo do Claude Code expira em dias, e a CLI só avisa no terminal, que ninguém lê dentro de um LaunchAgent. Quando expira, cada etapa disparada falha do mesmo jeito até alguém perceber. O mesmo vale para `gh` deslogado, `git` sem credencial ou uma versão da CLI que mudou o formato do stream. O board já sabe se o runner está online e a versão dele, mas não sabe se ele consegue de fato rodar uma etapa.

## O que já existe no repo

- `packages/kanban-contract/src/runner.ts:81-92` — o poll leva `version` e `kinds`.
- `apps/api/(shared)/lib/orchestrator/executor-choice.ts:87` — o board já recusa runner desatualizado (`runner_outdated`).
- `docs/SETUP.md` (seção do serviço) — sem menção a `claude setup-token`.
- **Lacuna:** nenhuma checagem de login ou pré-requisito, nenhum estado de saúde por runner na API ou na tela.

## Referências

- Autenticação do Claude Code e `claude setup-token`: https://code.claude.com/docs/en/authentication (coletado em 2026-12-02)
- Relato sobre recuperação de token expirado: https://claudeissues.com/issue/51784-docs-authentication-docs-missing-recovery-guidance-for-expired-claude-code-oauth
- Achado A38 em `specs/reference/AUDIT.md`

## Proposta — corte de MVP

- [ ] Comando `agent-board-runner doctor`, que confere: Claude Code instalado e versão, login válido (uma chamada mínima ou o status de autenticação da CLI), tipo de login (interativo ou token de longa duração), `git`, `gh auth status` e versão do node.
- [ ] O runner roda a mesma checagem ao subir e a cada poucas horas, e manda o resultado resumido ao board junto do poll (campos nomeados, sem token).
- [ ] A página de credenciais mostra, por runner, "pronto" ou o que falta, e um aviso quando o login é interativo, sugerindo `claude setup-token` para o serviço.
- [ ] Com login inválido, o runner para de pegar etapas e o board trata como sem runner disponível, em vez de falhar card a card.
- [ ] `docs/SETUP.md` ganha a linha sobre `claude setup-token` antes do `service install`.

### Fora do corte

- Renovar o login sozinho: exige navegador ou segredo guardado fora do runner.
- Notificação push do aviso: entra pela `web-push-notifications` quando ela existir.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Schema do resumo de saúde no poll |
| `packages/sdk` | Campo de saúde no DTO do runner |
| `apps/api` | Guarda o resumo no runner; escolha de executor ignora runner sem login |
| `apps/app` | Estado por runner na página de credenciais |
| `apps/runner` | Comando `doctor` e checagem periódica |

## Riscos e trade-offs

- Checar login com uma chamada real gasta um pouco da cota; uma por intervalo de horas é desprezível, e a CLI pode ter status local.
- Escrita a mais no Firestore: o resumo só é gravado quando muda, como o `lastSeenAt`.

## Sinais de pronto

- Com o login expirado, a tela mostra o runner como "sem login" e nenhuma etapa falha por isso.
- `doctor` numa máquina nova lista exatamente o que falta instalar.

## Perguntas em aberto

- Login interativo vira aviso ou bloqueio para o serviço? — **recomendação:** aviso.
- Intervalo da checagem periódica? — **recomendação:** 6 horas e no início de cada etapa depois de um salto de relógio.
