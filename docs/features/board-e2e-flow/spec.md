---
id: board-e2e-flow
title: Teste E2E do fluxo principal do board
status: done
value: alto
effort: M
audience: dx
phase: 2
area: [apps/e2e, apps/api, apps/app]
depends_on: []
contends_on: [.github/workflows/ci.yml]
feature: board-e2e-flow
updated: 2026-12-02
---

# Teste E2E do fluxo principal do board

> **Resumo**
> - **O quê:** uma suíte Playwright que importa um board no emulador, move um card por Análise, Executando, Revisando e Testando com o executor falso, responde uma pergunta, vê uma falha virar nova tentativa e termina em Aguardando PR.
> - **Por quê:** hoje nenhum teste E2E abre um board. O fluxo que o board existe para fazer só é percorrido à mão, no `/test` de cada feature, e uma regressão em mover ou disparar etapa passa pelo CI verde.
> - **Status:** `done` · valor alto · esforço M · dx. Entregue em 2026-12-02 na feature `board-e2e-flow`, branch proposta `test/board-e2e-flow`.
> - **Próximo passo:** commit e PR da branch. Fica de fora o runner real com o `stub-agent`, que é outra spec.

## Problema

O CI roda quatro specs Playwright: login, login pelo GitHub no emulador, conta e acessibilidade no tema
escuro. Nenhuma toca board, card, etapa, ciclo ou PR. Com quatro PRs mergeadas em dois dias (#24, #25, #27 e
#28), várias delas mexendo no orquestrador e no card, a única proteção do fluxo inteiro são os testes de rota
e a passada manual do `analista-qa`, que só percorre o que a feature tocou.

O [`CLAUDE.md`](../../../CLAUDE.md) já diz que a suíte E2E é a rede de regressão dos fluxos críticos; o fluxo
mais crítico não está nela.

## O que já existe no repo

- `apps/e2e/tests/`: `signIn.spec.ts`, `githubSignIn.spec.ts`, `accountSettings.spec.ts`, `a11yDark.spec.ts`,
  mais `global.setup.ts`, que zera os emuladores com `apps/api/scripts/seed-emulator.mjs`.
- `apps/api/(shared)/lib/orchestrator/executor.ts:65-93` e `fake-executor.ts`: no emulador, um executor falso
  segue um roteiro gravado por card (coleção `fakeExecutorScript`) e escreve na timeline.
- `apps/api/scripts/fake-executor.mjs`: grava esse roteiro.
- `apps/api/(shared)/lib/github/github-client.ts:132`: no emulador, o cliente do GitHub é o
  `github-fake-client`.
- `apps/runner/scripts/stub-agent.mjs`: agente de teste para o runner real, que faz o caminho de uma sessão
  sem chamada paga e só faz push para remoto `file://`.
- `.github/workflows/ci.yml:142-188`: job `e2e` com cache do Chromium, em toda PR que não é só documentação.
- **Lacuna:** nenhuma spec Playwright do board; o executor falso só é usado em testes de rota
  (`apps/api/__tests__/orchestratorRuns.emulator.test.ts`).

## Referências

- [`docs/review-checklist.md`](../../review-checklist.md) §6 e a regra de ouro 11 do `CLAUDE.md`: a E2E
  confere que o fluxo funciona; tema e layout continuam com o `agent-browser` no `/test`.
- [Playwright: Best Practices](https://playwright.dev/docs/best-practices) (coletado em 2026-12-01): testar o
  comportamento visível ao usuário e isolar cada teste com o próprio estado.

## Proposta — corte de MVP

- [x] Um teste E2E que entra como dono, importa um repositório do cliente falso do GitHub e vê as colunas do
  `board.yml`.
- [x] Mover um card de Tarefas para Análise dispara a etapa com o executor falso; o card passa pelas etapas até
  Aguardando PR, e a timeline mostra o relatório de cada uma.
- [x] Um roteiro com `needs_input`: o card mostra a pergunta, a resposta é enviada pela tela e a etapa segue.
- [x] Um roteiro com falha: o card mostra a nova tentativa agendada e depois o sucesso.
- [x] Um membro `viewer` abre o mesmo board e não vê os controles de disparo.

### Fora do corte

- Runner real com o `stub-agent` dentro do Playwright: mais lento e com git; fica para uma segunda spec.
- Ciclo, descoberta e merge de PR: entram depois que o fluxo de etapa estiver estável no CI.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum |
| `packages/sdk` | Nenhum |
| `apps/api` | Comando `due` no script do executor falso, que antecipa a nova tentativa; só no emulador |
| `apps/app` | Intervalo de polling da tela lido de `NEXT_PUBLIC_BOARD_REFETCH_MS`, só no emulador (ver a nota de entrega) |
| `apps/e2e` | Specs novas e o setup do board |
| Infra/env | Tempo do job `e2e` no CI |

## Riscos e trade-offs

- Tempo do CI: o tick do orquestrador só roda em leitura e o polling da tela é de 15 s; sem um jeito de
  acelerar no emulador, cada etapa custa segundos de espera.
- Teste instável vira ruído e é desligado. O roteiro do executor falso precisa ser determinístico.

## Sinais de pronto

- Quebrar de propósito a transição de Revisando para Testando faz o job `e2e` falhar.
- O job continua abaixo de um teto de tempo que o `/analyze` define.

## Perguntas em aberto

- Acelerar o tick e o polling no emulador por variável de ambiente? — **recomendação:** sim, só com
  `isEmulated()`, como o executor falso já faz.

## Nota de entrega (2026-12-02)

Conferido no código do working tree pelo `/spec --sync board-e2e-flow`, depois do `/test`.

- Os cinco itens do corte estão em `apps/e2e/tests/boardFlow.spec.ts`: import do `sample-app` com as colunas do
  `board.yml` (`:113-141`), caminho feliz até Aguardando PR com o relatório de cada etapa (`:143-158`), pergunta
  respondida pela tela com a resposta na timeline (`:160-198`), `viewer` sem o menu de mover (`:200-227`) e falha
  com nova tentativa, sem os controles de execução para o `viewer`, até o sucesso (`:229-267`).
- Apoio: `apps/e2e/support/board.ts`, `fakeExecutor.ts` e `githubSignIn.ts`; comando `due` em
  `apps/api/scripts/fake-executor.mjs:7-25`; polling da tela em
  `apps/app/.../boards/(components)/hasActiveRun.ts:5-26`, com 15 s fora do emulador ou sem a variável e mínimo de
  500 ms; a suíte E2E põe 1000 ms (`apps/e2e/support/stackEnv.ts:54`).
- `/test`: cinco rodadas verdes seguidas da `boardFlow` (pior caso 143 s, teto de 240 s), suíte E2E 25 de 25, e a
  quebra proposital de Revisando para Testando derrubou o caminho feliz, como o sinal de pronto pede. Fica sem
  medir o tempo do job `e2e` no GitHub Actions (teto de 8 min), que só uma run no CI mostra.
- Deriva, a spec estava errada: a tabela de impacto dizia "Nenhum" para `apps/app`, mas a recomendação da própria
  spec (acelerar o polling no emulador por variável) mora no app, porque o tick do orquestrador só roda quando a
  tela lê o board. No `apps/api`, o "seed de board" virou o comando `due`. A tabela acima já mostra o que foi feito.
