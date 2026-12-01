# Relatório do /test: board-flow-reliability

Data: 2026-11-30. Branch: `guilhermebittelbrunn/chore-review-pasted-attachments` (não protegida). Nada foi commitado.
Critérios com status em [`criterios-aceite.md`](criterios-aceite.md).

Resultado: todos os testes passam e 21 dos 22 critérios verificáveis passaram. Um critério falhou com severidade baixa
(frase da faixa desatualizada por até 120 s) e três ficaram 🔒 por depender de GitHub real, navegador com interface ou
bucket real. Nenhum defeito bloqueia a entrega.

## Lista "Verificar no /test"

| # | Item | Veredito |
|---|------|----------|
| 1 | Conflito automático com runner em `acceptEdits` | Confirmado nos testes, 🔒 ponta a ponta. `pullRequestConflict.test.ts` cobre uma run por head, o teto de 3 em 24 h, o head que uma pessoa já tentou e a ausência de runner. `session.test.ts` do runner cobre os prefixos de git liberados (só a base do job entra no merge) e `pullRequestSync.test.ts` cobre a notificação `pr_conflict` uma vez por head. O cliente falso do GitHub não gera PR em conflito, então a sequência com uma sessão real do Claude fica para a primeira PR em conflito. |
| 2 | Runner antigo (claim `{}`) e descoberta | Confirmado nos testes. O claim com corpo vazio vale `kinds: ["card"]` (`runnerRoutes`), o `claimNext` não entrega descoberta a esse runner (`runnerClaimTransaction`, `runnerClaim`), a escolha de executor recusa com `runner_outdated` (`credential.test`, `executorChoice`) e o `pumpBoard` fecha a run com esse motivo (`orchestratorTick`). O texto pedindo atualização aparece em `DiscoveryNotices` (`discoveryNotices.test.tsx`, novo). No navegador o caminho não aparece: com o emulador, `chooseStageExecutor` entrega ao executor de teste quando nenhum runner capaz está online, antes de chegar à recusa. |
| 3 | Retry com espera e vaga de WIP | Confirmado no navegador. Falha do agente de teste → "Nova tentativa em 21 s" contando a cada 5 s → "Esperando runner" → o runner pegou a run 30 s depois da falha. "Rodando em qa-runner" apareceu com o agente de teste parado em execução. Com limite 1 em Análise, a retry em espera segurou a vaga: o segundo card ficou "Na fila" e rodou logo depois da falha final do primeiro. A vaga não ficou presa depois disso. |
| 4 | Token vencido | Confirmado no navegador. Troquei o ID token salvo no IndexedDB do Firebase por um com `exp` uma hora no passado e abri o board: `GET /runners`, `/notifications/unread-count` e `/account` voltaram 401, saiu uma única renovação para `securetoken` e as três repetições voltaram 200. A tela não mostrou "Sessão inválida". |
| 5 | Abas do board no celular | Confirmado a 360 px, claro e escuro. Em "Minhas credenciais", a faixa de abas tem `scrollHeight` 40 igual ao `clientHeight`, `overflow-y: hidden`, a aba ativa fica inteira à vista (187 a 329 px numa faixa de 16 a 329 px) e há degradê na borda esquerda. Em "Configuração", com a aba no meio, o degradê cobre as duas bordas. |
| 6 | Notificações | Confirmado, com o aviso nativo 🔒. O sino passou a "não lidas: 1" depois da falha; "Marcar todas como lidas" zerou. Na aba Conta → Notificações, três interruptores salvos continuaram ligados depois do reload. Com a API `Notification` simulada na página (o Chrome headless não exibe aviso do sistema), a subida da contagem chamou `new Notification` duas vezes, "Etapa falhou" e "Nova tentativa", com corpo e `tag` iguais aos do sino. |
| 7 | Prints | Confirmado. Com token de run emitido por `pnpm --filter api agent-token`: 201 no PNG, 403 `AGENT_STAGE_MISMATCH`, 415 `AGENT_ARTIFACT_TYPE_NOT_ALLOWED`, 413 `AGENT_ARTIFACT_TOO_LARGE` e, na 13ª imagem, 409 `AGENT_ARTIFACT_LIMIT_REACHED`. A galeria do detalhe mostrou as 12 miniaturas e o diálogo; a Lista mostrou a capa à esquerda do título. Sobre baixar a imagem a cada consulta: no emulador nenhuma imagem foi pedida de novo em 65 s com o card consultado 5 vezes. Em produção a URL assinada muda a cada resposta, então fica 🔒 (ver Defeitos e riscos, item 2). |
| 8 | Leituras da aba parada | Medido em 5 min, aba visível, sem run ativa: 4 `unread-count`, 2 `/runners`, nenhuma outra chamada à API. |
| 9 | Selo de runners | Confirmado em claro, escuro e 360 px. Verde "1 online · 0 em uso", âmbar "1 online · 1 em uso" com "Rodando dark-theme · analyze" no popover, cinza "Nenhum runner online" com `agent-board-runner start` e "Abrir Minhas credenciais". No celular, ícone com ponto e número, na mesma linha do sino, do tema e do avatar. |
| 10 | Faixa e badges de vez de quem | Confirmado. "Esperando runner", "Rodando em qa-runner", "Nova tentativa em X" e "Sua vez" no Kanban, na Lista e no detalhe. Depois de responder a pergunta, a faixa trocou na hora para "Agora é com o runner: Análise começa quando um runner seu pegar a etapa, em até 2 minutos.". Achado: ver Defeitos e riscos, item 1. |
| 11 | Configuração | Confirmado. Caixa de ajuda nas cinco seções. Fluxo salvou 0; o reload mostrou "Definido neste board · no board.yml: 2"; "Usar o do board.yml" voltou a "Valor do board.yml" e 2. O operador `qa-writer` viu os campos desabilitados, sem botões, com "Só o dono do board muda o fluxo."; o `PATCH` dele voltou 403 `BOARD_ROLE_INSUFFICIENT`. Sem aviso de hidratação no console, nem na Configuração nem no detalhe de um card em espera de retry aberto direto pela URL. |

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run typecheck test` (antes dos testes novos, cache válido) | 26 tarefas verdes |
| `NODE_ENV=test npx vitest run apiErrorCodes` em `apps/api` | 2 testes verdes |
| `pnpm --filter app typecheck`, `pnpm --filter api typecheck` | sem erro |
| `pnpm exec biome check` nos 5 arquivos de teste tocados | sem pendência |
| `pnpm stack:run pnpm test` (JDK 21, pilha dedicada) | 14 tarefas verdes, saída 0 |

Números do `pnpm stack:run pnpm test`: api 1679 (129 arquivos), api emulador 169 (10 arquivos), app 1036 (125 arquivos),
runner 111, kanban-contract 373, sdk 16, internationalization 33, auth 211, design-system 164, shared 51, security 65,
next-config 34, analytics 41, e2e (Vitest) 39. Sem `--force`: 11 das 14 tarefas vieram do cache; api, app e o emulador
rodaram de novo.

### Testes criados ou ampliados

| Arquivo | O que prova |
|---------|-------------|
| `apps/api/__tests__/orchestratorNotifications.test.ts` (novo, 4) | `completeRun` passa ao notificador o resultado, o `runId` e o limite efetivo do board (override 3, não o 2 do yml); `completeDiscoveryRun` avisa com o `discoveryId` e o resultado; run já fechada não avisa. |
| `apps/api/__tests__/boardCyclesRoutes.test.ts` (+1 caso, +2 asserções) | Ciclo encerrado por item falho chama `notifyCycleFinished` uma vez com `status: "stopped"` e `endReason: "item_failed"`; ciclo rodando e ciclo parado por alguém não avisam. |
| `apps/app/__tests__/useListRunners.test.tsx` (novo, 4) | Intervalo padrão de 15 s, intervalo vindo de quem chama (120 s), sem polling com `poll: false`, `refetchOnWindowFocus` coerente e lista vazia antes da primeira resposta. |
| `apps/app/__tests__/discoveryNotices.test.tsx` (novo, 4) | Texto de `runner_outdated` com o comando de atualização, `failureSummary` abaixo do motivo, `endReason` nulo cai no texto de `agent`, nenhuma falha anunciada durante a execução. |
| `apps/app/__tests__/boardSettingsClient.test.tsx` (novo, 3) | As cinco ajudas da Configuração aparecem, as seções de arquivo, etapas e fluxo têm a sua, Fluxo fica entre "Limites e aprovação" e "Specs", e o operador vê o fluxo só para leitura. |

### Decisões de custo

Todos os testes novos são da faixa barata (componente, hook e função com `vi.mock`). Nenhum teste de emulador novo: as
consultas reais que esta feature acrescenta (claim com `kinds`, retry com `notBefore`, contadores) já têm cobertura na
suíte de emulador atualizada pelo `/develop` (169 testes verdes). Ficaram sem teste de emulador a transação de
`appendImageArtifact` (envio simultâneo no 12º print) e a consulta `userId + readAt == null` com `count()`. O upload
real contra o emulador de Storage foi medido no navegador (12 aceitos, o 13º recusado), mas não a corrida de dois envios
ao mesmo tempo.

Rotas e módulos tocados sem teste novo, com o que já cobria: `POST /agent/artifacts` (`agentArtifactRoute`, cenários
de tipo, tamanho, escopo e limite); `PATCH /flow-settings` (`boardFlowSettingsRoute`); rotas de notificação
(`notificationsRoute`, inclui 401 e 404 de outra pessoa); claim (`runnerRoutes`, `runnerClaimTransaction`); conflito
automático (`pullRequestConflict`); `setAuthTokenProvider` (`authTokenProvider.test.ts` no sdk).

## Defeitos e riscos

1. 🟡 **Faixa diz "seus runners estão ocupados" com o runner livre.** `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardNextStep.tsx:53`
   usa `useListRunners({ poll: false })` e depende do selo do Navbar, que consulta a cada 120 s com o popover fechado.
   Cenário: parar a etapa de um card (o runner fica livre) e disparar outra; por cerca de 25 s a faixa disse "Agora é
   com o runner: seus runners estão ocupados, e Análise começa quando um deles terminar." enquanto o runner esperava
   trabalho. Correção sugerida: invalidar `queryKeys.runners.list()` quando o card troca de run ativa, ou ligar polling
   curto na faixa enquanto o card espera runner. Não corrigi: a mudança passa de três linhas.

   **Corrigido depois do `/test`.** Enquanto o card espera runner, a faixa consulta a lista a cada 15 s, e consulta de
   novo quando a run ativa ou a vez do card muda. Medido em `cardNextStep.test.tsx` (caso "polls the runners while
   waiting for one and refetches when the run changes"); a passada no navegador não foi repetida.
2. 🔒 **Capa do card assinada a cada resposta em produção.** `presentCard` (`apps/api/(shared)/lib/card-artifact-image.ts`)
   assina a capa com `expires = Date.now() + 12 h` (`apps/api/(shared)/lib/storage.ts:118`) toda vez que o card sai da
   API. O detalhe de um card em execução consulta o card a cada ~15 s; se esse card vai para o cache que a Lista usa, a
   miniatura troca de URL e é baixada de novo. A galeria não sofre isso, porque os eventos só voltam quando o card muda.
   Medir com bucket real (Network, filtro de imagem, card rodando por 1 min).
3. Fora do escopo desta feature, na pilha de teste: o `stack:up` não passa `NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_HOST`
   ao app, que fica com o `127.0.0.1:9199` do `.env.example`. A CSP do app (`apps/app/proxy.ts:53`) libera só esse host
   em `img-src` e bloqueia o Storage da pilha (porta 55574 nesta rodada). Para ver os prints, liguei
   `Page.setBypassCSP` via CDP no navegador de teste. Sugestão: incluir a variável no `emulatorBlock` de
   `apps/e2e/support/stackEnv.ts`. Com `pnpm dev` e as portas fixas, o problema não aparece.
4. Fora do escopo, anterior a esta feature: a 360 px, a tela "Minhas credenciais" rola na horizontal (largura do
   documento 439 px) por causa do botão "Primeira vez nesta máquina? Pré-requisitos e instalação" do
   `RunnerRegistrationPanel`, que não quebra a linha.

## Lacunas herdadas dos handoffs

| Lacuna | Veredito |
|--------|----------|
| Notificador chamado a partir de `completeRun`, `completeDiscoveryRun` e `advance` (Frente B) | Fechada: `orchestratorNotifications.test.ts` e casos novos em `boardCyclesRoutes.test.ts`. |
| Emulador para `userId + readAt == null` com `count()` e paginação contra índice (B) | Continua aberta. No navegador a contagem funcionou contra o emulador (sino com 1, 6 e 8), mas o emulador aceita consulta sem índice. |
| Transação de `appendImageArtifact` com envios simultâneos (C) | Continua aberta para concorrência. O contador sequencial foi medido no navegador (12 aceitos, 13º com 409). |
| Assinatura V4 real com TTL de 12 h (C) | Continua aberta (🔒, bucket real). |
| `CardEventItem` com evento de imagem sem teste próprio (C) | Continua aberta no teste; no navegador o chip "Print N" apareceu na linha do tempo. |
| Host do emulador no `img-src` (C, "A verificar") | Medida: com portas fixas o host 9199 está na CSP; na pilha de teste não, pelo item 3 de Defeitos e riscos. |
| `curl` não liberado no runner (C, decisão em aberto 1) | Saiu de escopo: o runner passou a gerar o script `agent-board-upload` no PATH da sessão. Rodei o script gerado contra a API da pilha: chegou à rota e devolveu `AGENT_TOKEN_INVALID` com token falso; sem argumentos, mostra o uso e sai com código 2. |
| `BoardSettingsClient` sem teste de página (D) | Fechada: `boardSettingsClient.test.tsx`. |
| `useListRunners` com `intervalMs` sem teste de hook (D) | Fechada: `useListRunners.test.tsx`. |
| Borda âmbar de `BoardCardItem` para aprovação e merge (D) | Continua aberta no teste. No navegador a borda âmbar apareceu no card com pergunta ("Sua vez"); aprovação e merge não foram exercitados. |
| Os quatro testes de emulador ajustados pela Frente A | Fechada: a suíte de emulador passou inteira (169) dentro do `stack:run`. |

## Ambiente do e2e

- `pnpm stack:up` (tentativa 1): app 55569, api 55570, auth 55571, firestore 55572, firestore websocket 55573,
  storage 55574, hub 55575, logging 55576. Dirigi o app só em `http://localhost:55569` e a API em
  `http://localhost:55570`.
