# Plano: imagem no comentário e no pedido de refazer a etapa

Spec: `comment-attachments` (`specs/features/comment-attachments.md`). Branch: `feat/comment-attachments`, com a base
`origin/main` em `e793f5d9`. As linhas citadas são desse ponto. Nesta etapa só houve leitura de código: nenhum teste,
build ou emulador rodou.

## 1. Contexto

A pessoa vai poder anexar até três imagens no comentário do card e no campo "O que mudar", por botão, colando ou
arrastando. A imagem aparece na linha do tempo, chega ao agente em `feedback` e é lida com `get_attachment`.

**Objetivos**

1. Comentário e pedido aceitam texto, imagem ou os dois.
2. O agente lista os anexos no `get_card` e lê só os do próprio card.
3. Apagar o comentário apaga as imagens; a retenção de `retention.imageDays` alcança também o card sem capa.
4. Arquivo enviado pela rota de anexos e nunca ligado a um card some depois de um dia.

**Fora de escopo** (decidido na spec): anexo na resposta a uma pergunta, PDF ou texto no comentário, troca das imagens de
um comentário publicado, expiração de `request.attachments`, marcação sobre a imagem, imagens de comentários da PR.

**Apps tocados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`, `packages/internationalization`,
`kit/` e `docs/board/`. O runner não muda: ele libera o servidor `kanban` inteiro
(`apps/runner/src/session.ts:70-87`) e não interpreta `feedback`, então um runner já instalado continua servindo.

### 1.1 Fontes

- A spec e as specs entregues que ela cita: `stage-rerun-feedback` e `run-data-retention`.
- A branch `origin/feat/run-steering` (`56a9a888`), lida pelo diff contra a mesma base.
- Referência não lida: a página do GitHub Copilot citada na spec. Ela sustenta o problema, não o desenho técnico.

### 1.2 Onde a spec e o código divergem

| Ponto da spec | O que o código mostra | Saída adotada |
|---|---|---|
| A limpeza de arquivos soltos "lê o mesmo prefixo do bucket (`uploads/`)" | Em `uploads/<perfil>/` convivem o anexo de rascunho em uso, o upload sem dono e o avatar da conta (`app/(routes)/files`, `account/route.ts:181`). O caminho e o objeto são idênticos nos três casos, e uma conferência por referência precisaria varrer `user`, `card` e `cardEvent` | A limpeza não lista o bucket. Um registro criado no upload e apagado quando o arquivo é ligado diz o que está solto (seção 2.3) |
| Impacto da retenção: basta deixar de exigir capa | O filtro `card.coverImage == null` (`artifact-retention.ts:79`) também evita reler os eventos de todo card encerrado a cada noite. Tirar o filtro faria a rotina ler os eventos de todos eles, todo dia, e consumir o teto de 50 cards com cards vazios | Um marcador interno no card diz que há imagem de comentário por expirar (seção 2.2) |
| O "Impacto por camada" prevê só telas de comentário e diálogo | A lógica de escolher, arrastar e enviar está dentro de `NewSpecDialog.tsx:159-255`, sem nada reaproveitável além da lista | O trecho sai para um hook e um componente, usados nos três lugares |

## 2. Dados (Firestore)

### 2.1 `cardEvent`: três campos novos

| Campo | Tipo | Padrão | Por quê |
|---|---|---|---|
| `attachments` | `{ id, name, contentType, size }[] \| null` | `null` | O que a linha do tempo e o `feedback` mostram. Só no evento `comment` |
| `attachmentIds` | `string[] \| null` | `null` | Permite achar o evento pelo id do anexo com um índice automático de campo único |
| `attachmentsExpiredAt` | `Timestamp \| null` | `null` | As imagens de um comentário expiram juntas, então uma data basta |

O caminho do objeto não é gravado no evento. Ele é derivado do autor, do id e do tipo:
`uploads/<author.userId>/<id>.<ext>`. É o mesmo princípio do `artifactImagePath` (`card-artifact-image.ts:26-33`), e
assim nenhum caminho interno pode vazar pelo DTO. A derivação é segura porque a API só liga ao evento um arquivo cujo
dono é o autor, e o id do perfil não é reescrito em lugar nenhum.

Documentos antigos não têm os campos. O mapper lê a ausência como lista vazia e data nula; não há backfill.

### 2.2 `card`: marcador da retenção

`attachmentEventId: string | null` guarda o id do último comentário com imagem. É gravado na mesma transação que grava o
evento. Fica só no servidor: entra em `CardRecord` (`card.mapper.ts:87`) como opcional e sai em `toCardDTO` (`:811`), do
jeito que `artifactUploads` já sai. Não entra em `PERSISTED_KEYS`, como `coverImage` também não entra.

O marcador não aparece em tela, então gravá-lo não mexe em `card.updatedAt` nem na revisão do board. O comentário de hoje
também não mexe (`card-event.repository.ts:233-255`).

### 2.3 Coleção nova: `pendingUpload`

Um documento por arquivo enviado e ainda não ligado. O id é o UUID do objeto.

```jsonc
// pendingUpload/<uuid>   (id = objectIdOf(path))
{
  "path": "uploads/<perfil>/<uuid>.png",
  "ownerId": "<perfil>",
  "boardId": "<board>",
  "removeAfter": Timestamp,   // upload + 24 h; no comentário apagado, o instante da exclusão
  "removing": false,          // true: a limpeza já pegou o arquivo, ninguém mais pode ligá-lo
  "createdAt": Timestamp
}
```

Regras:

1. `POST /boards/:id/attachments` grava o documento **antes** do `putObject`. Se o upload falhar, sobra um registro sem
   objeto, que a limpeza resolve.
2. Ligar o arquivo (rascunho, comentário ou pedido) lê o documento e o apaga **na mesma transação** que grava o registro
   que cita o arquivo.
3. A limpeza só olha esta coleção.

Isso dá a prova que o item de maior risco exige. Enquanto o documento existe, nenhum registro cita o arquivo; quando um
registro passa a citar, o documento já não existe. Como apagar não tem volta, a limpeza ainda procura quem cite o arquivo
antes de remover o objeto (seção 4.7). O avatar passa por `POST /files`, que não grava aqui, e o anexo de
rascunho criado antes do deploy nunca teve documento. Os dois ficam fora do alcance da limpeza por construção.

A mesma leitura resolve quatro conferências de uma vez:

| Situação | Resultado |
|---|---|
| Mesmo arquivo em dois comentários, ou reenvio do mesmo `POST` | O segundo não acha o documento e recebe 422 |
| Arquivo enviado em outro board | `boardId` diferente, 422 |
| Arquivo de outra pessoa | `ownerId` diferente, 422 |
| Limpeza e ligação ao mesmo tempo | As duas transações disputam o documento; quem perde vê `removing: true` ou documento ausente |

### 2.4 Consultas e custo

| Consulta | Onde | Índice | Leituras |
|---|---|---|---|
| `cardEvent` com `attachmentIds array-contains <id>`, `limit(1)` | `get_attachment` | automático | 1 |
| `pendingUpload` com `removeAfter <= agora`, `limit(100)` | limpeza diária | automático | até 100 por dia |
| `cardEvent` por `attachmentIds` e `card` por `boardId` e `request.requestedBy.userId` | segunda conferência da limpeza | automático (só igualdade) | 1 evento, o perfil da pessoa e os rascunhos dela no board, por arquivo solto |
| `pendingUpload/<id>` | ligar | nenhum | 1 por anexo, no máximo 5 |

Nenhum índice composto novo. A retenção continua usando `listLeftFlowBefore` (`card.repository.ts:300`), que já lê os
cards encerrados antes do corte; o marcador evita ler os eventos dos que não têm nada a expirar.

`firestore.rules` nega tudo ao cliente (`:32-33`), e a coleção nova entra nessa regra sem mudança.

## 3. Contrato

### 3.1 `@repo/kanban-contract`

Arquivo novo `src/commentAttachments.ts`, para ficar longe das linhas que a `run-steering` mexe em `cardEvent.ts`:

- `COMMENT_ATTACHMENTS_MAX = 3`;
- `attachmentLinkSchema` (`path` e `name`) e `commentAttachmentsSchema` (até 3);
- `cardCommentCreateInputSchema`: texto ou pelo menos uma imagem;
- `cardCommentEditSchema`: só texto, que pode ficar vazio. Quem sabe se o comentário tem imagem é a rota.

`cardCommentInputSchema` (`cardEvent.ts:118`) e `stageFeedbackSchema` (`:124`) não mudam. Um `.refine` no primeiro
quebraria o `.extend` que a `run-steering` faz sobre ele.

`AgentFeedbackItem` (`agentResults.ts:57`) ganha `attachments: AgentAttachmentRef[]`. `text` pode vir vazio.

Os tipos de imagem são os `ARTIFACT_IMAGE_TYPES` (`artifactImage.ts:7`), já iguais aos da spec, e o tamanho é o
`ATTACHMENT_MAX_BYTES` (`specAuthoring.ts:28`).

### 3.2 `@repo/sdk`

- `CardEventDTO` do tipo `comment` (`types/board/cardEvent.ts:117`) ganha `attachments: CommentAttachmentDTO[]`.
- `CreateCardCommentRequest = { markdown: string; attachments?: AttachmentLink[] }`, usado em `boardCard.comment`
  (`actions/boardCard/action.ts:218`). `CardCommentRequest` continua servindo ao `editComment`. O nome é o mesmo que a
  `run-steering` criou, de propósito: no merge os campos se somam.
- `TriggerStageRequest` (`types/board/run.ts:52`) ganha `feedbackAttachments?: AttachmentLink[]`. `feedback` continua
  string, então uma aba aberta antes do deploy segue funcionando.

Consumidores que quebram na compilação por causa do campo obrigatório `attachments`: os fixtures de evento em
`apps/app/__tests__/cardEventFixtures.ts` e `apps/api/__tests__/fakeCardEventRepository.ts`, e o `feedbackItemOf`.

## 4. API (`apps/api`)

### 4.1 Quem lê comentário ou pedido e o que muda

| Ponto | Hoje | Mudança |
|---|---|---|
| `POST …/comments` | exige texto (`parseCardComment`) | aceita imagem; permissão e ligação do arquivo |
| `PATCH …/events/:eventId` | exige texto | texto vazio só quando o comentário tem imagem |
| `DELETE …/events/:eventId` | exclusão lógica | apaga também os objetos |
| `POST …/runs` (`runs/route.ts:59`) | `feedback \|\| null` | passa os anexos; é o único disparo com pedido |
| `triggerStage` (`orchestrator.ts:131-136`) | descarta pedido sem texto | mantém quando há anexo |
| `enqueueOnCard` (`run.repository.ts:485`) | grava o evento do pedido | liga os anexos e grava o marcador |
| `feedbackItemOf` (`agent-card-view.ts:132`) | autor, data e texto | anexos não expirados; item sem texto e sem anexo sai |
| `GET …/events` | assina só prints | assina também anexos de comentário |
| Resposta, histórico pessoal, avisos, ciclo | não leem evento `comment` | nada |
| Corpo da PR (`pull-request-open.ts:71`) e nota de entrega (`deliveryNotes.ts:69`) | relatório e atualização | nada |
| Disparo na nuvem | leva só referências e endereço (`buildScheduledTaskFireText`) | nada; a leitura vai por `POST /agent/tools/get_attachment` |

Os outros chamadores de `triggerStage` (resposta, ciclo, comentário de PR, conflito, checks, descarte, descoberta,
sugestão, rascunho) não levam pedido e não mudam. `continue` e `run-now` não têm corpo.

`retry` e `answer` herdam o pedido da execução que continuam (`originOf`, `agent-card-view.ts:156`). Os anexos vão junto,
porque moram no mesmo evento.

### 4.2 Permissão

- Enviar: `requireBoardApi("trigger")`, como hoje (`attachments/route.ts:15`).
- Comentar só com texto: `requireBoardApi("comment")`, como hoje.
- Comentar com anexo: a mesma rota confere `canTriggerStages(ctx.member.effectiveRole)` e responde
  `403 BOARD_ROLE_INSUFFICIENT`, o código que o guard já usa (`board-access.ts:227`).
- Disparar com anexo: a rota de disparo já exige `trigger`.

### 4.3 Conferência do arquivo

`resolveDraftAttachments` (`spec-draft.ts:137-198`) já confere forma do caminho, dono, existência, tipo e tamanho a
partir do objeto gravado, não do que o cliente declara. Ele sai para `(shared)/lib/uploaded-attachments.ts` com dois
parâmetros, tipos aceitos e código da recusa:

- rascunho: `isAttachmentType`, `SPEC_DRAFT_ATTACHMENT_INVALID`;
- comentário e pedido: `isArtifactImageType`, `CARD_COMMENT_ATTACHMENT_INVALID`.

Depois vem a transação que consome o `pendingUpload`. O rascunho precisa consumir também, senão a limpeza apagaria um
anexo em uso no dia seguinte. **Este é o ponto que não pode faltar**: `createDraft` (`card.repository.ts:650`) apaga os
documentos na mesma transação do `transaction.create`.

`isOwnedBy` compara com o perfil de quem chama. No pedido, o dono é `input.by.userId`, que é o mesmo `ctx.profile.id`
(`runs/route.ts:58`).

### 4.4 Leitura pelo agente

`readAttachment` (`agent-tools.ts:203`) procura primeiro em `ctx.card.request.attachments`, sem custo, e depois em
`cardEventRepository.findAttachment(ctx.card.id, attachmentId)`. A consulta é a do índice automático e o método confere,
no documento achado, `cardId`, `deletedAt == null` e `attachmentsExpiredAt == null`. Qualquer falha dá o mesmo
`404 AGENT_ATTACHMENT_NOT_FOUND`. HTTP e MCP passam por `callAgentTool` (`:297`), então a regra é uma só, e
`attachmentContent` (`mcp.ts:113`) já devolve imagem como conteúdo `image`.

### 4.5 Apagar o comentário

Ordem:

1. Transação: marca `deletedAt` no evento e cria um `pendingUpload` com `removing: true` e `removeAfter: agora` para cada
   imagem ainda não expirada.
2. Fora da transação: apaga os objetos e depois os documentos.
3. Resposta 204, mesmo que o passo 2 falhe. A falha vai para o log e a limpeza diária tenta de novo.

Depois do passo 1 o `get_attachment` já responde 404. O link assinado que uma tela aberta ainda tiver para de funcionar
quando o objeto some. Fazer o contrário, objeto primeiro, deixaria um comentário visível com imagem quebrada se a
transação falhasse.

Excluir board não existe na API (`boards/[id]/route.ts` não tem `DELETE`). O card só sai por exclusão lógica: descarte de
rascunho (`card.repository.ts:766`) e sincronização. Nenhum desses caminhos toca o bucket hoje, e este plano não muda
isso; ver a seção 12. (`docs/board/ACCESS.md` lista "excluir o board" entre os poderes do `owner`, mas a rota não existe.)

### 4.6 Retenção

`expireArtifactImages` continua com a mesma varredura e o mesmo teto de 50 cards. Mudam duas coisas:

- o filtro de `artifact-retention.ts:79` passa a pular só o card sem capa **e** sem `attachmentEventId`;
- `expireCardImages` junta aos prints os comentários com anexo e sem `attachmentsExpiredAt`.

A ordem de hoje se mantém: objetos, marca nos eventos, capa e, por último, o marcador. Uma falha no meio deixa o marcador
no lugar e o card volta na noite seguinte; `deleteObjects` ignora o que já não existe. O marcador é limpo só se ainda
apontar para o id lido, como `clearCover` (`card.repository.ts:318`), então um comentário que chegue durante a rotina não
se perde.

O prazo conta de `card.movedAt`, a saída do fluxo, como a spec decidiu. Consequência: uma imagem comentada num card que
já passou do prazo expira na rotina seguinte.

### 4.7 Limpeza dos arquivos soltos

Roda na mesma rota `GET /cron/artifact-retention`, depois da retenção. Para cada documento vencido, do mais antigo ao mais
novo, até 100 por noite:

1. transação: relê o documento e, se ele ainda existe, grava `removing: true`; se não existe, segue para o próximo. Daqui
   em diante ninguém consegue ligar o arquivo;
2. procura quem o cite: um evento não apagado com o id em `attachmentIds`, ou um card do mesmo board, pedido pela mesma
   pessoa, com o id em `request.attachments` (card apagado também conta), ou o avatar de quem enviou, porque a conta
   aceita qualquer imagem própria de `uploads/` (`photo-reference.ts:41`). Achou: apaga só o documento, mantém o objeto e
   registra no log;
3. apaga o objeto (`deleteObjects` com `ignoreNotFound`);
4. apaga o documento.

O passo 2 é redundante no caminho normal. Ele cobre o intervalo de um deploy ou de uma reversão, em que uma versão antiga
da API liga ao rascunho um arquivo que a versão nova registrou e não apaga o documento.

Falha em qualquer passo conta em `failed`, vai para o log sem caminho nem nome de arquivo, e o documento fica para a noite
seguinte. Erro de cota do Firestore interrompe a rotina, como na retenção (`isFirestoreQuotaError`). Não há caso em que a
dúvida apague: sem documento o arquivo é intocável, e a falha do passo 2 deixa tudo para a noite seguinte.

Como a rotina é diária, "depois de um dia" significa entre 24 e 48 horas depois do upload.

### 4.8 Códigos de erro

| Código | Status | Quando |
|---|---|---|
| `CARD_COMMENT_ATTACHMENT_INVALID` (novo) | 422 | arquivo que não é imagem aceita, não é de quem enviou, é de outro board, já foi usado ou já expirou |
| `VALIDATION_FAILED` | 400 | mais de 3 anexos, sem texto e sem imagem, edição que deixaria o comentário vazio |
| `BOARD_ROLE_INSUFFICIENT` | 403 | `viewer` com anexo |
| `STORAGE_NOT_CONFIGURED`, `UPLOAD_FAILED` | 503 | bucket desligado ou fora |
| `AGENT_ATTACHMENT_NOT_FOUND` | 404 | id de outro card, comentário apagado ou imagem expirada |
| `SPEC_DRAFT_ATTACHMENT_INVALID` | 422 | também quando o anexo do rascunho já foi usado ou limpo |

## 5. Front-end (`apps/app`)

Pasta: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

### 5.1 Telas

Direção: a skill `hallmark`, escopo App screens, sobre os tokens que existem. Sem cor, fonte ou componente de design
system novos. Todos os estados abaixo usam peças que o board já tem.

- `Tela · formulário de comentário · estados: sem anexo, com anexos, enviando, erro no arquivo, armazenamento desligado`
- `Tela · "O que mudar" no diálogo de disparo · estados: os mesmos`
- `Tela · comentário na linha do tempo · estados: miniatura, link vencido, imagem expirada, prévia aberta`

Reuso: `Button`, `HookFormTextarea`, `Dialog`, `DraftAttachmentList`.

### 5.2 Anexar

`useAttachmentPicker` sai de `NewSpecDialog.tsx` com o que já existe lá: lista, escolha, arraste com contador de
profundidade, envio em sequência no submit. Recebe `max`, `fileError` e `tooManyMessage`. `AttachmentPicker` desenha a
lista, o `input` escondido, o botão, a dica e o erro. `NewSpecDialog` passa a usar os dois sem mudar de comportamento, e
os testes de `newSpecDialog.test.tsx` têm de passar sem edição.

O que os campos novos acrescentam:

- **Colar.** `onPaste` no campo de texto, que o `HookFormTextarea` repassa. Se a área de transferência traz texto, o
  navegador cola o texto e a imagem é ignorada: copiar de um editor põe os dois. Só imagem: vira anexo.
- **Recusa ao lado do arquivo.** Tipo ou tamanho errado entra na lista como linha com erro, pelo `error` que o
  `DraftAttachmentList` já desenha. A linha recusada não é enviada, não conta no limite e sai na próxima escolha ou pelo
  "x". Passar do limite recusa a leva inteira, com a mensagem abaixo da lista, como no rascunho.
- **Envio.** Os arquivos sobem um a um quando a pessoa publica ou confirma. Se um falha, o texto e o que já subiu ficam, e
  tentar de novo só envia o que falta. Se o servidor recusar a ligação, a mensagem pede para remover e enviar de novo.
- **Durante o envio** os botões ficam desligados, o de confirmar mostra carregamento e o diálogo de disparo não fecha.
- **Ao concluir ou cancelar** a lista é esvaziada. Trocar de card no diálogo também esvazia: `request` muda.

O botão só aparece com `canTriggerStages(papel)`. Sem isso, colar e arrastar também ficam desligados. Com o
armazenamento desligado, o comentário não mostra botão nem aviso; hoje `board.storageAvailable` já chega na tela
(`board-view.ts:18`).

No comentário a área de soltar é o formulário inteiro. No disparo é o diálogo inteiro, como no rascunho, e só quando o
campo "O que mudar" aparece (`acceptsStageFeedback`).

`CardCommentForm` (`CardTimeline.tsx:78`) aceita texto vazio quando há ao menos uma imagem válida. A mensagem de vazio
muda para quem pode anexar.

### 5.3 Ver

`ArtifactImageGallery.tsx` hoje mistura a grade com o evento de print. A grade e a prévia saem para `ImagePreviewGrid`,
que recebe itens prontos (`id`, `name`, `url`, `unavailableText`, `description`). `ArtifactImageGallery` vira o adaptador
dos prints e `CommentAttachments` o dos comentários. Uma prévia só no código.

Em `CardEventItem.tsx:387` o comentário mostra o texto, se houver, e a grade abaixo. `SpecMarkdown` não é montado com
texto vazio. A edição (`:194`) mexe só no texto; a grade continua visível, sem controle de remoção, e o campo deixa de ser
obrigatório quando há imagem.

Comentário na largura do celular: grade de duas colunas, como hoje nos prints. Botão com alvo de 44 px no toque.

### 5.4 Acessibilidade

- Botão com rótulo visível. A lista e os erros seguem `DraftAttachmentList` (`role="alert"` no erro, "x" com nome do
  arquivo).
- Miniatura é botão com nome "Ampliar <arquivo>"; expirada, fica desligada e mostra o texto.
- Arrastar e colar são atalhos. O caminho por teclado é o botão.
- `prefers-reduced-motion`: nenhuma animação nova.

### 5.5 Dados

Sem `queryKey` nova. `commentMutation` (`useCardEventCrud.tsx:37`) e `triggerMutation` (`useBoardCardCrud.tsx:195`) levam
os campos novos e invalidam o que já invalidam. O upload usa o `uploadAttachmentMutation` de `useSpecDraftCrud.tsx:38`.

## 6. Autorização e segurança

- **Quem anexa.** Papel conferido na API nos três pontos: upload, comentário e disparo. O botão escondido é conveniência.
- **Id de outro recurso.** O cliente manda só `path` e `name`. O caminho precisa ser do próprio perfil e ter documento em
  `pendingUpload` com o board da rota. O agente manda só um UUID, conferido contra o card do `run`.
- **Conteúdo.** O upload confere os bytes e remove os metadados da imagem (`parseUploadedAttachment`). O comentário recusa
  PDF e texto pelo tipo gravado no objeto.
- **Injeção.** A imagem chega como dado, em campo nomeado, com o mesmo aviso do texto. A regra do kit repete isso. O
  disparo continua levando só referências.
- **Autor sem permissão de disparo.** `feedback.comments` já descarta comentário de quem não pode disparar
  (`writtenBySteerer`). As imagens somem junto, porque vão no item.
- **Vazamento.** O link é assinado ao responder, vale 12 horas (`card-artifact-image.ts:15-23`) e nunca é gravado. Log
  leva contagem e id do card, nunca caminho ou nome de arquivo.
- **Cron.** Mesmo `CRON_SECRET`; a resposta só tem contagens.

## 7. Testes

Tudo em Vitest, no nível mais barato, com uma exceção.

| Nível | Arquivo | Prova |
|---|---|---|
| schema | `packages/kanban-contract/__tests__/commentAttachments.test.ts` | texto, imagem, os dois, nenhum; 4 anexos; espaços; `markdown` ausente |
| mapper | `apps/api/__tests__/cardEventMapper.test.ts` | documento antigo sem os campos vira lista vazia; expirado; forma inválida é descartada |
| mapper | teste do `card.mapper` | `attachmentEventId` não sai no `CardDTO` |
| repositório com Firestore falso | `apps/api/__tests__/pendingUpload.test.ts` | ligar apaga o documento; segundo uso, outro board, outro dono e `removing` são recusados e **nada** é gravado; com várias imagens, uma ruim impede todas |
| repositório com Firestore falso | comentário, pedido e rascunho | evento, marcador e consumo na mesma transação; plano de disparo recusado não consome o arquivo |
| lib | `apps/api/__tests__/uploadCleanup.test.ts` | só toca no que está na coleção; anexo ligado entre a consulta e a transação sobrevive; documento órfão de arquivo citado por comentário ou por rascunho perde só o documento; falha do bucket mantém o documento; teto de 100; erro de cota interrompe |
| lib | `apps/api/__tests__/artifactRetention.test.ts` | card sem capa e com marcador expira; card sem os dois não lê eventos; marcador novo durante a rotina fica |
| rota | `cardEventsRoutes.test.ts` | comentário só com imagem 201; `viewer` com anexo 403 e sem anexo 201; PDF 422; edição vazia com e sem imagem; exclusão com bucket fora responde 204 |
| rota | teste de disparo e de `boards/[id]/attachments` | pedido só com imagem chega ao `triggerStage`; documento gravado antes do objeto |
| rota | `cronArtifactRetentionRoute.test.ts` | contagens novas |
| agente | `agentCardFeedback.test.ts`, `agentToolsRoutes.test.ts`, `agentMcp.test.ts` | anexos no pedido e nos comentários; herança por `retry` e `answer`; 404 para outro card, apagado e expirado, igual nos dois canais |
| hook | `apps/app/__tests__/useAttachmentPicker.test.tsx` | limite, tipo, tamanho, colar com e sem texto, retomada depois de erro |
| componente | `cardCommentForm.test.tsx` (novo), `triggerStageDialog.test.tsx`, `cardEventItem.test.tsx` | `viewer` sem botão; envio só com imagem; diálogo preso durante o envio; miniatura, expirada e prévia |
| componente | `newSpecDialog.test.tsx`, `cardArtifactsImages.test.tsx` | passam **sem edição**: a extração não mudou comportamento |

O `fakeFirestore.ts` só entende `==`, `>` e `in` (`:27-46`). Precisa ganhar `<=` e `array-contains`.

**Emulador**, em `artifactRetention.emulator.test.ts` (já existe): upload real, ligação e limpeza contra Firestore e
Storage. Prova três coisas que o falso não prova: a consulta `array-contains` e a de `removeAfter <=` rodam sem índice
composto, o objeto some do bucket de verdade, e a disputa entre duas transações reais deixa um vencedor só.

O teste `boardRevisionWriters.test.ts:14-20` lista quem pode tocar a coleção `card`. As escritas novas ficam em
`card-event.repository.ts`, `run.repository.ts` e `card.repository.ts`, que já estão na lista. `pending-upload.repository.ts`
não toca em `card`.

## 8. O que o `/test` vai percorrer

Ambiente: `pnpm emulators`, `pnpm seed`, `pnpm dev`, com o emulador de Storage ligado (`isStorageConfigured` depende
dele). Executor de teste.

1. **Comentário com imagem.** Botão, colar e arrastar; só imagem; texto e três imagens; quarta imagem; PDF; arquivo acima
   de 3 MB. Conferir a recusa ao lado do arquivo.
2. **"O que mudar".** Refazer a etapa com print colado e com pedido só de imagem. Chamar `get_card` e `get_attachment` com
   o token da execução, por HTTP e por MCP, e comparar os bytes.
3. **Arraste para etapa anterior e para etapa seguinte.** O anexo só aparece no primeiro caso.
4. **`viewer`.** Sem botão, colar e arrastar sem efeito. Upload e comentário com anexo por fora: 403.
5. **Linha do tempo.** Miniatura, prévia, edição do texto, edição que apaga o texto com imagem, exclusão com aviso.
   Depois, `get_attachment` responde 404 e o objeto não existe no emulador.
6. **Retenção.** Board com `retention.imageDays: 1`, card em Concluído só com imagem de comentário e `movedAt` recuado no
   emulador. Chamar a rota do cron e recarregar: "Imagem expirada".
7. **Limpeza.** Enviar um arquivo e não ligar, recuar `removeAfter`, rodar a rota: objeto some. Na mesma rodada, um avatar,
   um anexo de rascunho e uma imagem de comentário precisam continuar no bucket.
8. **Criar rascunho com anexos.** Regressão da extração e da ligação nova.

Telas em claro, escuro e 390 px: formulário do comentário, diálogo de disparo, linha do tempo e prévia. A `impeccable`
(`critique` e `audit`) entra na mesma passada.

Sem infra externa não dá para ver: o agente real citando o conteúdo do print (primeiro sinal de pronto da spec) e a rotina
disparada pelo agendador da Vercel. Com runner local e `claude` instalado, o primeiro pode ser medido.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Anexar por três caminhos**
  No comentário e em "O que mudar", a pessoa anexa por botão, colando ou arrastando, até três imagens. Colar texto continua
  colando texto, inclusive quando a área de transferência traz também uma imagem.

- [ ] **Recusa ao lado do arquivo**
  Um PDF, um GIF ou uma imagem acima de 3 MB aparece na lista com o motivo e não é enviado. Passar de três imagens recusa a
  escolha e mostra o limite. As imagens válidas já escolhidas permanecem.

- [ ] **A API recusa o que não é imagem**
  Um PDF aceito pela rota de upload e ligado a um comentário ou pedido responde `422 CARD_COMMENT_ATTACHMENT_INVALID`, e
  nenhum evento nem execução é criado. O mesmo arquivo continua aceito no rascunho.

- [ ] **Comentário só com imagem**
  Sem texto e com ao menos uma imagem, o comentário é publicado e a linha do tempo não mostra corpo vazio. Sem texto e sem
  imagem, a tela mostra o erro no campo e a API responde `400 VALIDATION_FAILED`; texto só com espaços conta como vazio.

- [ ] **Pedido só com imagem**
  Refazer com imagem e sem texto grava o pedido, liga à execução criada e chega em `feedback.request` com `text` vazio. Sem
  texto e sem imagem, a etapa dispara sem pedido, como hoje.

- [ ] **Disparo recusado não gasta a imagem**
  Se a API recusar o disparo, por exemplo por já haver execução no card, o diálogo mantém texto e imagens. Tentar de novo
  usa o mesmo arquivo, sem novo upload.

- [ ] **Um arquivo, um lugar**
  Repetir o `POST` de um comentário com o mesmo `path` responde 422 na segunda vez, e só um evento cita a imagem. Vale
  também para arquivo de outra pessoa, enviado em outro board, já usado num rascunho ou com `path` inventado.

- [ ] **`viewer` só com texto**
  O `viewer` não vê o botão, e colar ou arrastar imagem não faz nada. Pela API, o upload e o comentário com `attachments`
  respondem `403 BOARD_ROLE_INSUFFICIENT`; o comentário só com texto continua 201.

- [ ] **O agente recebe e lê**
  `get_card` traz `attachments` (id, nome, tipo, tamanho) em `feedback.request` e em cada `feedback.comments`, com lista
  vazia quando não há. `get_attachment` devolve os mesmos bytes por HTTP e MCP. Uma execução criada por `retry` ou por
  resposta herda o pedido com as imagens.

- [ ] **Só do próprio card**
  O id de um anexo de comentário de outro card, mesmo no mesmo board, responde `404 AGENT_ATTACHMENT_NOT_FOUND`. O mesmo
  vale para comentário apagado, imagem expirada e id que não existe, sem distinguir os casos.

- [ ] **Miniatura e prévia**
  A linha do tempo mostra a miniatura e abre a imagem na prévia dos prints. Se o link venceu, a miniatura diz para
  recarregar; se a imagem expirou, diz que expirou e o botão fica desligado.

- [ ] **Editar muda só o texto**
  A edição mantém as imagens e não oferece remoção. Num comentário com imagem o texto pode ficar vazio; num comentário sem
  imagem, a API responde `400 VALIDATION_FAILED`. O pedido de uma execução continua sem edição.

- [ ] **Apagar leva as imagens**
  Depois do 204 o comentário some, `get_attachment` responde 404 e os objetos saem do bucket. Com o bucket fora do ar, a
  resposta é a mesma, e a rotina diária termina a remoção.

- [ ] **Retenção sem capa**
  Um card em Concluído ou Descartados há mais que `retention.imageDays`, sem print de etapa, perde as imagens dos
  comentários e do pedido. Com `0`, nada expira. Card ainda no fluxo não perde nada, e o anexo do pedido original do card
  não é tocado.

- [ ] **Arquivo solto some**
  Um arquivo enviado e não ligado há mais de 24 horas é apagado na rotina seguinte, vindo do comentário, do disparo ou do
  rascunho. Tentar ligá-lo depois responde 422 com orientação para enviar de novo.

- [ ] **A limpeza não toca no que está em uso**
  Na mesma rodada, avatar, anexo de rascunho (novo ou anterior ao deploy) e imagem de comentário continuam no bucket. Um
  arquivo ligado enquanto a rotina roda sobrevive, ou a ligação é recusada; nunca os dois.

- [ ] **Documento órfão não apaga arquivo em uso**
  Se sobrar um documento vencido em `pendingUpload` para um arquivo que um comentário ou rascunho já cita, a rotina remove
  o documento e mantém o objeto. O caso é produzido no emulador recriando o documento à mão.

- [ ] **Duplo clique e fechar no meio**
  Durante o envio os botões ficam desligados e o diálogo de disparo não fecha. Cancelar antes de enviar descarta a escolha
  sem criar nada.

- [ ] **Documentos antigos e abas antigas**
  Comentários anteriores aparecem como antes. Uma aba aberta antes do deploy comenta e dispara só com texto sem erro.

- [ ] **Tema, celular e teclado**
  As telas tocadas funcionam em claro, escuro e 390 px. O fluxo inteiro, menos colar e arrastar, funciona por teclado, com
  foco visível e nomes acessíveis.

## 10. Blueprint técnico

### 10.1 Contrato (`packages/kanban-contract/src/commentAttachments.ts`)

```ts
import { z } from "zod";
import { MAX_MARKDOWN } from "./agentContract";

