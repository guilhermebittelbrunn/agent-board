# Relatório de QA: firestore-read-budget

`/test` dentro de um `/cycle`, sem perguntas, na branch `feat/firestore-read-budget`. Rodei a suíte inteira, a
suíte de emulador num emulador próprio, criei cinco testes e percorri o produto uma vez com `agent-browser`. Não
achei defeito de produção. Nada foi commitado e o índice do git ficou como estava (só o rename de
`backlog-approval`, preparado antes).

Gate anterior: o `STATE.md` marca `review` como `in-progress`. Não há commit da feature
(o HEAD é `1044ed8`, o merge da PR #18; `git log origin/main..HEAD` vazio); o `/cycle` não commita, então o plano de 19 commits do `review.md` está pendente e o
gate do `/review` segue aberto até alguém executá-lo.

## Cobertura

| Comando | Resultado |
|---|---|
| `pnpm turbo run test typecheck --filter=@repo/kanban-contract --filter=@repo/sdk --filter=api --filter=runner --filter=app --filter=@repo/internationalization` (antes dos testes novos) | 18/18 tarefas ok. kanban-contract 279, sdk 12, api 1308 (106 arquivos), runner 94, app 822 (104 arquivos), internationalization 33 |
| `pnpm turbo run lint typecheck test` (raiz, depois dos testes novos) | 27/27 tarefas ok. api 1312 (107 arquivos), app 824 (105 arquivos), demais iguais; e2e 16, auth 211, design-system 150, security 65, analytics 41, shared 51, next-config 34. Biome: "Checked 988 files ... No fixes applied" |
| `vitest run --config <cópia do vitest.emulator.config.mts com as portas 8085/9198>` contra emulador próprio (JDK 21) | 10 arquivos, 150 testes ok, depois de corrigir um teste desatualizado (abaixo). Primeira rodada: 148 ok, 1 falha |
| Cobertura do `apiErrors` (`apiErrorCodes`, `firestoreErrors`, dentro da suíte da api) | ok; `FIRESTORE_QUOTA_EXCEEDED` tem cópia em `apiErrors` |
| `pnpm check` | "Checked 988 files ... No fixes applied" |

Não rodei `pnpm test` da raiz porque ele inclui `test:emulator`, que sobe o emulador nas portas fixas do
`firebase.json` (8080/9199), reservadas a outro checkout nesta máquina. Rodei os dois lados separados: a linha
`pnpm turbo run lint typecheck test` e a suíte de emulador em portas alternativas, com um config temporário fora do
repositório. O job `verify` do CI roda `test:emulator` nas portas padrão.

### Teste de emulador desatualizado (corrigido)

`runnerClaim.emulator.test.ts`, caso "ends an unclaimed local run with no_runner after the grace period", falhou com
`expected true to be false`: avançava 180 s, valor pensado para a janela antiga de 2 min, e a janela agora é de 4
min (`RUNNER_CLAIM_GRACE_MS`). A run seguir viva aos 3 min é o comportamento novo e correto. Troquei o literal por
`RUNNER_CLAIM_GRACE_MS` mais 1 min, importado do contrato. Não é defeito de produção.

### Testes criados ou estendidos

| Arquivo | O que prova |
|---|---|
| `apps/app/__tests__/cardsCursorRetention.test.tsx` (novo) | Com o `QueryClient` do `QueryProvider`, os dois cursores sobrevivem a 6 min sem observador enquanto uma query comum some no gc. Com o hook montado no provider real, 5 min sem interação param o polling e um `pointerdown` faz uma leitura na hora, ainda com o cursor |
| `apps/api/__tests__/cardReadBudget.test.ts` (caso novo) | `meta.at` é o instante de antes do `tick`, mesmo quando o `tick` adianta o relógio 45 s |
| `apps/api/__tests__/userRepositoryGuardCache.test.ts` (novo) | `userRepository.update` e `create` tiram do cache do guard o perfil com aquele id e mantêm os outros |
| `apps/api/__tests__/mcpRoute.test.ts` (caso novo) | Uma gravação que falha com `RESOURCE_EXHAUSTED` dentro do `post_update` chamado pelo MCP sai como 503 HTTP com o código, e não como resultado de ferramenta com `isError` |
| `apps/api/__tests__/runnerClaim.emulator.test.ts` (caso novo) | Contra o emulador, com o `tick` recebendo o estado real do board: contador em 1 depois do disparo, run viva 3 min depois, `no_runner` passados 4 min e contador de volta a 0 |

Conferi que os três primeiros pegam regressão: com o `gcTime` do cursor de volta a 5 min, com `at` tirado depois do
`tick` e com a invalidação removida do repositório de usuário, os testes falharam (2, 1 e 2 falhas). Restaurei o
código de produção dos backups logo em seguida; o diff de produção ficou idêntico ao recebido.

## Decisões de custo de teste

- Cursor no gc, `at` antes do `tick`, invalidação do perfil e cota dentro do MCP: faixa barata (hook com
  `QueryClient`, rota com repositórios mockados, `db` falso). Nenhum precisava de emulador.
- `runnerClaim.emulator.test.ts`, caso novo: faixa cara de propósito. Prova o `FieldValue.increment` e o decremento
  do contador dentro da transação real do `no_runner`, que o Firestore falso só simula. Reaproveitei o arquivo
  existente, sem arquivo novo.
- Rotas de card, guards, claim, runner e i18n: a cobertura do develop já provava o contrato; só rodei.

## Verificar no `/test` (lista do `review.md`)

| Item | Veredito |
|---|---|
| Os três testes de emulador que não rodaram | **Confirmado.** `cardSyncRelocate` (8), `orchestratorRuns` (11) e `runnerClaim` passaram contra emulador próprio; `runnerClaim` depois de atualizar o literal da janela de 2 para 4 min |
| Cursor depois de 5 min | **Confirmado.** No navegador, o cursor nasceu às 00:29:07 (UTC) e as leituras de 00:34:21 até 00:37:40 levaram `revision` e `since`, com `mode` `unchanged` ou `changes`. Nenhuma `full` depois da primeira |
| `activeRunCount` volta a 0 depois de parar e depois de `no_runner` | **Confirmado.** Parada pela tela: documento do board foi de 1 para 0 (revisão 17 para 18). `no_runner`: teste de emulador novo |
| Timeout continua sendo detectado | **Confirmado.** `fake-executor expire` na run viva; a primeira leitura da lista mostrou "Falhou", o contador foi a 0 e a revisão a 15 |
| F1 polling de 15 s com `unchanged` | **Confirmado.** Leituras às 00:26:03, 00:26:19, 00:26:34, 00:26:49 e 00:27:04, `meta.mode: "unchanged"`, `data` vazio, revisão 4 |
| F2 `post_update` atualiza card e linha do tempo | **Confirmado.** No board, a leitura seguinte trouxe `mode: "changes"` só com `search-cards` (revisão 4 para 5). Com o card aberto, o texto do segundo `post_update` apareceu no topo da linha do tempo 8 s depois |
| F3 pausa sem foco, com aba oculta e após 5 min | **Confirmado**, com uma ressalva de método. Aba trocada por 50 s: zero leituras, uma na volta. Janela sem foco simulada (`document.hasFocus` falso mais evento `blur`, porque o Chrome headless não perde o foco da janela): zero leituras em 47 s, uma no `focus`. Ociosidade com espera real: última leitura 4 min 47 s depois do último evento, nada nos 78 s seguintes, leitura imediata no movimento do mouse |
| F4 `changes` ao mover | **Confirmado.** "Subir" um card trouxe `mode: "changes"` com os dois cards que trocaram de posição (ordens 0 e 1), o esperado para uma troca |
| F5 `removedSlugs` ao descartar rascunho | **Confirmado.** `removedSlugs: ["qa-rascunho-para-descartar"]`, coluna Rascunhos vazia em seguida |
| F6 `/pt-br/unavailable` em light, dark e 375 px | **Confirmado.** Título da aba "Serviço indisponível", quatro blocos, botão "Tentar de novo"; sem rolagem horizontal em 375 px |
| F7 503 interceptado leva à página e "Tentar de novo" volta | **Confirmado.** URL final `/pt-br/unavailable?from=%2Fpt-br%2Fboards%2Fagent-board-demo--sample-app`; "Tentar de novo" voltou ao board |
| F8 500 sem corpo não redireciona | **Confirmado.** Ficou no board. Também conferi 503 `GITHUB_UNAVAILABLE`: ficou no board com a cópia traduzida do GitHub |
| F9 runner ocioso online depois de 5 min | **Confirmado.** Polls a 30 s até 00:52:52, depois a 120 s (00:54:52, 00:56:52, 00:58:52); "Online" às 00:57:03 e às 00:58:52 |
| Cota esgotada no meio de uma ferramenta do MCP | **Confirmado** por teste novo de rota. Com o Firestore real, 🔒 (o emulador não produz o erro) |
| Redirect real do layout com `/auth/me` em 503 | **Confirmado.** `/pt-br/boards` foi para `/pt-br/unavailable` com sessão válida, e não para o login |
| Horário de retorno em outro fuso e em tela pequena | **Confirmado.** `Asia/Tokyo`: "30 de nov. de 2026, 17:00 (30 de nov. de 2026, 08:00 UTC)"; São Paulo: "05:00 (08:00 UTC)". Legível em 375 px |
| Parar de consultar quando a janela perde o foco | **Registrado.** Com a janela sem foco nenhuma leitura sai, então quem deixa o board num segundo monitor não vê atualização até clicar ou focar a janela, quando sai uma leitura na hora. É a decisão da spec; fica para o PO avaliar no uso |

## Evidências e2e (o texto é a prova; os prints são descartados pelo `.gitignore`)

- Página de indisponibilidade, dark e desktop: fundo quase preto, cartão centralizado, título "O board está fora do
  ar", bloco "Quando volta sozinho" com "A cota zera em 30 de nov. de 2026, 05:00 (30 de nov. de 2026, 08:00 UTC),
  meia-noite no horário do Pacífico.", botão claro "Tentar de novo". Com sessão, o proxy não redirecionou.
- Light: fundo branco (`lab(100 0 0)`), título quase preto (`lab(2.75 0 0)`), textos dos blocos em cinza
  (`lab(46.64 0 0)`), contraste perto de 5:1 sobre branco.
- 375 px, dark e light, sem sessão e com fuso de Tóquio: `scrollWidth` 375 igual ao `clientWidth`, texto quebrando
  em várias linhas dentro do cartão, botão em largura cheia.
- `from` externo `https://evil.example.com/x`: "Tentar de novo" levou a `/pt-br/boards`, que sem sessão foi para
  `/pt-br/sign-in?redirect=%2Fpt-br%2Fboards`.
- 500 sem corpo na leitura de cards: o board continuou na URL e trocou o quadro pela mensagem "500 - Internal
  Server Error" (ver observação abaixo).

Prints em `test/e2e/`: `01-unavailable-dark-desktop.png`, `02-unavailable-light-desktop.png`,
`03-unavailable-dark-375-tokyo-no-session.png`, `04-unavailable-light-375.png`, `05-redirect-503-dark.png`,
`06-cards-500-no-redirect.png`.

### Como simulei a cota

O `agent-browser` instalado intercepta rota só com corpo, sem status. Usei um proxy HTTP de QA em
`localhost:3013`, script no scratchpad da sessão e fora do repositório, que repassa tudo à API e responde a falha
escolhida num arquivo de modo: 503 `FIRESTORE_QUOTA_EXCEEDED` em `/auth/me` ou na leitura de cards, 500 sem corpo, ou
503 `GITHUB_UNAVAILABLE`. O app subiu com `NEXT_PUBLIC_API_URL` apontando para o proxy, por variável de ambiente do
processo, sem env nova versionada. A resposta chega ao navegador como uma resposta real da API, com CORS, e serve
tanto para a chamada do SDK no navegador quanto para o `requireSession` no servidor.

### Observação fora do escopo

Quando uma leitura de polling falha com 500, o board inteiro some e fica só "500 - Internal Server Error", em
inglês. O texto vem do fallback `status - statusText` de `formattedError.ts`, e trocar o quadro pelo erro já
acontecia antes desta feature. Não bloqueia; vale um card próprio (manter os cards em cache e mostrar um aviso
traduzido).

## Ambiente do e2e

- Subi e derrubei: emulador próprio (auth 9098, firestore 8085, storage 9198, hub 4410, logging 4510, websocket
  9150) com `firebase.json` temporário no scratchpad; API (3002) e app (3000) com `next dev`, portas livres na
  checagem; o proxy de falhas (3013); um runner local (`qa-runner`) com o agente de teste e repositório bare em
  `file://`; um `tail` que carimbava hora nas linhas do log da API.
- Não reutilizei nada do usuário. O emulador das portas 8080/9099/9199 não foi usado nem tocado.
- Teardown por PID (SIGINT no emulador). Depois dele, `lsof -sTCP:LISTEN` vazio em 3000, 3002, 3013, 8085, 9098,
  9198, 4410, 4510 e 9150. Apaguei os `apps/api/AGENTS.md` e `apps/app/AGENTS.md` gerados pelo `next dev`, a
  credencial do runner e o token de agente do scratchpad.

## Lacunas herdadas

| Lacuna (handoff/review) | Veredito |
|---|---|
| Atomicidade card + board e `FieldValue.increment` só no emulador | **Fechada.** A suíte de emulador rodou inteira e passou, com um caso novo para o contador no `no_runner` |
| Invalidação do perfil em `userRepository.create/update` sem teste | **Fechada.** `userRepositoryGuardCache.test.ts` |
| `ServiceUnavailableRedirect` só com `apiClient` mockado | **Fechada** no navegador: SDK real, axios real, 503 vindo da rede, navegação para `/pt-br/unavailable?from=...` |
| Nenhum teste prova que o cursor sobrevive ao gc | **Fechada.** `cardsCursorRetention.test.tsx` e medição no navegador |
| Nada prova que `at` vem antes do `tick` | **Fechada.** Caso novo em `cardReadBudget.test.ts` |
| Redirect real do layout com `/auth/me` em 503 | **Fechada** no navegador |
| Texto do horário em outro fuso e tela pequena | **Fechada** no navegador (`Asia/Tokyo`, 375 px) |
| `RESOURCE_EXHAUSTED` real do Firestore | **Continua aberta, 🔒.** O emulador não produz o erro; os testes de rota cobrem com o erro simulado |
| Índice composto `card` (`boardId`, `updatedAt`) em produção | **Fora de escopo do `/test`.** Pré-requisito manual de infra, já no `docs/PRE-PRODUCTION.md` |
| "Parar" chegando à máquina em até 30 s com agente real | **Continua aberta.** Coberto pelo teste do heartbeat de 30 s; não medi com uma sessão `claude -p` de verdade |
| Sessão revogada servida por até cerca de 120 s noutra instância (🟢 do review) | **Fora de escopo.** Registrada sem mudança, como a revisão recomendou |
| `docs/PRE-PRODUCTION.md` ainda fala em poll de 10 s na seção do runner (dívida do handoff) | **Continua aberta.** Documento do orquestrador; não editei |

## Estado de dev alterado e dados de QA

Nenhum dado em projeto Firebase real. Tudo viveu no emulador próprio e sumiu com ele: a conta de GitHub do
emulador `qa-firestore-read-budget@example.com` (login `qa-read-budget`), as contas do seed, o board
`agent-board-demo--sample-app`, um rascunho descartado e o runner `qa-runner`. Nenhuma senha, token ou chave neste
arquivo; o token de agente e a credencial do runner ficaram só no scratchpad e foram apagados. Não há conta nova
para o `docs/PRE-PRODUCTION.md`.

## Arquivos de teste alterados nesta etapa (no working tree, sem commit)

- `apps/app/__tests__/cardsCursorRetention.test.tsx` (novo)
- `apps/api/__tests__/userRepositoryGuardCache.test.ts` (novo)
- `apps/api/__tests__/cardReadBudget.test.ts`
- `apps/api/__tests__/mcpRoute.test.ts`
- `apps/api/__tests__/runnerClaim.emulator.test.ts`

Pertencem aos commits 14, 7, 10, 5 e 11 do plano do `review.md`, respectivamente.
