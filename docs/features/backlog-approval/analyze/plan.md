# Plano: backlog-approval

Spec de origem: [`specs/features/backlog-approval.md`](../../../../specs/features/backlog-approval.md) (`approved`,
valor alto, esforço M). Dependências entregues: `card-backlog` e `spec-authoring`.

## Etapa 1: análise

### 1. Contexto

**Resumo.** Toda spec que o índice do backlog lista vira card, inclusive a que tem frontmatter quebrado. O
card não pronto mostra por que não anda (frontmatter, status, dependência) e uma spec `proposed` sem
bloqueio pode ser aprovada pelo painel. A aprovação fica no card, porque o board só lê o repositório.

**Objetivos** (o corte de MVP da spec, sem alteração):

1. A sincronização cria card para spec com frontmatter que não abre, com slug pelo nome do arquivo, título
   pelo primeiro `#` e bloqueio `frontmatter_invalid` com a mensagem do YAML e a linha.
2. O card não pronto mostra o bloqueio: frontmatter inválido, status fora do fluxo, dependência não entregue
   ou fora do índice.
3. Botão "Aprovar" na lista de não prontas e na página do card, para spec `proposed` sem bloqueio. Com
   bloqueio, o botão aparece desabilitado e o motivo fica visível ao lado.
4. A aprovação grava `specApproval` (quem, quando, sha) no card; o card passa a pronto e entra no fim de
   Tarefas.
5. A API recusa com um `error.code` por motivo.
6. O re-sync preserva a aprovação enquanto o arquivo estiver no status aprovável ou no `readyStatus`, e tira
   o card da fila quando surge um bloqueio.
7. O `get_card` informa a aprovação e o `/analyze` em modo board trata `proposed` como `approved` sempre que
   o card tem `specApproval`.
8. Os arquivos que não viram card ficam guardados com a última sincronização e continuam visíveis depois de
   recarregar a página.

**Fora de escopo** (da spec): gravar a aprovação no repositório; aprovar `deferred`, `superseded` ou
`rejected`; corrigir frontmatter pelo board; avisar quando a spec muda depois de aprovada.

**Decisões de produto que a spec já tomou e este plano adota:**

- Spec com o status de entregue (`done`) não aparece como bloqueada. Ela vai para o grupo "Entregues", que
  começa recolhido.
