# Handoff da Frente D: UI do fluxo

Escopo: itens D.1, D.2, D.4 e D.5 do plano (`analyze/plan.md`). O D.3 (abas do board em `BoardSectionNav.tsx`) foi
feito à parte e não está aqui. Nada foi commitado, a branch não mudou e este arquivo não atualiza o `STATE.md`; quem
consolida as quatro frentes é o orquestrador.

## Blueprint → arquivos

### D.1 Selo de runners no Navbar

- `apps/app/shared/components/runners/RunnersStatus.tsx` (novo): botão no bloco da direita do `Navbar`, antes do
  sino. No desktop mostra um ponto e "N online · M em uso"; abaixo de `sm`, o ícone `Cpu` com o ponto em cima e o
  número de runners online. O ponto é verde com algum runner livre, âmbar com todos os online ocupados e cinza sem
  nenhum online. O `aria-label` diz "Runners: N online, M em uso" ou "Runners: nenhum online". O `Popover` lista os
  runners (online primeiro) com nome, Online/Offline, o que cada um roda (link para o card, ou para a lista de
  descobertas do board quando é descoberta), a versão e o aviso "Desatualizado: não pega descobertas de specs" para
  runner sem `discovery` em `kinds`. Sem runner online, aparece `agent-board-runner start`; com runner
  desatualizado, o comando de atualização; dentro de um board (`useParams().id`), o link para Minhas credenciais.
  Antes da primeira resposta da API o selo não aparece.
- `apps/app/shared/components/ui/Navbar.tsx`: `<RunnersStatus />` antes do `NotificationsBell`.
- `apps/app/shared/hooks/useListRunners.ts`: o hook saiu de `boards/(hooks)/useListRunners.tsx`, porque o `Navbar`
  é compartilhado e não deve importar da pasta de uma rota. Ganhou `intervalMs` (padrão 15 s) e devolve `isSuccess`.
  Importadores atualizados: `NewCycleClient.tsx`, `BoardDiscoveriesClient.tsx`, `BoardCredentialsClient.tsx` e o
  mock de `__tests__/newCycleClient.test.tsx`.
- `apps/app/shared/lib/runnerCommands.ts`: saiu de `boards/(components)/runnerCommands.ts` pelo mesmo motivo;
  `RunnerRegistrationPanel.tsx` importa do lugar novo.
- `apps/app/shared/lib/runnerAvailability.ts` (novo): `runnerAvailability(runners)` → `{ online, busy, tone }` e
  `takesDiscoveries(runner)`.
- O selo consulta a cada 30 s, `refetchIntervalInBackground: false`, então para com a aba oculta e segue o
  `focusManager` do app (janela sem foco ou 5 min sem interação). `GET /runners` custa o guard de sessão (em cache
  por 60 s na instância), uma leitura por runner e uma por run em andamento.

### D.2 Vez de quem

- `boards/(components)/cardTurnStatus.ts` (novo): `cardTurnStatus(card, now)` usa `cardTurn` do contrato e
  `card.activeRun` e devolve `running` (com `runnerName`), `retry` (ms até o `notBefore`), `queued` (vaga na coluna,
  sem `notBefore`), `waiting_runner`, `your_turn` (motivo `answer`, `rerun`, `approve` ou `merge`), `failed` ou
  `none`. Também exporta `retryWhen` ("em 30 s", "em 2 min") e `needsClock`.
- `boards/(components)/CardTurnBadge.tsx` (novo): "Rodando em <runner>" com pulse (sem nome de runner, só
  "Rodando"), "Esperando runner", "Na fila" e "Nova tentativa em X" com ícone de relógio e sem pulse, "Sua vez" em
  âmbar e negrito, "Falhou" e os demais estados como antes. O relógio só atualiza (a cada 5 s) quando o card tem
  `notBefore`.
- `apps/app/shared/hooks/useNow.ts` (novo): o relógio usado pelo selo e pela faixa.
- Trocas de `CardStateBadge` por `CardTurnBadge`: `BoardCardItem.tsx` (`CardStatusBadges`), `BoardListView.tsx`
  (`RowBadges`), `CardRunControls.tsx` e o cabeçalho de `CardDetailClient.tsx`. O `CycleProgressTable` continua com
  o `CardStateBadge`, que recebe só o estado. Em `BoardCardItem`, a borda âmbar vale agora para todo card com a vez
  da pessoa (antes só `waiting_input`), o que inclui aprovação pendente e PR pronta para merge.
