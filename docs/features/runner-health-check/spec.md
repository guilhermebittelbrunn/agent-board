---
id: runner-health-check
title: Runner avisa o board quando o login do Claude vai expirar
status: done
value: médio
effort: M
audience: dx
phase: 3
area: [apps/runner, packages/kanban-contract, apps/api, apps/app]
depends_on: []
contends_on: [packages/kanban-contract/src/runner.ts]
feature: runner-health-check
updated: 2026-12-03
---

# Runner avisa o board quando o login do Claude vai expirar

> **Resumo**
> - **O quê:** o runner confere login do Claude Code, versões e ferramentas, manda o resultado ao board, e a tela de credenciais avisa antes do problema.
> - **Por quê:** com o runner como serviço, um login expirado só aparece como etapa falha de madrugada.
> - **Status:** `done` em 2026-12-03 · valor médio · esforço M · dx. Entregue pela PR #38 (merge `a55d0de`, 2026-12-02).
> - **Próximo passo:** nenhum nesta spec. O cabeçalho "Runners: N online" ainda conta runner "Não pronto" como disponível; ficou como tarefa direta no `BACKLOG.md`.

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

## Entrega

Conferida em 2026-12-03 pelo `/spec --sync` completo, depois do merge da PR #38 (`a55d0de`). Os cinco itens do corte
estão no código:

- Comando `doctor` com versão do `claude`, login e tipo, `git`, `gh` autenticado e Node: `apps/runner/src/cli.ts:503-517`
  e `apps/runner/src/health.ts:85-121`; sai com código 1 quando algo bloqueia.
- A mesma checagem no início e a cada 6 horas, com o resumo no poll, sem token: `cli.ts:381-393` e `:407`,
  `health.ts:5-9`, `poll.ts:67`, schema em `packages/kanban-contract/src/runner.ts:100-110` e `:189`.
- "Pronto" ou o que falta por runner em Minhas credenciais, com o aviso de login interativo sugerindo
  `claude setup-token`: `RunnerList.tsx:65-144`.
- Login inválido tira o runner da escolha de executor: recusa no `claim` (`apps/api/(shared)/repositories/runner.repository.ts:541-550`)
  e `isRunnerAvailable` (`runner-claim.ts:21-29`) usado em `executor-choice.ts:20` e `:102`.
- `docs/SETUP.md:603-609` pede o `claude setup-token` antes do `service install`.

O `/test` passou com as suítes e o `pnpm test` da raiz, numa pilha própria: Não pronto, Pronto, aviso sem data, runner
antigo e recuperação em cerca de 5 minutos. Ficaram 🔒 o `503 RUN_EXECUTOR_UNAVAILABLE` literal quando o único runner
está bloqueado (o emulador cai no executor falso) e o launchd depois de reiniciar a máquina.

Desvios em relação ao texto da spec:

- O login é conferido só pelo `claude auth status --json`, sem chamada real; um token revogado no servidor aparece
  como válido.
- Só `claude_missing` e `login_invalid` bloqueiam; `git` ou `gh` ausente e `gh` sem login são aviso (`runner.ts:123-124`).
- Acima do pedido: nova checagem a cada 5 minutos enquanto bloqueado. Runner mais antigo que o relatório (`health: null`)
  continua recebendo trabalho.
- O cabeçalho "Runners: N online" e as contagens em Novo ciclo e Descobertas ainda tratam um runner "Não pronto" como
  disponível. Só a copy erra; a API decide certo. Fora do corte pela decisão D10 do plano.
- As âncoras de "O que já existe no repo" descrevem o código antes da entrega.
