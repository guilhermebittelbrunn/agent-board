# Plano: fluxo do board mais confiável e mais legível

Branch: `guilhermebittelbrunn/cetacean` (tudo na mesma branch, a pedido). Data: 2026-11-30.

## Etapa 1: o problema

Trabalhar com o board ainda exige vigiar o terminal. As queixas, com a causa encontrada no código:

1. **Descoberta falha sem motivo.** As duas descobertas de 30/nov terminaram com `/spec : error · 0 turnos · 0 s`.
   O runner instalado (`aaed638+local`, de 29/nov) é anterior à PR #27. A `isSafeJob` dele exige `slug` não
   vazio, e toda descoberta chega com `slug: ""`. O runner recusa o trabalho, fecha a etapa como falha do
   agente (`endReason "agent"`, que é repetível) e a tela mostra só "O agente encerrou sem concluir", porque
   o `toDiscoveryDTO` não expõe o `summary` gravado. A API não conhece a versão do runner e não tem como
   deixar de entregar a ele um tipo de trabalho que ele não sabe rodar.
2. **"Sessão inválida ou expirada" ao abrir uma página.** O app manda para a API o ID token do Firebase
   (vale 1 h), escrito uma vez num header fixo do axios. O header só muda quando `onIdTokenChanged`
   dispara, e o timer de renovação do Firebase atrasa com a aba em segundo plano ou o notebook suspenso. A
   primeira consulta sai com token vencido e recebe `AUTH_INVALID_TOKEN`. **Já corrigido nesta branch**:
   `BaseClient.setAuthTokenProvider` pede o token atual ao Firebase antes de cada requisição e repete uma
   vez, com renovação forçada, a que voltar como token inválido.
3. **Não dá para saber se é a vez do runner ou a minha.** O card vira `running` quando a run é promovida,
   antes de algum runner pegá-la; por até 4 min "Rodando" significa "esperando runner". O card não guarda
   `runnerId` nem `claimedAt`. Não existe em lugar nenhum fora de "Minhas credenciais" quantos runners
   estão ligados e quantos estão ocupados.
4. **Falha para o card até alguém clicar em "Rodar de novo".** Só `endReason ∈ {agent, dispatch_failed}`
   repete, até `limits.maxStageRetries` (padrão 1). Timeout e `no_runner` param o card.
5. **Conflito com `main` em tarefas paralelas.** O board já detecta a PR em conflito
   (`mergeability: "conflict"`) e tem o botão "Resolver conflitos" (`/resolve-conflicts`), mas só por
   clique, e as etapas não trazem a base para a branch no caminho.
6. **Sem notificações.** A central herdada do fork foi removida no `app-cleanup` (commits `b1f02d2`,
   `2fa5a69`, `0316fa5`, `138f2b5`).
7. **Abas do board com barra de rolagem vertical** (`BoardSectionNav`: `overflow-x-auto` + sublinhado
   `after:-bottom-px` gera 1 px de overflow vertical) e ruins no celular.
8. **Configuração sem explicação** de como o fluxo funciona e sem os limites editáveis.
9. **Sem referência visual** do que a etapa construiu: o `attach_artifact` só liga um arquivo commitado, e
   screenshots são ignorados pelo `.gitignore`.

Decisões do usuário (30/nov): notificação = sino in-app + notificação nativa do navegador; conflito =
disparo automático configurável, com o botão manual mantido; prints = upload para o Storage pela API; retry
= incluir `timeout` e `no_runner`, com espera crescente, padrão 2 tentativas extras, editável na Configuração.

## Etapa 2: blueprint por frente

Cada frente tem um dono. As frentes A, B e C rodam em paralelo; a D depois de A. Arquivos compartilhados
(`packages/internationalization/translations/apps/app/pages/common/boards.ts`,
`packages/internationalization/translations/packages/shared/utils.ts`, `packages/kanban-contract/src/index.ts`,
`packages/sdk/src/client/index.ts`): edite com trechos pequenos e releia antes de cada edição, porque outra
frente pode ter mudado o arquivo.

### Frente A: orquestração, runner e retries (contrato + API + runner)

1. **Versão e capacidades do runner.** O runner manda no `POST /runner/claim` o corpo
   `{ version, kinds: ["card", "discovery"] }` (`apps/runner/src/api.ts`, `cli.ts runnerVersion()`). A API
   valida com schema do contrato, grava `runner.version` e `runner.kinds` e, no `claimNext`, só entrega run
   cujo `kind` esteja em `kinds`. Corpo vazio (runner antigo) = `kinds: ["card"]`. Assim uma descoberta
   espera um runner capaz em vez de queimar tentativas num runner velho.
