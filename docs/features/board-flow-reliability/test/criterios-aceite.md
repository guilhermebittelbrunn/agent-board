# Critérios de Aceite (Checklist)

Feature: `board-flow-reliability`. Status medido no `/test` de 30/nov/2026: ✅ passou, ❌ falhou, 🔒 não verificável
sem infraestrutura externa. O meio de cada medição está entre colchetes; o detalhe fica em `report.md`.

## Runner, retries e vez de quem

- [x] ✅ **Runner informa versão e capacidades no claim**
  O runner manda `{ version, kinds: ["card", "discovery"] }` no `POST /runner/claim`, e a API grava os dois só quando
  mudam. Um corpo vazio, de runner antigo, vale como `kinds: ["card"]`, e um `kind` desconhecido volta
  `400 VALIDATION_FAILED`. O `claimNext` entrega descoberta apenas a runner que declarou `discovery`. [rota e
  transação: `runnerRoutes`, `runnerClaimTransaction`, `runnerClaim`; runner: `api.test.ts`]

- [x] ✅ **Runner desatualizado encerra a descoberta como `runner_outdated`**
  Quando o único runner online da pessoa não declara `discovery`, a escolha de executor recusa com `runner_outdated`, e
  o `pumpBoard` fecha a run com esse `endReason`, que não entra em nova tentativa. A tela da descoberta mostra "O
  runner desta máquina está desatualizado. Rode `pnpm --filter runner install-bin`." e, abaixo, o `failureSummary`
  quando existe. No emulador esse caminho não aparece no navegador, porque o executor de teste assume a descoberta
  quando nenhum runner capaz está online. [contrato `credential.test`, `orchestratorTick`, `executorChoice`; componente
  `discoveryNotices.test.tsx`, criado neste `/test`]

- [x] ✅ **Recusa explícita do runner vira `runner_outdated` no card**
  Se o `isSafeJob` recusa o trabalho, o runner fecha a etapa com `runnerExit: "rejected"` antes de qualquer git, e a
  API registra `endReason: "runner_outdated"`, sem repetir. O card mostra o texto de atualizar o runner. [contrato
  `runner.test`, `agentToolsRoutes`, runner `runJob.test`, app `cardRunActions`]

- [x] ✅ **Falha repetível espera antes de tentar de novo**
  `agent`, `dispatch_failed`, `timeout` e `no_runner` repetem até `maxStageRetries` (padrão 2, máximo 3). A nova run
  nasce com `notBefore` em 30 s, 2 min e 5 min, e o runner só a recebe depois dessa hora. No navegador, com o board em
  1 tentativa extra, a falha do agente de teste levou o card a "Nova tentativa em 21 s", contando de 5 em 5 s até
  "em 1 s", depois "Esperando runner", e o runner pegou a run 30 s depois da falha. A linha do tempo registrou
  "Tentativa 2 de 2". [e2e; `runnerClaim`, `orchestratorRetry`, `orchestratorDecide`, emulador `orchestratorRuns`]

- [x] ✅ **Vaga de WIP durante a espera da nova tentativa**
  Com limite 1 em Análise, o card A em espera de retry segurou a vaga: o card B disparado nesse intervalo ficou "Na
  fila" e só rodou quando A falhou de vez. O comportamento segue a regra de que a run em espera conta como ativa. Não
  houve vaga presa depois da falha final. [e2e]

- [x] ✅ **Badges de vez de quem no card, na Lista e no detalhe**
  O card mostra "Esperando runner" (relógio, sem pulse) antes do claim, "Rodando em qa-runner" (pulse) depois dele,
  "Nova tentativa em X" durante a espera e "Sua vez" quando o agente pergunta. Os mesmos rótulos apareceram no Kanban,
  na visão Lista e no cabeçalho do detalhe. "Falhou" continua como estava, por decisão registrada no handoff. [e2e;
  `cardNextStep.test.tsx`]

- [x] ✅ **Faixa "O que acontece agora" no detalhe do card**
  O detalhe diz uma frase por situação: runner rodando ("O runner qa-runner está rodando Análise..."), esperando
  runner, nova tentativa agendada, pergunta pendente, falha ("Sua vez: Análise falhou...") e nenhum runner online, com
  `agent-board-runner start`. Depois de responder a pergunta, a faixa passou na hora a "Agora é com o runner: Análise
  começa quando um runner seu pegar a etapa, em até 2 minutos." [e2e; `cardNextStep.test.tsx`]