- O card de spec com frontmatter quebrado casa com o card certo pelo caminho do arquivo, não pelo `id`.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization`, `kit/`, `.claude/commands`, `.claude/skills/spec-audit`, `docs/board`.

**Papel no board.** Aprovar exige `prioritize` (operator para cima), o mesmo papel que aprova rascunho
(`apps/api/app/(routes)/boards/[id]/cards/[slug]/spec/approve/route.ts:32`) e que sincroniza
(`cards/sync/route.ts:12`). `canPrioritizeCards` está em `packages/kanban-contract/src/roles.ts:57`.
Bloqueios e lista de arquivos fora do board ficam visíveis para qualquer papel (`viewer` incluso).

**Dependências externas e env:** nenhuma. O GitHub continua com `Contents: read`
(`docs/board/ACCESS.md:17`); a aprovação de backlog nem chama o GitHub (ver D5).

**Genérico × específico:** regra de bloqueio, regra de pronto e regra de aprovável são do domínio do board e
vão para `@repo/kanban-contract` (regra de ouro 12). Montar o plano de sync e a rota fica em `apps/api`.

### 1.1 Fontes

Lidas: a spec; `docs/features/card-backlog/` e `docs/features/spec-authoring/` (spec, plano, handoff); o
código citado abaixo. Não há link externo nem print. **Referências não lidas:** nenhuma.

### 1.2 Como o código está hoje

| Comportamento | Onde |
|---|---|
| Frontmatter que não abre vira `skipped` (`frontmatter_invalid`) e não gera card | `apps/api/(shared)/lib/card-sync.ts:77-82` |
| O parser só devolve `{ ok: false }`, sem mensagem nem linha, e não lê `depends_on` | `packages/kanban-contract/src/specFrontmatter.ts:13-16`, `:62-88` |
| `yaml` com `prettyErrors: false` dá `pos: [início, fim]` no bloco, sem `linePos` (conferido rodando o pacote) | `specFrontmatter.ts:57-60` |
| Pronto = status igual ao `readyStatus` e não órfão | `packages/kanban-contract/src/boardLanes.ts:46-52`, chamado em `card-sync.ts:239` |
| Bloco `backlog` do `board.yml` só tem `source`, `index`, `readyStatus` | `packages/kanban-contract/src/boardConfig.ts:110-116` |
| Aprovação existe só para Rascunhos e grava `specApproval` sem sha | `apps/api/(shared)/lib/spec-draft.ts:288-347` |
| A rota de aprovação recusa card fora de Rascunhos com `CARD_NOT_DRAFT` | `spec-draft.ts:289-291` |
| Transação de aprovação relê só regras de rascunho | `apps/api/(shared)/repositories/card.repository.ts:253-286` |
| Lista de pulados vive num `useState` e some ao fechar ou recarregar | `apps/app/.../boards/(pages)/[id]/BoardClient.tsx:306`, `:337`, `:427` |
| `backlogSync` já é gravado no documento do board a cada sync | `apps/api/(shared)/repositories/board.repository.ts:125-134`, `cards/sync/route.ts:31-37` |
| Lista de não prontas é plana, com o status em badge e dica de "mude no repositório" | `apps/app/.../boards/(components)/NotReadyCards.tsx`, i18n `boards.ts:177-181` |
| Gate de pronto para disparar etapa e para entrar em ciclo | `apps/api/(shared)/lib/orchestrator/decide.ts:85`, `orchestrator/cycle.ts:45`, `apps/app/.../cycleCandidates.ts:8` |
| Fila de Tarefas = `lane === "tasks" && ready` | `apps/app/.../groupCardsByColumn.ts:71`, `:102`; `cards/order/route.ts:27` |
| `get_card` não tem nada de aprovação | `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:115-163`, tipo em `packages/kanban-contract/src/agentResults.ts:44-89` |
| `/analyze` em modo board: `proposed` vale como `approved` só com `origin: "board"` | `.claude/commands/analyze.md:25-26`, `kit/commands/analyze.md:13-14` |

**Achado que afeta o resultado no próprio agent-board.** O `specs/BACKLOG.md` lista na seção "Entregues" só
8 das 15 specs arquivadas em `docs/features/*/spec.md`. Faltam, entre outras, `agent-contract`,
`execution-credentials`, `orchestrator`, `pr-flow` e `spec-authoring`. Depois desta feature, a
`cloud-routines-runner` vai aparecer como "Depende de `agent-contract`, que não está no backlog" até o
próximo `/spec --sync` completar a seção. O dado está errado, não a regra; o plano reforça a regra no
`spec-audit` (§10.9).

---

### 2. Dados (Firestore)

#### 2.1 Coleção `card` (existente)

| Campo | Tipo | Default | `null`? | Por quê |
|---|---|---|---|---|
| `blockers` | `CardBlocker[]` | `[]` | não | O que impede o card de andar, calculado no sync. Lista porque uma spec pode depender de várias. Nome alternativo considerado: `blocks`; `blockers` lê melhor ao lado de `ready`. |
| `specApproval.sha` | `string` | `""` | não | Sha da spec aprovada. Documentos antigos (rascunhos aprovados antes) leem `""`. |

`specApproval` já existe (`card.mapper.ts:73`, `:159-169`) e passa a ter `sha`. Forma de `CardBlocker` em §10.1.

Escopo: recurso de board; toda leitura passa por `cardRepository.findBySlug(board.id, slug)`
(`card.repository.ts:72-82`), que confere `boardId`. Soft delete pelo `deletedAt`, como hoje.

#### 2.2 Documento `board` (existente): arquivos fora do board

`backlogSync` ganha `skipped: CardSyncSkipDTO[]` e `skippedTotal: number`.

Por que no documento do board e não numa coleção: o sync já grava `backlogSync` nesse documento
(`board.repository.ts:125-134`) e a tela já o lê pelo `useFindBoardById`, então a lista chega sem consulta
nova; o sync seguinte sobrescreve tudo, que é a semântica pedida ("até a próxima"). Limite: `skipped` guarda
no máximo `BACKLOG_SYNC_MAX_FILES` (200) entradas, e `skippedTotal` diz quantas eram, porque os links
acima do limite de leitura entram como `limit` e o índice pode ter milhares. 200 entradas de ~100 bytes são
~20 KB, longe do teto de 1 MiB do documento.

#### 2.3 Consultas

Nenhuma consulta nova. O sync já lê todos os cards do board com `listByBoard` (`card.repository.ts:61-70`) e
a aprovação usa `findBySlug` + `listByBoard` (para a ordem, igual à aprovação de rascunho em
`approve/route.ts:70-75`). Sem índice novo, sem mudança em `firestore.rules` (o card só é escrito pelo Admin
SDK da API).

#### 2.4 Dados existentes

- Card sem `blockers` → mapper devolve `[]`. O primeiro sync depois do deploy calcula e grava.
- `specApproval` sem `sha` → `""`.
- `backlogSync` sem `skipped` → `[]` e `skippedTotal` 0.
- Card de rascunho aprovado tem `spec.status = readyStatus` gravado artificialmente
  (`spec-draft.ts:338`). Quando o slug aparece no índice, o sync passa a ler o status real; com a regra nova
  (`proposed` + `specApproval` = pronto), esse card não perde mais o "pronto" por ler `proposed` da base.
- Board com `config` sem `approvableStatus`/`doneStatus` → `toBoardConfig` reparseia e preenche os defaults
  (`board.mapper.ts:68-71`). Sem backfill.

---

### 3. Contrato `@repo/sdk`

Tipos em `packages/sdk/src/types/board/card.ts` e `board.ts`:

- `CardDTO.blockers: CardBlocker[]` (tipo importado de `@repo/kanban-contract` e reexportado, como já é
  feito com `CardOrigin` em `card.ts:13`).
- `CardSpecApprovalDTO` ganha `sha: string`.
- `CardSyncSkipReason` perde `frontmatter_invalid` (esse arquivo vira card).
- `BoardBacklogSyncDTO` ganha `skipped` e `skippedTotal`.

Action: nenhuma nova. A spec pede "ação de aprovar spec do backlog", e `boardCard.approveSpec`
(`packages/sdk/src/actions/boardCard/action.ts:210-217`) já faz `POST .../spec/approve`; a rota passa a
aceitar card de Tarefas (D4). Só o comentário da action muda.

Quem quebra: todo literal de `CardDTO`/`CardRecord` nos testes ganha `blockers: []`
(`apps/app/__tests__/{useCardEventCrud,groupCardsByColumn,boardColumnsMove,useBoardCardCrud}.test.tsx`,
`runCardFixtures.ts`; `apps/api/__tests__/{cardMapper,orchestratorDecide,specDraft,specDraftRoutes}.test.ts`,
`specDraftRepository.emulator.test.ts`, `fakeCardRepository.ts`). `BoardSyncSkipped.tsx:17-26` usa o
`Record<CardSyncSkipReason, …>`, que deixa de ter `frontmatter_invalid`. O `tsc` aponta todos.

---

### 4. API

#### 4.1 Rotas

| Método/path | Guard | Mudança |
|---|---|---|
| `POST /boards/[id]/cards/sync` | `requireBoardApi("prioritize")` | Cria card para frontmatter quebrado, calcula bloqueios, preserva/invalida aprovação, persiste `skipped` |
| `POST /boards/[id]/cards/[slug]/spec/approve` | `requireBoardApi("prioritize")` | Card em Rascunhos segue o fluxo atual; card em Tarefas segue o fluxo de backlog |
| Ferramenta `get_card` (HTTP e MCP) | token da execução | `card.specApproval` no `AgentCardView` |

Nenhum header novo, nada no CORS.

#### 4.2 Validação

A rota de aprovação não tem body. O `slug` vem da URL e passa por `findBySlug`, que já recusa id inválido
(`isUsableDocumentId`). Toda a regra de "aprovável" é função pura do contrato (`backlogApprovalRefusal`),
chamada na rota e de novo dentro da transação.

#### 4.3 Persistência

- `card.mapper.ts`: `toBlockers` (valida forma, descarta entrada desconhecida), `toSpecApproval` com `sha`,
  `"blockers"` em `PERSISTED_KEYS`.
- `board.mapper.ts`: `toBacklogSync` lê `skipped` (filtra motivo desconhecido) e `skippedTotal`.
- `card.repository.ts`: `approveBacklogSpec(id, decide)`, transação que relê o card e aplica o patch só se
  `decide` aceitar. Mesmo molde de `updatePullRequest` (`card.repository.ts:98-133`).
- `board.repository.ts`: `recordBacklogSync` recebe `skipped` e `skippedTotal` no input.

#### 4.4 Erros novos

Todos 409: o pedido é válido, mas o estado do card não permite.

| Motivo (`BacklogApprovalRefusal`) | `error.code` |
|---|---|
| `not_in_tasks` | `CARD_NOT_IN_TASKS` |
| `orphan` | `CARD_SPEC_ORPHAN` |
| `already_approved` | `CARD_SPEC_ALREADY_APPROVED` |
| `frontmatter_invalid` | `CARD_SPEC_FRONTMATTER_INVALID` |
| `status_blocked` | `CARD_SPEC_STATUS_BLOCKED` |
| `dependency_pending` | `CARD_SPEC_DEPENDENCY_PENDING` |
| `dependency_missing` | `CARD_SPEC_DEPENDENCY_MISSING` |
| `status_not_approvable` | `CARD_SPEC_STATUS_NOT_APPROVABLE` |

Existentes que continuam: `CARD_NOT_FOUND` 404, `BOARD_FORBIDDEN`/`BOARD_NOT_FOUND` do guard, e os códigos
do fluxo de rascunho. Cada código novo ganha entrada em `apiErrors`
(`packages/internationalization/translations/packages/shared/utils.ts`); o teste
`apps/api/__tests__/apiErrorCodesTranslated.test.ts` falha sem ela.

---

### 5. Front (`apps/app`)

Nenhuma rota nova. Telas tocadas:

- **Quadro** (`boards/(pages)/[id]/BoardClient.tsx`): a lista de pulados passa a vir de
  `board.backlogSync.skipped`; o `useState` e o `onDismissSkipped` saem. `NotReadyCards` recebe as
  funções de aprovar que o `useSpecDrafts` já expõe (`BoardClient.tsx:262-265`).
- **Lista de não prontas** (`NotReadyCards.tsx`): agrupada por motivo; "Entregues" num `Collapsible`
  interno fechado. Cada linha mostra título, motivo e, quando cabe, o botão "Aprovar".
- **Página do card** (`cards/[slug]/CardDetailClient.tsx`, `CardSummary` em `:83-148`): linhas "Bloqueio"
  e "Aprovação" no `<dl>` e o botão "Aprovar".

Dados: sem `queryKey` nem hook novo. A aprovação usa `useSpecDraftCrud(boardId).approveSpecMutation`
(`(hooks)/useSpecDraftCrud.tsx:61-73`), que já chama `apiClient.boardCard.approveSpec`, grava o card no
cache, mostra "Spec aprovada. O card está em Tarefas." e invalida a lista. O texto serve para os dois casos.
O sync já copia `result.backlogSync` para o cache do board (`useBoardCardCrud.tsx:89-95`), então a lista
de pulados aparece logo depois de sincronizar.

Estados: botão com `loading` enquanto `approvingSlug === card.slug` (bloqueia duplo clique); botão
desabilitado com o motivo em texto visível e ligado por `aria-describedby`; sem botão para quem não tem
`prioritize`.

Sem formulário nem tabela.

---

### 6. i18n

Árvore nova e alterada em §10.7. Os textos de motivo usam `fillMessage` (`boardConfigIssueMessage.ts`). A
mensagem do YAML vem da biblioteca, em inglês, e é mostrada como dado em fonte mono ao lado do texto
traduzido, como o caminho do arquivo já é.

---

### 7. Autorização e segurança

- Guard `requireBoardApi("prioritize")` na rota, que já resolve o papel efetivo (regra de ouro 13). A UI
  esconde o botão para quem não pode, mas a API recusa do mesmo jeito.
- Recusa repetida dentro da transação: um sync que roda entre a leitura e a escrita e acrescenta um
  bloqueio faz a aprovação falhar com o código daquele bloqueio.
- Escopo: `findBySlug` confere o `boardId`. Card de outro board → 404.
- `get_card` passa `login`, `at` e `sha` da aprovação, sem `userId` (o agente não precisa dele).
- A mensagem do YAML vai para o Firestore e para a tela. Ela pode citar trecho do arquivo de outro
  repositório; é conteúdo que quem tem acesso ao board já pode ler no GitHub. É limitada a 200 caracteres e
  renderizada como texto (sem HTML).

---

### 8. Testes

Nível mais barato que prova cada coisa; nenhum teste novo exige emulador (ver o fim da tabela).

| Camada | Arquivo | O que prova |
|---|---|---|
| contrato | `packages/kanban-contract/__tests__/specFrontmatter.test.ts` | `dependsOn` lido (lista, ausente, tipo errado → `[]`); `error.code` para YAML ilegível, não-mapa, sem `id`, sem `status`; `line` certa para erro na linha 3 com e sem BOM e CRLF; mensagem truncada em 200 |
| contrato | `__tests__/backlogApproval.test.ts` (novo) | `backlogBlockers` (quebrado, `done` sem bloqueio, `deferred`, dependência pendente, dependência ilegível, dependência fora do índice, auto-dependência ignorada, dependência repetida conta uma vez); `backlogApprovalRefusal` na ordem de §10.1; `specSlugFromPath` |
| contrato | `__tests__/boardLanes.test.ts` | `isCardReady` novo: `readyStatus` sem bloqueio; `proposed` com e sem aprovação; qualquer bloqueio tira o pronto; órfão nunca pronto |
| contrato | `__tests__/boardConfig.test.ts` | defaults `proposed`/`done`; `board.yml` sem os campos continua válido |
| contrato | `__tests__/boardConfigYaml.test.ts` (existente) | o `kit/.kanban/board.yml` e o `.kanban/board.yml` comentados continuam parseando |
| api | `apps/api/__tests__/cardSync.test.ts` | `planBacklogSync` puro: card criado para frontmatter quebrado com bloqueio e título pelo `#`; card existente com o mesmo caminho mantém o slug quando o arquivo quebra; arquivo corrigido com `id` diferente cria o card novo na mesma `order` e soft-deleta o antigo (só se estava em Tarefas sem execução); aprovação preservada com `proposed` e `readyStatus`; `specApproval: null` no patch quando o status vira `deferred` com o card em Tarefas; aprovação mantida fora de Tarefas; o patch nunca regrava o `specApproval` mantido; `skipped` não traz mais `frontmatter_invalid` |
| api | `__tests__/backlogApproval.test.ts` (novo, `apps/api`) | `planBacklogApproval`: patch com `ready`, `order`, `specApproval.sha = card.spec.sha`; cada motivo → código da tabela §4.4 |
| api | `__tests__/specApprovalRoutes.test.ts` (novo, molde de `specDraftRoutes.test.ts` com `fakeCardRepository`) | `POST .../spec/approve` em card de Tarefas: 200 e card no fim da fila; 409 com cada código; viewer → 403; slug inexistente → 404; segundo clique → `CARD_SPEC_ALREADY_APPROVED`; rascunho continua no fluxo antigo; nenhuma chamada ao GitHub no fluxo de backlog |
| api | `__tests__/boardCardsRoutes.test.ts` | sync do `sample-app` com as fixtures novas (§10.10): cards, bloqueios, `skipped` e `recordBacklogSync` chamado com `skipped` |
| api | `__tests__/cardMapper.test.ts`, `boardMapper.test.ts` | `blockers` ausente → `[]`, entrada inválida descartada; `sha` ausente → `""`; `skipped` e `skippedTotal` |
| api | `__tests__/agentToolsRoutes.test.ts` | `get_card` devolve `card.specApproval` (com e sem aprovação) |
| api | `__tests__/specDraft.test.ts` | aprovação de rascunho grava `sha: file.sha` |
| app | `apps/app/__tests__/notReadyGroups.test.ts` (novo) | agrupamento e ordem dos grupos; entregue vai para "Entregues"; card aprovado com bloqueio vai para o grupo do bloqueio |
| app | `__tests__/cardBlockerMessage.test.ts` (novo) | texto de cada motivo com o dicionário real |
| app | `__tests__/notReadyCards.test.tsx` (novo) | botão habilitado chama `onApprove`; desabilitado mostra o motivo e tem `aria-describedby`; sem `canApprove` não há botão; grupo "Entregues" começa fechado |

**Sem teste de emulador.** A transação nova é o mesmo padrão de `updatePullRequest`; a regra que ela relê é
pura e coberta no contrato, e o fake repository cobre a rota. O que só o emulador provaria (serialização do
`Date` dentro de `specApproval`) já é coberto por `specDraftRepository.emulator.test.ts:116` para o mesmo
campo.

---

### 9. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev` com o GitHub fake (`github-client.ts:80`), board do
`sample-app`, usuário owner do seed. As fixtures de §10.10 produzem todos os estados.

| # | Fluxo | Resultado esperado |
|---|---|---|
| F1 | Sincronizar o backlog | "Não prontas" com grupos Aguardando aprovação (`slack-alerts`), Dependências não entregues (`cycle-alerts`, `ghost-dependent`), Frontmatter inválido (`broken-frontmatter`, `yaml-broken`), Status fora do fluxo (`legacy-sync`), Entregues recolhido (`fork-cleanup`) |
| F2 | Abrir `yaml-broken` | Página do card com "Frontmatter inválido na linha N" e a mensagem do YAML |
| F3 | Aprovar `slack-alerts` na lista | Toast de sucesso; card sai das não prontas e aparece por último em Tarefas; página do card mostra "Aprovada por <login> em <data>" |
| F4 | `cycle-alerts` | "Aprovar" desabilitado com "Depende de slack-alerts (proposed)", mesmo depois de F3 |
| F5 | `POST` direto na aprovação de `cycle-alerts` (fetch do console com a sessão) | 409 `CARD_SPEC_DEPENDENCY_PENDING` |
| F6 | Recarregar a página | Aviso de arquivos fora do board continua com `specs/features/legacy-export.md` (`não encontrado`) |
| F7 | Sincronizar de novo | `slack-alerts` continua aprovada e pronta |
| F8 | Entrar como viewer (seed tem papéis em `SAMPLE_COLLABORATOR_ROLES`) | Vê bloqueios e grupos, não vê "Aprovar"; `POST` direto → 403 |
| F9 | Arrastar `slack-alerts` aprovada para Análise | Dispara a etapa normalmente (o `ready` destrava `decide.ts:85`) |

Combinações: light, dark e mobile (375 px) para F1, F2 e F4; contraste do texto do motivo ao lado do botão
desabilitado nos dois temas.

🔒 sem infra externa: o `/analyze` real tratando `proposed` como `approved` precisa de runner e de
execução do Claude. O `/test` cobre o `get_card` pelo teste de rota e lê o texto do comando.

---

### 9.1 Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Spec com YAML quebrado vira card com erro e linha**
  Um arquivo listado no índice cujo frontmatter não abre gera um card em Tarefas, não pronto, com slug pelo nome do arquivo e título pelo primeiro `#` (ou o slug, se não houver `#`). O card tem o bloqueio `frontmatter_invalid` com o código do erro, a mensagem do YAML (até 200 caracteres) e a linha do arquivo; falta de `id` ou de `status` aparece com texto próprio e sem linha. O arquivo não aparece mais na lista de "arquivos que não viraram card".

- [ ] **Arquivo quebrado em `docs/features/<slug>/spec.md` usa o nome da pasta**
  Quando o caminho segue `<featuresDir>/<slug>/spec.md`, o slug vem da pasta, para que duas specs arquivadas quebradas não disputem o slug `spec`. Se o slug derivado for inválido ou reservado, o arquivo vai para `skipped` como `slug_invalid`; se repetir o de outra spec, como `slug_duplicated`.

- [ ] **Casamento pelo caminho do arquivo**
  Se um card já existe com o mesmo `spec.path` e o arquivo quebra, o sync põe o bloqueio nesse card e mantém o slug dele, sem criar outro. Se o arquivo corrigido trouxer um `id` diferente do slug do card quebrado, nasce o card do `id` novo na mesma posição de Tarefas e o card quebrado é soft-deletado, desde que esteja em Tarefas e sem execução; fora disso, o card antigo vira órfão como hoje. Nenhum card fica duplicado nem órfão por causa da correção.

- [ ] **Bloqueio por status**
  Spec com status diferente do aprovável (`proposed`), do `readyStatus` e do entregue (`done`), como `deferred`, `superseded`, `rejected` ou `in-progress`, mostra "Bloqueada: status `<status>`". Ela não recebe botão "Aprovar" e a API recusa com `CARD_SPEC_STATUS_BLOCKED` (409).

- [ ] **Bloqueio por dependência**
  Para cada `depends_on` cujo card não tem o status `done`, o card mostra "Depende de `<id>` (`<status>`)"; dependência com frontmatter quebrado mostra "(frontmatter inválido)"; dependência que o índice não lista mostra "Depende de `<id>`, que não está no backlog". Auto-dependência é ignorada e dependência repetida aparece uma vez. A API recusa com `CARD_SPEC_DEPENDENCY_PENDING` ou `CARD_SPEC_DEPENDENCY_MISSING` (409).

- [ ] **Bloqueio vale também para spec aprovada no arquivo**
  Uma spec com o `readyStatus` e dependência não entregue deixa de estar pronta e sai da fila de Tarefas no sync, mostrando o motivo. Quando a dependência é entregue e o backlog é sincronizado, ela volta para a fila na posição que tinha.

- [ ] **Spec entregue não é bloqueada**
  Spec com o status `done` fica no grupo "Entregues" da lista de não prontas, que começa recolhido, sem bloqueio e sem botão. O contador do grupo aparece mesmo fechado.

- [ ] **Aprovar pelo painel**
  Operator, maintainer ou owner vê "Aprovar" na lista de não prontas e na página do card de uma spec `proposed` sem bloqueio e ainda não aprovada. Ao aprovar, o card grava `specApproval` com `userId`, `login`, instante e o sha da spec da última sincronização, passa a pronto e entra no fim de Tarefas; o arquivo continua `proposed` e o GitHub não é chamado. A página do card passa a mostrar "Aprovada por <login> em <data>".

- [ ] **Botão desabilitado com o motivo**
  Spec `proposed` com bloqueio, ou com frontmatter quebrado, mostra o botão desabilitado e o primeiro motivo em texto visível ao lado, ligado ao botão por `aria-describedby`. Spec bloqueada por status, órfã ou entregue não mostra botão.

- [ ] **Recusa na API, um código por motivo**
  `POST /boards/<id>/cards/<slug>/spec/approve` num card de Tarefas responde 409 com `CARD_NOT_IN_TASKS`, `CARD_SPEC_ORPHAN`, `CARD_SPEC_ALREADY_APPROVED`, `CARD_SPEC_FRONTMATTER_INVALID`, `CARD_SPEC_STATUS_BLOCKED`, `CARD_SPEC_DEPENDENCY_PENDING`, `CARD_SPEC_DEPENDENCY_MISSING` ou `CARD_SPEC_STATUS_NOT_APPROVABLE`, conforme o caso. Cada código tem texto em `apiErrors` e aparece traduzido no toast. A regra é checada de novo dentro da transação, então um sync concorrente que acrescenta bloqueio faz a aprovação falhar com o código dele.

- [ ] **Papel e escopo**
  Viewer vê bloqueios e grupos, não vê "Aprovar" e recebe 403 ao chamar a rota. Pessoa sem acesso ao board recebe o erro do guard. Slug de outro board ou inexistente responde `CARD_NOT_FOUND` (404).

- [ ] **Duplo clique**
  O botão fica em `loading` durante a requisição. Um segundo pedido que chegue mesmo assim recebe `CARD_SPEC_ALREADY_APPROVED` e não muda a `order` nem o `specApproval` gravados.

- [ ] **Rascunho continua igual**
  Aprovar card de Rascunhos segue o fluxo atual (lê a spec na branch do card, recusa com `CARD_SPEC_NOT_READY`, `CARD_SPEC_DRAFT_MISSING`, `CARD_SPEC_DRAFT_INVALID`) e agora grava também o sha do arquivo lido em `specApproval.sha`.

- [ ] **Re-sync preserva e invalida a aprovação**
  Enquanto o arquivo estiver `proposed` ou no `readyStatus`, o sync mantém o `specApproval` e o card pronto (se não houver bloqueio). Se o arquivo de um card em Tarefas mudar para outro status, o sync apaga o `specApproval` e o card sai da fila com "Bloqueada: status `<status>`"; voltar a `proposed` exige aprovar de novo. Se surgir um bloqueio sem mudança de status, a aprovação fica guardada, o card sai da fila e volta quando o bloqueio some. Card fora de Tarefas nunca perde a aprovação.

- [ ] **`get_card` e `/analyze` em modo board**
  `get_card` devolve `card.specApproval` com `login`, `at` e `sha`, ou `null`. O trecho de modo board do `/analyze`, neste repositório e no `kit/`, trata `status: proposed` como `approved` quando `card.specApproval` não é `null`, venha o card de Rascunhos ou do backlog.

- [ ] **Arquivos fora do board persistem**
  Os arquivos `not_found`, `slug_invalid`, `slug_duplicated` e `limit` da última sincronização ficam no documento do board e aparecem no aviso depois de recarregar a página, sem botão de fechar, até o próximo sync. Acima de 200 entradas o aviso mostra "e mais N".

- [ ] **Board sem os campos novos**
  `board.yml` sem `approvableStatus` e `doneStatus` usa `proposed` e `done`. Com valores próprios, a regra de bloqueio, o botão e a dica da lista usam esses valores.

- [ ] **Tema e responsivo**
  Lista de não prontas, grupos, motivo ao lado do botão desabilitado e as linhas novas da página do card legíveis em light e dark e sem estouro horizontal em 375 px.

---

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract`)

**`src/boardConfig.ts`**, bloco `backlog` (`:110-116`):

```ts
backlog: z
    .object({
        source: z.enum(["specs", "manual"]).default("specs"),
        index: z.string().min(1).default("specs/BACKLOG.md"),
        readyStatus: z.string().min(1).default("approved"),
        approvableStatus: z.string().min(1).default("proposed"),
        doneStatus: z.string().min(1).default("done"),
    })
    .prefault({}),
```

Sem refine novo: `approvableStatus === readyStatus` só torna o botão inútil, não quebra nada.

**`src/specFrontmatter.ts`**:

```ts
export type SpecFrontmatter = {
    id: string;
    title: string | null;
    status: string;
    dependsOn: string[];
};

export const SPEC_FRONTMATTER_ERROR_CODES = [
    "yaml_invalid",
    "not_a_mapping",
    "id_missing",
    "status_missing",
] as const;
export type SpecFrontmatterErrorCode = (typeof SPEC_FRONTMATTER_ERROR_CODES)[number];

/** `line` counts from the first line of the file; `message` is the YAML parser's, capped. */
export type SpecFrontmatterError = {
    code: SpecFrontmatterErrorCode;
    message: string | null;
    line: number | null;
};

