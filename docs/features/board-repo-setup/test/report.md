# Relatório de teste: board-repo-setup (segunda rodada)

Branch `feat/board-repo-setup` (não protegida). `develop` e `review` estão `done`. Esta rodada mediu o retrabalho do
timer e do aviso de maintain.

## Resultado

**Bloqueado (`needs_rework`)**: um defeito do retrabalho continua de pé; o outro foi resolvido.

1. **"Seguir sem adaptar" ainda não aparece sozinho. Defeito 1 da rodada anterior continua, com outra causa.**
   `RepoSetupProgress.tsx:44-50` agenda `setTimeout(() => setNow(Date.now()), remaining)` e devolve
   `now >= deadline`. O timer dispara pelo relógio monotônico do navegador, e a comparação usa o relógio de parede.
   Medido na pilha: o timer de 115296 ms foi criado em 1797608125125 e disparou em 1797608240419, 2 ms antes do
   prazo (`queuedAt + 120 s` = 1797608240421). `now >= deadline` deu falso, `setNow` gravou um valor menor que o prazo
   e o componente renderizou de novo sem mudar nada. Nada mais agenda outro render. A tela ficou sem aviso por 19 s
   depois do disparo na segunda pilha (e por 56 s depois do prazo na primeira); depois de F5 o aviso e o botão
   apareceram na hora. O teste do `develop` passa porque o relógio falso avança timer e `Date.now()` juntos.
   Correção sugerida: reagendar enquanto `Date.now() < deadline` (laço no efeito) ou somar uma margem de 50 a 100 ms
   ao `remaining`. Teste que reproduz, hoje vermelho: `apps/app/__tests__/repoSetupProgress.test.tsx`, "still shows
   the notice when the timer fires a couple of milliseconds before the deadline by the wall clock".
2. **Aviso de admin para maintain: resolvido.** Medido em `sample-app` com `qa-maintainer` (ver "Verificar no `/test`").

Ambiente, não é defeito do código: o `pnpm test` do root falha em `api#test:emulator` porque há um emulador do
Firestore do usuário de pé sem o de Storage. `pnpm stack:run pnpm --filter api test:emulator` passou.

## Testes executados

JDK: o `java` do PATH é o 17; usei `JAVA_HOME=/opt/homebrew/opt/openjdk@21`.

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 226 arquivos, 2010 testes, passou (rodou antes do teste de drift e de `newBoardClientAdminRequired`) |
| `pnpm --filter api test` | 198 arquivos, 2695 testes, passou |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passou (nenhum `error.code` novo no retrabalho) |
| `pnpm --filter app typecheck` | sem erro (com os testes novos) |
| `pnpm check` | 1664 arquivos, sem achados |
| `pnpm test` (root, 1 execução) | 12 de 14 tarefas. `api#test:emulator` falhou por ambiente (emulador do usuário). `app#test` falhou em 2: o teste de drift (defeito 1) e `boardRenderCounts.test.tsx` (levou 72 s com a máquina carregada; sozinho passa, 8 testes, 4 s) |
| `pnpm stack:run pnpm --filter api test:emulator` | 22 arquivos, 215 testes, passou |
| `runner` 437, `@repo/kanban-contract` 900, `@repo/sdk` 16, `design-system` 171, `auth` 211, `e2e` (unit) 40 | passaram dentro do `pnpm test` do root |

Sem `--force`. O retrabalho não tocou `apps/api`, SDK, contrato nem runner, então não rodei `typecheck` desses.

## Testes criados

- `apps/app/__tests__/newBoardClientAdminRequired.test.tsx`: 5 testes, todos passando. Maintain + `ready` mostra o
  aviso e não chama a prévia; detecção em erro chama a prévia; board existente mostra `alreadyHasBoard`; admin segue na
  prévia; `needs_setup` mostra o passo de preparo.
- `apps/app/__tests__/repoSetupProgress.test.tsx`: dois testes novos. "does not offer to skip when a runner claims
  the run before the deadline" passa. "still shows the notice when the timer fires a couple of milliseconds before
  the deadline by the wall clock" **falha** de propósito: é o teste de regressão do defeito 1. Quem corrigir roda
  este arquivo.