- `pnpm stack:down`: "pilha derrubada; portas 55569, 55570, 55571, 55572, 55573, 55574, 55575, 55576 liberadas", saída
  0. Conferi com `lsof` que nenhuma das oito portas seguia ouvindo.
- `pnpm stack:run pnpm test` subiu e derrubou a própria pilha e saiu com 0.
- O runner de teste (`apps/runner/src/cli.ts start` com `stub-agent.mjs` e repositório bare `file://` no scratchpad da
  sessão) foi encerrado com Ctrl+C pelo PID antes do `stack:down`. O processo auxiliar do CDP também foi encerrado.
- `apps/api/AGENTS.md` e `apps/app/AGENTS.md`, gerados pelo `next dev`, foram apagados.
- Navegador: `agent-browser`, sessões `bfr` (dono) e `bfr2` (operador), fechadas no fim. Desktop 1366×900 e celular
  360×780, tema escuro e claro. Prints em `test/e2e/01` a `21` (descartados pelo `.gitignore`; a evidência é o texto
  acima).

## Estado de dev alterado

Nenhum dado fora do emulador. Tudo morreu com a pilha: as contas `qa-board-flow@example.com` (dono, screen name
`qa-board-flow`) e `qa-board-flow-writer@example.com` (operador, `qa-writer`), criadas pelo popup do emulador de Auth,
o board `agent-board-demo/sample-app` e as notificações. Nenhuma senha foi usada (o login foi pelo popup do GitHub no
emulador); os tokens de run e de runner ficaram só no scratchpad da sessão, fora do repositório. Nenhuma conta nova vai
para `docs/PRE-PRODUCTION.md`.
