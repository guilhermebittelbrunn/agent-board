---
id: melhora-na-etapa-de-testes
title: Etapa de testes com portas próprias e nova tentativa automática
status: proposed
value: alto
effort: M
audience: time
phase: 2
area: [.claude, apps/e2e, apps/api, apps/runner, packages/kanban-contract, kit]
depends_on: []
contends_on: [.claude/agents/analista-qa.md, .claude/commands/test.md, packages/kanban-contract/src/cardState.ts]
feature: null
updated: 2026-11-29
---

# Etapa de testes com portas próprias e nova tentativa automática

> **Resumo**
> - **O quê:** cada execução do `/test` sobe app, API e emuladores em portas livres escolhidas na hora, só fala com o que ela mesma subiu, e uma falha de ambiente ganha nova tentativa antes de o card parar.
> - **Por quê:** com duas tarefas ao mesmo tempo na mesma máquina, o segundo `analista-qa` encontra as portas 3000/3002/8080 ocupadas pelo primeiro, falha ou testa o código da outra branch, e o card fica em `failed` até alguém clicar em "Rodar de novo".
> - **Status:** `proposed` · valor alto · esforço M · time
> - **Próximo passo:** aguardando as respostas das perguntas em aberto

## Problema

O `analista-qa` sobe o ambiente sempre nas mesmas portas: 3000 (`app`), 3002 (`api`), 9099, 8080, 9199 e
4001 (emuladores). Quando dois cards estão em Testando ao mesmo tempo, coisa que o ciclo com
`concurrency: 2` e dois runners na mesma máquina tornam rotina, os dois disputam essas portas.

A regra atual piora o caso. "Porta ocupada = ambiente do usuário, reutilize": o segundo agente encontra o
app do primeiro na 3000 e passa a testar o código de outro worktree, de outra branch, sem perceber. O
relatório sai com PASS para uma mudança que ninguém executou. Quando o primeiro termina, derruba o que
subiu e o segundo perde o ambiente no meio do teste. A suíte de emuladores do `pnpm test` tem a mesma
corrida.

Quando a etapa falha por isso, o card vai para `failed` e fica parado. Num ciclo noturno, ninguém clica em
"Rodar de novo" até de manhã.

## O que já existe no repo

- `.claude/agents/analista-qa.md:272` e `:284` — portas fixas e a regra "porta ocupada = ambiente do
  usuário, reutilize e não derrube". Não distingue o `pnpm dev` da pessoa de outro agente em outro worktree.
- `.claude/commands/test.md:134` — o comando repete a mesma instrução (`lsof -ti tcp:3000`) ao acionar o
  agente.
- `apps/app/package.json:5` e `apps/api/package.json:5` — `next dev -p 3000` e `-p 3002` fixos nos scripts.
- `firebase.json` — portas dos emuladores fixas (9099, 8080, 9199, UI 4001). Não há como passar outra porta
  pela linha de comando; só por outro arquivo de configuração.
- `apps/e2e/support/urls.ts` — a suíte Playwright já aceita `E2E_APP_PORT`/`E2E_API_PORT` para sair das
  portas padrão. Os emuladores continuam fixos (`127.0.0.1:8080`, `127.0.0.1:9099`).
- `apps/e2e/support/stackEnv.ts:62` e `:67` (`buildStackEnv`) — já monta o ambiente cruzado de uma pilha
  em portas arbitrárias: `CORS_ORIGIN` da API aponta para a URL do app e `NEXT_PUBLIC_API_URL` do app aponta
  para a API, com o bloco de emulador e o projeto `demo-`. É a peça a reaproveitar.
- `apps/e2e/playwright.config.ts:71` — o emulador é reaproveitado se já estiver de pé
  (`reuseExistingServer: true`); app e API nunca são (`:87`, `:97`).
- `apps/api/scripts/emulator-tests.mjs:4` — o `test:emulator` reaproveita emulador já de pé e, sem nenhum,
  sobe e derruba o seu com `emulators:exec`. Duas execuções simultâneas: a segunda reaproveita o da
  primeira e perde o emulador quando a primeira termina.