## Decisões de custo de teste

Nenhum teste da faixa cara. `NewBoardClient` e o timer são componentes: teste com hooks mockados e relógio falso
prova o comportamento sem processo externo. O que só o browser mostrou (o timer 2 ms adiantado) virou um teste barato
que o reproduz. Módulos tocados no retrabalho sem teste novo: `AdminRequiredNotice` (renderizado dentro do teste do
`NewBoardClient`), `boards.ts` (texto; coberto por `@repo/internationalization`).

## Verificar no `/test`

Lista da segunda revisão (`review.md`), item a item:

1. **Timer sem recarregar: derrubado.** Duas execuções, ambas sem o aviso (detalhe acima). A repetição "trocando de
   aba" não rendeu informação: o defeito não depende de aba.
2. **Maintain com `board.yml`: confirmado.** Título "Criar o board", subtítulo "O repositório está pronto. Quem cria o
   board precisa ser admin no GitHub.", passo 3 ativo com 1 e 2 marcados, "Passo 3 de 3" em 390 px, alerta com o texto
   novo, link `<origem>/pt-br/boards/new?repository=agent-board-demo%2Fsample-app`, "Copiar link" que vira "Link
   copiado". Rede: `detection` e `verify`, nenhum `preview`. Claro, escuro, 390 px, sem rolagem horizontal.
3. **Maintain sem `board.yml` até o aviso: 🔒 não verificável.** O fake não copia a árvore no merge, então a detecção
   nunca volta `ready`. O mesmo ramo foi visto em `sample-app`.
4. **Maintain com a detecção em erro: confirmado.** Com `**/boards/setup/detection*` abortado na rede: "Ler o
   board.yml", chamada a `GET /boards/preview` e "Só quem é admin no repositório do GitHub pode criar ou recarregar o
   board. (Código do erro: <uuid>)", sem o aviso de admin.
5. **Admin colando o link: confirmado.** Prévia, regras e "Criar board"; o clique levou ao board
   `agent-board-demo--sample-app`.
6. **Admin, "Passo 2 de 3" na tela de criar: confirmado, é confuso.** O indicador marca "Ler o board.yml" como ativo e
   "Criar board" como pendente na tela que tem o botão "Criar board". Em 390 px: "Passo 2 de 3". Não bloqueia.

Itens do `review.md` da primeira revisão que dependem de infra externa seguem 🔒: adaptação real contra o GitHub,
`truncated`, cota com polling de 3 s, árvore sem token (só GitHub real) e `get_card` recusado no run de setup (exige
Claude Code no runner).

## Evidências e2e

Pilha própria (`pnpm stack:up`), fake do GitHub, emulador do Auth, preset de fixture. A API subiu com
`BOARD_PRESET_REF=generic/v1.0.0` e `GITHUB_APP_SLUG` preenchidos no `apps/api/.env.example` só durante o teste, e
`git checkout` restaurou o arquivo (conferido: working tree sem alteração nele). Contas só no emulador:
`qa-board-repo-setup@example.com` (admin) e `qa-board-repo-setup-maint@example.com` (maintain). Sem senha.

- `agent-browser` na sessão isolada `brs-qa`: a sessão padrão do daemon estava com outro stack de outro worktree
  (porta 51134) e eu a deixei em paz. O clique de "Sign in with Github.com" no popup do emulador não fecha o popup
  pelo `agent-browser`; `document.querySelector('#sign-in').click()` funciona.
- Passo 1: `agent-board-demo/inexistente` mostra "O GitHub App ainda não está neste repositório" e "Instalar o App"
  (destino `github.com/apps/<slug>/installations/new?state=agent-board-demo%2Finexistente`).
- Passo 2 em `no-kanban`: igual à rodada anterior, em claro e escuro.
- Andamento: "Preparando o repositório" a "Adaptando o pipeline ao repositório" em cerca de 7 s; o título da seção
  continua "Preparando o repositório" também em `adapting` e `ready`.
