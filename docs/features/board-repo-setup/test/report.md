# Relatório de teste: board-repo-setup (terceira rodada)

Branch `feat/board-repo-setup` (não protegida). `develop` e `review` estão `done`. Esta rodada mediu a correção do
timer de "Seguir sem adaptar", o único defeito aberto da segunda rodada.

## Resultado

**Aprovado.** O timer foi medido no navegador e o aviso aparece sozinho, no prazo, sem F5. Não encontrei defeito novo.

- Prazo do run: `queuedAt` 16:13:31.078Z, lido no emulador do Firestore. Prazo de 2 min: 16:15:31.078Z.
- O texto "Seguir sem adaptar" entrou na página às 16:15:31.098Z, 20 ms depois do prazo, medido por um
  `MutationObserver` instalado na própria aba. A aba não recarregou: uma variável criada antes (`window.__t0`)
  continuou viva até o fim.
- Na segunda rodada o mesmo caminho ficava sem aviso por 19 s a 56 s depois do prazo.

O que continua aberto não depende do código desta feature: a adaptação com runner real, o GitHub real e o passo 3 do
admin (decisão de UX, não bloqueia).

## Testes executados

JDK: o `java` do PATH é o 17; usei `JAVA_HOME=/opt/homebrew/opt/openjdk@21` quando o comando pedia emulador.

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 227 arquivos, 2016 testes, passou (antes dos dois testes novos) |
| `pnpm --filter api test` | 198 arquivos, 2695 testes, passou. `git diff --stat 337ad0a7..HEAD` não mostra mudança em `apps/api`; rodei por ser barato |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passou (nenhum `error.code` novo) |
| `pnpm exec vitest run __tests__/repoSetupProgress.test.tsx` (em `apps/app`) | 8 testes, passou (eram 6) |
| `pnpm --filter app typecheck` | sem erro, com os testes novos |
| `pnpm check` | 1664 arquivos, sem achados |
| `pnpm test` (root) | 12 de 14 tarefas na primeira execução: `api#test:emulator` falhou por ambiente (ver abaixo) e o turbo cancelou o `app#test` junto |
| `pnpm turbo run test` | 13 de 13 tarefas, passou: `app` 227 arquivos e 2018 testes, `api` 198 e 2695, `runner` 437, `@repo/kanban-contract` 900, `@repo/sdk` 16, `design-system` 171, `auth` 211, `e2e` (unit) 40, `@repo/shared` 51, `@repo/security` 65, `@repo/next-config` 34, `@repo/internationalization` 33 |
| `pnpm stack:run pnpm --filter api test:emulator` | 22 arquivos, 215 testes, passou |

Sem `--force`. O `boardRenderCounts.test.tsx` passou dentro das execuções completas nesta rodada.

Ambiente, não é defeito do código: há um emulador do Firestore do usuário de pé em 8080 sem o de Storage, e o
`api#test:emulator` recusa essa combinação ("must be either both running or both stopped"). Por isso o `pnpm test` do
root não fecha nesta máquina enquanto esse emulador estiver de pé; a suíte passa na pilha própria do `stack:run`.

## Testes criados

Em `apps/app/__tests__/repoSetupProgress.test.tsx`, dois testes, ambos passando:

- "clears the pending timer when a runner claims the run": com `vi.getTimerCount()`, 1 antes de `claimed` virar `true`
  e 0 depois. Fecha a lacuna em que o teste anterior passaria mesmo sem o `clearTimeout`.
- "does not keep rescheduling when the queue date is invalid": `queuedAt` inválido, 1 min de relógio falso, nenhum
  timer pendente e nenhum aviso. Fecha a lacuna do reagendamento sem fim que a terceira revisão tinha corrigido.

## Decisões de custo de teste

Nenhum teste da faixa cara. `RepoSetupProgress` é componente: relógio falso e `getTimerCount()` provam limpeza e
reagendamento sem processo externo. O que só o navegador mostra (a deriva entre o timer monotônico e o relógio de
parede, no tempo real) foi medido uma vez no e2e. Rotas e módulos de `apps/api` não mudaram nesta rodada, então não
criei nada lá.

## Verificar no `/test`

Itens da terceira revisão e do handoff:

1. **Timer sem recarregar: confirmado.** Medido acima: aviso e botão 20 ms depois do prazo, sem F5. O texto da tela:
   "Nenhum runner seu pegou a adaptação. Ligue o runner nesta máquina ou siga sem adaptar: o pipeline fica como veio do
   preset." com "Ver PR no GitHub" e "Seguir sem adaptar". O clique levou a "A PR está pronta para o merge" e "Fazer
   merge" em menos de 12 s. A segunda volta do timer (o caso do disparo adiantado) não foi observada no navegador desta
   vez, porque o disparo caiu depois do prazo; o teste de deriva cobre esse ramo.
2. **Aba em segundo plano: 🔒 não verificado.** O `agent-browser` não coloca a aba em segundo plano de forma que o
   navegador atrase timers. Pelo código, qualquer atraso só empurra o disparo para depois do prazo, caso que a medição
   acima cobre.
3. **Runner pega o run antes dos 120 s: confirmado em unit.** O botão não aparece nem depois de 3 min, e o timer é
   limpo (`getTimerCount()` 0). Sem runner real, não percorri no navegador.