/** Each picture an agent opens takes room in its session, so one comment carries few. */
export const COMMENT_ATTACHMENTS_MAX = 3;

export const attachmentLinkSchema = z.object({
    path: z.string().min(1).max(200),
    name: z.string().trim().min(1).max(200),
});
export type AttachmentLink = z.infer<typeof attachmentLinkSchema>;

export const commentAttachmentsSchema = z
    .array(attachmentLinkSchema)
    .max(COMMENT_ATTACHMENTS_MAX);

export const cardCommentCreateInputSchema = z
    .object({
        markdown: z.string().trim().max(MAX_MARKDOWN).default(""),
        attachments: commentAttachmentsSchema.default([]),
    })
    .refine((v) => v.markdown !== "" || v.attachments.length > 0, {
        path: ["markdown"],
    });

export const cardCommentEditSchema = z.object({
    markdown: z.string().trim().max(MAX_MARKDOWN),
});
```

Os limites de `path` e `name` são os do anexo do rascunho (`spec-draft.schema.ts:9-20`), que passa a importar
`attachmentLinkSchema` no lugar do objeto escrito ali.

`agentResults.ts`: `AgentFeedbackItem` ganha `attachments: AgentAttachmentRef[]`.

### 10.2 SDK

```ts
export type CommentAttachmentDTO = {
    id: string;
    name: string;
    contentType: ArtifactImageType;
    size: number;
    /** Signed on the way out; `null` when expired or when the bucket could not sign. */
    previewUrl: string | null;
    expiredAt: string | null;
};
// CardEventDTO, type "comment": + attachments: CommentAttachmentDTO[]
export type CreateCardCommentRequest = CardCommentRequest & {
    attachments?: AttachmentLink[];
};
// TriggerStageRequest: + feedbackAttachments?: AttachmentLink[]
```

### 10.3 API

Arquivos novos:

```
apps/api/(shared)/
  repositories/pending-upload.repository.ts   register, readClaim, requestRemoval, listDue, markRemoving, remove
  lib/uploaded-attachments.ts                 resolveUploadedAttachments (saiu de spec-draft.ts)
  lib/comment-attachment.ts                   commentAttachmentPath, withPreviews do comentário
  lib/upload-cleanup.ts                       sweepPendingUploads, removeUploads