- `boards/(components)/nextStepOf.ts` (novo) e `CardNextStep.tsx` (novo): a faixa "O que acontece agora" no topo da
  coluna principal do detalhe do card, acima dos botões de etapa. Uma frase por situação: runner rodando (com o nome),
  esperando runner, runners ocupados, nenhum runner online (com `agent-board-runner start` e link para Minhas
  credenciais), fila da coluna, nova tentativa agendada (com e sem runner online), responder, rodar de novo, falhou,
  aprovar (coluna que terminou e a próxima), merge e "Nada pendente agora". Depois de responder uma pergunta, o card
  passa a ter run ativa e a faixa diz "Agora é com o runner: ...". Enquanto a lista de runners não carregou, a frase
  não afirma que nenhum está online. O texto fica num `<p aria-live="polite">`, e cards em Rascunhos não mostram a
  faixa, porque têm a tela própria.

### D.4 Configuração

- `boards/(components)/SettingsHelp.tsx` (novo): `Alert` do design system com `InfoIcon` e fundo `bg-muted/40`, com
  `role="note"` no lugar do `role="alert"` padrão, para o leitor de tela não anunciar a ajuda como alerta.
- Ajuda no topo de cada seção: arquivo do board e etapas (`BoardSettingsClient.tsx`), limites e aprovação
  (`BoardStageSettingsForm.tsx`), specs (`BoardDiscoverySettingsForm.tsx`) e fluxo. Os textos dizem o que vem do
  `board.yml`, o que fica salvo no board e que "Recarregar configuração" aplica uma mudança do arquivo.
- `boards/(components)/BoardFlowSettingsForm.tsx` (novo), entre "Limites e aprovação" e "Specs": `HookFormInput`
  para `maxStageRetries` (0 a `MAX_STAGE_RETRIES`) e `HookFormSwitch` para `autoResolveConflicts`, com
  `Footer sticky={false}` desabilitado enquanto nada muda. Embaixo de cada campo aparece a origem: "Valor do
  board.yml" ou "Definido neste board · no board.yml: X", com o botão "Usar o do board.yml", que manda `null` para
  aquela chave. O envio leva só o campo que mudou; mandar o valor intocado fixaria o valor do yml no board, e uma
  mudança posterior no arquivo deixaria de valer. Os outros limites (`maxReworkLoops`, `maxTurnsPerStage`,
  `stageTimeoutMinutes`, `maxPrCommentRunsPerHour`) aparecem só para leitura. Quem não é dono vê os campos
  desabilitados, sem botões, e a frase "Só o dono do board muda o fluxo." (`canConfigureBoard`, o mesmo guard
  `configure` da rota).
- `boards/(validations)/flowSettingsSchema.ts` (novo): `buildFlowSettingsSchema(dictionary)`,
  `flowSettingsFormValues` e `toFlowSettingsRequest`.
- `boards/(hooks)/useBoardCrud.tsx`: `updateFlowSettingsMutation` (`apiClient.board.updateFlowSettings`), que grava
  o board devolvido no cache do detalhe e mostra "Fluxo salvo.".
- `boards/(components)/BoardRulesSummary.tsx`: lê `effectiveLimits({ config, flowSettings })` e aceita
  `flowSettings` opcional. O único uso hoje é o assistente de criação (`NewBoardClient`), onde ainda não existe
  board, então o valor mostrado continua sendo o do yml.

### D.5 Descobertas

Nada a fazer. `DiscoveryNotices.tsx` já mostra `failureSummary` abaixo do motivo, e
`discoveries.detail.failed.runner_outdated` já existe no dicionário (Frente A).

## i18n

- `packages/internationalization/translations/apps/app/shared/runners.ts` (novo), ligado em `shared/index.ts` como
  `apps.app.shared.runners`.
- `boards.ts`: `board.card.turn`, `cardDetail.nextStep`, `settings.help` e `settings.flow`.
- Nenhum `error.code` novo.

## Contrato

Nenhuma mudança em SDK, API ou contrato. A frente só consome `cardTurn`, `isAwaitingApproval`, `effectiveLimits`,
`MAX_STAGE_RETRIES`, `FlowSettingView`, `CardActiveRun`, `RunnerDTO.version` e `RunnerDTO.kinds`, além de
`apiClient.board.updateFlowSettings`.

## Desvios

- Polling do selo em 30 s, como pedido, e não 15 s como no plano. Na tela de credenciais o mesmo `queryKey` tem
  também o observador de 15 s daquela tela; os dois timers convivem ali.
- O link de uma descoberta em andamento vai para a lista de descobertas do board, porque `RunnerCurrentRunDTO` não
  traz o id da descoberta (`cardId` e `slug` vêm vazios nesse caso). Para ir direto ao detalhe, a API precisa expor o
  `discoveryId` no DTO.
- A etapa no selo aparece pela chave (`develop`), não pelo nome da coluna: o `Navbar` não tem a configuração de cada
  board.