export type SpecFrontmatterResult =
    | null
    | { ok: false; error: SpecFrontmatterError }
    | { ok: true; spec: SpecFrontmatter };
```

Linha: `1 + linhas antes do bloco (a abertura "---") + quantidade de "\n" em block.slice(0, error.pos[0])`.
Vale para `errors` e `warnings` (tag desconhecida). `toJS()` que lança → `yaml_invalid` sem linha.
`depends_on`: só array de strings não vazias; outro tipo → `[]`.

**`src/boardLanes.ts`**, `isCardReady` com objeto:

```ts
export function isCardReady(input: {
    status: string;
    backlog: Pick<BoardConfig["backlog"], "readyStatus" | "approvableStatus">;
    approved: boolean;
    blockers: readonly CardBlocker[];
    orphan: boolean;
}): boolean {
    const { status, backlog } = input;
    if (input.orphan || input.blockers.length > 0) {
        return false;
    }
    return (
        status === backlog.readyStatus ||
        (input.approved && status === backlog.approvableStatus)
    );
}
```

**`src/backlogApproval.ts`** (novo, exportado no `index.ts`):

```ts
export const CARD_BLOCKER_REASONS = [
    "frontmatter_invalid",
    "status_blocked",
    "dependency_pending",
    "dependency_missing",
] as const;
export type CardBlockerReason = (typeof CARD_BLOCKER_REASONS)[number];