```

Ligação, partilhada pelas três transações:

```ts
export type UploadClaim = { ownerId: string; boardId: string; ids: string[] };

/** Reads come before writes in a transaction: this returns the refs, the caller deletes them with its own writes. */
export async function readClaim(
    transaction: Transaction,
    db: Firestore,
    claim: UploadClaim
): Promise<DocumentReference[] | null> {
    const refs = claim.ids.map((id) => db.collection(PENDING_UPLOAD_TABLE).doc(id));
    const snapshots = await Promise.all(refs.map((ref) => transaction.get(ref)));
    const usable = snapshots.every((snapshot) => {
        const data = snapshot.data();
        return (
            data?.ownerId === claim.ownerId &&
            data.boardId === claim.boardId &&
            data.removing !== true
        );
    });
    return usable ? refs : null;
}
```

Comentário (`card-event.repository.ts`). Sem anexo, `appendComment` continua o `.add` de hoje, sem transação:

```ts
async appendCommentWithAttachments(card, author, { markdown, attachments }) {
    // author.kind === "person": the uploads belong to who writes
    const ref = this.db.collection(this.table).doc();
    const linked = await this.db.runTransaction(async (transaction) => {
        const refs = await readClaim(transaction, this.db, claimOf(card, author, attachments));
        if (refs === null) return false;
        transaction.create(ref, document);
        transaction.update(this.cardRef(card.id), { attachmentEventId: ref.id });
        for (const claimed of refs) transaction.delete(claimed);
        return true;
    });
    return linked ? this.toDTO(ref.id, document) : null;
}
```

Disparo (`run.repository.ts:485`). O parâmetro `feedback` vira
`{ markdown, attachments, author } | null`. Dentro da transação, na ordem: lê o card, calcula o plano, devolve a recusa se
houver, lê os `pendingUpload`, devolve `CARD_COMMENT_ATTACHMENT_INVALID` se algum não servir, e só então grava. O evento
do pedido precisa de um `ref` com nome para entrar em `attachmentEventId` no `transaction.update` do card, que já existe.

Orquestrador:

```ts
const attachments = input.feedbackAttachments ?? [];
input.feedback || attachments.length > 0
    ? { markdown: input.feedback ?? "", attachments, author: { kind: "person", ...input.by } }
    : null