- [ ] ❌ **A faixa não afirma que os runners estão ocupados quando não estão**
  Depois de parar uma etapa e disparar outra, a faixa disse "seus runners estão ocupados" por cerca de 25 s com o
  runner livre. O `CardNextStep` lê a lista de runners sem polling próprio (`CardNextStep.tsx:53`, `poll: false`) e
  depende do selo, que consulta a cada 120 s com o popover fechado. A frase se corrige sozinha na consulta seguinte.
  Severidade baixa, não bloqueia. [e2e]
  Corrigido depois do `/test`: polling de 15 s enquanto o card espera runner e nova consulta quando a run muda.
  Coberto em `cardNextStep.test.tsx`; falta repetir no navegador. [vitest]

## Configuração do fluxo

- [x] ✅ **Seção Fluxo salva o override e volta ao `board.yml`**
  O dono salvou `maxStageRetries = 0` (`PATCH /boards/<id>/flow-settings` 200); depois do reload o campo mostrou 0 com
  "Definido neste board · no board.yml: 2". "Usar o do board.yml" mandou `null`, e o reload mostrou 2 com "Valor do
  board.yml". O console não registrou aviso de hidratação nessa tela nem no detalhe de um card em espera de retry
  aberto direto pela URL. [e2e; `boardFlowSettingsForm.test.tsx`, `boardFlowSettingsRoute`]

- [x] ✅ **Só o dono muda o fluxo**
  Com a sessão de um operador (`qa-writer`), a seção Fluxo mostrou os dois campos desabilitados, sem botões, e a frase
  "Só o dono do board muda o fluxo.". O `PATCH` com o token do operador voltou `403 BOARD_ROLE_INSUFFICIENT`. [e2e;
  `boardSettingsClient.test.tsx`, criado neste `/test`]

- [x] ✅ **Ajuda em cada seção da Configuração**
  Arquivo do board, Etapas, Limites e aprovação, Fluxo e Specs abrem com uma caixa de ajuda (`role="note"`) que diz o
  que vem do `board.yml` e o que fica salvo no board. A seção Fluxo fica entre "Limites e aprovação" e "Specs". [e2e;
  `boardSettingsClient.test.tsx`]

## Conflito com a base

- [x] ✅ **Conflito automático respeita head, teto e prefixos liberados**
  Com a PR em conflito, sem run ativa e `autoResolveConflicts` ligado, o board dispara a resolução uma vez por
  `headSha`, no máximo 3 vezes em 24 h, e não repete o head que uma pessoa já tentou pelo botão. Sem runner, não marca
  o head e tenta na checagem seguinte. A sessão do runner libera só `git pull --ff-only`, `git fetch origin`,
  `git fetch origin <base>`, `git merge --no-edit origin/<base>` e `git merge --abort`. [`pullRequestConflict`,
  contrato `pullRequest.test`, runner `session.test`]

- [ ] 🔒 **Conflito automático ponta a ponta com runner em `acceptEdits`**
  Exige uma PR real em conflito no GitHub e uma sessão do Claude com as permissões do runner. O cliente falso do
  emulador não produz mergeabilidade `conflict`, então a sequência completa (evento "o board disparou a resolução",
  merge aceito pelas permissões, nenhuma repetição no mesmo head) fica para a primeira PR em conflito real.

## Notificações

- [x] ✅ **Sino conta as não lidas e "marcar todas" zera**
  Depois da falha final da etapa, o sino passou a "Notificações (não lidas: 1)" com "Etapa falhou: Busca por texto nos
  cards parou em Análise no board sample-app.". "Marcar todas como lidas" chamou `POST /notifications/read-all` (200)
  e o rótulo voltou a "Notificações". [e2e; `notificationsBell`, `notificationsRoute`]

- [x] ✅ **Cada tipo respeita a preferência da pessoa**
  Com os padrões, a primeira falha que gerou retry não avisou (`retry_scheduled` desligado) e a falha final avisou
  (`stage_failed`). Ligado "Nova tentativa", a rodada seguinte avisou os dois. Perguntas do agente geraram "O agente
  tem perguntas". [e2e; `boardNotifications`, `orchestratorNotifications.test.ts` e `boardCyclesRoutes`, ampliados
  neste `/test`]

