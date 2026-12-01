# Handoff do develop: Frente C (prints da etapa)

Data: 2026-11-30. Branch no momento da implementação: `guilhermebittelbrunn/chore-review-pasted-attachments` (o
plano cita `guilhermebittelbrunn/cetacean`; não troquei de branch). Nada foi commitado. As frentes A e B
editaram o repositório ao mesmo tempo; este arquivo cobre só a C.

## Blueprint → arquivos

| Item | Arquivos |
|------|----------|
| C.1 contrato | `packages/kanban-contract/src/artifactImage.ts` (novo: `ARTIFACT_KINDS`, `ARTIFACT_IMAGE_TYPES`, `isArtifactImageType`, `ARTIFACT_IMAGE_MAX_BYTES` = 3 MiB, `ARTIFACT_IMAGES_PER_STAGE` = 12, `ARTIFACT_LABEL_MAX` = 120, `artifactImageFieldsSchema`); export em `src/index.ts` |
| C.1 rota | `apps/api/app/(routes)/agent/artifacts/route.ts` (novo); `apps/api/(shared)/validation/agent-artifact.schema.ts` (novo, multipart com `file`, `stage`, `label`); `apps/api/(shared)/repositories/card-event.repository.ts` (`newEventId`, `appendImageArtifact`) |
| C.1 evento `kind` | `apps/api/(shared)/mappers/card-event.mapper.ts` (`CardArtifactDocument`, `toArtifact`: sem `kind` lê como `file`); `apps/api/(shared)/lib/card-events.ts` (`attach_artifact` grava `kind: "file"`); `apps/api/(shared)/lib/agent-contract/agent-card-view.ts` (`get_card` continua listando só arquivos versionados) |
| C.2 DTO | `packages/sdk/src/types/board/cardEvent.ts` (`CardFileArtifactDTO`, `CardImageArtifactDTO` com `previewUrl`, `CardArtifactDTO`); `packages/sdk/src/types/board/card.ts` (`CardCoverImageDTO`, `CardDTO.coverImage?`); `apps/api/(shared)/mappers/card.mapper.ts` (`coverImage` e `artifactUploads` no `CardRecord`, `toCardDTO(card, coverUrl)`); `apps/api/(shared)/lib/card-artifact-image.ts` (novo: caminho do objeto, `presentCard(s)`, `withArtifactPreviews`); `apps/api/(shared)/lib/storage.ts` (`signReadUrl` aceita TTL) |
| C.2 rotas que devolvem card | Todas as rotas de `apps/api/app/(routes)/boards/[id]/cards/**` que usavam `toCardDTO` passaram a `await presentCard(s)` (lista, detalhe, ordem, sync, move, answers, approve, stop, runs e as seis de pull request). `cards/[slug]/events/route.ts` assina os previews com `withArtifactPreviews` |
| C.3 app | `boards/(components)/ArtifactImageGallery.tsx` (novo: miniaturas com legenda e `Dialog` em tamanho cheio); `CardArtifacts.tsx` (seção Prints acima dos arquivos); `latestArtifacts.ts` (`latestArtifacts` só arquivos, `artifactImages` novo); `CardEventItem.tsx` (evento de imagem vira um chip que abre o print); `CardCoverThumbnail.tsx` (novo) e `BoardListView.tsx` (miniatura à esquerda do título) |
| C.4 instruções | `.claude/rules/board-mode.md` e `kit/.claude/rules/board-mode.md` §4 (idênticos), `.claude/commands/test.md` e `kit/commands/test.md` (bullet no modo board), `.claude/agents/analista-qa.md` (passo 5), `docs/board/CONTRACT.md` (endpoint, seção "Prints da etapa", erros) |
| i18n | `translations/packages/shared/utils.ts` (`apiErrors`); `translations/apps/app/pages/common/boards.ts` (`cardDetail.artifacts.images.*`, `board.card.cover`) |
| C.5 testes | `apps/api/__tests__/agentArtifactRoute.test.ts`, `apps/api/__tests__/cardArtifactImage.test.ts`, `packages/kanban-contract/__tests__/artifactImage.test.ts`, `apps/app/__tests__/cardArtifactsImages.test.tsx`, casos novos em `boardListView.test.tsx` e `latestArtifacts.test.ts` |