2. **Recusa explícita.** Quando `isSafeJob` recusa, o runner fecha com `runnerExit: "rejected"`. Na API,
   `rejected` vira `endReason "runner_outdated"`, **não repetível**, com texto em `cardRunReason`
   ("O runner desta máquina está desatualizado. Rode `pnpm --filter runner install-bin`.").
3. **Motivo da falha da descoberta.** `toDiscoveryDTO` expõe `failureSummary` (o `summary` gravado,
   truncado); o app o mostra em `DiscoveryNotices` abaixo do título. No card, com `endReason "agent"`,
   `cardRunReason` passa a usar a primeira linha do resumo do `complete_stage` quando houver
   (`lastRun.summary`, guardado truncado em 280 caracteres).
4. **Retries.** `isRetryableFailure` passa a aceitar `timeout` e `no_runner`. Padrão de
   `maxStageRetries` vai a 2 (máximo continua 3). Espera crescente antes de reenfileirar: run nova recebe
   `notBefore = now + backoff(retries)` (30 s, 2 min, 5 min); a promoção no `pumpBoard` e o `pickClaimable`
   ignoram run com `notBefore` no futuro. O evento "Tentativa N de M" diz o motivo e quando volta.
   Override em Firestore igual ao `stageSettings`: `board.flowSettings = { maxStageRetries?, autoResolveConflicts? }`,
   `PATCH /boards/[id]/flow-settings` (guard de board, papel `admin`), e `effectiveLimits(board)` aplica o
   override sobre o `board.yml`. `BoardDTO` traz os valores efetivos e a origem (`yml` ou `board`).
5. **Quem está com a vez.** Na promoção, a run grava e o card recebe `activeRun = { id, phase, runnerName,
   claimedAt, startedAt }`, com `phase ∈ "waiting_runner" | "running"`. O claim muda para `running` e
   grava o nome do runner (uma escrita no card, já dentro da transação do claim). Função pura no contrato:
   `cardTurn(card) → "runner" | "waiting_runner" | "you" | "none"` (`you` = `pendingAsk`, `failed`, aprovação
   pendente ou PR pronta para merge). O app só lê isso.
6. **Conflito automático.** `board.yml` ganha `pullRequest.autoResolveConflicts` (padrão `true`), com
   override em `flowSettings`. No `pull-request-sync`, quando a mergeabilidade passa a `conflict`, o card
   não tem run ativa e ainda não houve tentativa para aquele `headSha` (guardar
   `pullRequest.conflictAttemptSha`), a API dispara a ação `resolve_conflicts` que já existe. Falha não
   redispara para o mesmo `headSha`.
7. **Menos conflito no caminho.** Em `.claude/rules/board-mode.md` §3 e no trecho do `kit/`: no começo de
   `/develop`, `/review` e `/test`, depois do `git pull --ff-only`, rodar `git fetch origin <base>` e
   `git merge --no-edit origin/<base>`; se houver conflito, resolver quando for trivial (lockfile, docs,
   índices) e, senão, `git merge --abort` e seguir, registrando em "Pendências".
8. Testes: contrato (`cardTurn`, `isRetryableFailure`, backoff, schema do claim), API (claim filtrando por
   `kinds`, `rejected` → `runner_outdated`, flow-settings route, auto-conflito sem loop), runner (corpo do
   claim, saída `rejected`).

### Frente B: notificações (SDK + API + app + i18n)

1. Restaurar a central a partir do histórico (`git show b1f02d2^:<arquivo>`, idem `2fa5a69^`, `0316fa5^`,
   `138f2b5^`), adaptando ao repo atual: coleção `notification` (TTL 90 dias em `expiresAt`, `dedupeKey`),
   rotas `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/[id]/read`,
   `POST /notifications/read-all`, SDK `notification`, `NotificationsBell` no `Navbar`
   (antes do `ModeToggle`), lista em `Popover`. Reverter o teste que garante a ausência do índice em
   `apps/api/__tests__/firestoreIndexes.test.ts` e a nota de limpeza em `docs/PRE-PRODUCTION.md`.
2. Tipos (`NOTIFICATION_TYPES` no SDK): `stage_failed`, `stage_finished`, `waiting_input`, `card_moved`,
   `retry_scheduled`, `pr_opened`, `pr_conflict`, `pr_merged`, `discovery_finished`, `cycle_finished`.
   Payload com `boardId`, `boardName`, `cardSlug`/`discoveryId`/`cycleId`, `stageKey` e link relativo.
3. Emissão num ponto só: `emitBoardNotification(event)` chamado a partir de `recordEvent`
   (`apps/api/(shared)/lib/card-events.ts`) para os tipos de evento de card, e dos pontos de término de
   descoberta e ciclo. Nunca derruba a operação principal (`emitNotificationQuietly`). Destinatários:
   membros do board cujas preferências aceitam o tipo; `dedupeKey` por `runId` + tipo.
