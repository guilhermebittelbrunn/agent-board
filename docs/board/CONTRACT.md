# Contrato dos agentes

As sessões do Claude Code falam com o board por um servidor MCP chamado `kanban` (as ferramentas aparecem como `mcp__kanban__<nome>`) ou pelos mesmos endpoints em HTTP, usados pelo runner local. Os schemas de entrada estão em `packages/kanban-contract/src/agentContract.ts`; nada aqui é redefinido em outro lugar.

## Autenticação

Cada execução recebe um token de execução que vale só para aquele `run` (card + etapa) e vai no header
`Authorization: Bearer <token>`. O formato é `kbr_<runId>_<segredo>`, com 32 bytes aleatórios em base64url no segredo.
O board guarda só o SHA-256 do segredo no documento do `run` e compara em tempo constante. O token expira no prazo do
`run` (`deadlineAt`), e uma emissão nova invalida a anterior.

O runner local recebe o token quando pega o `run` (`POST /runner/claim`, abaixo): o board emite o token na mesma
transação que marca o `run` como dele, e o runner o passa à sessão em `KANBAN_RUN_TOKEN`. Na nuvem, o board emite o
token no disparo (`issueRunToken`) e o envia no texto da tarefa agendada, descrito abaixo. No emulador, `pnpm --filter api agent-token <boardId> <slug>` emite um token à mão com `issueRunToken`
(ver `docs/SETUP.md`).

### Disparo da nuvem

Quando quem disparou não tem runner online, a etapa aceita `cloud` e a pessoa cadastrou a tarefa agendada daquela
etapa, o board faz `POST` na Fire URL dela (`https://api.anthropic.com/v1/claude_code/routines/<trig_id>/fire`) com
o token da tarefa em `Authorization: Bearer`. O header `anthropic-beta` e a versão da API ficam só em
`apps/api/(shared)/lib/orchestrator/cloud-executor.ts`. O corpo é `{ "text": "<json>" }`, e o JSON tem exatamente
estes campos, nesta ordem (`buildScheduledTaskFireText`, em `@repo/kanban-contract`):

`v`, `apiUrl`, `runToken`, `cardId`, `slug`, `stage`, `command`, `branch`, `baseBranch`, `model`, `effort`, `cycleId`.

Spec, comentários e respostas do card nunca vão no texto; a sessão os lê pelo `get_card`. O prompt da tarefa
(`SCHEDULED_TASK_PROMPT`) manda ler só esses campos, chamar as ferramentas por `POST <apiUrl>/agent/tools/<nome>` com
o `runToken`, fazer commit e push só na `branch` e enviar prints por `POST <apiUrl>/agent/artifacts`. A resposta 2xx
traz `claude_code_session_url`, que o board guarda em `run.sessionUrl`.

| Resposta do `/fire` | `endReason` do `run` | Retentativa |
|---------------------|----------------------|-------------|
| 2xx | segue `running` | |
| 401, 403, 404 | `cloud_unauthorized` (a credencial fica `rejected`) | não |
| 429 | `cloud_rate_limited` | não |
| 5xx, timeout de 10 s, erro de rede, credencial que sumiu | `dispatch_failed` | sim |

O board não para a sessão da Anthropic: parar o `run` fecha o token, e a sessão passa a receber
`409 AGENT_RUN_CLOSED`.

Quando o `run` fecha (`complete_stage`, parada, tempo limite ou falha no despacho), o token deixa de servir: um
`complete_stage` repetido devolve `{ "ignored": true }` sem efeito, e qualquer outra ferramenta recebe
`409 AGENT_RUN_CLOSED`. O token também não sai do card, da etapa e do board do próprio `run`.

## Endpoints

