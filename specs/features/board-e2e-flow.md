---
id: board-e2e-flow
title: Teste E2E do fluxo principal do board
status: approved
value: alto
effort: M
audience: dx
phase: 2
area: [apps/e2e, apps/api]
depends_on: []
contends_on: [.github/workflows/ci.yml]
feature: null
updated: 2026-12-01
---

# Teste E2E do fluxo principal do board

> **Resumo**
> - **O quê:** uma suíte Playwright que importa um board no emulador, move um card por Análise, Executando, Revisando e Testando com o executor falso, responde uma pergunta, vê uma falha virar nova tentativa e termina em Aguardando PR.
> - **Por quê:** hoje nenhum teste E2E abre um board. O fluxo que o board existe para fazer só é percorrido à mão, no `/test` de cada feature, e uma regressão em mover ou disparar etapa passa pelo CI verde.
> - **Status:** `approved` · valor alto · esforço M · dx
> - **Próximo passo:** `/analyze board-e2e-flow` (aprovada pelo usuário em 2026-12-01)

## Problema

O CI roda quatro specs Playwright: login, login pelo GitHub no emulador, conta e acessibilidade no tema
escuro. Nenhuma toca board, card, etapa, ciclo ou PR. Com quatro PRs mergeadas em dois dias (#24, #25, #27 e
#28), várias delas mexendo no orquestrador e no card, a única proteção do fluxo inteiro são os testes de rota
e a passada manual do `analista-qa`, que só percorre o que a feature tocou.

O [`CLAUDE.md`](../../CLAUDE.md) já diz que a suíte E2E é a rede de regressão dos fluxos críticos; o fluxo
mais crítico não está nela.

## O que já existe no repo

- `apps/e2e/tests/`: `signIn.spec.ts`, `githubSignIn.spec.ts`, `accountSettings.spec.ts`, `a11yDark.spec.ts`,
  mais `global.setup.ts`, que zera os emuladores com `apps/api/scripts/seed-emulator.mjs`.
- `apps/api/(shared)/lib/orchestrator/executor.ts:30-60` e `fake-executor.ts`: no emulador, um executor falso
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

- [`docs/review-checklist.md`](../../docs/review-checklist.md) §6 e a regra de ouro 11 do `CLAUDE.md`: a E2E
  confere que o fluxo funciona; tema e layout continuam com o `agent-browser` no `/test`.
- [Playwright: Best Practices](https://playwright.dev/docs/best-practices) (coletado em 2026-12-01): testar o
  comportamento visível ao usuário e isolar cada teste com o próprio estado.

## Proposta — corte de MVP

- [ ] Um teste E2E que entra como dono, importa um repositório do cliente falso do GitHub e vê as colunas do
  `board.yml`.
- [ ] Mover um card de Tarefas para Análise dispara a etapa com o executor falso; o card passa pelas etapas até
  Aguardando PR, e a timeline mostra o relatório de cada uma.
- [ ] Um roteiro com `needs_input`: o card mostra a pergunta, a resposta é enviada pela tela e a etapa segue.
- [ ] Um roteiro com falha: o card mostra a nova tentativa agendada e depois o sucesso.
- [ ] Um membro `viewer` abre o mesmo board e não vê os controles de disparo.

### Fora do corte

- Runner real com o `stub-agent` dentro do Playwright: mais lento e com git; fica para uma segunda spec.
- Ciclo, descoberta e merge de PR: entram depois que o fluxo de etapa estiver estável no CI.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum |
| `packages/sdk` | Nenhum |
| `apps/api` | Talvez um seed de board e roteiro do executor falso para o E2E; só no emulador |
| `apps/app` | Nenhum, salvo seletor acessível que falte |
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