- Link da PR: `<a target="_blank" rel="noopener noreferrer">`.
- Prints em `docs/features/board-repo-setup/test/e2e/` (01 a 20, ignorados pelo git); 11 deles foram enviados ao card
  com `agent-board-upload`, em claro e escuro. Os arquivos escuros e claros estão no nome (o `agent-browser`
  herdou o tema da primeira sessão; renomeei os que saíram trocados).

Portas: primeira pilha 51924 (app) a 51931, segunda pilha 53412 (app), 53413 (API) a 53419. O `stack:down` imprimiu
"pilha derrubada; portas … liberadas" nas duas e `firebase.test-stack.json` sumiu da raiz. O `stack:run` liberou as
suas.

## Qualidade visual (Impeccable)

Percorri as telas pelo `agent-browser` com a régua do `critique` e do `audit` em modo Operate. Não executei o
`scripts/impeccable detect` nem o `sloplint`; contraste e foco não foram medidos por ferramenta, então não dou nota
de 0 a 4.

- Achado alto: nenhum visto.
- Médio: no andamento o título "Preparando o repositório" fica igual em `adapting` e `ready`; a frase abaixo corrige.
  `RepoSetupProgress.tsx` (~linha 140). Já listado antes, continua.
- Médio: na tela de admin criando o board o indicador diz "Passo 2 de 3" com "Criar board" ainda pendente.
  `NewBoardClient.tsx:44-45` e `currentStep`.
- Baixo: o texto lateral "O repositório precisa ter o kit aplicado: .kanban/board.yml na branch base." aparece
  também na tela do maintain, onde o kit já está aplicado. `newBoardWizardCopy.ts` / `WizardSteps`.
- Baixo: em 390 px o link do aviso de maintain aparece cortado na linha rolável. Funciona (botão de copiar), mas
  quem não copia não lê o link. `RunnerCommandLine.tsx`.
- Baixo: "(Código do erro: <uuid>)" na mensagem de `BOARD_IMPORT_FORBIDDEN` quando a detecção falha.
- Baixo: em 390 px "Trocar repositório" fica recuado abaixo do nome do repositório (já listado antes).

## Lacunas herdadas, com veredito

| Lacuna do review/handoff | Veredito |
|--------------------------|----------|
| `RepoSetupProgress` timer: caso inverso (`claimed` antes do prazo) | **Fechada** (teste novo passando) |
| `RepoSetupProgress` timer: relógio de parede × timer | **Aberta, defeito** (teste vermelho) |
| Estado "Admin precisa criar" e passo 3 para maintain | **Fechada** (`newBoardClientAdminRequired.test.tsx` e e2e) |
| `NewBoardClient` (detecção × prévia, `alreadyHasBoard`) | **Fechada**; o aviso `unavailable` (detecção em erro + `missing`) **continua aberto** |
| Passo 3 para quem é admin | **Continua aberta**, registrada como UX (item 6) |
| `setup-writer`, `setup-sources`, `RepoSetupFileList`, `recheckRepoSetup`, `tick` do runner | **Continuam abertas**, fora do delta |
| Varredura por relógio para run `setup` sem leitor | **Continua aberta**, fora de escopo |
| `truncated`, cota com polling, árvores sem token, `get_card` no run de setup | **Continuam abertas** (só GitHub real/runner real) |
| Criar o board depois do merge no fake | **Continua 🔒** (fake não aplica o merge) |

## Estado de dev alterado

- Nada em projeto Firebase real; as contas de QA ficaram no emulador e morreram no `stack:down`. Nada a acrescentar em
  `docs/PRE-PRODUCTION.md`.
- Arquivos de teste no working tree, sem commit: `newBoardClientAdminRequired.test.tsx` (novo) e
  `repoSetupProgress.test.tsx` (dois testes a mais, um deles vermelho de propósito).
- `.test-stack/` (ignorado) guarda os logs das pilhas.