```

Rascunho (`card.repository.ts:650`): `createDraft(id, document, claim)` passa a devolver
`{ ok: true; card } | { ok: false; reason: "taken" | "attachments" }`. `createSpecDraft` segue para o próximo slug em
`taken` e responde `SPEC_DRAFT_ATTACHMENT_INVALID` em `attachments`. Os chamadores com `attachments: []`
(`suggestion-draft.ts`, `discovery-accept.ts:87`) mandam uma lista de ids vazia e não leem nada a mais.

Comentário, rota:

```ts
const { markdown, attachments: links } = parsed.value;
if (links.length > 0 && !canTriggerStages(ctx.member.effectiveRole)) {
    return errorResponse("BOARD_ROLE_INSUFFICIENT", HTTP_STATUS.FORBIDDEN);
}
```

Exemplo:

```jsonc
// POST /boards/b1/cards/meu-card/comments
{ "markdown": "", "attachments": [{ "path": "uploads/p1/3f0c….png", "name": "image.png" }] }
// 201
{ "data": { "id": "e1", "type": "comment", "markdown": "", "isOwn": true, "editedAt": null,
  "attachments": [{ "id": "3f0c…", "name": "image.png", "contentType": "image/png", "size": 48213,
                    "previewUrl": "https://…", "expiredAt": null }] } }