- `apps/api/(shared)/lib/cors.ts:8` — sem `CORS_ORIGIN`, a API só aceita `http://localhost:3000`. App em
  outra porta precisa da variável.
- `apps/runner/src/poll.ts:22` — cada runner roda uma execução por vez. A concorrência vem de vários runners
  na mesma máquina, que já compartilham o clone com uma trava (`apps/runner/src/repo-lock.ts`).
- `packages/kanban-contract/src/cardState.ts:66` — `failed` deixa o card em `failed` na mesma etapa. Não
  existe nova tentativa automática.
- `packages/kanban-contract/src/run.ts:141` (`canRunAgain`) — a única saída de `failed` é o botão "Rodar de
  novo", que exige uma pessoa.
- `apps/runner/src/git.ts:6` — o runner já repete o `git fetch` até 3 vezes. É o único retry existente, e
  só cobre o git.
- **Lacuna:** não há escolha de porta livre, nem isolamento entre pilhas de execuções diferentes, nem nova
  tentativa quando a etapa falha por ambiente.

## Referências

- Playwright `webServer` e `reuseExistingServer`: https://playwright.dev/docs/test-webserver (consultado em
  2026-11-29).
- Firebase Local Emulator Suite, portas configuradas no `firebase.json`:
  https://firebase.google.com/docs/emulator-suite/install_and_configure (consultado em 2026-11-29).
- Decisões do runner e do ciclo em [`docs/board/DECISIONS.md`](../../docs/board/DECISIONS.md) e a
  concorrência do ciclo em [`cycle-runs`](cycle-runs.md).

## Proposta — corte de MVP

Parte 1, portas (sem decisão pendente):

- [ ] Um comando do repositório sobe a pilha de teste inteira (emuladores, API e app) em portas livres
      escolhidas na hora, com o ambiente cruzado já ligado (CORS, URL da API, hosts dos emuladores) e o
      projeto `demo-` do emulador. Ele devolve as URLs e grava num arquivo do próprio worktree as portas e
      os PIDs que abriu.
- [ ] A escolha de porta reserva o número para a execução, de modo que duas execuções que começam no
      mesmo segundo não peguem a mesma porta.
- [ ] O comando par derruba exatamente o que aquele worktree subiu e libera a reserva. Roda também quando
      o teste falha ou é abortado.
- [ ] Se uma porta for tomada entre a escolha e o boot, ou um serviço não responder no prazo, o comando
      escolhe outra porta e tenta de novo, até 3 vezes, antes de desistir com uma mensagem que diz qual
      serviço falhou.
- [ ] O `analista-qa` e o `/test` passam a usar esse comando. Deixa de existir "porta ocupada = reutilize":
      a execução só fala com a pilha que ela subiu, e o `report.md` registra as portas usadas.
- [ ] A suíte de emuladores do `pnpm test` (`test:emulator`) e o `pnpm e2e` deixam de depender das portas
      fixas quando rodam numa execução do board, para que duas etapas de teste simultâneas não dividam
      emulador.
- [ ] Sem a variável de ambiente nem o comando novo, `pnpm dev`, `pnpm emulators` e `pnpm e2e` continuam
      nas portas de hoje para quem trabalha à mão.

Parte 2, nova tentativa (depende da pergunta 1):

- [ ] Quando a etapa termina em falha de ambiente, o board a dispara de novo sozinho, até um limite
      configurável no `.kanban/board.yml`, antes de deixar o card em `failed`. A linha do tempo mostra
      "tentativa N de M" e o motivo da anterior.
- [ ] Parada pelo board (`stopped`), `needs_input` e `needs_rework` nunca contam como falha para nova
      tentativa.

### Fora do corte

- Escolher porta livre para o `pnpm dev` de quem trabalha à mão. A pessoa vê o erro de porta e decide.
- Compartilhar um emulador único entre execuções com contagem de referência. Isolar é mais simples e o
  ciclo roda no máximo 2 specs juntas.
- Repetir etapas que falham por limite de turnos ou prazo (`turn_limit`, `deadline`): repetir gasta o
  mesmo orçamento e tende a parar no mesmo lugar.
