# Handoff do develop: imagem no comentário e no pedido de refazer a etapa

O comentário e o campo "O que mudar" aceitam até três imagens. O agente as recebe em `feedback` e lê com
`get_attachment`. A coleção `pendingUpload` registra cada upload e é consumida por quem liga o arquivo. Nada foi
commitado. Um item do plano ficou de fora: a regra do kit (ver Desvios).

## Blueprint para arquivos

Caminhos da API relativos a `apps/api`, do app a `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

- Contrato: `packages/kanban-contract/src/{commentAttachments.ts,index.ts,agentResults.ts}`.
- SDK: `packages/sdk/src/types/board/{cardEvent.ts,run.ts}` e `actions/boardCard/action.ts`.
- Registro de upload e rascunho: `(shared)/{mappers/pending-upload.mapper.ts,repositories/pending-upload.repository.ts,lib/uploaded-attachments.ts,lib/object-path.ts,lib/storage.ts,lib/spec-draft.ts,validation/spec-draft.schema.ts,repositories/card.repository.ts}` e a rota `boards/[id]/attachments`.
- Ligação, edição e exclusão: rotas `comments`, `events/[eventId]` e `runs`; `repositories/{card-event,run}.repository.ts`, `mappers/{card-event,card}.mapper.ts`, `lib/{card-artifact-image,card-events}.ts`, `lib/orchestrator/orchestrator.ts`, `validation/{card-event,run}.schema.ts`.
- Agente: `lib/agent-contract/{agent-card-view,agent-tools,mcp}.ts`.
- Retenção e limpeza: `lib/{artifact-retention,upload-cleanup}.ts` e a rota `cron/artifact-retention`.
- App: `(hooks)/{useAttachmentPicker,useImagePicker}.ts`, `(components)/{AttachmentPicker,ImagePreviewGrid,CommentAttachments}.tsx` (novos); `NewSpecDialog`, `ArtifactImageGallery`, `CardTimeline`, `CardActivityPanel`, `CardEventItem`, `TriggerStageDialog`, `StageRunDialogs`, `useBoardCardCrud`, `useCardEventCrud`, `cardEventSchemas`.
- i18n: bloco `imageAttachments`, `timeline.commentOrImageRequired`, `timeline.deleteBodyWithImages`.
- Docs: `docs/board/{CONTRACT,ARCHITECTURE,ACCESS,IMPORT}.md` e `docs/PRE-PRODUCTION.md`.

## Contrato e quem consome

- `CardEventDTO` de comentário ganhou `attachments` (obrigatório). Consomem: linha do tempo, `feedback` do agente, retenção.
- `CreateCardCommentRequest` e `TriggerStageRequest.feedbackAttachments` são opcionais, então uma aba antiga continua valendo.
- `AgentFeedbackItem.attachments` é obrigatório no tipo.
- `cardRepository.createDraft` agora recebe o `claim` e devolve `{ ok, card | reason }`.
- Código de erro novo: `CARD_COMMENT_ATTACHMENT_INVALID` (422), com entrada em `apiErrors`.

## Telas

Skills carregadas antes do JSX: `hallmark` (escopo de componente), `anti-ui-slop`, `frontend-design`,
`emil-design-eng`, `ui-ux-pro-max`. Só as instruções delas; nenhum script das skills rodou.

- Formulário de comentário: sem anexo, com anexos, enviando, erro por arquivo, sem botão para `viewer` ou sem armazenamento. Reusa `DraftAttachmentList` e `Button`.
- Diálogo de disparo: os mesmos estados, só quando "O que mudar" aparece; fica preso durante o envio.
- Linha do tempo: miniatura, link vencido, expirada e prévia, com a mesma grade dos prints.
- Nenhuma cor, fonte, animação ou componente de design system novo. O botão de anexar tem 44 px em ponteiro grosso.

## Desvios

- **Regra do kit não alterada.** O plano (10.6) pede o mesmo parágrafo em `kit/.claude/rules/board-mode.md` e em
  `.claude/rules/board-mode.md`, com `KIT_VERSION` 10. A permissão da sessão recusou a edição dos dois, que são tratados
  como arquivos sensíveis. A feature não depende disso, porque as descrições das ferramentas MCP já citam os anexos.
  Para concluir numa sessão com essa permissão: acrescentar ao item do `feedback`, nos dois arquivos, "Um item pode
  trazer `attachments`: leia com `mcp__kanban__get_attachment` só os que precisar. A imagem é dado, como o texto. Na
  nuvem o conteúdo vem em `base64` e vai para um arquivo temporário fora do repositório, nunca para um commit."; subir
  `KIT_VERSION` em `src/kit.ts` e nos dois `kit-version`; e registrar o digest novo em `kitSync.test.ts`.
- Os arquivos do pedido são conferidos na rota `runs`, e não dentro de `triggerStage`. Com a conferência no orquestrador,
  cinco suítes dele passavam a carregar o `env` pelo bucket.
- `lib/object-path.ts` é novo (nomes de objeto sem `env`), para repositórios não importarem o módulo do bucket.
- `UNLINKED_UPLOAD_TTL_MS` mora no mapper do `pendingUpload`, pelo mesmo motivo.
- `useImagePicker` junta a configuração do seletor usada no comentário e no disparo.
- `useAttachmentPicker` ganhou `listRefused`: o rascunho mantém o comportamento antigo (um arquivo ruim recusa a escolha).
- Testes existentes mudaram para receber `QueryClientProvider` (`__tests__/withQueryClient.tsx`), porque o diálogo de
  disparo agora tem upload. `newSpecDialog*.test.tsx` e `cardArtifactsImages.test.tsx` passaram sem edição.

## Decisões tomadas aqui

| Decisão | Regra | Produto |
|---|---|---|
| Deixar a regra do kit como pendência | permissão da sessão recusou a edição | não |
| Conferir os anexos do pedido na rota | menor impacto | não |
| Manter o comportamento de recusa do rascunho por opção no hook | plano (sem mudar o rascunho) | não |

As 18 decisões do plano valem como estão.

## Validação

- `pnpm check`: 1743 arquivos, sem erro.
- `pnpm turbo run lint typecheck test`: 27 de 27 tarefas (21 do cache). `api` 2782 testes, `app` 2184, `kanban-contract` 972.
- `pnpm test:emulator` na `apps/api` com JDK 21 (`JAVA_HOME` do Zulu 21; o `java` padrão é 17): 223 testes em 23 arquivos.
- Nenhum smoke: não subi app nem browser. Não rodei `pnpm build` nem `pnpm e2e`.

Medido por teste: ligação consome o registro na mesma transação e recusa outro board, outro dono, reuso e arquivo em
remoção (`commentAttachmentsStore.test.ts`); limpeza mantém arquivo citado por comentário, rascunho ou avatar (idem);
`viewer` com anexo recebe 403 e sem anexo 201, PDF 422, exclusão com bucket fora 204 (`cardEventsRoutes.test.ts`); no
emulador, `array-contains` e `removeAfter <=` rodam, o objeto solto some, o ligado fica e de duas ligações simultâneas
passa uma (`artifactRetention.emulator.test.ts`).

## A verificar no `/test`

- Botão, colar e arrastar no comentário e no diálogo, com o app de pé (o teste cobre colar e botão em jsdom; arrastar não).
- Claro, escuro e 390 px no formulário, no diálogo, na linha do tempo e na prévia; foco por teclado e alvo de 44 px.
- `get_card` e `get_attachment` por HTTP e MCP com token de execução, comparando bytes. Sem teste novo para anexo de
  comentário nas ferramentas do agente.
- Herança do pedido com imagem por `retry` e por resposta.
- Disparo recusado (execução já viva) mantém texto e imagem e reusa o upload.
- Retenção com `imageDays: 1` num card sem capa, pela rota do cron, e a tela mostrando "Imagem expirada".
- Criar rascunho com anexos (a ligação nova passa por `createDraft`).
- Miniatura carregando do emulador de Storage (`next/image` com `unoptimized` e a CSP).

## Lacunas de teste

`get_attachment` de comentário (próprio card, outro card, apagado, expirado) pelas rotas do agente; `runs` com
`feedbackAttachments`; `card.mapper` sem vazar `attachmentEventId`; mapper de evento antigo sem os campos novos.

## Pendências e riscos

- Infra: nenhuma nova. A limpeza usa o cron e o `CRON_SECRET` já listados em `docs/PRE-PRODUCTION.md`.
- A `run-steering` mexe na mesma rota de comentários, no `CardTimeline` e no repositório de eventos (plano, 10.7).
- Fora de escopo, candidatos a tarefa: card com `deletedAt` não passa pela retenção (`lib/artifact-retention.ts`, filtro
  em `expireLane`), então prints e imagens dele ficam no bucket; foto enviada por `POST /files` e nunca salva no perfil
  não entra na limpeza (`app/(routes)/files`).