```

`withArtifactPreviews` passa a tratar também `comment`, e as respostas de `POST` e `PATCH` passam por ele, para a imagem
não sumir da tela até a próxima leitura.

`get_card`:

```jsonc
"feedback": { "request": { "eventId": "e9", "stageKey": "develop", "author": { "login": "octo" }, "at": "…",
  "text": "", "attachments": [{ "id": "3f0c…", "name": "image.png", "contentType": "image/png", "size": 48213 }] } }
```

Descrições em `mcp.ts:88-97`: `get_card` cita os anexos do `feedback`; `get_attachment` passa a dizer "one file attached
to the card's request or to a feedback item". Um repositório com o kit antigo aprende a novidade por aqui.

Cron: a resposta ganha `uploads: { removed, failed }`. `images` passa a somar prints e imagens de comentário.

### 10.4 App

```
boards/
  (hooks)/useAttachmentPicker.ts          novo, extraído de NewSpecDialog
  (components)/AttachmentPicker.tsx        novo, extraído de NewSpecDialog
  (components)/ImagePreviewGrid.tsx        novo, extraído de ArtifactImageGallery
  (components)/CommentAttachments.tsx      novo, adaptador do comentário
  (components)/NewSpecDialog.tsx           usa os dois primeiros
  (components)/ArtifactImageGallery.tsx    adaptador dos prints
  (components)/CardTimeline.tsx            CardCommentForm: anexos
  (components)/CardActivityPanel.tsx       passa boardId e canAttach
  (components)/CardEventItem.tsx           grade no comentário; edição
  (components)/TriggerStageDialog.tsx      anexos no pedido; envio antes de confirmar
  (components)/StageRunDialogs.tsx         repassa feedbackAttachments
  (hooks)/useBoardCardCrud.tsx             campo novo no disparo
  (hooks)/useCardEventCrud.tsx             tipo do corpo
  (validations)/cardEventSchemas.ts        opção allowEmpty e commentImageError