- [x] ✅ **Aba Conta → Notificações salva e volta após reload**
  Ligar "Etapa concluída", "Card mudou de coluna" e "Nova tentativa" e salvar (`PUT /account` 200) manteve os três
  ligados depois do reload, com os demais no padrão. [e2e; `accountNotificationsForm`, `accountRoute`]

- [x] ✅ **Aviso do navegador quando a contagem sobe**
  Com `browser` ligado e a API `Notification` simulada no lugar da nativa, a subida da contagem gerou dois avisos com
  título, corpo e `tag` iguais aos do sino ("Etapa falhou" e "Nova tentativa"). O que se verificou foi a lógica do app;
  a janela nativa do sistema operacional não aparece no Chrome headless. [e2e com stub; `browserNotifications`]

- [ ] 🔒 **Aviso nativo exibido pelo sistema operacional**
  Pede um navegador com interface e permissão concedida pela pessoa. Fica para um teste manual em navegador real.

## Prints da etapa

- [x] ✅ **Upload pela rota `/agent/artifacts` com token de run**
  Com token de uma run viva: PNG válido voltou `201` com `eventId`; `stage` de outra etapa, `403 AGENT_STAGE_MISMATCH`;
  arquivo que não é imagem, `415 AGENT_ARTIFACT_TYPE_NOT_ALLOWED`; 3,2 MB, `413 AGENT_ARTIFACT_TOO_LARGE`; a 13ª imagem
  da mesma run, `409 AGENT_ARTIFACT_LIMIT_REACHED`. O script `agent-board-upload` gerado pelo runner chegou à rota e
  mostrou o `error.code` da recusa. [e2e com curl; `agentArtifactRoute`, runner `session.test`]

- [x] ✅ **Miniatura na Lista e galeria no detalhe**
  O detalhe mostrou a seção "Prints" com 12 miniaturas legendadas, e o clique abriu o diálogo com o print em tamanho
  cheio e "Etapa: Análise". A Lista mostrou a miniatura "Print mais recente de Tema escuro" (46×30) à esquerda do
  título. Na pilha do `stack:up` as imagens só carregaram com a CSP desligada no navegador; o motivo é da pilha de
  teste, descrito no relatório. [e2e; `cardArtifactsImages`, `boardListView`]

- [ ] 🔒 **Print não é baixado de novo a cada consulta em produção**
  No emulador a URL do print não muda e nenhuma imagem foi pedida de novo em 65 s de detalhe aberto, com o card
  consultado 5 vezes. Em produção a URL é assinada (V4) a cada resposta com `Date.now()`, e o card em execução volta a
  cada ~15 s; se o `src` da capa mudar, o navegador baixa a imagem outra vez. Só um bucket real mede isso.

## Sessão e leituras

- [x] ✅ **Token vencido não derruba a página**
  Com o ID token salvo no navegador trocado por um vencido há 1 h, a abertura do board fez três `401` (`/runners`,
  `/notifications/unread-count`, `/account`), uma única renovação (`securetoken`) e as três repetições voltaram `200`.
  A página não mostrou "Sessão inválida". [e2e; sdk `authTokenProvider.test.ts`]

- [x] ✅ **Aba parada não gasta leitura à toa**
  Em 5 min de board aberto, visível e sem run ativa: 4 `GET /notifications/unread-count` e 2 `GET /runners`, nenhuma
  outra chamada à API. [e2e]

## Navbar e abas no celular

- [x] ✅ **Selo de runners com três tons e popover**
  Verde com "1 online · 0 em uso" e "Livre, esperando trabalho"; âmbar com "1 online · 1 em uso" e "Rodando
  dark-theme · analyze"; cinza com "Nenhum runner online", o comando `agent-board-runner start` e o link "Abrir Minhas
  credenciais". A 360 px o selo vira ícone com ponto e número, e cabe com sino, tema e avatar na mesma linha, nos dois
  temas. [e2e; `runnersStatus.test.tsx`, `useListRunners.test.tsx` criado neste `/test`]

- [x] ✅ **Abas do board sem barra vertical, com degradê e aba ativa à vista**
  A 360 px, em "Minhas credenciais": `scrollHeight` 40 igual a `clientHeight` 40, `overflow-y: hidden`, a aba ativa
  inteira dentro da faixa visível (187 a 329 px numa faixa de 16 a 329 px) e máscara de degradê na borda esquerda. Em
  "Configuração", aba no meio, a máscara cobre as duas bordas. Claro e escuro. [e2e]