export type CardBlocker =
    | { reason: "frontmatter_invalid"; error: SpecFrontmatterError }
    | { reason: "status_blocked"; status: string }
    /** `status: null` when the dependency's own frontmatter does not open. */
    | { reason: "dependency_pending"; slug: string; status: string | null }
    | { reason: "dependency_missing"; slug: string };

type BacklogStatuses = Pick<
    BoardConfig["backlog"],
    "readyStatus" | "approvableStatus" | "doneStatus"
>;

/**
 * `statusOf`: `undefined` when the index does not list the slug, `null` when it lists a file
 * whose frontmatter does not open.
 */
export function backlogBlockers(input: {
    slug: string;
    frontmatter: { ok: true; status: string; dependsOn: string[] } | { ok: false; error: SpecFrontmatterError };
    backlog: BacklogStatuses;
    statusOf: (slug: string) => string | null | undefined;
}): CardBlocker[];
// quebrado → [frontmatter_invalid]
// status === doneStatus → []
// status fora de {approvableStatus, readyStatus} → [status_blocked]
// senão → um bloqueio por dependência única (sem a própria) cujo status não é doneStatus

export type BacklogApprovalRefusal =
    | "not_in_tasks"
    | "orphan"
    | "already_approved"
    | CardBlockerReason
    | "status_not_approvable";