4. **Suíte do timer: confirmado.** `repoSetupProgress.test.tsx` tem 8 testes passando (6 do `develop` mais 2 meus),
   incluindo o de deriva que estava vermelho.

Itens que dependem de infraestrutura externa seguem 🔒: adaptação real contra o GitHub, `truncated`, cota com
polling de 3 s, árvore sem token e `get_card` recusado no run de setup (exige Claude Code no runner).

## Evidências e2e

Pilha própria (`pnpm stack:up`), fake do GitHub embutido na API, emulador do Auth e preset de fixture. A API subiu com
`BOARD_PRESET_REF=generic/v1.0.0` e `GITHUB_APP_SLUG` preenchidos no `apps/api/.env.example` só durante o teste;
`git checkout` restaurou o arquivo (conferido: `git status` não lista mais o arquivo). Conta só no emulador:
`qa-board-repo-setup@example.com`, login `qa-admin`. Sem senha.

- Sessão isolada `brs-qa3` do `agent-browser`. Entrada por "Entrar com GitHub" e pelo popup do emulador
  (`#sign-in` disparado por `eval`).
- `?repository=agent-board-demo/no-kanban`: "Preparar o repositório", adaptação ligada por padrão. "Abrir PR de
  preparo" levou a "Adaptando o pipeline ao repositório" em segundos. O cabeçalho mostrou "Nenhum runner online".
- Depois dos 2 min, o aviso e o botão apareceram na mesma aba (medição acima).
- Escuro e claro a 1280 px: aviso legível, os dois botões lado a lado, indicador no passo 2. A 390 px, claro: "Passo 2
  de 3", texto do aviso em três linhas, "Ver PR no GitHub" e "Seguir sem adaptar" lado a lado, `scrollWidth` igual à
  largura da janela. "Trocar repositório" aparece recuado abaixo do nome do repositório (já listado).
- Prints em `docs/features/board-repo-setup/test/e2e/` (21 a 23, ignorados pelo git). Os três foram enviados ao card
  com `agent-board-upload`: escuro, claro e 390 px claro. O avatar do cabeçalho mostra só "QA".

Portas: app 57902, API 57903, emulador de Auth 57904, Firestore 57905, Storage 57907 (mais 57906, 57908 e 57909 da
reserva). O `stack:down` imprimiu "pilha derrubada; portas 57902 a 57909 liberadas" e `firebase.test-stack.json`
sumiu da raiz. O `stack:run` do teste de emulador liberou as suas.

## Qualidade visual (Impeccable)

Passada rápida só na tela de andamento com o aviso, pelo `agent-browser`, com a régua do `critique` e do `audit` em
modo Operate. Não executei o `scripts/impeccable detect` nem o `sloplint`; contraste e foco não foram medidos por
ferramenta, então não dou nota de 0 a 4.

- Achado alto: nenhum.
- Médio, herdado: o título "Preparando o repositório" fica igual em `adapting` e `ready`; a frase abaixo corrige.
  `RepoSetupProgress.tsx` (~linha 140).
- Médio, herdado: na tela do admin criando o board o indicador diz "Passo 2 de 3" com "Criar board" pendente.
  `NewBoardClient.tsx:44-45` e `currentStep`.
- Baixo, herdado: o texto lateral "O repositório precisa ter o kit aplicado: .kanban/board.yml na branch base."
  aparece durante o preparo, quando o próprio preparo cria o kit (visto também nesta rodada, no print escuro).
  `newBoardWizardCopy.ts` / `WizardSteps`.
- Baixo, herdado: em 390 px "Trocar repositório" fica recuado abaixo do nome do repositório.

Os demais achados baixos da segunda rodada (link do aviso de maintain cortado em 390 px, sufixo com UUID no erro) não
fazem parte desta tela e continuam como estavam.

## Lacunas herdadas, com veredito

| Lacuna do review/handoff | Veredito |
|--------------------------|----------|
| `RepoSetupProgress` timer: relógio de parede × timer | **Fechada** (medido no navegador e teste de deriva verde) |
| `RepoSetupProgress` timer: limpo quando `claimed` vira `true` | **Fechada** (teste novo, `getTimerCount()`) |
| `RepoSetupProgress` timer: `queuedAt` inválido não reagenda sem fim | **Fechada** (teste novo) |
| Estado "Admin precisa criar" e passo 3 para maintain | **Fechada** (rodada anterior) |
| Passo 3 para quem é admin | **Continua aberta**, decisão de UX; não bloqueia |
| `setup-writer`, `setup-sources`, `RepoSetupFileList`, `recheckRepoSetup`, `tick` do runner | **Continuam abertas**, fora do delta |
| Varredura por relógio para run `setup` sem leitor | **Continua aberta**, fora de escopo |
| `truncated`, cota com polling, árvores sem token, `get_card` no run de setup | **Continuam abertas** (só GitHub real e runner real) |
| Criar o board depois do merge no fake | **Continua 🔒** (o fake não aplica o merge) |
| Aba em segundo plano | **Continua 🔒** (ver "Verificar no `/test`", item 2) |

## Estado de dev alterado

- Nada em projeto Firebase real; a conta de QA ficou no emulador e morreu no `stack:down`. Nada a acrescentar em
  `docs/PRE-PRODUCTION.md`.
- Arquivo de teste no working tree, sem commit: `apps/app/__tests__/repoSetupProgress.test.tsx` (dois testes a mais).
- `.test-stack/` (ignorado) guarda os logs da pilha.