4. Preferências por pessoa em `user.preferences.notifications = { [type]: boolean, browser: boolean }`
   (schema `account.schema.ts`, tipo do SDK, aba nova "Notificações" em `AccountTabs`). Padrão ligado:
   `stage_failed`, `waiting_input`, `pr_opened`, `pr_conflict`, `discovery_finished`, `cycle_finished`;
   desligado: `stage_finished`, `card_moved`, `retry_scheduled`, `pr_merged`.
5. Aviso do navegador: com `browser` ligado e permissão concedida (botão na aba de preferências pede a
   permissão), quando a contagem de não lidas sobe no polling, mostrar `new Notification(título, { body })`
   das novas, com clique levando ao link. Sem service worker.
6. Testes: mapper, repositório, rotas, emissão filtrando por preferência, hook de contagem, sino.

### Frente C: artefatos visuais (contrato + API + app + instruções dos agentes)

1. Rota `POST /agent/artifacts` (multipart, `requireAgentApi`, escopo do card da run): campos `file`,
   `stage`, `label` opcional. Aceita png, jpeg e webp até 3 MiB, no máximo 12 por etapa. Grava no Storage
   com `putObject` em `boards/<boardId>/cards/<cardId>/<runId>/<n>.<ext>` e registra evento `artifact` com
   `{ kind: "image", storagePath, contentType, label }` (o evento atual de arquivo commitado vira
   `kind: "file"` por padrão).
2. DTO: eventos `artifact` de imagem trazem `previewUrl` (`signReadUrl`, 1 h). `CardDTO` ganha
   `coverImage` (a imagem mais recente do card) com URL assinada, calculada só quando o card tiver imagem.
3. App: `CardArtifacts` mostra miniaturas com o `label`, abrindo em `Dialog` em tamanho cheio; a visão
   Lista (`BoardListView`) mostra a miniatura de `coverImage` à esquerda da linha. Sem imagem, nada muda.
4. Instruções: `.claude/agents/analista-qa.md`, `.claude/commands/test.md`, `.claude/rules/board-mode.md`
   §4 e o trecho do `kit/`: toda etapa `/test` de mudança visual envia ao menos um print por tela tocada
   (claro e escuro), com
   `curl -sf -H "Authorization: Bearer $KANBAN_RUN_TOKEN" -F file=@<png> -F stage=<etapa> -F label="<tela>" "$KANBAN_API_URL/agent/artifacts"`.
   Fora do modo board, nada muda.
5. Testes: schema, rota (tipo, tamanho, escopo, limite por etapa), mapper com `previewUrl`, miniatura na
   lista.

### Frente D: UI do fluxo (app + i18n), depois da A

1. **Selo de runners no `Navbar`:** `useListRunners({ poll: true })` (15 s); mostra "N online · M em uso"
   com ponto verde/âmbar/cinza; `Popover` lista cada runner (nome, online, o que está rodando com link para
   o card) e, sem nenhum online, o comando `agent-board-runner start`. No celular, só o ícone com o número.
2. **Vez de quem, no card e no detalhe:** `CardStateBadge`/`CardStatusBadges` usam `cardTurn`:
   "Esperando runner" (relógio, sem pulse), "Rodando em <runner>" (pulse), "Sua vez" (destaque). No
   detalhe, uma faixa "O que acontece agora" com uma frase por estado (ex.: "Você respondeu. O runner pega a
   próxima etapa em até 30 s." / "Nenhum runner online: inicie um com `agent-board-runner start`.").
3. **Abas do board:** corrigir a barra vertical (`overflow-y-hidden` e sublinhado em `bottom-0`); no
   celular, rolar a aba ativa para a vista e mostrar um degradê nas bordas quando houver mais abas.
4. **Configuração:** caixa de ajuda (`Alert`, variante neutra) no topo de cada seção, explicando o que a
   seção faz e onde se configura (yml vs tela); seção nova "Fluxo" com `maxStageRetries` (0–3) e
   `autoResolveConflicts` (`PATCH flow-settings`), mostrando os demais limites do yml só para leitura.
5. **Descobertas:** `DiscoveryNotices` mostra `failureSummary`; com `endReason "runner_outdated"`, o texto
   pede para atualizar o runner.

## Critérios de saída

`pnpm check`, `pnpm --filter <ws> typecheck` e `pnpm test` dos workspaces tocados verdes; nenhuma string de
UI fora do dicionário; toda rota nova com guard e Zod; contrato como fonte única dos tipos novos.