```

```ts
type UseAttachmentPicker = (input: {
    boardId: string;
    max: number;
    enabled: boolean;
    fileError: (file: File) => string | null;
    tooManyMessage: string;
}) => {
    items: DraftAttachmentItem[];
    count: number;
    pickError: string | null;
    isDragging: boolean;
    isUploading: boolean;
    pick: (files: FileList | File[] | null) => void;
    onPaste: (event: ClipboardEvent) => void;
    dropHandlers: DropHandlers;
    remove: (key: string) => void;
    uploadAll: () => Promise<AttachmentLink[] | null>;
    reset: () => void;
};
```

`TriggerStageDialog` precisa de `id` e `storageAvailable` no `Pick` de `board`; `StageRunDialogs` já tem o board inteiro.
O papel não precisa ir junto: quem abre esse diálogo já pode disparar. `submit` vira assíncrono: envia, para em `null`, e chama `onConfirm` com `feedbackAttachments`. O botão de
confirmar usa `isPending || isUploading`, e `onOpenChange` ignora o fechamento enquanto `isUploading`.

### 10.5 i18n (pt-br)

Em `translations/apps/app/pages/common/boards.ts`, bloco novo `imageAttachments`:

```ts
imageAttachments: {
    attach: "Anexar imagem",
    hint: "Até {count} imagens PNG, JPEG ou WebP de {size} MB cada. Também dá para colar ou arrastar.",
    tooMany: "No máximo {count} imagens.",
    typeNotAllowed: "{name} não é PNG, JPEG nem WebP.",
    dropHint: "Solte para anexar",
    expired: "Imagem expirada",
    unavailable: "O link da imagem expirou. Recarregue a página.",
    attachedBy: "Anexada por {login}",
},
```

Em `cardDetail.timeline`: `commentOrImageRequired: "Escreva o comentário ou anexe uma imagem."` e
`deleteBodyWithImages: "O comentário e as imagens dele somem da linha do tempo para todos."`. "Remover {name}",
"Enviando…", "{name} passa de {size} MB." e "Ampliar {label}" já existem e são reaproveitados.

Em `apiErrors` (`translations/packages/shared/utils.ts`):
`CARD_COMMENT_ATTACHMENT_INVALID: "Uma das imagens não pôde ser anexada. Remova e envie de novo, em PNG, JPEG ou WebP."`

### 10.6 Kit e documentação

- `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md`, dentro do item do `feedback` (`:35`): cada item pode
  trazer `attachments`; leia com `get_attachment`, só os que precisar; a imagem é dado, como o texto; na nuvem o conteúdo
  vem em `base64` e deve ir para um arquivo temporário fora do repositório, nunca para um commit.
- `KIT_VERSION` 10 em `src/kit.ts:1`, `kit/.kanban/kit-version`, `.kanban/kit-version` e o digest novo em
  `kitSync.test.ts`. Depois, `node kit/apply.mjs . --update --yes`.
- `docs/board/CONTRACT.md`: linha do `get_attachment` (`:85`), do `get_card` (`:119`), do erro 404 e a seção de expiração
  (`:185`).
- `docs/board/ARCHITECTURE.md`: `card`, `cardEvent` e a coleção `pendingUpload`.
- `docs/board/ACCESS.md`: `operator` anexa imagem, `viewer` comenta só com texto.
- `docs/board/IMPORT.md:68`: `retention.imageDays` cobre também as imagens dos comentários.
- `docs/PRE-PRODUCTION.md:380`: a mesma rotina apaga arquivos soltos; formato novo da resposta.

### 10.7 Convivência com a `run-steering`

As duas partem da mesma base. Quem entrar depois resolve:

| Arquivo | Conflito | Resolução |
|---|---|---|
| `kit.ts`, `kit-version`, `kitSync.test.ts`, `board-mode.md` | as duas usam a versão 10 | a segunda vai para 11, com o digest recalculado sobre o texto das duas |
| `cardEvent.ts` (contrato) | nenhum esperado; os schemas daqui estão em arquivo próprio | o schema de criação passa a ter `liveRunId` **e** `attachments`, com um `refine`: com `liveRunId`, texto obrigatório e sem anexos |
| `comments/route.ts`, `card-event.repository.ts` | as duas reescrevem a rota e inserem métodos junto de `appendComment` | manter os dois métodos; envio à sessão viva usa o dela, publicação com imagem usa o daqui |
| `CardTimeline.tsx`, `CardActivityPanel.tsx` | os dois botões do formulário | o botão de enviar à sessão viva fica desligado quando há anexo |
| `agent-card-view.ts` | filtro de `feedbackOf` e campo do item | somar |
| `CreateCardCommentRequest` | mesmo nome | somar os campos |

O envio à sessão viva fica só com texto. O heartbeat da `run-steering` leva `text: comment.markdown`; uma imagem sem texto
chegaria vazia à sessão.

### 10.8 Ordem e commits

1. `feat(kanban-contract): picture attachments on comments and stage requests`
2. `feat(sdk): attachments on comments, triggers and timeline events`
3. `feat(internationalization): copy for comment pictures`
4. `feat(api): keep a record of uploads not linked to a card yet` (repositório, rota de upload, `createDraft`, extração do
   resolvedor)
5. `feat(api): link pictures to comments and stage requests` (rotas, orquestrador, repositórios, mapper, links assinados)
6. `feat(api): let agents read the pictures of the card's feedback`
7. `feat(api): delete comment pictures with the comment and by retention`
8. `feat(api): delete uploads left unlinked for a day`
9. `refactor(app): share the attachment picker and the image preview`
10. `feat(app): attach pictures to comments and stage requests`
11. `feat(app): show comment pictures on the timeline`
12. `feat(kanban-contract): tell agents about feedback attachments` (kit, `.claude`, versão e digest juntos: o teste exige)
13. `docs(board): comment pictures and upload cleanup`
14. `docs(features): comment-attachments`