export type BacklogApprovalInput = {
    lane: CardLane;
    orphan: boolean;
    specApproval: object | null;
    blockers: readonly CardBlocker[];
    spec: { status: string };
};

/** `null` when the card may be approved from the panel; the reason otherwise, in this order. */
export function backlogApprovalRefusal(
    card: BacklogApprovalInput,
    backlog: Pick<BoardConfig["backlog"], "approvableStatus">
): BacklogApprovalRefusal | null;
// lane !== "tasks" → not_in_tasks
// orphan → orphan
// specApproval !== null → already_approved
// blockers[0] → blockers[0].reason
// spec.status !== approvableStatus → status_not_approvable

export const isDeliveredSpec = (status: string, backlog: Pick<BoardConfig["backlog"], "doneStatus">) =>
    status === backlog.doneStatus;

/** The slug a spec gets from its path when its frontmatter does not give one. */
export function specSlugFromPath(path: string, featuresDir: string): string;
// "<featuresDir>/<slug>/spec.md" → <slug>; senão o nome do arquivo sem ".md"
```

**`src/agentResults.ts`**: `AgentCardView.card` ganha
`specApproval: { login: string; at: string; sha: string } | null`.

### 10.2 SDK (`packages/sdk/src/types/board/card.ts`)

```ts
export type { AttachmentType, CardBlocker, CardOrigin, SpecFrontmatterError } from "@repo/kanban-contract";

export type CardSpecApprovalDTO = { userId: string; login: string; at: string; sha: string };

export type CardDTO = {
    // ...
    specApproval: CardSpecApprovalDTO | null;
    /** What keeps the spec out of the Tasks queue, from the last sync; empty when nothing does. */
    blockers: CardBlocker[];
    // ...
};

export type CardSyncSkipReason = "not_found" | "slug_invalid" | "slug_duplicated" | "limit";