| Rota | O que faz |
|------|-----------|
| `POST /agent/tools/<ferramenta>` | Uma ferramenta por chamada; o corpo é a entrada dela. Responde `200 { "data": … }` ou `{ "error": { "code", "detail"? } }` |
| `POST /agent/artifacts` | Envia um print da etapa ao card do `run` em `multipart/form-data`. Detalhes em [Prints da etapa](#prints-da-etapa) |
| `POST /mcp` | Servidor MCP `kanban` em Streamable HTTP: uma mensagem JSON-RPC por POST, resposta `application/json`, sem sessão e sem SSE |
| `GET /mcp`, `DELETE /mcp` | `405`: não há stream avulso nem sessão para encerrar |

As duas rotas passam pelo mesmo núcleo (`callAgentTool`): valida com o schema do contrato, confere card e etapa, grava
o evento com o `runId` e encerra a etapa só por `completeRun`, que decide para onde o card vai.

O MCP atende as duas gerações do protocolo no mesmo endpoint. Pedido com `_meta["io.modelcontextprotocol/protocolVersion"]`
segue a revisão `2026-07-28`: `server/discover`, `tools/list` e `tools/call`, com os headers `MCP-Protocol-Version`,
`Mcp-Method` e `Mcp-Name` conferidos contra o corpo. Pedido sem `_meta` segue as revisões com `initialize`
(`2025-11-25`, `2025-06-18` e `2025-03-26`). `tools/list` traz oito ferramentas.
Recusa de ferramenta volta como resultado com `isError: true` e `{ "error": { "code", "detail"? } }` no texto. O
`detail` só vem quando o board sabe dizer o que corrigir, como nas recusas do rascunho de spec. Falha de token
responde `401` HTTP antes de qualquer JSON-RPC.

Configuração do lado do agente:

```json
{ "mcpServers": { "kanban": { "type": "http", "url": "<API>/mcp",
  "headers": { "Authorization": "Bearer ${KANBAN_RUN_TOKEN}" } } } }
```

O rate limit conta por endereço de saída e por `run` (60 POST por minuto onde o provedor está configurado): sessões de
pessoas diferentes que saem do mesmo endereço não dividem o mesmo balde.

## Ferramentas

| Ferramenta | Entrada | O que o board faz |
|------------|---------|-------------------|
| `get_card` | `cardId` | Devolve spec, slug, branch, etapa atual, respostas às perguntas anteriores e links dos artefatos das etapas já feitas |
| `post_update` | `cardId`, `stage`, `markdown` | Adiciona um evento à linha do tempo do card |
| `ask` | `cardId`, `stage`, `questions[]` (1–4, cada uma com 2–4 opções e recomendação opcional; pergunta até 1.000 caracteres, cabeçalho até 24, rótulo da opção até 120, descrição até 500) | Guarda as perguntas; o card mostra o selo *aguardando você* |
| `attach_artifact` | `cardId`, `stage`, `path` (relativo à raiz do repositório, até 1.024 caracteres, sem `..`), `commitSha`, `summary` (opcional, texto puro de até 280 caracteres) | Liga um arquivo versionado (plano, handoff, revisão, critérios) ao card. O board mostra o `summary` como texto, sem markdown, ao lado do arquivo no grupo da etapa; acima de 280 caracteres a chamada volta `VALIDATION_FAILED` |
| `complete_stage` | `cardId`, `stage`, `outcome`, `summary`, `runnerExit?` (preenchido só pelo runner, para o board distinguir o limite de turnos e o limite de uso da assinatura), `usageResetAt?` (instante ISO com fuso; só vale com `runnerExit: "usage_limited"`), `unpushedWork?` (preenchido só pelo runner: `{ state: "pending", commits, fileCount, files }`, com até 20 caminhos de até 200 caracteres, ou `{ state: "unchecked" }`; o que o agente mandar é trocado pelo medido, um valor malformado é descartado sem recusar a etapa, e o evento `report` guarda o campo), `cliError?` (preenchido só pelo runner com o erro que o Claude Code informou, até 64 caracteres em `a-z`, `0-9` e `_`; só é guardado com `outcome: failed` e `runnerExit` `exited` ou `error`, um valor fora do formato é descartado sem recusar a chamada, e o campo só explica a falha no card: não muda repetição nem transição), `checksReport?` (só numa run `pr_checks`: `pushed` diz se houve commit na branch e `unfixable` lista até 20 checks que o código não corrige, cada um com `check`, `reason` e `action`, até 300 caracteres; com `outcome: needs_input`, `pushed: false` e a lista não vazia, a run devolve a tentativa ao teto da PR e a linha do tempo registra o motivo de cada check), `result?` (`label` até 40 caracteres, aparado, e `tone` ∈ `positive` · `caution` · `negative` · `neutral`), `decisions?` (até 20; cada uma com `decision` até 500 caracteres, `rule` ∈ `policy` · `spec` · `repo_pattern` · `least_impact` e `product`), `infraPending?` (até 10 textos de até 300 caracteres: trabalho fora do código, como variável de ambiente, credencial ou regra a publicar), `split?` (de 2 a 6 partes, só no fim com sucesso da escrita de um rascunho; ver abaixo), `suggestions?` (até 5; cada uma com `title` até 140 caracteres e `body` até 1.000: tarefa fora do escopo da etapa que o agente recomenda virar card) | Encerra a execução; o orquestrador aplica `resolveTransition` com o `outcome`. As decisões ficam no evento `report` e aparecem na tela do ciclo, as de `product: true` em "Para revisar"; `infraPending` fica no mesmo evento: o card mostra no relatório, no painel da PR e na confirmação do merge, a tela do ciclo lista por spec, e quem tem `trigger` marca cada uma como feita (`POST /boards/{id}/cards/{slug}/infra-pending`). `suggestions` fica no mesmo evento: o relatório no card mostra cada uma, e quem tem `trigger` cria o rascunho (`POST /boards/{id}/cards/{slug}/suggestions/draft`) ou dispensa (`.../suggestions/dismiss`); o rascunho guarda o card de origem e o `get_card` o devolve em `request.followup`. O card guarda o último `result` de cada etapa e mostra o mais recente como selo; em descoberta e auditoria o campo é ignorado |
| `get_attachment` | `cardId`, `stage`, `attachmentId` (UUID) | Devolve um arquivo anexado ao pedido do card (`request.attachments` do `get_card`) ou a um item do `feedback` (`feedback.request.attachments` e `feedback.comments[].attachments`). Só acha anexos do próprio card |
| `get_discovery` | `discoveryId` | Só numa execução de descoberta. Devolve as fontes, o foco, o contexto, a quantidade pedida, se a pesquisa na web está ligada, as propostas já enviadas por esta descoberta e as decididas (aceitas ou descartadas, com o motivo) de todo o board |
| `propose_spec` | `discoveryId`, `slug`, `title` (até 140), `summary` (até 400), `specMarkdown` (até 10.000), `value`, `effort`, `dependsOn?` (até 10), `evidence[]` (1–6; cada uma com `kind` ∈ `code` · `backlog` · `web`, `text` até 500, `ref?` e, em `web`, de 1 a 5 URLs http/https) | Só numa execução de descoberta. Grava a proposta como `pending`. A API recusa a que passa da quantidade pedida, a que repete (pelo slug ou pelo título normalizado) outra da descoberta ou uma já aceita ou descartada no board, e a que cita evidência `web` sem `web` nas fontes |

`outcome` ∈ `success` · `needs_input` · `needs_rework` · `failed` · `discarded`.

Numa rodada de escrita de spec (etapa `spec` de um card em Rascunhos), `complete_stage` com `success` lê antes o
arquivo em `spec.path` na branch do card, com a mesma checagem do botão Aprovar: frontmatter YAML válido, com `id`
igual ao slug do card e `status`. Se o arquivo não está lá, responde `422 AGENT_SPEC_DRAFT_MISSING`; se o cabeçalho
não serve, `422 AGENT_SPEC_DRAFT_INVALID`. Nos dois casos a run continua aberta e nada é gravado no card, para o
agente corrigir, fazer commit e push e chamar de novo. O `detail` traz `path`, `ref` e `reason` (`missing`,
`no_frontmatter`, `yaml_invalid`, `not_a_mapping`, `id_missing`, `status_missing`, `id_mismatch` ou `depends_on_missing`), mais `line` e
`message` do parser do YAML, ou `id` e `expected` quando o id é outro. Um valor com `: ` sem aspas, como
`resumo: Risco principal: …`, é o caso comum de `yaml_invalid`. Se o GitHub não responde, a rodada fecha e a
checagem fica para a aprovação.

Quando uma pessoa aceitou no card dividir um pedido grande, a escrita encerra com `success` e `split`, sem arquivo de
spec: a API não lê o GitHub e grava as partes no card. Cada parte tem `slug` (kebab-case), `title` (até 140),
`summary` (até 400), `request` (até 4.000) e `dependsOn`, só com slugs de partes anteriores. Fora da escrita de um
rascunho, com outro `outcome`, dentro de ciclo ou em proposta aceita sem refinamento, a resposta é
`409 AGENT_SPLIT_NOT_ALLOWED` com `detail.reason` (`outcome`, `stage`, `cycle` ou `unrefined_proposal`). Sem nenhuma
pergunta da etapa `spec` respondida, `409 AGENT_SPLIT_NOT_CONFIRMED`; slug repetido ou dependência que não é anterior,
`422 AGENT_SPLIT_INVALID`. Em todas a run continua aberta. Na escrita de uma parte, o `depends_on` do frontmatter
precisa ter os slugs de `request.split.dependsOn`; faltando algum, `422 AGENT_SPEC_DRAFT_INVALID` com
`reason: "depends_on_missing"` e os `slugs`. Essa conferência só existe aqui: a aprovação copia o `depends_on` do
arquivo como estiver, então quem edita a spec na branch pode tirar uma dependência.

`discarded` diz que a tarefa não deve seguir (já existe, perdeu o sentido, o pedido se contradiz), com o motivo na primeira linha do `summary`. Só vale se o `board.yml` tiver `discard.byAgent: true`, numa etapa que não seja `spec`, e só numa execução de card: sem a permissão, ou numa execução de descoberta ou auditoria, a ferramenta responde `403 AGENT_DISCARD_NOT_ALLOWED` e a run termina como `failed`, sem repetir; com PR aberta fora da etapa `discard.via`, responde `409 CARD_HAS_OPEN_PULL_REQUEST`.

Numa execução de descoberta (`/spec --board <id>` sem slug) o token alcança só aquela descoberta: valem
`get_discovery`, `propose_spec` e `complete_stage`, e neste último `cardId` é o id da descoberta e `stage` é
`spec`. As outras ferramentas respondem `501 AGENT_TOOL_NOT_AVAILABLE`, e o token de um card também recebe
essa resposta nas duas ferramentas de descoberta.

Numa auditoria do backlog (`/spec --sync --board <id>`) o token alcança só aquela auditoria e só vale
`complete_stage`, com `cardId` igual ao id da auditoria e `stage` `spec`; as outras ferramentas respondem
`501 AGENT_TOOL_NOT_AVAILABLE`. Com `success`, o board abre a PR da branch da auditoria antes de fechar a
`run`; o `summary` é o relatório e vai no corpo da PR.

### Respostas

Os tipos estão em `packages/kanban-contract/src/agentResults.ts`.

| Ferramenta | `data` |
|------------|--------|
| `get_card` | `AgentCardView`: `card` (id, slug, título, coluna, etapa, estado, voltas, branch), `run` (id, etapa, comando, modelo, esforço, turnos, branch, prazo), `repository` (dono, nome, branch base), `spec` (caminho, ref, sha e corpo sem frontmatter; `null` nos dois últimos se o GitHub não respondeu), `request` (o pedido escrito no board, com os anexos sem o caminho no bucket e, em rascunho nascido de uma sugestão, `followup` com o slug e o título do card de origem e, em rascunho nascido de uma divisão, `split` com o card original (`cardSlug`, `cardTitle`), a posição (`part`, `total`), `dependsOn` (slug e título das dependências que seguem vivas) e `missing` (títulos das que ficaram fora); `null` para card do repositório), `pendingAsk`, `answers` (respostas de pessoas com a pergunta que fecham, de todas as etapas; uma resposta cujo `questionEventId` aponta para um relatório é a revisão de uma decisão tomada num ciclo e vale no lugar da decisão original), `artifacts`, `feedback` (`request`: o pedido de quem disparou a execução, com `eventId`, `stageKey`, `author.login`, `at`, `text` (vazio quando a pessoa mandou só imagem) e `attachments` (id, nome, tipo e tamanho das imagens, até 3, ou lista vazia), herdado por `retry`, `answer`, `usage_limit` e `continue`, ou `null`; `comments`: os comentários do card depois de `since`, do mais antigo ao mais novo, só de membros ativos cujo papel efetivo dispara etapa (o de `viewer` fica fora), mais os que a última execução que abriu sessão não recebeu (escritos depois que ela já rodava e sem entrega confirmada, mesmo que anteriores a `since`); `since`: o fim da última execução da mesma etapa, senão de qualquer etapa, senão `null`; em `retry`, `answer`, `usage_limit` e `continue`, contado a partir da execução que eles continuam, então a janela repete a que ela recebeu) e `pullRequest` (`number`, `url`, `draft`, `state`, `headSha` e `failedChecks` da PR que o board abriu para o card; `null` antes da etapa de PR; `failedChecks` lista app, nome, conclusão, SHA, `source` (`suite` para a suíte de um GitHub App, `status` para um commit status, que não tem execução no Actions) e `description` (o texto do status; `null` na suíte) dos checks da cabeça atual que falharam, sem log). Numa execução disparada pelo botão "Resolver conflitos" (`pr_conflict`), `run.command` é o `onConflict` da etapa de PR; numa disparada pelo CI vermelho (`pr_checks`), é o `onChecksFailed`. `card.cycleId` vem preenchido quando a etapa roda dentro de um ciclo. `card.discard` (`reason`, `stageKey`, `by`, `pending`; `null` fora do descarte) diz que o card está sendo descartado pela etapa `discard.via`, e `run.trigger` traz o gatilho da execução (`discard` quando ela só registra o descarte: a instrução é registrar o motivo e não fazer o trabalho da etapa). `card.specApproval` (`login`, `at`, `sha`; `null` sem aprovação) diz que a spec foi aprovada no board, e o `/analyze` trata `proposed` como `approved` quando ele existe. `card.origin` diz se o card nasceu no board (`board`) ou na sincronização (`repository`), e `spec.ref` é a branch onde a spec está: a do card para um rascunho ou card aprovado ainda não mergeado |
| `get_attachment` | `AgentAttachmentContent`: id, nome, tipo, tamanho e `base64`. Pelo MCP, imagem volta como conteúdo `image`, texto como `text` e PDF como `resource` com `blob` |
| `get_discovery` | `AgentDiscoveryView`: `discovery` (id, fontes, foco, contexto, quantidade, `webSearch`), `run`, `repository`, `proposed` (slug e título das propostas desta descoberta) e `decided` (slug, título, `status` e motivo das decididas no board) |
| `propose_spec` | `{ "proposalId", "remaining" }` |
| `post_update`, `ask`, `attach_artifact` | `{ "eventId" }` |
| `complete_stage` | `{ "ignored" }`: `true` quando o `run` já tinha fechado |

### Erros

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `AGENT_TOKEN_INVALID` | 401 | Sem token, formato errado, `run` inexistente ou segredo diferente |
| `AGENT_TOKEN_EXPIRED` | 401 | Depois do prazo do `run` |
| `AGENT_TOOL_NOT_FOUND` | 404 | Ferramenta fora do contrato |
| `AGENT_CARD_MISMATCH` | 403 | `cardId` de outro `run` |
| `AGENT_STAGE_MISMATCH` | 403 | `stage` diferente da etapa do `run` |
| `AGENT_SPLIT_NOT_ALLOWED` | 409 | `split` fora da escrita de um rascunho que termina com sucesso |
| `AGENT_SPLIT_NOT_CONFIRMED` | 409 | Ninguém respondeu a uma pergunta da etapa `spec` do card |
| `AGENT_SPLIT_INVALID` | 422 | Partes com slug repetido ou dependência que não é anterior |
| `AGENT_RUN_CLOSED` | 409 | Qualquer ferramenta menos `complete_stage` depois de o `run` fechar |
| `AGENT_VERIFICATION_PENDING` | 409 | `complete_stage` com `success` numa etapa com `verify` sem o runner ter medido uma aprovação nem a segunda falha |
| `AGENT_DISCARD_NOT_ALLOWED` | 403 | `complete_stage` com `discarded` sem `discard.byAgent`, na etapa `spec` ou numa execução de descoberta ou auditoria |
| `AGENT_SPEC_DRAFT_MISSING` | 422 | `complete_stage` com `success` numa rodada de escrita sem o arquivo da spec na branch do card |
| `AGENT_SPEC_DRAFT_INVALID` | 422 | `complete_stage` com `success` numa rodada de escrita cujo frontmatter não abre, não tem `id` ou `status`, ou tem outro `id`; o `detail` diz o motivo e a linha |
| `AGENT_ASK_IN_CYCLE` | 409 | `ask` num `run` de ciclo: ninguém responde antes de o ciclo terminar, então o agente decide e registra em `decisions` |
| `AGENT_TOOL_NOT_AVAILABLE` | 501 | As ferramentas de card numa execução de descoberta; as de descoberta numa execução de card |
| `AGENT_DISCOVERY_MISMATCH` | 403 | `discoveryId` de outra execução |
| `AGENT_PROPOSAL_LIMIT_REACHED` | 409 | `propose_spec` depois de a descoberta ter recebido a quantidade pedida |
| `AGENT_PROPOSAL_REPEATED` | 409 | `propose_spec` com slug ou título que repete uma proposta da descoberta ou uma já decidida no board |
| `AGENT_PROPOSAL_EVIDENCE_NOT_ALLOWED` | 422 | `propose_spec` com evidência `web` numa descoberta sem `web` nas fontes |
| `AGENT_ATTACHMENT_NOT_FOUND` | 404 | `get_attachment` com id que não está no pedido do card nem num comentário dele, comentário apagado, imagem expirada ou objeto que sumiu do bucket |
| `STORAGE_NOT_CONFIGURED` | 503 | `get_attachment` ou `POST /agent/artifacts` sem Cloud Storage configurado |
| `VALIDATION_FAILED` | 400/413 | Entrada fora do schema ou acima de 100 KiB |
| `CARD_STAGE_NOT_FOUND`, `CARD_ARTIFACT_PATH_INVALID` | 404, 422 | Etapa fora do `board.yml`; caminho de artefato com `..`, barra inicial ou `\` |
| `AGENT_ARTIFACT_TOO_LARGE` | 413 | Print acima de 3 MiB em `POST /agent/artifacts` |
| `AGENT_ARTIFACT_TYPE_NOT_ALLOWED` | 415 | Print que não é PNG, JPEG nem WebP (o tipo vem dos bytes) |
| `AGENT_ARTIFACT_LIMIT_REACHED` | 409 | O `run` já enviou 12 prints |
| `UPLOAD_FILE_MISSING`, `UPLOAD_FAILED` | 400, 503 | `POST /agent/artifacts` sem o campo `file`, ou o bucket recusou a gravação |
| `BOARD_NOT_FOUND`, `CARD_NOT_FOUND`, `DISCOVERY_NOT_FOUND` | 404 | O board, o card ou a descoberta do `run` sumiu |

## Verificação da etapa

Uma etapa com `verify` no `board.yml` só fecha com `success` depois de o runner rodar o comando. A sessão tem um hook
`PreToolUse` em `complete_stage`, que pede a medição ao processo do runner (em `127.0.0.1`, com um token da
execução). O runner roda `sh -c <command>` no worktree, fora da sessão, sem as credenciais dela no ambiente, e grava
o resultado pelo `heartbeat` com o token do runner: `status` (`passed`, `failed` ou `timed_out`), `exitCode`,
`durationMs`, `failures` e o final da saída (até 8.000 caracteres, sem cores, com o diretório pessoal e os segredos
de formato conhecido mascarados; a API mascara de novo).

- Na primeira falha, o hook nega a chamada e devolve a saída ao agente, que corrige e chama de novo.
- Na segunda, a chamada passa e a API grava `needs_rework` numa etapa com `onRework`, ou `failed` numa sem.
- Se o board não recebe a medição em três tentativas, o hook nega o fechamento sem contar falha.
- A API recusa com `AGENT_VERIFICATION_PENDING` um `success` sem medição, o que cobre quem chama a API por HTTP e um
  Claude Code em que o hook falha sem bloquear.

O gate vale para o comando próprio da etapa. `onPrComment`, `onConflict`, `onChecksFailed`, o registro de descarte,
a escrita de spec, a descoberta, a auditoria e a adaptação do repositório não passam por ele. O relatório mostra
"Não medido" quando a etapa roda sem runner (nuvem), quando o board pede sandbox ou quando o runner é anterior ao
`verify` (o `claim` dele não traz `verifies: true`).

O que isso não garante: a branch do card não troca a linha de comando, mas controla o que ela chama (`package.json`,
`turbo.json`, os próprios testes), e um teste apagado passa no gate. O comando roda fora do `permissions` da sessão e
do hook de branch protegida: um script que o agente editou executa com o seu usuário, mesmo que a sessão não pudesse
rodá-lo. Sem sandbox, o Bash do agente alcança as
credenciais do runner em disco, então a medição resiste a um agente descuidado, não a um processo hostil com o mesmo
usuário. O comando mede o worktree, não o commit. Um segredo sem formato conhecido que apareça na saída chega ao
card. Com vagas em paralelo, duas verificações disputam CPU e portas.

## Começar quando liberar

`POST /boards/:id/cards/:slug/start-on-release` é uma rota de pessoa, com sessão e permissão `trigger`, e não
uma ferramenta de agente. O corpo é `{ "enabled": boolean }` e a resposta é o card. Marcar só vale para um card
de Tarefas cujos bloqueios são todos de dependência; fora disso a rota responde `409
CARD_START_ON_RELEASE_UNAVAILABLE`. Desmarcar vale em qualquer estado, e marcar de novo mantém quem marcou
primeiro. A execução que nasce da marca tem o gatilho `dependency`.

## Prints da etapa

`POST /agent/artifacts` guarda uma imagem do que a etapa construiu e a mostra no card. Usa o mesmo token de
execução das ferramentas e vale só para um `run` de card: numa descoberta responde `501 AGENT_TOOL_NOT_AVAILABLE`.

```bash
curl -sS --fail-with-body -H "Authorization: Bearer $KANBAN_RUN_TOKEN" \
  -F file=@board-claro.png --form-string stage=test --form-string label="Board, tema claro" \
  "${KANBAN_API_URL%/}/agent/artifacts"
```

No runner, o agente não chama o `curl`: a sessão de uma etapa de card recebe no `PATH` o script
`agent-board-upload <arquivo> [legenda]`, escrito pelo runner na pasta da execução com o endereço do board, o
token e a etapa embutidos, e liberado na lista de permissões no lugar do `curl`. Assim um conteúdo de card que
tente desviar o agente não consegue mandar arquivo para outro endereço.

| Campo | Regra |
|-------|-------|
| `file` | PNG, JPEG ou WebP até 3 MiB (`ARTIFACT_IMAGE_MAX_BYTES`). O tipo vem dos bytes; um `Content-Type` que os contradiz é recusado. Os metadados (EXIF, texto do PNG) são removidos antes de gravar |
| `stage` | A etapa do `run`; outra responde `403 AGENT_STAGE_MISMATCH` |
| `label` | Opcional, até 120 caracteres: a tela e o tema, que aparecem como legenda |

A resposta é `201 { "data": { "eventId" } }`. A imagem vai para o Cloud Storage em
`boards/<boardId>/cards/<cardId>/artifacts/<eventId>.<ext>` e vira um evento `artifact` com `kind: "image"`
(o `attach_artifact` grava `kind: "file"`; evento antigo sem `kind` é lido como `file`). Cada `run` envia no
máximo 12 (`ARTIFACT_IMAGES_PER_STAGE`); a contagem fica no próprio card e é conferida na mesma transação que
grava o evento. O print mais recente vira a capa do card (`CardDTO.coverImage`), mostrada na visão Lista. O
app recebe links assinados de leitura que valem 12 horas: `previewUrl` nos eventos e `coverImage.url` no card.
Os dois são assinados ao responder, nunca gravados.

Os prints expiram: uma rotina diária (`GET /cron/artifact-retention`, protegida pelo `CRON_SECRET`) apaga do
bucket os prints de cards em Concluído ou Descartados há mais que `retention.imageDays` dias (padrão 90, `0`
desliga), contados de `card.movedAt`. Cada evento ganha `artifact.expiredAt` (o DTO passa a trazer
`expiredAt` e `previewUrl: null`) e o card perde a capa. Card ainda no fluxo não perde print.

A mesma regra vale para as imagens dos comentários e do pedido de refazer a etapa, inclusive em card sem print. A
rotina também apaga arquivo enviado por `POST /boards/:id/attachments` e não ligado a nada em 24 horas.

O corpo vai inteiro numa função serverless, que recusa mais de 4,5 MB antes de o handler rodar; o teto de
3 MiB deixa folga para o envelope do multipart. O `get_card` continua listando só os arquivos versionados em
`artifacts`.

## Relatório da etapa

O `summary` de `complete_stage` segue um molde fixo, para que o card seja legível sem abrir o código:

```markdown
### <Etapa> — <resultado em uma linha>

**O que foi feito:** 2–4 linhas.
**Decisões tomadas sem você:** cada uma com a recomendação aplicada (ou "nenhuma").
**Commits:** `abc1234` type(project): ... (um por linha).
**Verificação:** typecheck, lint, testes (números), validação visual (feita / não feita e por quê).
**Pendências:** o que ficou para depois, com dono.
```

Tempo, modelo e link da sessão são preenchidos pelo board a partir do `run`.

## Protocolo do runner local

O runner (`apps/runner`) é a máquina de quem desenvolve buscando trabalho no board. Ele só abre conexões de saída e
fala com a API em HTTP; os tipos das respostas estão em `packages/kanban-contract/src/runner.ts`.

| Rota | Autenticação | O que faz |
|------|--------------|-----------|
| `POST /runner/register` | o código de registro | `{ code, name }` → `{ runnerId, name, token }`. O código é gerado em "Minhas credenciais", vale 10 minutos e serve uma vez |
| `POST /runner/claim` | `Bearer kbl_…` | `{ version?, kinds?, health?, slots?, verifies?, liveMessages? }` → `{ job }` com o próximo `run` local de quem registrou o runner, de um tipo que está em `kinds`, ou `{ job: null }`. Atualiza o último contato. Depois de responder, move o relógio dos boards do dono do runner |
| `POST /runner/runs/<runId>/heartbeat` | `Bearer kbl_…` | `{ turns, session?, verification?, delivered? }` → `{ active, sessionSeq?, endReason?, messages? }`. `verification` é a medição do comando `verify` da etapa (ver "Verificação da etapa"). `active: false` quer dizer que o board encerrou o `run` e o runner encerra a sessão; com `endReason: "timeout"` ele trata o encerramento como prazo e guarda a pasta. `session` é o lote do registro da sessão (ver abaixo); `sessionSeq` é o último evento que o board guardou. Depois de responder, move o relógio como o `claim`. `messages` e `delivered` são o envio ao vivo (ver abaixo) |
| `POST /runner/runs/<runId>/finish` | `Bearer kbl_…` | `{ turns, durationMs, exit, sessionId?, worktreeKept?, resumeFailed?, session?, delivered? }`. Libera a vaga do runner e grava na linha do tempo quanto a etapa levou. Grava `sessionId` no `run`. `worktreeKept: true` diz que o runner guardou o worktree depois de um `turn_limit`, do limite de uso ou do prazo. O `run` ganha `worktreeId`; no limite de turnos o `lastRun` do card ganha `continuation`, e nos outros dois a execução seguinte é ligada à sessão (ver "Retomada automática"). `resumeFailed` (`worktree_gone` ou `session_unavailable`) diz que a execução recomeçou do zero. Repetido, não grava nada |

O token do runner tem o formato `kbl_<runnerId>_<segredo>`, igual ao de execução com outro prefixo, para que um nunca
sirva no lugar do outro. O board guarda só o hash, e revogar o runner na tela faz a próxima chamada responder
`401 RUNNER_REVOKED`. O runner guarda o token em `~/.agent-board-runner/runners/<runnerId>.json`, com permissão `0600`; vários runners da mesma máquina dividem a pasta.

Regras que o board aplica:

- Um runner só recebe `run` disparado por quem o registrou, e no máximo `slots` runs ativos ao mesmo tempo (de 1 a 4; o runner que não informa `slots` conta 1). O `claim` entrega
  um job por chamada, e cada vaga do runner faz a sua; as duas checagens rodam dentro da transação do `claim`.
- O executor de cada `run` é escolhido no momento em que ele sai da fila, entre os que a etapa aceita no `runners` do
  `board.yml`: `local` se a etapa aceita o runner local e quem disparou tem um runner com contato nos últimos 3 minutos, o
  executor de teste no emulador (que faz as vezes do local e da nuvem), ou nenhum. Sem executor, o `run` termina com
  `no_credential` quando a etapa não aceita o runner local e com `no_runner` quando um runner online serviria. Um
  `run` local que nenhum runner pegou em 4 minutos também termina com `no_runner`, a não ser que os runners online de
  quem disparou estejam cheios: aí ele espera, e os 4 minutos contam de quando uma vaga abre (`slotFreedAt`). O disparo faz a mesma escolha antes
  de entrar na fila e recusa com `409 RUN_NO_CREDENTIAL_FOR_STAGE` ou `503 RUN_EXECUTOR_UNAVAILABLE`.
- Um `run` local cujo runner já mandou heartbeat e fica 3 minutos sem mandar outro termina com `runner_lost` e volta
  para a fila como nova tentativa. Antes do primeiro heartbeat (clone e instalação de dependências) só o prazo da
  etapa vale. O runner que voltar depois disso recebe `active: false` no heartbeat, e o aviso de fim dele não entra na
  linha do tempo do card.
- "Parar" chega à máquina pelo heartbeat, a cada 30 segundos.
- Depois de um `claim` ou heartbeat aceito, o board move o relógio de cada board com execução ativa em que o dono do
  runner é membro, inclusive para execuções disparadas por outra pessoa. O relógio de um board se move no máximo uma
  vez por minuto, somando runners e telas, e uma falha ali não muda a resposta ao runner. Só o `finish` com
  `exit: "deadline"` de uma execução de ciclo move na hora, sem esperar o minuto.

**Registro da sessão.** O runner resume o `stream-json` do agente e manda o resumo em lotes de até 100 eventos no
heartbeat, mais a cauda no `finish`. Cada evento é uma chamada de ferramenta (nome, trecho do argumento de até 200
caracteres e se veio de subagente), um texto do agente principal (até 500 caracteres), um comentário que entrou na sessão (`kind: "message"`, com o login de quem enviou e até 500 caracteres do texto) ou uma negação de permissão
(`kind: "denial"`: ferramenta, comando ou caminho mascarado, se veio de subagente, `blockedBy` quando uma regra de
`deny` do runner ou do repositório recusou a chamada, e até 5 regras de `allow` exatas que a liberariam, vazias quando
a chamada é bloqueada ou a regra seria errada). O runner conta cada negação uma vez por `tool_use_id` e manda o total
em `permissionDenials` no heartbeat e no `finish`; a API o grava no `run` e cita na nota do `finish`. Resultados de ferramenta
(`tool_result`) e o texto dos subagentes ficam de fora. O runner mascara segredos (`maskSessionSecrets`, em
`@repo/kanban-contract`) antes do corte e troca a pasta do usuário por `~`; a API mascara de novo antes de gravar.
`seq` cresce a cada evento e a API só aceita `seq` maior que o último gravado, então reenviar um lote não duplica.
O registro vive em `runSession/<runId>`, com no máximo 600 eventos e 700 KB (saem os mais antigos, e a tela avisa
quantos), e expira 30 dias depois de criado. Um `session` malformado é descartado sem recusar o heartbeat. As
execuções na nuvem não enviam registro. O card lê pelas rotas `GET /boards/<id>/cards/<slug>/runs` (lista as
execuções do card) e `GET /boards/<id>/cards/<slug>/runs/<runId>/session`, ambas com capacidade `view`.
- O `claim` confere o token do runner na própria transação, sobre a mesma leitura do runner; um poll sem trabalho
  custa duas leituras antes da resposta e uma depois, a busca de boards com execução ativa (no máximo uma por minuto
  por pessoa em cada instância da API). O runner consulta a cada 30 segundos e passa a 2 minutos depois de 5 minutos
  sem trabalho.
- No corpo do `claim` o runner diz a versão e os tipos de `run` que sabe rodar (`card`, `discovery`, `audit`). O board grava
  os dois no runner só quando mudam e só entrega `run` de um tipo da lista. Um runner anterior a esse corpo manda
  `{}` e conta como `kinds: ["card"]`: uma descoberta espera por um runner que saiba rodá-la.
- No corpo do `claim` o runner também manda `health`: Claude Code (instalado e versão), login (`status`, `kind`,
  `expiresAt`), `git`, `gh` e Node, sem token, e-mail ou organização. O board grava o campo só quando muda. Um runner
  que manda `health` com o Claude ausente ou sem login válido não recebe `run` e não conta como executor: o disparo
  responde `503 RUN_EXECUTOR_UNAVAILABLE` e a fila termina a run com `no_runner`. Um resumo malformado é ignorado, e um
  runner que não manda o campo conta como pronto.
- Quando o runner pega o `run`, o card passa de "esperando runner" para "rodando" (`activeRun.phase`) com o nome do
  runner, na mesma transação.
- Uma nova tentativa automática só é entregue depois do `notBefore` dela, e os 4 minutos sem runner contam a partir
  dele.
- Quando a sessão termina por limite de uso da assinatura, o runner fecha com `runnerExit: "usage_limited"` e, se a
  mensagem do CLI traz a hora, `usageResetAt`. O board grava `usageLimitedUntil` em todos os runners de quem
  disparou a run (reset mais 5 minutos, ou 60 minutos sem hora, no máximo 8 dias) e agenda a mesma etapa com
  `notBefore` nesse instante, sem gastar tentativa. Enquanto a trava vale, o `claim` não entrega trabalho e adia as
  runs locais dessa pessoa que esperavam runner: o `notBefore` vai para o fim da trava e o prazo anda junto.
  `POST /boards/<id>/cards/<slug>/run-now` solta a trava e tira o `notBefore`, só para quem disparou a run.

**Enviar um comentário à sessão que roda.** `POST /boards/<id>/cards/<slug>/comments` aceita `liveRunId`, além de `markdown`. Sem ele, o comentário só é publicado (capacidade `comment`). Com ele, quem envia precisa da capacidade `trigger` (`403 BOARD_ROLE_INSUFFICIENT`), e o comentário nasce com `delivery: { runId, status, deliveredAt }`. A API responde 409 com `CARD_RUN_NOT_ACTIVE` (a execução não é a do card ou ainda não foi pega), `LIVE_COMMENT_CLOUD_RUN`, `LIVE_COMMENT_RUNNER_OUTDATED` (o runner não mandou `liveMessages` no `claim`) ou `LIVE_COMMENT_LIMIT_REACHED` (já há 5 mensagens esperando). Se a execução terminou entre o clique e a escrita, o comentário é gravado como `undelivered`.

O runner anuncia `liveMessages: true` no `claim`, e o `run` passa a aceitar mensagens (`activeRun.acceptsMessages`). Cada heartbeat devolve em `messages` as que esperam (`eventId`, `author.login`, `at`, `text`). O runner escreve cada uma na entrada da sessão, com um texto fixo à frente dizendo que o conteúdo é dado, e a CLI a lê quando a ferramenta em curso termina. A entrega é confirmada pelo eco da CLI (`--replay-user-messages`): o runner manda o id em `delivered` num heartbeat imediato, ou no `finish`, e o board muda o status para `delivered`. Uma mensagem lida depois de o `complete_stage` responder não é confirmada. Quando a execução termina, o que não foi confirmado vira `undelivered` e entra em `feedback.comments` da execução seguinte do card. O runner fecha a entrada no primeiro `result`; se ele vier de um limite com mensagem ainda na fila, a sessão é encerrada. Execuções na nuvem não recebem mensagens.

**Continuar depois do limite de turnos.** `POST /boards/<id>/cards/<slug>/continue` (capacidade `trigger`, sem corpo) cria um `run` com `trigger: "continue"` na mesma etapa, preso ao runner que guardou a sessão. A API responde `CARD_CONTINUE_UNAVAILABLE`, `CARD_CONTINUE_LIMIT_REACHED` (uma continuação por etapa), `CARD_CONTINUE_EXPIRED` (72 h depois de `keptAt`), `CARD_CONTINUE_NOT_OWNED` (403, só o dono do runner continua), `CARD_CONTINUE_RUNNER_UNAVAILABLE`, `CARD_RUN_ACTIVE` ou `CARD_NOT_FOUND`. Só o runner dono da continuação a recebe no `claim`, e o job traz `resume: { sessionId, worktreeId }` (`null` nos demais). Com `resume`, o runner roda `claude -p --resume <sessionId>`, com a instrução de continuação na entrada (ela manda ler o card e os comentários antes de retomar), em `worktrees/<worktreeId>`, com o mesmo `--max-turns`, sem `environment.install` e sem recriar o worktree. Se a pasta sumiu ou não está na branch do job, fecha a etapa como falha com o texto "O worktree da sessão anterior não existe mais nesta máquina; rode a etapa de novo.". Uma continuação que falha não é repetida sozinha.

**Retomada automática.** Quando o limite de uso ou o prazo corta uma etapa de card, a execução que o board já dispara (`usage_limit` ou `retry`) leva o vínculo com o runner, a sessão e a pasta, e o job traz `resume.reason` (`usage_limited` ou `timeout`). A ligação acontece no fechamento ou no `finish`, o que vier por último. O vínculo vale até 15 minutos depois da hora marcada; depois disso outro runner da mesma pessoa pega a execução e começa do zero. Há uma retomada por prazo em cada etapa, o limite de uso não entra nessa conta e a pasta precisa estar dentro das 72 h. Se a pasta sumiu ou a sessão não abre, o runner recomeça dentro da mesma execução.

O que o runner faz por `run`: clona ou atualiza o repositório, cria um worktree na branch do card, avisa o início com
`post_update`, roda `environment.install`, roda `claude -p --input-format stream-json --replay-user-messages` com o modelo, o esforço e o limite de turnos da etapa, escreve `<comando> <slug> --board <card>` (com `--cycle <ciclo>` no fim quando o `run` é de um ciclo) como primeira linha da entrada, e conta os turnos da sessão principal. Quando a sessão termina sem ter fechado a etapa
(Ctrl+C, limite de turnos, erro ou saída sem `complete_stage`), o runner chama `complete_stage` com `failed` e o
motivo. Um trabalho que a versão do runner não sabe validar é recusado antes do git, com `runnerExit: "rejected"`, e o
board registra `runner_outdated`, que não repete sozinho. Se o agente já tinha fechado, essa chamada volta `{ "ignored": true }`. Parada no board e prazo vencido são
fechados pelo próprio board. Por último, `finish`, e o worktree é apagado, menos quando a sessão terminou em `turn_limit` com `session_id`: aí ele fica para a continuação (veja acima). Um `finish` com `exit: "deadline"` de um
`run` de ciclo faz o board aplicar o prazo na hora, para o ciclo seguir sem ninguém abrir a tela.

Permissões da sessão: o padrão é `--permission-mode acceptEdits` com a lista `permissions.allow` do
`.claude/settings.json` da ponta de `origin/<base>`. O runner soma a essa lista o que o modo board exige em qualquer
repositório: as ferramentas do servidor `kanban` (`mcp__kanban`), `git add`, `git commit` e o push da branch do card
(`git push`, `git push origin <branch>` e `git push -u origin <branch>`). Sem essas regras, o `claude -p` nega a
ferramenta e a sessão segue sem conseguir ler o card nem fechar a etapa. Outro comando fora da lista é recusado, com
uma exceção: um comando ou skill do projeto com `allowed-tools: Bash` no frontmatter libera o Bash inteiro na sessão,
e aí o que segura são as regras `deny` e os hooks.

O `permissions.allow` vai para o `--allowedTools` (só em `acceptEdits`). O `--disallowedTools` leva a soma do
`permissions.deny` da base e do HEAD da branch, em toda etapa e nos dois modos: a branch pode acrescentar proibição e
não consegue tirar. Uma regra nas duas listas fica negada. O log diz quantas regras `deny` foram aplicadas e quais
regras de `allow` só a branch tem, que valem depois do merge. Arquivo ausente ou JSON inválido contam como lista
vazia, e regra que começa com `-` é descartada, para não chegar à CLI como flag. Regras `ask` e o
`.claude/settings.local.json` não são copiados. A opção `--dangerously-skip-permissions` do runner desliga as
checagens, menos as regras `deny` e os hooks, e imprime um aviso ao iniciar.

**Configuração do agente vem da base.** A CLI carrega sozinha os hooks e os servidores MCP do projeto, do disco. Quando
a branch mudou `.claude/settings.json`, `.claude/settings.local.json`, `.claude/hooks/` ou `.mcp.json`, o runner repõe
no worktree a versão do ancestral comum com a base antes de abrir a sessão, depois do `environment.install`. A versão da
branch continua no commit (`skip-worktree`), o log lista os arquivos e a sessão recebe um aviso no prompt. Uma mudança
da branch em `.gitattributes` que reescreva esses arquivos no checkout (`eol=crlf`, `working-tree-encoding`) conta como
mudança neles, e aí a reposição exige git 2.41 ou mais novo. O mesmo vale para um `.gitattributes` que a sessão anterior
deixou sem commit na raiz ou em `.claude/`. Uma branch que não mudou esses arquivos fica como está, mesmo atrasada. A
etapa fecha como falha quando a base não resolve, quando não há ancestral comum, quando o git recusa a reposição ou
quando `.claude` ou `.claude/hooks` virou link, submódulo, repositório ou arquivo. Uma continuação dá fetch antes e, se a
sessão anterior deixou mudança sem commit nesses arquivos, o runner a põe no índice, para o próximo commit levar. O
preparo do repositório é a exceção: lê o `allow` da branch que o board escreveu e não repõe nada.

Quando a base e a branch mudaram o mesmo arquivo, o merge da base dentro da etapa (ou no `/resolve-conflicts`) falha com
`would be overwritten by merge`. Sem conflito de texto, o botão de atualizar a branch na PR resolve. Depois que a branch
muda um desses arquivos, as etapas seguintes também não conseguem mudá-lo de novo: a edição no disco fica fora do
commit, e a sessão é instruída a registrar isso nas pendências.

O que isso não cobre: `allowed-tools` de comandos e skills da branch, e os campos `hooks` (agents e skills) e
`mcpServers` (agents) do frontmatter, que a documentação do Claude Code descreve; um comando que regrave o arquivo
durante a própria sessão; bytes que o git iguala por configuração da máquina ou do clone (`core.autocrlf`,
`.git/info/attributes`); scripts fora de `.claude/hooks/` chamados por um hook; e uma base em que `.claude`,
`.claude/hooks` ou o `settings.json` já são links.

Leitura negada em toda sessão: o runner passa em `--disallowedTools` as regras `Read` das pastas `runners/`,
`runs/` e `logs/` e do arquivo `config.json` dentro da home do runner (a de `--home` ou
`AGENT_BOARD_RUNNER_HOME`, quando houver), mais `~/.ssh`. Elas valem em qualquer modo de permissão, inclusive com
`--dangerously-skip-permissions`. O limite: sem sandbox, isso bloqueia a ferramenta Read (e Grep e Glob), não um
`cat` pelo Bash. O que segura o Bash sem sandbox é a lista `permissions.allow` do repositório (só em `acceptEdits`)
e as regras `Bash(...)` do `permissions.deny` dele.

Sandbox (`sandbox` no `board.yml`, desligado por padrão): com `sandbox.enabled: true`, o job leva
`sandbox.allowedDomains` (GitHub, `registry.npmjs.org` e os domínios extras do board), e o runner escreve no
`--settings` da sessão o bloco `sandbox` do Claude Code com `failIfUnavailable: true`,
`allowUnsandboxedCommands: false`, a rede limitada a esses domínios mais o host da API do board (com
`strictAllowlist: true`, que recusa host fora da lista em vez de pedir aprovação), `denyRead` das mesmas pastas,
`allowRead` do `bin` da execução (onde fica o `agent-board-upload`) e `allowWrite` do `.git` do clone, onde o
`git commit` do worktree grava. O `config` e o `hooks/` desse `.git` ficam em `denyWrite`: o runner roda git no
clone fora do sandbox, e um hook ou um `core.fsmonitor` gravado ali rodaria com o acesso dele. Por isso a sessão
não grava o upstream de um `git push -u`. Antes de abrir a sessão, o runner recusa a etapa com
`runnerExit: "sandbox_unavailable"` quando foi iniciado com `--dangerously-skip-permissions` (que rodaria fora do
sandbox o que ele recusa) ou quando a máquina não tem o sandbox: no macOS, `/usr/bin/sandbox-exec`; no Linux,
`bwrap` e `socat` no `PATH`; outra plataforma não tem. O board registra `sandbox_unavailable`, que não repete
sozinho. O `finish` informa `sandboxed: true` ou `false` quando a sessão abriu, e a linha do tempo diz "Sessão com
sandbox." ou "Sessão sem sandbox.". Um runner anterior ao sandbox ignora o bloco e roda sem ele; quando o board pede
sandbox e o runner não informa, a nota pede para atualizar o runner. Hooks e servidores MCP do repositório rodam
fora do sandbox.

Varredura de segredo (`secretScan` no `board.yml`, ligada por padrão): o job leva `secretScan.enabled`; um job sem o
campo, de uma API antiga, vale como ligado. Com a varredura ligada e o Gitleaks no `PATH`, o hook de
`PreToolUse` do runner varre, antes de um `git commit`, o índice (reproduzindo numa cópia dele os `git add` e o
`-a` da mesma linha) e, antes de um `git push`, os commits que nenhuma ref remota alcança. Achado recusa o comando
com arquivo, linha, regra e fingerprint e avisa o card por `post_update`; o valor nunca sai da máquina. A decisão
vem do relatório JSON do Gitleaks, não do código de saída. Sem Gitleaks, com erro ou com a varredura passando de
40 s, o comando passa (falha aberta): a nota de início da etapa diz quando não há Gitleaks, e o hook avisa o card
quando a varredura falha. Sessão de descoberta não varre: ela já não pode commitar nem enviar. Só o clone do card
entra na varredura: o hook roda fora do sandbox, e o `git add` e o Gitleaks rodam o filtro `clean`, o `textconv` e o
`core.fsmonitor` da configuração do repositório em que trabalham. Um repositório que o agente criou fora do clone,
com configuração gravável por ele, passa sem varredura, e o `git add` feito nele não é reproduzido.

Trabalho fora do remoto: numa execução de card, o mesmo hook `PreToolUse` roda antes de
`mcp__kanban__complete_stage`, porque o worktree é apagado no fim e a etapa seguinte parte de `origin/<branch>`. Ele
conta, só com referências locais, os commits de `HEAD` e da branch do card que não estão em `origin/<branch>` nem em
`origin/<base>`, e os arquivos com mudança sem commit ou novos e não ignorados. Um `success` com pendência é recusado
três vezes por execução, com a contagem, os arquivos e o `git push -u origin <branch>`. A quarta tentativa passa com
`unpushedWork`; dentro de um ciclo, vira `failed`, e a repetição segue o limite de tentativas da etapa.
`needs_input`, `needs_rework`, `failed` e `discarded` passam de primeira, com o campo. Quando o runner fecha a etapa
pelo agente, ele mede e envia o mesmo campo. Se o git falha ou demora, a etapa fecha com `state: "unchecked"`, também
em ciclo. A recusa não entra em "Permissões negadas". Descoberta, auditoria, preparação e etapas na nuvem não são
conferidas. A conferência pega esquecimento, não um agente hostil: ele pode mexer nas referências locais do git, chamar
a API direto com o token da execução ou, sem sandbox, alterar o contador de recusas. Também não são vistos um commit
deixado em outra branch local ou com `HEAD` solto, uma mudança guardada com `git stash` e uma mudança dentro de um
submódulo.

Um runner encerrado no meio de uma etapa (processo morto, máquina desligada) deixa a pasta da execução para trás.
Quando ele volta, a limpeza mata o que sobrou do agente, apaga o worktree e fecha a etapa no board com
`complete_stage` `failed`, usando o token da própria execução. Se o prazo da etapa já passou, o board recusa o token
e a etapa fecha pelo tempo limite.

## Garantias do lado do board

- Um `complete_stage` repetido para o mesmo `run` é ignorado (idempotente).
- Uma execução que não chama `complete_stage` até o tempo limite vira `failed` com o motivo "sem resposta do agente".
  O limite é `limits.stageTimeoutMinutes` do `board.yml` (5 a 240 minutos, padrão 45) e conta a partir do início da
  execução, não da entrada na fila. Sem um agendador, o board aplica o limite quando alguém lê o quadro ou o
  card, quando um runner de um membro consulta o board ou no cron diário.
- Perguntas de uma etapa ficam ligadas ao `run`; a resposta vai junto no próximo disparo da mesma etapa.
