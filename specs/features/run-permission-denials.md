---
id: run-permission-denials
title: Permissões negadas da execução aparecem no card
status: in-progress
value: médio
effort: M
audience: confianca
phase: 3
area: [apps/runner, apps/api, apps/app, packages/kanban-contract, packages/sdk]
depends_on: []
contends_on: [apps/runner/src/session-log.ts, packages/kanban-contract/src/sessionLog.ts, "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunSessionLog.tsx"]
feature: run-permission-denials
updated: 2026-12-20
---

# Permissões negadas da execução aparecem no card

> **Resumo**
> - **O quê:** cada execução no runner local mostra no card quais ferramentas e comandos foram negados pela política de permissões, com a regra de `allow` pronta para copiar.
> - **Por quê:** no modo `-p`, a negação é silenciosa. O agente contorna o passo ou desiste, e quem acompanha pelo board só descobre abrindo o terminal do runner na máquina.
> - **Status:** `in-progress` · valor médio · esforço M · confianca
> - **Próximo passo:** `/develop run-permission-denials` (plano em `docs/features/run-permission-denials/analyze/plan.md`)

## Problema

O runner roda a sessão em `acceptEdits` com a lista `allow` do repositório, somada às regras de negação do runner
e do repositório. Um comando fora da lista (um `pnpm --filter x e2e`, um `gh` que o repositório não liberou) é
negado sem ninguém para aprovar. O agente recebe o erro e tenta outra coisa: pula a validação, escreve "não
consegui rodar" no relatório ou gasta turnos tentando variações. O board mostra as ferramentas usadas e os textos
da sessão, mas não as negações. Para ajustar a lista `allow`, a pessoa precisa achar o log do runner em
`~/.agent-board-runner/logs/` na máquina onde a etapa rodou.

## O que já existe no repo

- `apps/runner/src/activity.ts:151-153`: o runner já reconhece `system/permission_denied` e imprime a negação
  no terminal.
- `apps/runner/src/session.ts:184-195`: o modo padrão é `--permission-mode acceptEdits` com `--allowedTools`.
- `packages/kanban-contract/src/sessionLog.ts:18-31`: o registro da sessão que chega ao board só tem eventos
  `tool` e `text`.
- `apps/runner/src/secret-mask.ts`: a máscara de segredos já se aplica ao texto enviado ao board.
- `docs/features/runner-reliability/test/report.md:90`: um `claude -p` real confirmou o evento no stream e o
  campo `permission_denials` no `result`.
- **Lacuna:** a negação não sai da máquina do runner.

## Referências

- Claude Code, modo headless: com `--output-format stream-json`, as negações aparecem como mensagens de sistema
  `permission_denied`, e a mensagem final de resultado lista todas em `permission_denials`.
  https://code.claude.com/docs/en/headless (coletado em 2026-12-18)
- Claude Code, sintaxe das regras de permissão (`Bash(git commit *)`).
  https://code.claude.com/docs/en/permissions (2026-12-18)
- `docs/board/DECISIONS.md`, riscos: o agente sem supervisão é o maior risco. Saber o que ele tentou e foi
  barrado faz parte da supervisão.

## Proposta — corte de MVP

- [ ] O runner envia ao board cada negação da sessão principal e dos subagentes: o nome da ferramenta e um trecho
      curto do comando ou caminho, mascarado.
- [ ] Na lista de execuções do card, a execução com negações mostra a contagem ("3 permissões negadas"). Ao
      abrir, cada item traz a ferramenta, o trecho e a regra de `allow` sugerida, com botão de copiar.
- [ ] O relatório do fim da etapa, gravado pelo runner, cita a contagem quando ela é maior que zero.
- [ ] As negações vindas da lista de negação do próprio runner (credenciais, `~/.ssh`) aparecem marcadas como
      "bloqueio do runner", sem sugestão de `allow`.

### Fora do corte

- Adicionar a regra ao repositório pelo board: seria o agente, ou o board, ampliando a própria permissão.
- Erros de ferramenta em geral (`is_error` sem negação): outra spec, se a falta aparecer.
- Nuvem: a sessão da tarefa agendada não passa pelo runner.
- Selo da etapa (`result`): a contagem fica na execução, e o selo continua sendo o veredito do agente.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Tipo da negação no lote do registro da sessão, com limites de tamanho |
| `packages/sdk` | Campo novo no DTO da execução |
| `apps/api` | Guarda as negações junto do registro da sessão, com a mesma retenção (`run-data-retention`) |
| `apps/app` | Contagem e lista na execução do card |
| `apps/runner` | Coleta do stream e envio no heartbeat ou no fim |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- O trecho do comando pode carregar segredo. A máscara existente roda antes do envio, e o trecho respeita o
  limite de `RUN_SESSION_TOOL_DETAIL_MAX`.
- A regra sugerida pode ser larga demais, como `Bash(pnpm *)`. A sugestão usa o comando exato, e quem copia
  decide se alarga.
- O documento da sessão no Firestore já tem teto de tamanho (`RUN_SESSION_MAX_BYTES`). As negações precisam
  caber nele ou ter limite próprio.

## Sinais de pronto

- Uma etapa que tenta um comando fora da lista `allow` mostra no card a contagem e o comando, sem abrir o
  terminal do runner.
- A regra copiada, colada no `.claude/settings.json` do repositório, faz a próxima execução passar pelo mesmo
  comando.
- Um token no comando negado aparece mascarado no card.

## Perguntas em aberto

Nenhuma. A proposta perguntava se as negações entram no selo da etapa; ficou a recomendação (não entram), em
"Fora do corte".