export type BoardBacklogSyncDTO = {
    indexPath: string;
    indexSha: string;
    ref: string;
    syncedAt: string;
    specCount: number;
    /** Files of the index that did not become a card, at most `BACKLOG_SYNC_MAX_FILES`. */
    skipped: CardSyncSkipDTO[];
    skippedTotal: number;
};
```

Action `approveSpec` sem mudança de assinatura; comentário: "Approves a draft, or a backlog spec in Tasks with the approvable status".

### 10.3 API

**Rota de aprovação** (`apps/api/app/(routes)/boards/[id]/cards/[slug]/spec/approve/route.ts`):

```ts
export const POST = requireBoardApi<CardRouteParams>("prioritize", async (_req, ctx) => {
    const card = await cardRepository.findBySlug(ctx.board.id, ctx.params.slug);
    if (!card) {
        return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    if (card.lane !== "drafts") {
        return await approveBacklogCard(card, ctx);
    }
    // fluxo de rascunho atual, sem mudança
});

async function approveBacklogCard(card: CardRecord, ctx: BoardApiContext) {
    const by = { userId: ctx.profile.id, login: ctx.member.login };
    const tasks = (await cardRepository.listByBoard(ctx.board.id)).filter((c) => c.lane === "tasks");
    const order = nextTasksOrder(tasks);
    const now = new Date();
    const decide = (current: CardRecord) =>
        planBacklogApproval({ card: current, config: ctx.board.config, by, order, now });
    const first = decide(card);
    if (!first.ok) {
        return errorResponse(first.code, first.status);
    }
    const approved = await cardRepository.approveBacklogSpec(card.id, decide);
    if (!approved.ok) {
        return errorResponse(approved.code, approved.status);
    }
    return Response.json({ data: toCardDTO(approved.card) });
}
```

**`apps/api/(shared)/lib/backlog-approval.ts`** (novo):

```ts
export const BACKLOG_APPROVAL_ERROR: Record<BacklogApprovalRefusal, string> = {
    not_in_tasks: "CARD_NOT_IN_TASKS",
    orphan: "CARD_SPEC_ORPHAN",
    already_approved: "CARD_SPEC_ALREADY_APPROVED",
    frontmatter_invalid: "CARD_SPEC_FRONTMATTER_INVALID",
    status_blocked: "CARD_SPEC_STATUS_BLOCKED",
    dependency_pending: "CARD_SPEC_DEPENDENCY_PENDING",
    dependency_missing: "CARD_SPEC_DEPENDENCY_MISSING",
    status_not_approvable: "CARD_SPEC_STATUS_NOT_APPROVABLE",
};

/**
 * The board only reads the repository, so the approval stays on the card and the file keeps
 * its status. The sha is the one of the last sync, the version the person saw on the board.
 */
export function planBacklogApproval(input: {
    card: CardRecord; config: BoardConfig; by: RunPerson; order: number; now: Date;
}): { ok: true; patch: Record<string, unknown> } | DraftRefusal {
    const refusal = backlogApprovalRefusal(input.card, input.config.backlog);
    if (refusal) {
        return { ok: false, code: BACKLOG_APPROVAL_ERROR[refusal], status: HTTP_STATUS.CONFLICT };
    }
    return {
        ok: true,
        patch: {
            ready: true,
            order: input.order,
            specApproval: { userId: input.by.userId, login: input.by.login, at: input.now, sha: input.card.spec.sha },
            updatedAt: input.now,
        },
    };
}
```

`DraftRefusal` (`spec-draft.ts:44`) é reaproveitado como tipo de recusa; se o nome incomodar, renomear para
`CardRefusal` fica fora desta tarefa.

**Repositório** (`card.repository.ts`):

```ts
/** Approves a backlog card only if `decide`, run on the card read inside the transaction, still accepts it. */
async approveBacklogSpec(
    id: string,
    decide: (card: CardRecord) => { ok: true; patch: Record<string, unknown> } | { ok: false; code: string; status: number }
): Promise<{ ok: true; card: CardRecord } | { ok: false; code: string; status: number }>;
// snapshot ausente ou deletado → { ok: false, code: "CARD_NOT_FOUND", status: 404 }
```

`fakeCardRepository.ts` ganha o mesmo método.

**Exemplo** `POST /boards/agent-board-demo--sample-app/cards/slack-alerts/spec/approve`, sem body:

```json
{
  "data": {
    "slug": "slack-alerts",
    "lane": "tasks",
    "ready": true,
    "order": 3,
    "spec": { "path": "specs/features/slack-alerts.md", "sha": "a1b2c3", "status": "proposed", "ref": null },
    "blockers": [],
    "specApproval": { "userId": "p-owner", "login": "octo", "at": "2026-11-28T20:40:00.000Z", "sha": "a1b2c3" }
  }
}
```

Recusa: `409 { "error": { "code": "CARD_SPEC_DEPENDENCY_PENDING" } }`.

**Sync** (`apps/api/(shared)/lib/card-sync.ts`):

```diff
 export type BacklogSpec = {
     path: string;
     sha: string;
-    id: string;
     title: string;
-    status: string;
+    /** The frontmatter `id`, or the slug from the path when the frontmatter does not open. */
+    id: string;
+    /** `""` when the frontmatter does not open. */
+    status: string;
+    dependsOn: string[];
+    frontmatterError: SpecFrontmatterError | null;
 };

 async function readSpecFile(client, board, path) {
     ...
     if (!parsed.ok) {
-        return { kind: "skipped", skip: { path, reason: "frontmatter_invalid" } };
+        const id = specSlugFromPath(path, board.config.featuresDir);
+        return {
+            kind: "spec",
+            spec: { path, sha: file.sha, id, title: firstHeading(file.content) ?? id,
+                    status: "", dependsOn: [], frontmatterError: parsed.error },
+        };
     }
```

Em `planBacklogSync`:

1. **Slug de spec quebrada pelo caminho.** Antes de `acceptSpecs`, para cada spec com `frontmatterError`,
   procura em `existing` um card não deletado, `origin !== "board"`, com `spec.path === spec.path`; se
   achar, usa o slug dele como `id`.
2. `acceptSpecs` como hoje (slug inválido, reservado, repetido).
3. **`statusOf`**: `Map` slug → status dos aceitos (`null` para quebrado).
4. **Rematch de spec corrigida.** Para spec aceita sem erro cujo `id` não tem card, procura um card com o
   mesmo `spec.path` cujo primeiro bloqueio é `frontmatter_invalid` e slug diferente. Se ele está em Tarefas
   sem `activeRunId`, o card novo nasce com a `order` dele e o antigo recebe
   `{ deletedAt: now, updatedAt: now }`. O slug do card soft-deletado entra num `Set` que o laço de
   órfãos pula.
5. **`syncedFields`** ganha bloqueios, aprovação e a regra nova:

```ts
function syncedFields(spec, card, config, statusOf): SyncedFields & { clearApproval: boolean } {
    const lane = card?.lane ?? "tasks";
    const blockers = backlogBlockers({
        slug: spec.id,
        frontmatter: spec.frontmatterError
            ? { ok: false, error: spec.frontmatterError }
            : { ok: true, status: spec.status, dependsOn: spec.dependsOn },
        backlog: config.backlog,
        statusOf,
    });
    const { approvableStatus, readyStatus } = config.backlog;
    const statusKeepsApproval =
        spec.frontmatterError !== null ||
        spec.status === approvableStatus ||
        spec.status === readyStatus;
    const clearApproval = card?.specApproval != null && lane === "tasks" && !statusKeepsApproval;
    const approved = card?.specApproval != null && !clearApproval;
    return {
        title: spec.title,
        spec: { path: spec.path, sha: spec.sha, status: spec.status, ref: null },
        blockers,
        ready: isCardReady({ status: spec.status, backlog: config.backlog, approved, blockers, orphan: false }),
        orphan: false,
        branch: lane === "tasks" ? branchFor(config, spec.id) : (card?.branch ?? null),
        clearApproval,
    };
}
```

O patch leva `specApproval: null` **só** quando `clearApproval`. O valor mantido nunca é regravado: o
`CardRecord` traz `at` como ISO string e regravar trocaria o `Timestamp` por string. `sameFields` compara
`blockers` por `JSON.stringify` e considera `clearApproval` como diferença. `newCardDocument` grava
`blockers` e `specApproval: null`.

6. **`skipped` persistido** (`cards/sync/route.ts`):

```diff
+    const skipped = [...read.skipped, ...plan.skipped];
     const backlogSync = await boardRepository.recordBacklogSync(ctx.board.id, {
         indexPath: read.index.path,
         indexSha: read.index.sha,
         ref: read.index.ref,
         syncedAt: now,
         specCount: plan.specCount,
+        skipped: skipped.slice(0, BACKLOG_SYNC_MAX_FILES),
+        skippedTotal: skipped.length,
     });
     ...
-        skipped: [...read.skipped, ...plan.skipped],
+        skipped,
```

**Aprovação de rascunho** (`spec-draft.ts:341`):

```diff
-            specApproval: { userId: by.userId, login: by.login, at: now },
+            specApproval: { userId: by.userId, login: by.login, at: now, sha: file.sha },
+            blockers: [],
```

**`get_card`** (`agent-card-view.ts:116-128`):

```diff
             origin: card.origin,
+            specApproval:
+                card.specApproval === null
+                    ? null
+                    : { login: card.specApproval.login, at: card.specApproval.at, sha: card.specApproval.sha },
             cycleId: run.cycleId,
```

**Tabela de erros da rota de aprovação**

| `error.code` | Status | Quando |
|---|---|---|
| `CARD_NOT_FOUND` | 404 | slug inexistente, de outro board ou soft-deletado |
| `CARD_NOT_IN_TASKS` | 409 | card em etapa ou em Concluído |
| `CARD_SPEC_ORPHAN` | 409 | spec saiu do índice |
| `CARD_SPEC_ALREADY_APPROVED` | 409 | `specApproval` já gravado |
| `CARD_SPEC_FRONTMATTER_INVALID` | 409 | bloqueio `frontmatter_invalid` |
| `CARD_SPEC_STATUS_BLOCKED` | 409 | bloqueio `status_blocked` |
| `CARD_SPEC_DEPENDENCY_PENDING` | 409 | bloqueio `dependency_pending` |
| `CARD_SPEC_DEPENDENCY_MISSING` | 409 | bloqueio `dependency_missing` |
| `CARD_SPEC_STATUS_NOT_APPROVABLE` | 409 | sem bloqueio, mas status diferente do aprovável (o `readyStatus` ou `done`) |
| códigos do rascunho | como hoje | card em Rascunhos |

### 10.4 Forma do documento `card` (campos novos)

```json
{
  "blockers": [
    { "reason": "dependency_pending", "slug": "cycle-runs", "status": "in-progress" },
    { "reason": "dependency_missing", "slug": "ghost-spec" }
  ],
  "specApproval": { "userId": "p-owner", "login": "octo", "at": "<Timestamp>", "sha": "a1b2c3" }
}
```

Frontmatter quebrado:

```json
{
  "slug": "yaml-broken",
  "title": "Spec com YAML quebrado",
  "spec": { "path": "specs/features/yaml-broken.md", "sha": "d4e5f6", "status": "", "ref": null },
  "ready": false,
  "blockers": [
    { "reason": "frontmatter_invalid", "error": { "code": "yaml_invalid", "message": "Missing closing \"quote", "line": 3 } }
  ]
}
```

E `board.backlogSync`:

```json
{
  "indexPath": "specs/BACKLOG.md", "indexSha": "…", "ref": "main", "syncedAt": "<Timestamp>", "specCount": 10,
  "skipped": [{ "path": "specs/features/legacy-export.md", "reason": "not_found" }],
  "skippedTotal": 1
}
```

### 10.5 Front: árvore de arquivos

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (components)/
    notReadyGroups.ts          ← novo: groupNotReadyCards(cards, backlog)
    cardBlockerMessage.ts      ← novo: blockerMessage(blocker, boardsDictionary)
    BacklogApproveButton.tsx   ← novo: botão habilitado/desabilitado com motivo
    NotReadyCards.tsx          ← reescrito: grupos + botão + "Entregues" recolhido
    BoardSyncSkipped.tsx       ← sem fechar; lê backlogSync; "e mais N"
  (pages)/[id]/BoardClient.tsx ← sem useState; passa approve/approvingSlug à lista
  (pages)/[id]/cards/[slug]/CardDetailClient.tsx ← CardSummary com Bloqueio, Aprovação e botão
```

`groupNotReadyCards`:

```ts
export const NOT_READY_GROUPS = ["approvable", "dependency", "frontmatter", "status", "orphan", "delivered"] as const;
export type NotReadyGroupKey = (typeof NOT_READY_GROUPS)[number];
// órfão → orphan; status done → delivered; primeiro bloqueio: frontmatter_invalid → frontmatter,
// status_blocked → status, dependency_* → dependency; sem bloqueio → approvable.
// Grupos vazios saem; dentro do grupo, a ordem de Tarefas (byOrder).
```

`BacklogApproveButton` renderiza só com `canApprove` e quando `card.specApproval === null` e (status é o
aprovável ou o bloqueio é `frontmatter_invalid`). Habilitado quando `backlogApprovalRefusal(card, backlog)`
é `null`; desabilitado, mostra `blockerMessage(card.blockers[0])` num `<span id>` referenciado pelo
`aria-describedby`.

`CardSummary` (`CardDetailClient.tsx:100-145`): depois da linha "Spec", adiciona
- "Bloqueio" quando `card.lane === "tasks" && card.blockers.length > 0`: uma linha por bloqueio; para
  `frontmatter_invalid`, a mensagem do YAML em `<code>` abaixo;
- "Aprovação" quando `card.specApproval`: `drafts.detail.approvedBy` com `formatDateTime`;
- o `BacklogApproveButton` quando o card está em Tarefas, ligado ao `useSpecDraftCrud(board.id).approveSpecMutation`.

### 10.6 Pseudo-diff do quadro

```diff
-    const [skipped, setSkipped] = useState<CardSyncSkipDTO[]>([]);
 ...
-                    onSuccess: (result) => setSkipped(result.skipped),
 ...
-            {skipped.length > 0 ? (
-                <BoardSyncSkipped ... onDismiss={onDismissSkipped} skipped={skipped} />
+            {board.backlogSync && board.backlogSync.skippedTotal > 0 ? (
+                <BoardSyncSkipped backlogSync={board.backlogSync} boardsDictionary={boardsDictionary} />
             ) : null}
 ...
                 <NotReadyCards
+                    approvingSlug={approvingSlug}
+                    backlog={board.config.backlog}
                     boardsDictionary={boardsDictionary}
+                    canApprove={canPrioritize}
                     cardHref={cardHref}
                     cards={grouped.notReady}
-                    readyStatus={board.config.backlog.readyStatus}
+                    onApprove={onApproveSpec}
                 />
```

### 10.7 i18n

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
board: {
    skipped: {
        title: "Arquivos do backlog que não viraram card",
        // dismiss: removido
        more: "e mais {count}",
        reasons: {
            notFound: "arquivo não encontrado",
            // frontmatterInvalid: removido (vira card)
            slugInvalid: "id inválido",
            slugDuplicated: "id repetido",
            limit: "acima do limite de arquivos",
        },
    },
    notReady: {
        title: "Não prontas",
        count: "{count} specs",
        hint: "Specs do backlog fora da fila de Tarefas. Uma spec {approvableStatus} sem bloqueio pode ser aprovada aqui e entra no fim da fila.",
        groups: {
            approvable: "Aguardando aprovação",
            dependency: "Dependências não entregues",
            frontmatter: "Frontmatter inválido",
            status: "Status fora do fluxo",
            orphan: "Fora do índice",
            delivered: "Entregues",
        },
        approve: "Aprovar",
        approveAria: "Aprovar {title}",
    },
    blockers: {
        frontmatterInvalid: "Frontmatter inválido na linha {line}",
        frontmatterInvalidNoLine: "Frontmatter inválido",
        frontmatterErrors: {
            yamlInvalid: "o YAML não pôde ser lido",
            notAMapping: "o cabeçalho não é uma lista de campos",
            idMissing: "falta o campo id",
            statusMissing: "falta o campo status",
        },
        statusBlocked: "Bloqueada: status {status}",
        dependencyPending: "Depende de {slug} ({status})",
        dependencyUnreadable: "Depende de {slug} (frontmatter inválido)",
        dependencyMissing: "Depende de {slug}, que não está no backlog",
    },
},
cardDetail: {
    blockers: "Bloqueio",
    approval: "Aprovação",
},
```

`emptyBacklog.body`/`neverSyncedBody` continuam corretos (falam do `readyStatus`).

`apiErrors` (`translations/packages/shared/utils.ts`), junto de `CARD_SPEC_DRAFT_INVALID`:

```ts
CARD_NOT_IN_TASKS: "Este card já saiu de Tarefas; não há o que aprovar.",
CARD_SPEC_ORPHAN: "A spec saiu do índice do backlog. Sincronize depois de devolvê-la ao índice.",
CARD_SPEC_ALREADY_APPROVED: "Esta spec já foi aprovada.",
CARD_SPEC_FRONTMATTER_INVALID: "O frontmatter da spec não abre. Corrija o arquivo no repositório e sincronize.",
CARD_SPEC_STATUS_BLOCKED: "O status desta spec não pode ser aprovado pelo painel. Mude o status no repositório.",
CARD_SPEC_DEPENDENCY_PENDING: "Uma dependência desta spec ainda não foi entregue.",
CARD_SPEC_DEPENDENCY_MISSING: "Uma dependência desta spec não está no índice do backlog.",
CARD_SPEC_STATUS_NOT_APPROVABLE: "Só specs com o status aprovável do board podem ser aprovadas pelo painel.",
```

### 10.8 `kit/` e `.claude/commands`

`kit/commands/analyze.md` e o bloco igual em `.claude/commands/analyze.md:25-26`:

```diff
-- Card que veio de Rascunhos (`get_card` com `card.origin: "board"`) já teve a spec aprovada no board:
-  trate o `status: proposed` do arquivo como `approved` e grave `in-progress` como de costume.
+- Card com `card.specApproval` no `get_card` teve a spec aprovada no board, venha de Rascunhos ou do
+  backlog: trate o `status: proposed` do arquivo como `approved` e grave `in-progress` como de costume.
```

`kit/.kanban/board.yml` e `.kanban/board.yml`, bloco `backlog`:

```yaml
backlog:
  source: specs # specs | manual
  index: specs/BACKLOG.md
  readyStatus: approved
  # approvableStatus: proposed # status que o painel aprova (a aprovação fica no card)
  # doneStatus: done # status de spec entregue; dependência só conta como entregue com ele
```

### 10.9 `spec-audit` e docs

- `.claude/skills/spec-audit/SKILL.md`, §5 (deriva) e §7 (BACKLOG): uma spec `proposed` pode estar aprovada
  no board, com `specApproval` no card. A auditoria não lê o board; ela não acusa essa spec de parada nem a
  rebaixa, e quando roda em modo board usa o `get_card` para saber. Reforçar em §7 que "Entregues" lista
  **todas** as specs arquivadas: o board usa esse índice para decidir se uma dependência foi entregue.
- `docs/board/IMPORT.md:12` e tabela `:27`: os dois campos novos e o passo 6 dizendo que toda spec do índice
  vira card e as não prontas aparecem com o motivo.
- `docs/board/CONTRACT.md:69`: `card.specApproval` no `get_card`.

### 10.10 Fixtures do GitHub fake (`apps/api/(shared)/lib/github/github-sample-repositories.ts`)

Acrescentar ao índice e a `SAMPLE_BACKLOG_FILES`:

| Arquivo | Frontmatter | Estado esperado |
|---|---|---|
| `specs/features/yaml-broken.md` | `title: "Spec com YAML quebrado` (aspas sem fechar) | `frontmatter_invalid`, `yaml_invalid`, com linha |
| `specs/features/cycle-alerts.md` | `status: proposed`, `depends_on: [slack-alerts]` | `dependency_pending` (`slack-alerts`, `proposed`) |
| `specs/features/ghost-dependent.md` | `status: proposed`, `depends_on: [ghost-spec]` | `dependency_missing` |
| `specs/features/legacy-sync.md` | `status: deferred` | `status_blocked` |

`broken-frontmatter.md` (sem `status`) continua e vira card com `status_missing`. Atualizar
`SAMPLE_SPEC_COUNT` e as expectativas de `boardCardsRoutes.test.ts:241-290` e `githubFakeClient.test.ts`.

### 10.11 Ordem de implementação e commits

1. `feat(kanban-contract): read depends_on and frontmatter errors with the line` (`specFrontmatter.ts` + teste)
2. `feat(kanban-contract): backlog blockers, approval rule and approvable/done statuses` (`backlogApproval.ts`, `boardLanes.ts`, `boardConfig.ts`, `agentResults.ts`, `index.ts` + testes)
3. `feat(sdk): card blockers, approval sha and persisted sync skips`
4. `feat(api): sync backlog specs with blockers and keep the panel approval` (`card-sync.ts`, `cards/sync/route.ts`, mappers, `board.repository.ts`, fixtures + testes)
5. `feat(api): approve a backlog spec from the panel` (`backlog-approval.ts`, rota, `card.repository.ts`, `spec-draft.ts` sha, fake repo + testes)
6. `feat(api): expose the spec approval in get_card` (`agent-card-view.ts` + teste)
7. `feat(app): group not-ready specs and approve them from the board` (`notReadyGroups.ts`, `cardBlockerMessage.ts`, `BacklogApproveButton.tsx`, `NotReadyCards.tsx`, `BoardClient.tsx` + testes)
8. `feat(app): show blockers and approval on the card page` (`CardDetailClient.tsx`)
9. `feat(app): keep the files left out of the last sync on the board` (`BoardSyncSkipped.tsx`)
10. `feat(internationalization): copy for backlog blockers and approval`
11. `chore(claude): treat any panel-approved card as approved in board mode` (`kit/`, `.claude/commands/analyze.md`, `.claude/skills/spec-audit/SKILL.md`, `.kanban/board.yml`)
12. `docs: backlog approval in the board import and agent contract docs`
13. `docs(features): backlog-approval`

Env nova: nenhuma. Repositório importado não precisa ajustar nada; os campos novos têm default.

---

## Decisões tomadas

| # | Decisão | Regra | Por quê |
|---|---|---|---|
| D1 | Spec `done` vai para "Entregues", recolhido, sem bloqueio | spec | Recomendação da própria spec |
| D2 | Card de spec quebrada casa pelo caminho do arquivo, nos dois sentidos | spec | Recomendação da spec; quebrar mantém o slug do card existente e corrigir com `id` novo herda a posição |
| D3 | Dependência não entregue também tira do pronto a spec com `readyStatus` | spec, repo_pattern | A spec diz que o card que ainda está em Tarefas "deixa de estar pronto e mostra o motivo" quando o arquivo ganha um bloqueio, e o arquivo pode estar `proposed` ou no `readyStatus`. O `spec-audit` §7 já proíbe recomendar spec `approved` com `depends_on` não `done`, e o ciclo pega qualquer card pronto (`orchestrator/cycle.ts:45`). Efeito em boards existentes: card `approved` com dependência pendente sai da fila no próximo sync. Vale conferir no `/review`. |
| D4 | Mesma rota `POST .../spec/approve` para rascunho e backlog, ramificada por `lane` | spec, menor impacto | A spec fala em "rota de aprovação aceita card do backlog"; o SDK e o hook já existem |
| D5 | Aprovação de backlog usa o sha da última sincronização e não chama o GitHub | menor impacto | A tela mostra o estado do último sync; avisar de mudança depois de aprovada está fora do corte |
| D6 | Nomes `approvableStatus` e `doneStatus` no `board.yml` | repo_pattern | Mesmo molde de `readyStatus` |
| D7 | `blockers: CardBlocker[]` no card, calculado no sync | repo_pattern | O sync já é quem calcula `ready` e `orphan` |
| D8 | Arquivos fora do board guardados em `board.backlogSync` (até 200 + total) | repo_pattern | Já gravado e lido com o board; sem coleção nem consulta nova |
| D9 | Aprovação sobrevive a bloqueio novo e é apagada quando o status sai de aprovável/pronto com o card em Tarefas | spec | "Preserva enquanto `proposed` ou `readyStatus`"; reabrir status é decisão no arquivo e pede nova aprovação |
| D10 | Um `error.code` por motivo, todos 409 | spec | "Um `error.code` por motivo"; o sinal de pronto da spec pede 409 |
| D11 | Botão desabilitado só para spec aprovável com bloqueio ou frontmatter quebrado; status bloqueado, órfã e entregue não têm botão | menor impacto | Mostrar "Aprovar" desabilitado em `deferred` ou `done` seria ruído, e aprovar esses status está fora do corte |
| D12 | Aviso de arquivos fora do board sem botão de fechar | spec | "Aparecem no board até a próxima" |
| D13 | Reaproveitar `useSpecDraftCrud.approveSpecMutation` e o toast atual | repo_pattern | Mesma chamada e mesmo texto servem ao backlog |
| D14 | Arquivo `<featuresDir>/<slug>/spec.md` quebrado tira o slug da pasta | menor impacto | Senão toda spec arquivada quebrada disputaria o slug `spec` |
| D15 | Mensagem do YAML exibida como dado (inglês da biblioteca), limitada a 200 caracteres | spec | A spec pede "a mensagem do YAML e a linha"; o texto em volta é traduzido |
| D16 | Sem teste de emulador | repo_pattern | A infra não é o objeto; `specDraftRepository.emulator.test.ts` já cobre o `specApproval` gravado |

## Perguntas em aberto

Nenhuma bloqueante. A spec responde as duas que trazia e as decisões técnicas seguem a escada da
`.claude/cycle-policy.md`. A D3 é a que tem mais efeito visível em boards existentes; a spec a cobre ("ganhar
um bloqueio" tira o card do pronto) e o `spec-audit` usa o mesmo critério, então foi aplicada sem pergunta.