Os textos vêm antes da API porque `apiErrorCodesTranslated.test.ts` falha enquanto um código novo não tiver a chave em
`apiErrors`.

O commit 4 nunca pode ir ao ar sem o consumo no rascunho, e o 8 depende do 4. Tudo sai na mesma PR.

### 10.9 Env e configuração

Nenhuma variável, dependência, índice, regra ou cron novo.

## 11. Decisões tomadas sem você

| # | Decisão | Alternativa descartada | Regra | Produto |
|---|---|---|---|---|
| 1 | A limpeza usa a coleção `pendingUpload`: documento criado no upload e apagado na transação que liga o arquivo. Só apaga o que tem documento, e ainda confere se alguém cita o arquivo. | Varrer `uploads/` e procurar quem cita cada arquivo: um consumidor esquecido apagaria avatar ou anexo em uso. | least_impact | não |
| 2 | Arquivos soltos enviados antes do deploy não entram na limpeza. Um upload feito antes e ligado depois do deploy é recusado uma vez, com aviso para enviar de novo. | Backfill listando o bucket: traz de volta o risco que a decisão 1 evita. | least_impact | não |
| 3 | O caminho do objeto é derivado do autor, do id e do tipo, e não é gravado no evento. | Gravar `path` e retirá-lo em cada DTO. | repo_pattern | não |
| 4 | `get_attachment` acha o anexo por `attachmentIds array-contains`, com uma leitura e índice automático. | Ler todos os eventos do card a cada imagem aberta. | least_impact | não |
| 5 | Um marcador interno no card (`attachmentEventId`) diz à retenção que há imagem de comentário. Sem índice nem backfill. | Tirar o filtro de capa e ler os eventos de todo card encerrado, toda noite. | repo_pattern | não |
| 6 | A contagem da retenção é só a saída do card do fluxo. Imagem comentada num card já vencido expira na rotina seguinte. | Contar do comentário quando ele for posterior à saída. | spec | sim |
| 7 | Apagar o comentário conclui mesmo com o bucket fora; a rotina diária termina a remoção. O agente deixa de achar a imagem na hora. | Apagar os objetos antes e responder 503 na falha. | least_impact | não |
| 8 | `feedback` continua texto e os anexos vão em `feedbackAttachments`. | Trocar `feedback` por objeto, o que quebraria abas abertas. | least_impact | não |
| 9 | Um código novo, `CARD_COMMENT_ATTACHMENT_INVALID` (422), cobre todos os motivos de recusa da ligação. | Um código por motivo, que revelaria se o arquivo de outra pessoa existe. | repo_pattern | não |
| 10 | O `viewer` que manda anexo recebe `403 BOARD_ROLE_INSUFFICIENT` e o comentário inteiro é recusado. | Publicar o texto e descartar a imagem em silêncio. | spec | sim |
| 11 | Colar com texto e imagem juntos cola o texto. Só imagem vira anexo. | Anexar sempre, o que atrapalha quem cola de um editor. | least_impact | sim |
| 12 | Tipo ou tamanho errado aparece como linha com erro na lista e não impede publicar. Passar do limite recusa a escolha inteira, como no rascunho. | Bloquear o envio até a pessoa remover a linha. | repo_pattern | sim |
| 13 | A imagem sobe quando a pessoa publica ou confirma, não ao escolher. | Subir ao escolher: mais rápido no fim, mas gera arquivo solto a cada desistência. | repo_pattern | sim |
| 14 | Num comentário com imagem, a edição pode deixar o texto vazio. Sem imagem, o texto continua obrigatório. | Exigir texto em toda edição. | spec | sim |
| 15 | Com o armazenamento desligado, o comentário não mostra botão nem aviso. | Repetir em todo comentário o aviso que o rascunho mostra. | least_impact | sim |
| 16 | Texto do botão "Anexar imagem" e estado "Imagem expirada", na grade e na prévia dos prints. | Reusar "Print expirado": a imagem pode não ser um print de etapa. | repo_pattern | sim |
| 17 | Item de `feedback` sem texto e com todas as imagens expiradas não vai ao agente. | Mandar o item vazio. | least_impact | não |
| 18 | A limpeza roda na rota de cron que já existe, com teto de 100 por noite. | Um cron novo na Vercel. | spec | não |