- "Falhou" continua como está e não vira "Sua vez"; o motivo da falha é a informação que importa ali, e a faixa do
  detalhe diz que a vez é da pessoa.
- Card com pergunta aberta ou em `waiting_input` passa a mostrar "Sua vez" no lugar de "Aguardando você". Os rascunhos
  (`DraftCardControls`) e o `CycleProgressTable` mantêm o texto antigo.

## Incidente durante o trabalho

Um `biome check --write` rodou uma vez sem a lista de arquivos (o `mapfile` não existe no bash 3 do macOS) e
formatou o repositório inteiro. Ele alterou dois arquivos fora desta frente, que estavam no working tree com a
correção do token: `packages/sdk/src/client/base.ts` e `packages/sdk/__tests__/authTokenProvider.test.ts`. O diff
de `base.ts` continua com o `setAuthTokenProvider` intacto; `pnpm --filter @repo/sdk typecheck` e
`pnpm --filter @repo/sdk test` (15 testes) passam. Vale um olhar no diff desses dois arquivos antes do commit.

## Validação

| Comando | Resultado |
|---|---|
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm --filter @repo/sdk typecheck` | sem erro |
| `cd apps/app && NODE_ENV=test npx vitest run` | 122 arquivos, 1025 testes, todos passando |
| `pnpm --filter @repo/sdk test` | 15 passando |
| `pnpm --filter @repo/internationalization test` | 33 passando |
| `pnpm exec biome check <34 arquivos da frente>` | sem pendência |

Testes novos:

- `apps/app/__tests__/runnersStatus.test.tsx` (10): `runnerAvailability` (livre, ocupado, offline) e o selo
  (intervalo de 30 s, nada antes da primeira resposta, `aria-label`, tom, link do card em andamento, aviso de
  versão antiga com comando de atualização, comando de início e link de credenciais só dentro de um board).
- `apps/app/__tests__/cardNextStep.test.tsx` (21): `cardTurnStatus` em cada situação, `retryWhen`, as frases de
  `nextStepOf` (inclusive "Agora é com o runner" depois de uma resposta e a lista ainda carregando), `CardTurnBadge`
  (sem pulse esperando runner) e `CardNextStep` com e sem runner online.
- `apps/app/__tests__/boardFlowSettingsForm.test.tsx` (8): schema (0 a 3, recusa 4, fração e vazio), envio só do que
  mudou, voltar ao yml com `null`, leitura para quem não é dono e `BoardRulesSummary` com o valor efetivo.
- `focusNotObscuredScrollPadding.test.tsx` passou a mockar o `RunnersStatus`, como já mockava o sino.

## A verificar no `/test`

Não subi app nem navegador; nada abaixo foi medido.

- O selo no `Navbar` em claro, escuro e celular (360 px): cabe ao lado do sino, do tema e do perfil sem quebrar a
  linha, e o ponto sobre o ícone fica legível no tema escuro. Repro: emulador com um runner registrado
  (`pnpm --filter api agent-token`/`agent-board-runner start`), abrir `/pt-br/boards`.
- Tons do ponto: runner parado (verde), runner com etapa (âmbar), runner desligado (cinza), cada um com o `Popover`
  aberto.
- Rede: com a aba visível, `GET /runners` a cada 30 s; com a aba oculta, nenhuma chamada (DevTools, aba Network).
- Card esperando runner: disparar uma etapa com o runner desligado e conferir "Esperando runner" no card, na Lista e no
  detalhe, com a faixa pedindo `agent-board-runner start`. Ao ligar o runner, o badge vira "Rodando em <nome>" e a
  faixa troca de frase.
- Depois de responder uma pergunta num board com executor, a faixa diz "Agora é com o runner".
- Retry agendado: fazer uma etapa falhar com retry ligado e ver "Nova tentativa em 30 s" contando no badge e na
  faixa.
- Configuração: salvar `maxStageRetries` = 0, recarregar a página e ver "Definido neste board"; clicar em "Usar o do
  board.yml" e ver a origem voltar. Com sessão de operador, os campos desabilitados e sem botões.
- Hidratação: o badge de retry e a frase da faixa usam `suppressHydrationWarning` porque dependem da hora. Conferir no
  console que não há aviso de hidratação ao abrir um card com retry agendado direto pela URL.

## Lacunas de teste conhecidas

- `BoardSettingsClient` não tem teste de página; a ajuda das seções e a posição da seção Fluxo não estão cobertas.
- `useListRunners` com `intervalMs` não tem teste de hook; o teste do selo só confere os argumentos passados.
- A borda âmbar de `BoardCardItem` para aprovação e merge não tem teste.
