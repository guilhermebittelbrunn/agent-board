# Handoff do develop: expiração dos prints

## Blueprint para arquivos

| Item do plano | Arquivos |
|---|---|
| Contrato: `retention.imageDays`, `imageRetentionDays`, `imageRetentionCutoff` | `packages/kanban-contract/src/boardConfig.ts`, `src/artifactImage.ts`, testes em `__tests__/boardConfig.test.ts` e `__tests__/artifactImage.test.ts` |
| SDK: `expiredAt` no `CardImageArtifactDTO` | `packages/sdk/src/types/board/cardEvent.ts` |
| API, leitura: mapper e assinatura de URL | `apps/api/(shared)/mappers/card-event.mapper.ts`, `(shared)/lib/card-artifact-image.ts` |
| API, varredura | `(shared)/lib/artifact-retention.ts` (novo), `(shared)/lib/storage.ts` (`deleteObjects`), `(shared)/repositories/card.repository.ts` (`listLeftFlowBefore`, `clearCover`), `(shared)/repositories/card-event.repository.ts` (`markImagesExpired`) |
| API, rota e cron | `app/(routes)/cron/artifact-retention/route.ts` (novo), `apps/api/vercel.json` (04:00 UTC) |
| Testes da API | `__tests__/artifactRetention.test.ts`, `cronArtifactRetentionRoute.test.ts`, `artifactRetention.emulator.test.ts` (novos); `cardEventMapper.test.ts`, `cardArtifactImage.test.ts` (estendidos) |
| App | `boards/(components)/ArtifactImageGallery.tsx`, `CardEventItem.tsx`; testes `cardArtifactsImages.test.tsx`, `cardEventItem.test.tsx`, fixture `cardEventFixtures.ts` (`expiredImageAt`) |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`cardDetail.artifacts.images.expired`) |
| Docs | `kit/.kanban/board.yml` (bloco comentado, `KIT_VERSION` intacto), `docs/board/IMPORT.md`, `docs/board/CONTRACT.md`, `docs/PRE-PRODUCTION.md` |

## Contrato e raio de impacto

- `CardImageArtifactDTO.expiredAt: string | null`. Quem consome: mapper de eventos, `withArtifactPreviews`, galeria e item da linha do tempo, fixtures de teste do app.
- `BoardConfig` ganha `retention` (com default por `prefault`). `pnpm --filter runner typecheck` passa, então as fixtures do runner não quebraram.
- Índice: nenhum novo. `listLeftFlowBefore` usa `boardId`, `lane`, `movedAt <=` com `orderBy movedAt desc`, o mesmo do índice de `listDoneSince`.

## Códigos de erro

Nenhum novo. A rota reaproveita `CRON_NOT_CONFIGURED`, `CRON_UNAUTHORIZED`, `STORAGE_NOT_CONFIGURED` e a resposta de cota.

## Desvios

- A varredura foi dividida em `expireArtifactImages` e `expireLane` (a regra de complexidade do Biome recusou a função única do plano). Efeito: ao bater o teto de 50 cards, a rodada ainda lista os cards das raias e boards seguintes e sai no primeiro candidato com capa, em vez de retornar na hora. Mesmo resultado, algumas leituras a mais.
- A fixture `imageAt` não ganhou o parâmetro `expiredAt` (limite de 4 parâmetros do Biome); há `expiredImageAt` ao lado.
- Nenhuma skill de design nova foi acionada: a mudança é um texto no placeholder e no chip que já existiam. Estados: expirado e link vencido são distintos; carregando, vazio e cheio não mudaram.

## Decisões tomadas sem você

Todas as do plano (D1 a D11) foram seguidas. As de produto, a confirmar em "Para revisar": nome `retention.imageDays` (D1), copy "Print expirado" (D5), cards e boards apagados fora da varredura e prazo fora da tela de Configuração (D10). Sem decisão nova nesta etapa.

## Validação

| Comando | Resultado |
|---|---|
| `pnpm --filter @repo/kanban-contract test` | 39 arquivos, 798 testes passam |
| `pnpm --filter api test` | 180 arquivos, 2465 testes passam |
| `pnpm --filter app test` | 212 arquivos, 1866 testes passam (rodada completa antes do último ajuste de fixture); depois, `cardArtifacts` e `cardEventItem`: 5 arquivos, 38 testes passam |
| `pnpm --filter api test apiErrorCodes` | 2 testes passam |
| `pnpm --filter api\|app\|@repo/kanban-contract\|@repo/internationalization\|runner typecheck` | sem erro |
| `pnpm check` | sem erro |

## A verificar no `/test`

- `artifactRetention.emulator.test.ts` **não foi executado**: a máquina tem JDK 17 e o emulador exige 21. Rodar `pnpm --filter api test:emulator`. Cobre a consulta real com `orderBy desc`, o caminho pontuado `artifact.expiredAt`, `clearCover` com `eventId` trocado e a exclusão no bucket.
- Roteiro da seção 9 do plano com `curl` na rota local: card concluído perde os prints (`cards: 1, images: 2`), segunda chamada zerada, card no fluxo intacto, prazo `0` não conta o board, card descartado.
- Aparência do "Print expirado" na miniatura e no chip, em tema claro, escuro e 390 px. Nenhuma medição visual foi feita aqui.
- Cron disparado pela Vercel e exclusão em bucket real: sem infra para observar.

## Lacunas de teste conhecidas

- Sem teste de `listLeftFlowBefore`, `clearCover` e `markImagesExpired` fora do emulador.
- O teto de 50 por rodada está coberto no unitário, mas só em uma raia.
