---
id: usage-limit-pause
title: Etapa espera o limite da assinatura voltar em vez de falhar
status: in-progress
value: alto
effort: M
audience: time
phase: 3
area: [apps/runner, apps/api, packages/kanban-contract, apps/app]
depends_on: []
contends_on: [packages/kanban-contract/src/run.ts]
feature: usage-limit-pause
updated: 2026-12-02
---

# Etapa espera o limite da assinatura voltar em vez de falhar

> **Resumo**
> - **O quê:** o runner reconhece o limite de uso da assinatura do Claude e o board segura a etapa até a hora de reset, sem contar como falha.
> - **Por quê:** à noite, um limite atingido derruba o card e gasta as tentativas automáticas em minutos; de manhã a fila está parada.
> - **Status:** `in-progress` · valor alto · esforço M · time
> - **Próximo passo:** `/develop` (plano em `docs/features/usage-limit-pause/analyze/plan.md`)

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