## Como funciona

1. O agente manda `POST /agent/artifacts` com o token do run. A rota recusa run de descoberta (501), run
   fechado (409), Storage desligado (503), `stage` diferente da etapa do run (403) e o run que já enviou 12
   prints (409, conferido no `card.artifactUploads` que o guard já leu, sem leitura extra).
2. O tipo sai dos bytes (`sniffImageType`) e os metadados são removidos (`stripImageMetadata`), como nos
   anexos de rascunho.
3. A API reserva o id do evento, grava o objeto em `boards/<boardId>/cards/<cardId>/artifacts/<eventId>.<ext>`
   e, numa transação, confere `activeRunId` e o contador, grava o evento, atualiza `coverImage` e
   `artifactUploads` no card e sobe a revisão do board. Se a transação recusar, o objeto é apagado.
4. Ao responder, `presentCard` assina a capa só quando o card tem `coverImage`; card sem print não chama o
   Storage. Os eventos de imagem recebem `previewUrl` na rota de eventos. Nada assinado é gravado.

Custo em Firestore: a rota faz uma leitura de card dentro da transação, além das leituras do guard. A
listagem e o detalhe do card não leem nada a mais: a capa vem do próprio documento do card.

## Contrato e raio de impacto

- `CardEventDTO` de tipo `artifact` agora é união por `kind`. Consumidores atualizados: `latestArtifacts`,
  `CardArtifacts`, `CardEventItem`, `agent-card-view`. Quem lê `event.artifact.path` precisa estreitar por
  `kind === "file"`.
- `CardDTO.coverImage` é opcional (`?`) para não quebrar as fixtures de card das outras frentes.
- `toCardDTO` continua síncrono e sem capa por padrão. Rota nova que devolver card deve usar `presentCard`,
  senão o app troca o card no cache por um sem capa.

## Códigos de erro novos

`AGENT_ARTIFACT_TOO_LARGE` (413), `AGENT_ARTIFACT_TYPE_NOT_ALLOWED` (415), `AGENT_ARTIFACT_LIMIT_REACHED`
(409). Os três têm copy em `apiErrors`; `apiErrorCodesTranslated.test.ts` passa. A rota também usa códigos
que já existiam: `UPLOAD_FILE_MISSING`, `UPLOAD_FAILED`, `VALIDATION_FAILED`, `STORAGE_NOT_CONFIGURED`,
`AGENT_STAGE_MISMATCH`, `AGENT_RUN_CLOSED`, `AGENT_TOOL_NOT_AVAILABLE`, `CARD_STAGE_NOT_FOUND`.

## Desvios do plano

- Caminho no bucket: `boards/<boardId>/cards/<cardId>/artifacts/<eventId>.<ext>`, e não
  `.../<runId>/<n>.<ext>`. O caminho sai do id do evento e do tipo, então nem o evento nem o card guardam
  `storagePath`, e o DTO não expõe caminho do bucket.
- O TTL do link assinado é de 12 horas, não 1 hora. A lista de cards é incremental: um card que não muda
  não volta da API, e o link que ele recebeu fica no cache da tela. Com 1 hora, uma aba aberta à tarde
  mostraria miniaturas quebradas. A miniatura some (lista) ou mostra "O link do print expirou" (galeria)
  quando o link falha.
- A miniatura da lista usa `next/image` com `unoptimized`, não o `ResponsiveImage`. O `ResponsiveImage` é
  redondo e cai num ícone de pessoa quando falha, o que não serve para print.
- A instrução de envio usa `curl -sS --fail-with-body` em vez de `-sf`, para o agente ver o `error.code` da
  recusa, e `${KANBAN_API_URL%/}` porque o runner não garante a URL sem barra no fim.