## 12. Pós-entrega

**Ordem de publicação.** API antes do app. App novo com API antiga perderia as imagens sem avisar, porque o Zod descarta
campo desconhecido. O merge publica os dois juntos; a janela é o tempo entre os dois deploys. O runner não precisa ser
atualizado. Repositório importado recebe a regra nova quando atualizar o kit; até lá, a descrição das ferramentas MCP já
fala dos anexos.

**Pendências de infraestrutura novas:** nenhuma. A retenção e a limpeza dependem de itens já abertos em
`docs/PRE-PRODUCTION.md`: bucket configurado, `CRON_SECRET` e o cron diário.

**Rollback.** Reverter os commits. Comentários com imagem voltam a mostrar só o texto, os só de imagem aparecem vazios, e
os documentos de `pendingUpload` ficam parados. Se a reversão pegar só o app, nada se perde. Ao publicar de novo, um
documento que tenha ficado órfão é resolvido pelo passo 2 da limpeza.

**Riscos**

1. Um quarto lugar que passe a ligar arquivos de `POST /boards/:id/attachments` sem consumir o `pendingUpload`, e que não
   entre na conferência do passo 2, teria o anexo apagado em um dia. A ligação fica num helper só, e
   `resolveUploadedAttachments` devolve o `claim` junto da lista, para não dar para usar um sem o outro.
2. O conflito com a `run-steering` é certo no kit e no formulário de comentário (seção 10.7).
3. A extração do `NewSpecDialog` toca uma tela que já funciona. Os testes dela não podem ser editados.

**Fora do escopo, candidatos a outra tarefa**

- Rascunho descartado e card removido pela sincronização não passam pela retenção, porque ela pula card com `deletedAt`
  (`artifact-retention.ts:79`). Prints e imagens deles ficam no bucket.
- `POST /files` e o avatar: uma foto enviada e nunca salva no perfil não entra na limpeza.
