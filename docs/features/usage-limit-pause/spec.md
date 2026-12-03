---
id: usage-limit-pause
title: Etapa espera o limite da assinatura voltar em vez de falhar
status: done
value: alto
effort: M
audience: time
phase: 3
area: [apps/runner, apps/api, packages/kanban-contract, apps/app]
depends_on: []
contends_on: [packages/kanban-contract/src/run.ts]
feature: usage-limit-pause
updated: 2026-12-03
---

# Etapa espera o limite da assinatura voltar em vez de falhar

> **Resumo**
> - **O quê:** o runner reconhece o limite de uso da assinatura do Claude e o board segura a etapa até a hora de reset, sem contar como falha.
> - **Por quê:** à noite, um limite atingido derruba o card e gasta as tentativas automáticas em minutos; de manhã a fila está parada.
> - **Status:** `done` em 2026-12-03 · valor alto · esforço M · time. Entregue pela PR #36 (merge `50b609f`, 2026-12-02).
> - **Próximo passo:** nenhum nesta spec. Falta decidir se o selo mostra a data quando o reset passa de 24 horas (ver "Entrega").

## Problema

O runner local roda `claude -p` com o login da assinatura. Quando a janela de 5 horas ou o teto semanal acaba, a sessão termina com erro e a etapa volta como falha comum (`endReason: agent`). O board repete essa falha em 30 s, 2 min e 5 min, todas batem no mesmo limite e o card para em "falhou". Com ciclos agendados para a madrugada, isso trava exatamente o cenário do G4: a pessoa acorda com cards falhos que só precisavam esperar algumas horas.

## O que já existe no repo

- `packages/kanban-contract/src/run.ts:19-31`: motivos de fim de run; `cloud_rate_limited` existe só para o executor de nuvem (`apps/api/(shared)/lib/orchestrator/cloud-executor.ts:69`).
- `packages/kanban-contract/src/run.ts:54-60` e `:73-92`: falhas repetíveis e espera entre tentativas (30 s, 2 min, 5 min).
- `apps/runner/src/turns.ts:56` e `apps/runner/src/activity.ts:183-185`: o runner já lê o stream JSON da sessão e o `subtype` do resultado.
- **Lacuna:** nada reconhece a mensagem de limite nem guarda a hora de reset; o board não tem estado de "esperando o limite".

## Referências

- Erros do Claude Code: https://code.claude.com/docs/en/errors (coletado em 2026-12-02)
- Relato de `claude -p` saindo com 429 e "resets…": https://claudeissues.com/issue/57096-bug-claude-p-rejected-with-out-of-extra-usage-while-max-plan-5h-limit-shows-35-r (coletado em 2026-12-02)
- Janela de 5 h e teto semanal: https://www.datacamp.com/tutorial/claude-code-usage-limits (coletado em 2026-12-02)
- Retentativas e motivos de fim: `docs/board/CONTRACT.md`

## Proposta — corte de MVP

- [ ] O runner reconhece o fim de sessão por limite de uso (erro 429 ou texto de limite no resultado) e extrai a hora de reset quando a mensagem traz.
- [ ] A run fecha com um motivo novo, `usage_limited`, e a hora de reset; essa falha não consome tentativa automática.
- [ ] O board agenda a mesma etapa para depois do reset, com folga de alguns minutos; sem hora na mensagem, espera um intervalo fixo e tenta uma vez.
- [ ] Enquanto espera, o runner daquela credencial não pega outra etapa da mesma credencial, para não queimar o primeiro minuto de cada card da fila.
- [ ] O card mostra "Esperando o limite do Claude voltar às HH:MM", e a pessoa pode cancelar a espera ou disparar na hora.

### Fora do corte

- Mostrar o consumo da assinatura no board: custos estão fora do escopo (`docs/board/DECISIONS.md`).
- Trocar de credencial ou de modelo automaticamente: decisão de produto separada.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Motivo `usage_limited`, campo de reset na run, regra de quando reagendar |
| `packages/sdk` | Campo novo no DTO da run |
| `apps/api` | `completeRun` aceita o motivo e agenda a nova tentativa; `pumpBoard` respeita a espera |
| `apps/app` | Estado e texto no card; ação de cancelar ou disparar agora |
| `apps/runner` | Detecção no stream da sessão e envio do motivo |