- O limite de 12 conta por run (uma execução da etapa). Uma etapa repetida começa a contagem de novo.

## Decisões em aberto

1. **O `curl` não está liberado no modo padrão do runner.** Com `acceptEdits`, o runner só libera o que o
   `permissions.allow` do repositório lista, mais `mcp__kanban` e git (`apps/runner/src/session.ts`,
   `boardModeTools`). Nem este repositório nem o kit liberam `curl`, então o envio é recusado e o print não
   sobe. Opções: (a) incluir em `boardModeTools`, só para etapas de card, um prefixo fixo como
   `Bash(curl -sS --fail-with-body -H "Authorization: Bearer $KANBAN_RUN_TOKEN":*)`; (b) documentar no kit
   que o repositório precisa liberar esse prefixo. O prefixo não prende a URL de destino; um agente induzido
   por conteúdo do card poderia mandar um arquivo para outro host com o token do run. Não mexi no runner
   porque a frente A estava editando `apps/runner`.
2. Os prints não são apagados quando o card ou o board somem. Hoje não há varredura de Storage para board
   (a de conta varre só `uploads/<owner>/`).

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter @repo/kanban-contract test` | 23 arquivos, 349 testes, todos passam |
| `pnpm --filter @repo/kanban-contract typecheck`, `pnpm --filter @repo/sdk typecheck`, `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `npx vitest run` em `apps/api` (`NODE_ENV=test`) | 126 arquivos, 1.659 testes, todos passam (inclui `apiErrorCodesTranslated`) |
| `npx vitest run` em `apps/app` | 977 passam, 2 falham: `cardRunActions.test.tsx` (retry automático, frente A) e `focusNotObscuredScrollPadding.test.tsx` (atributo do `Navbar`, frente B). Nenhum toca arquivo desta frente |
| `pnpm --filter api typecheck` | 1 erro, em `__tests__/runnerClaimTransaction.test.ts` (frente A) |
| `pnpm --filter app typecheck` | erros só em `cycleProgress.test.ts`, `discoveryHistory.test.tsx`, `runnerList.test.tsx` e `DiscoveryNotices.tsx` (frente A) |
| `pnpm exec biome check <arquivos desta frente>` | sem erro |

Quatro testes de rota da API (`boardCardsRoutes`, `cardEventsRoutes`, `cardReadBudget`,
`pullRequestActionRoutes`) passaram a importar o Storage através do `presentCard` e ganharam o mesmo
`vi.mock("@/(shared)/lib/storage")` que os outros testes de rota já usam. O builder da fixture de linha do
tempo (`apps/api/scripts/cardTimelineFixture.mjs`) grava `kind: "file"`.

## A verificar no `/test`

- Upload real contra o emulador de Storage: subir API e emulador, emitir um token com
  `pnpm --filter api agent-token <boardId> <slug>` e rodar o `curl` da §4. Esperado: `201` com `eventId`, o
  objeto no emulador e o card com `coverImage` no `GET /boards/<id>/cards/<slug>`.
- A transação de `appendImageArtifact` (contador, `AGENT_RUN_CLOSED` com outro `activeRunId`, dois envios
  ao mesmo tempo no 12º) não tem teste: os testes de rota mockam o repositório. É teste de emulador.
- A galeria no detalhe do card e a miniatura na visão Lista, em claro, escuro e celular, com print real.
  O CSP do app já libera `https://storage.googleapis.com` em `img-src` quando o bucket está configurado
  (`securityPolicySources.test.ts`); com o emulador, conferir se o host do emulador entra no `img-src`.
- O `Dialog` com print largo e com print alto: a imagem usa `max-h-[75vh]` e `object-contain`.
- Uma etapa `/test` em modo board conseguindo rodar o `curl` (depende da decisão em aberto 1).

## Lacunas de teste conhecidas

- Transação de `appendImageArtifact` (ver acima).
- Assinatura real de URL V4 fora do emulador (`signReadUrl` com TTL de 12 horas).
- Componente `CardEventItem` com evento de imagem: sem teste próprio.