- Fila de prioridade ou limite de execuções de teste por máquina.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Parte 2: limite de novas tentativas no bloco `limits` do `board.yml`, quais saídas contam como falha de ambiente e a transição que redispara em vez de parar em `failed`. Contador de tentativas na posição do card. |
| `packages/sdk` | Nenhum, salvo se o contador de tentativas aparecer no DTO do card. |
| `apps/api` | Parte 1: o script do `test:emulator` aceita portas de emulador vindas do ambiente. Parte 2: o fechamento da execução aplica a transição nova e escreve a tentativa na linha do tempo. |
| `apps/app` | Parte 2: o card e a linha do tempo mostram a tentativa em curso. Textos novos passam pelo dicionário. |
| `apps/e2e` | Portas dos emuladores passam a vir do ambiente, como já vêm as do app e da API. |
| `apps/runner` | Depende da pergunta 2: pode passar uma faixa de portas por execução no ambiente da sessão. |
| `.claude` / `kit` | `analista-qa.md`, `test.md` e a seção de portas trocam a regra de reutilizar pela pilha própria. O `kit` depende da pergunta 3. |
| Infra/env | Variáveis de porta para app, API e emuladores. Nada em produção. |

## Riscos e trade-offs

- Duas pilhas completas com emuladores ao mesmo tempo custam memória (dois Next em dev e dois JVM do
  emulador). Com o ciclo limitado a 2 specs, deve caber num notebook de dev; vale medir no `/test`.
- O emulador só aceita porta pelo `firebase.json`. Gerar uma cópia temporária por execução é o caminho
  provável, e ela não pode ir para o git.
- Porta reservada por processo que morreu sem limpar fica presa. A reserva precisa reconhecer dono morto,
  como a trava do clone já faz.
- Nova tentativa automática esconde falha intermitente. A linha do tempo precisa mostrar cada tentativa,
  para o problema não sumir.
- Repetir uma etapa que já commitou e pushou parte do trabalho começa de um estado diferente do da
  primeira tentativa. O comando da etapa já parte da branch do card, então isso é o comportamento de
  "Rodar de novo" de hoje.

## Sinais de pronto

- Dois cards disparados em Testando ao mesmo tempo, na mesma máquina, terminam os dois com o fluxo e2e
  percorrido, cada `report.md` com portas diferentes, e nenhum processo sobra escutando quando acabam.
- Com o `pnpm dev` da pessoa de pé na 3000/3002, o `/test` sobe a própria pilha em outras portas e não
  derruba a da pessoa.
- Com uma porta tomada à força entre a escolha e o boot, o comando troca de porta e segue.
- Parte 2: uma etapa que falha por erro do runner volta para a fila sozinha, a linha do tempo mostra
  "tentativa 2 de N", e depois do limite o card fica em `failed` como hoje.

## Perguntas em aberto

1. **Até onde vai a nova tentativa?** Só dentro do `/test` (subir de novo em outra porta), ou o board
   também redispara a etapa que terminou em falha? E, se redisparar, vale para toda etapa ou só para a de
   teste? **Recomendação:** as duas coisas, e o redisparo vale para qualquer etapa, com 1 tentativa extra
   por padrão. Depende: Parte 2 da proposta, linhas `kanban-contract`, `apps/api` e `apps/app` do impacto.
2. **Quem escolhe as portas?** O próprio comando de subir, procurando porta livre e reservando, ou o
   runner, entregando uma faixa de portas por execução no ambiente da sessão? **Recomendação:** o comando
   procura e reserva, e aceita uma faixa vinda do runner quando houver. Funciona no `/test` à mão e no
   board. Depende: linha `apps/runner` do impacto.
3. **Vale para os repositórios importados?** Só para o pipeline deste repositório, ou o `kit` também
   documenta a convenção para outros repos adotarem? **Recomendação:** este repositório no corte; o `kit`
   ganha só a regra do agente ("nunca reutilize porta ocupada; suba a sua pilha"), já que o comando de
   subir é específico de cada stack. Depende: linha `.claude` / `kit` do impacto.