## Riscos e trade-offs

- O texto da mensagem muda entre versões do Claude Code; quando a detecção não reconhece nada, a run segue o caminho de falha de hoje.
- Há relatos de limite acusado com uso baixo; a espera fixa evita laço, mas pode segurar a fila sem necessidade.

## Sinais de pronto

- Uma etapa que bate no limite fica em espera com a hora certa e roda sozinha depois do reset, sem gastar tentativa.
- Um card de ciclo noturno que bate no limite termina a etapa na mesma noite, depois do reset.

## Perguntas em aberto

Nenhuma bloqueia a spec; as duas têm recomendação e podem ser fechadas no `/analyze`.

- Sem hora na mensagem, quanto esperar? **Recomendação:** 60 minutos, uma vez, e depois falha comum. Afeta o terceiro item do corte.
- O ciclo pausa inteiro ou só a spec afetada? **Recomendação:** só as etapas da mesma credencial. Afeta o quarto item do corte.

## Entrega

Conferida em 2026-12-03 pelo `/spec --sync` completo, depois do merge da PR #36 (`50b609f`). Os cinco itens do corte
estão no código:

- O runner reconhece o fim por limite de uso e extrai a hora de reset: `apps/runner/src/usage-limit.ts:3-11` e
  `:170-189`, lido do stream em `turns.ts:42-50` e `:60-63`, `supervisor.ts:146-156` e `run-job.ts:453-463`.
- A run fecha com `usage_limited` e a hora, sem gastar tentativa: `packages/kanban-contract/src/run.ts:31` e `:53`, fora
  de `RETRYABLE_END_REASONS` (`:57-63`); `usageResetAt` em `agentContract.ts:98`; decisão em
  `apps/api/(shared)/lib/orchestrator/decide.ts:627-639`.
- Reagendamento depois do reset com margem de 5 minutos, ou espera fixa de 60 minutos uma única vez sem hora:
  `run.ts:76-116`.
- Enquanto espera, os runners da pessoa não pegam outra etapa: `usageLimitedUntil` gravado em
  `runner.repository.ts:473-489` e adiamento no `claim` em `:370-379` e `runner-claim.ts:39-60`.
- Selo com a hora e as ações "Rodar agora" e "Cancelar espera": `CardTurnBadge.tsx:73-83`, `CardRunControls.tsx:29-67`,
  rota `apps/api/app/(routes)/boards/[id]/cards/[slug]/run-now/route.ts`.

O `/test` passou com 1132 testes no app, 1794 na API, 254 no runner e 175 no emulador, com o selo e os dois botões
percorridos em claro, escuro e 390 px. Ficaram 🔒 o formato real da mensagem de limite da CLI (as fixtures saem da doc
de erros do Claude Code; nenhum dos 108 logs locais tem um limite) e a verificação de ponta a ponta com runner e API
reais. 🟡 para decisão: com reset além de 24 horas, o selo mostra só a hora (`CardTurnBadge.tsx:79`), enquanto o
detalhe do card mostra data e hora (`nextStepOf.ts:68`). O `/review` recomendou data e hora nesse caso.

Desvios em relação ao texto da spec:

- A trava vale para todos os runners da pessoa (`userId`), não para uma credencial, e adia o `notBefore` das runs na
  fila em vez de só recusá-las.
- A copy ficou "Limite do Claude · volta às HH:MM", mais curta que a da spec.
- O código HTTP 429 não é lido diretamente; a detecção depende do texto ou de `error: "rate_limit"`.
- Depois do segundo limite sem hora, o card falha com `usage_limited` sem nova tentativa automática. Teto de 8 dias
  para a hora de reset.
- A run em espera ocupa uma vaga do `wipLimit` da etapa durante a espera, aceito no `/review`.
- As âncoras de "O que já existe no repo" descrevem o código antes da entrega.
