# Plano: prints de cards fora do fluxo expiram sozinhos

Spec: [`specs/features/run-data-retention.md`](../../../../specs/features/run-data-retention.md) (aprovada no board).
Branch: `feat/run-data-retention`. Análise feita dentro de um ciclo, sem perguntas: as decisões estão na
seção 12, cada uma com a regra que a decidiu.

## 1. Contexto

Uma rotina diária apaga do Cloud Storage os prints que o `/test` subiu para cards que saíram do fluxo
(Concluído ou Descartados) há mais que o prazo do board, marca cada evento de print como expirado e tira a
capa do card. O prazo vem do `board.yml` (padrão 90 dias, `0` desliga). O detalhe do card passa a mostrar
"Print expirado" no lugar da imagem, e a visão Lista mostra o card sem capa.

**Objetivos**

- Nenhum print de card ainda no fluxo é apagado, qualquer que seja a idade.
- A rotina pode rodar duas vezes, ou parar no meio, sem deixar estado errado: a rodada seguinte termina o
  que faltou.
- A tela distingue "o link venceu, recarregue" (o objeto existe) de "o print foi apagado" (não volta).

**Fora de escopo** (da spec, sem mudança): prazo do log de sessão, apagar eventos da linha do tempo ou
relatórios, retenção para card no fluxo, exportar prints, anexos do pedido do card (`request.attachments`).
Também ficam de fora, por menor impacto (decisões D9 e D10): cards e boards apagados (soft delete), objetos
órfãos no bucket sem evento correspondente, e mostrar o prazo na tela de Configuração.

**Corte de MVP (fatia vertical)**

1. `@repo/kanban-contract`: bloco `retention.imageDays` no schema do `board.yml`; helpers de prazo.
2. `@repo/sdk`: `expiredAt` no `CardImageArtifactDTO`.
3. `apps/api`: rota `GET /cron/artifact-retention` protegida pelo `CRON_SECRET`, varredura em
   `(shared)/lib/artifact-retention.ts`, três métodos novos de repositório, um helper de Storage e a
   assinatura de URL que pula print expirado. Cron novo no `apps/api/vercel.json`.
4. `apps/app`: estado expirado na galeria (`ArtifactImageGallery.tsx`) e no item da linha do tempo
   (`CardEventItem.tsx`). A Lista não muda: ela já esconde a capa quando `coverImage` é `null`
   (`BoardListView.tsx:241`).
5. `@repo/internationalization`: uma chave (`cardDetail.artifacts.images.expired`).
6. Documentação: `docs/board/IMPORT.md`, `docs/board/CONTRACT.md`, `kit/.kanban/board.yml` (bloco
   comentado, sem subir o `KIT_VERSION`), `docs/PRE-PRODUCTION.md`.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/internationalization`, `kit/`, `docs/`.

**Papel no board:** nenhum. A rota é do relógio, não de pessoa: sem sessão, sem `requireBoardApi`; a
proteção é o segredo do cron, igual ao `cycle-schedules`
(`apps/api/app/(routes)/cron/cycle-schedules/route.ts:13-25`). Quem lê o detalhe do card continua passando
pelo guard de sempre; a mudança na leitura é só deixar de assinar um link.

**Dependências externas e env:** Cloud Storage (já opcional, `isStorageConfigured` em
`apps/api/(shared)/lib/storage.ts:39`) e o `CRON_SECRET` que já existe (`apps/api/env.ts:41`). Nenhuma
variável nova.

**Genérico ou específico:** específico do board. O schema e os helpers puros vão para o
`kanban-contract` (regra 12); a varredura fica na `apps/api`.

### 1.1 Fontes

Só a spec e o código. Nenhum link externo além das duas referências da spec (TTL do Firestore e ciclo de
vida do Storage), que justificam a rotina própria e não mudam o desenho.

### 1.2 Conferência das linhas citadas na spec

| Citação da spec | Situação hoje |
|---|---|
| `sessionLog.ts:4` e `:84` | confere (`RUN_SESSION_RETENTION_DAYS`, `runSessionExpiresAt`) |
| `artifactImage.ts:30` | confere (`ARTIFACT_IMAGES_PER_STAGE = 12`) |
| `card-artifact-image.ts:24` | confere (`artifactImagePath`) |
| `storage.ts:139` e `:158` | confere (`deleteObjectQuietly`, `deleteObjectsByPrefix`) |
| `ArtifactImageGallery.tsx:43` | confere (`urlOf`) |
| `boards.ts:1365` | a frase está em `:1366`; `:1517` confere (`images.unavailable`) |
| `cardDiscard.ts:16` | confere (`CardDiscard.at`) |
| `vercel.json:10` | confere (único cron, `0 1 * * *`) |

## 2. Dados (Firestore)

### 2.1 Quando o card saiu do fluxo

Não precisa de campo novo. `card.movedAt` é gravado em toda mudança de raia, e todos os caminhos que levam
um card para `done` ou `discarded` gravam o instante:

- conclusão de etapa: `run.repository.ts:904-918` (`moved ? { movedAt: now } : {}`);
- PR mergeada ou fechada: `settlePullRequest` (`orchestrator.ts:506`) chama `cardRepository.move`
  (`card.repository.ts:388-409`) ou `finishDiscard` (`:531-551`);
- descarte pela pessoa: `cardRepository.discard` (`:431-460`);
- sincronização do backlog: `card-sync.ts:432` e `:560`.

Enquanto `lane ∈ {done, discarded}`, `movedAt` é a data de saída. Um card em descarte pendente
(`discard.pending`) continua em `lane: "stage"` (`decide.ts:897` só grava `discarded` no `final`), então
fica fora da varredura até o descarte terminar. Card reaberto ganha `movedAt` novo ao sair de novo.

### 2.2 Como a rotina sabe o que falta varrer

`card.coverImage` só é gravado em `appendImageArtifact` (`card-event.repository.ts:338`) e nasceu no mesmo
commit dos eventos de print (`0515b074`). Então `coverImage !== null` quer dizer "o card tem pelo menos um
print ainda não varrido". A varredura apaga a capa por último; enquanto ela existir, o card volta na
rodada seguinte. Isso dá idempotência e retomada sem campo de controle novo no card.

### 2.3 Campo novo no evento de print

| Campo | Tipo | Default | `null`? | Justificativa |
|---|---|---|---|---|
| `artifact.expiredAt` (em `cardEvent`, só `kind: "image"`) | `Timestamp` no documento, ISO no DTO | ausente | sim, ausente lê como `null` | marca o print apagado; a leitura deixa de assinar o link e a tela troca o texto |

Alternativas de nome consideradas: `artifact.expired: boolean` (perde a data, que serve para depurar) e
`artifact.deletedAt` (confunde com o soft delete do `BaseRepository`). Fica `expiredAt` (D4).

Eventos antigos ficam válidos: o mapper lê `artifact.expiredAt` ausente como `null`.

### 2.4 Consultas

| Consulta | Onde | Índice |
|---|---|---|
| boards vivos | `boardRepository.findAll()` (`base.repository.ts:81`, `deletedAt == null`) | nenhum |
| cards de um board numa raia, saídos até o corte | novo `cardRepository.listLeftFlowBefore(boardId, lane, cutoff)`: `boardId ==`, `lane ==`, `movedAt <=`, `orderBy("movedAt", "desc")` | reaproveita `card (boardId ASC, lane ASC, movedAt DESC)` de `firestore.indexes.json`, já usado por `listDoneSince` (`card.repository.ts:254-265`) |
| eventos do card | `cardEventRepository.listByCard` (`card-event.repository.ts:117`, só igualdades) | nenhum |

O `orderBy("movedAt", "desc")` explícito existe para casar com a direção do índice que já está publicado.
Sem ele, o Firestore ordena a desigualdade de forma ascendente e pediria um índice novo. **Nenhum índice
composto novo.**

Os dois filtros que faltam (`coverImage !== null`, `deletedAt === null`) rodam em memória. O custo é uma
leitura por card concluído ou descartado de cada board, por dia. No volume de uso próprio (centenas de
cards) isso fica muito abaixo da cota diária de leituras; se crescer, a saída é gravar no board o corte da
última rodada completa e consultar só `movedAt > corte anterior` (D7, registrado como evolução, não
implementado).

### 2.5 Lote e limite por rodada

A rodada varre no máximo `ARTIFACT_RETENTION_CARDS_PER_RUN = 50` cards. O que sobra fica com a capa e entra
na rodada do dia seguinte, sem estado extra. Cada card tem no máximo `12 × etapas × reexecuções` prints,
então 50 cards cabem com folga no tempo de uma função.

### 2.6 Regras do Firestore e backfill

Sem mudança em `firestore.rules` nem `storage.rules`: tudo roda no Admin SDK. Sem backfill: na primeira
rodada em produção, todo card que saiu do fluxo há mais de 90 dias perde os prints de uma vez (limitado a
50 por dia). Isso está no espírito da spec e entra em `PRE-PRODUCTION.md` como aviso.

## 3. Contrato

### 3.1 `@repo/kanban-contract`

`boardConfig.ts`, depois de `secretScanConfigSchema` (`:65`):

```ts
export const DEFAULT_IMAGE_RETENTION_DAYS = 90;
export const MAX_IMAGE_RETENTION_DAYS = 3650;

export const retentionConfigSchema = z
    .object({
        imageDays: z
            .number()
            .int()
            .min(0)
            .max(MAX_IMAGE_RETENTION_DAYS)
            .default(DEFAULT_IMAGE_RETENTION_DAYS),
    })
    .prefault({});
```

e `retention: retentionConfigSchema` no `boardConfigSchema` (depois de `secretScan`, `:252`). Mais um
helper ao lado de `pullRequestRequiresChecks` (`:329`), pelo mesmo motivo: a config guardada pode não ter o
bloco quando o parse dela falha (`board.mapper.ts:130-133` devolve o valor cru):

```ts
/** A stored config the schema no longer accepts may lack the block; the default stands in. */
export function imageRetentionDays(
    config: Pick<BoardConfig, "retention">
): number {
    return config.retention?.imageDays ?? DEFAULT_IMAGE_RETENTION_DAYS;
}
```

`artifactImage.ts`, helper puro do corte:

```ts
const DAY_MS = 86_400_000;

/** Cards that left the flow at or before this instant lose their pictures; `null` when retention is off. */
export function imageRetentionCutoff(days: number, now: Date): Date | null {
    return days === 0 ? null : new Date(now.getTime() - days * DAY_MS);
}
```

O `board.yml` aceita a chave em boards já importados sem recarga: `toBoardConfig` reparseia a config
guardada e preenche o default (`board.mapper.ts:126-133`). Erros de valor (`-1`, `1.5`, `4000`) já têm copy
genérica em `boardConfigIssues.ts:113-122` (`too_small`, `too_big`, `wrong_type`).

### 3.2 `@repo/sdk`

`packages/sdk/src/types/board/cardEvent.ts:43`:

```ts
/** A picture uploaded by the stage; `previewUrl` is a short-lived link, `null` when it could not be signed or the picture expired. */
export type CardImageArtifactDTO = {
    kind: "image";
    contentType: ArtifactImageType;
    label: string | null;
    previewUrl: string | null;
    /** When the board deleted the picture from storage; `null` while it is kept. */
    expiredAt: string | null;
};
```

Nenhuma action nova: o app não chama a rota do cron. `BoardConfig` chega ao app pelo tipo do contrato.

**Quem quebra:** os testes que comparam artefato de imagem com `toEqual` exato
(`apps/api/__tests__/cardEventMapper.test.ts`, `cardArtifactImage.test.ts`) e a fixture `imageAt` de
`apps/app/__tests__/cardEventFixtures.ts:72` (usa `as`, compila, mas deve ganhar o campo para o teste do
estado expirado).

## 4. API

### 4.1 Rota

`GET /cron/artifact-retention`, em `apps/api/app/(routes)/cron/artifact-retention/route.ts`. Sem guard de
sessão; protegida como o `cycle-schedules`, com `withFirestoreQuota` em volta.

| `error.code` | Status | Quando | Novo? |
|---|---|---|---|
| `CRON_NOT_CONFIGURED` | 503 | sem `CRON_SECRET` | não (`utils.ts:219`) |
| `CRON_UNAUTHORIZED` | 401 | header diferente de `Bearer <segredo>` | não (`utils.ts:221`) |
| `STORAGE_NOT_CONFIGURED` | 503 | `isStorageConfigured()` falso | não (`utils.ts:38`) |
| `FIRESTORE_QUOTA_EXCEEDED` | 503 | cota esgotada | não |

**Nenhum código de erro novo**, então nada em `apiErrors`.

Resposta (só contagens, como o `cycle-schedules`, `route.ts:44`):

```json
{ "data": { "boards": 3, "cards": 4, "images": 17, "failed": 0 } }
```

`boards` = boards com prazo ligado que a rodada leu; `cards` = cards varridos até o fim; `images` = prints
marcados como expirados; `failed` = cards que falharam e voltam amanhã.

Esqueleto:

```ts
export const GET = withFirestoreQuota(async (req: NextRequest) => {
    const secret = env.CRON_SECRET;
    if (!secret) return refuse("CRON_NOT_CONFIGURED", 503);
    if (!isBearer(req.headers.get("authorization"), secret)) return refuse("CRON_UNAUTHORIZED", 401);
    if (!isStorageConfigured()) return refuse("STORAGE_NOT_CONFIGURED", 503);
    const result = await expireArtifactImages(new Date());
    return Response.json({ data: result });
});
```

O 503 de Storage vem antes de qualquer leitura: sem bucket, a rotina não marca evento como expirado sem ter
apagado o objeto.

### 4.2 Varredura (`apps/api/(shared)/lib/artifact-retention.ts`)

```ts
export const ARTIFACT_RETENTION_CARDS_PER_RUN = 50;
const LANES_OUT_OF_FLOW = ["done", "discarded"] as const;

export async function expireArtifactImages(now: Date): Promise<RetentionResult> {
    const result = { boards: 0, cards: 0, images: 0, failed: 0 };
    for (const board of await boardRepository.findAll()) {
        const cutoff = imageRetentionCutoff(imageRetentionDays(board.config), now);
        if (cutoff === null) continue;
        result.boards += 1;
        for (const lane of LANES_OUT_OF_FLOW) {
            const cards = (await cardRepository.listLeftFlowBefore(board.id, lane, cutoff))
                .filter((card) => card.deletedAt === null && card.coverImage != null);
            for (const card of cards) {
                if (result.cards + result.failed >= ARTIFACT_RETENTION_CARDS_PER_RUN) return result;
                try {
                    result.images += await expireCardImages(card, now);
                    result.cards += 1;
                } catch (error) {
                    if (isFirestoreQuotaError(error)) throw error;
                    result.failed += 1;
                    logEvent("storage", "artifact_retention_failed", { cardId: card.id, name: errorName(error) });
                }
            }
        }
    }
    return result;
}

async function expireCardImages(card: CardRecord, now: Date): Promise<number> {
    const images = (await cardEventRepository.listByCard(card.id)).filter(isImageEvent);
    const pending = images.filter((event) => event.artifact.expiredAt === null);
    await deleteObjects(pending.map((event) => artifactImagePath({ boardId: card.boardId, cardId: card.id, eventId: event.id, contentType: event.artifact.contentType })));
    await cardEventRepository.markImagesExpired(pending.map((event) => event.id), now);
    await cardRepository.clearCover(card.id, card.coverImage.eventId, now);
    return pending.length;
}
```

A ordem é a garantia de falha parcial:

| Falhou em | Estado depois | Rodada seguinte |
|---|---|---|
| `deleteObjects` | nada marcado, capa intacta | tenta de novo; objetos já apagados respondem como não encontrados |
| `markImagesExpired` | objetos apagados, alguns eventos sem `expiredAt`, capa intacta | apaga de novo (no-op), marca os que faltam |
| `clearCover` | tudo marcado, capa intacta | `pending` vazio, só tira a capa |

Como a rotina apaga por caminho de evento listado (e não pelo prefixo do card), um print novo de um card
reaberto nunca entra na conta. Um card fora do fluxo não recebe print novo: o upload exige `activeRunId`
igual ao `run` (`card-event.repository.ts:328-330`).

### 4.3 Persistência

- `cardRepository.listLeftFlowBefore(boardId, lane, cutoff): Promise<CardRecord[]>`: consulta da seção 2.4.
- `cardRepository.clearCover(id, eventId, now): Promise<void>`: transação que lê o card e grava
  `coverImage: null` e `updatedAt` só quando `coverImage.eventId` ainda é o `eventId` lido; chama
  `bumpBoardInTransaction` para o board aberto receber o card sem capa no próximo polling
  (`card.repository.ts:223`, leitura incremental por `updatedAt`).
- `cardEventRepository.markImagesExpired(ids, at): Promise<void>`: `WriteBatch` com
  `{ "artifact.expiredAt": at, updatedAt: at }` por evento, em lotes de 400 (o teto de escrita por lote do
  Firestore é 500). Regravar um `expiredAt` já presente não muda o que a tela mostra.
- `card-event.mapper.ts:277` (`toArtifact`): `expiredAt: instantOrNull(artifact.expiredAt)` no ramo
  `image` (o helper já existe no arquivo, `:214`).
- `storage.ts`: `deleteObjects(paths: string[]): Promise<void>`, que apaga cada caminho com
  `ignoreNotFound: true` e **propaga** qualquer outro erro. `deleteObjectQuietly` engole o erro de propósito
  (`:139-146`) e por isso não serve aqui: a rotina marcaria como expirado um print que continua no bucket.

### 4.4 Assinatura de URL

`card-artifact-image.ts:69-87`, `withArtifactPreviews`: evento com `artifact.expiredAt !== null` sai com
`previewUrl: null` sem chamar `signReadUrl`. `presentCard` não muda: a capa some do documento.

### 4.5 Cron

`apps/api/vercel.json`:

```json
"crons": [
  { "path": "/cron/cycle-schedules", "schedule": "0 1 * * *" },
  { "path": "/cron/artifact-retention", "schedule": "0 4 * * *" }
]
```

Diário, que é o que o plano Hobby permite (`docs/PRE-PRODUCTION.md:326`), e longe do horário da agenda de
ciclos.

## 5. Front-end

Nenhuma rota, hook, `queryKey` ou formulário novo.

| Arquivo | Mudança |
|---|---|
| `boards/(components)/ArtifactImageGallery.tsx` | `urlOf` devolve `null` para evento expirado; o placeholder mostra `imagesCopy.expired` quando `event.artifact.expiredAt !== null` e `imagesCopy.unavailable` nos outros casos; o botão continua `disabled` sem URL, então o diálogo não abre |
| `boards/(components)/CardEventItem.tsx:382-416` | print expirado vira o chip sem link (o ramo que já existe para `previewUrl === null`), com `imagesCopy.expired` em `text-muted-foreground` depois do nome |
| `boards/(components)/BoardListView.tsx` | sem mudança: `card.coverImage` nulo já não desenha `CardCoverThumbnail` (`:241`) |

```tsx
// ArtifactImageGallery.tsx
const isExpired = (event: CardImageArtifactEvent) => event.artifact.expiredAt !== null;
const urlOf = (event: CardImageArtifactEvent) =>
    isExpired(event) || failedIds.has(event.id) ? null : event.artifact.previewUrl;
// placeholder
{isExpired(event) ? imagesCopy.expired : imagesCopy.unavailable}
```

**Tela** · detalhe do card, grupo de prints da etapa e item da linha do tempo · estados: carregando (já
existe), vazio (sem prints: grupo não aparece, já existe), erro (link vencido: `unavailable`, já existe),
cheio (miniaturas) e **expirado** (novo: placeholder na mesma caixa `aspect-video`, mesmo tamanho de
texto, sem botão ativo). Componentes reaproveitados: `Dialog` do `@repo/design-system`, o chip existente
do `CardEventItem`. Sem motion novo, sem cor nova: segue a direção travada do
[`design-overhaul`](../../design-overhaul/spec.md). Não houve referência visual externa (MCP da Uizze não
usado).

## 6. i18n

`packages/internationalization/translations/apps/app/pages/common/boards.ts:1513`, bloco
`cardDetail.artifacts.images`:

```ts
images: {
    open: "Ampliar {label}",
    untitled: "Print da etapa {stage}",
    unavailable: "O link do print expirou. Recarregue a página.",
    expired: "Print expirado",
},
```

Copy é decisão de produto (D5). Nenhum `apiErrors` novo.

## 7. Autorização e segurança

- A rota do cron compara o header com `timingSafeEqual` (`cron-secret.ts:3-7`) e responde só contagens,
  sem id de board nem de card.
- Nenhum id vem de fora: boards, cards, eventos e caminhos saem do Firestore, e `artifactImagePath`
  monta o caminho com ids que a API escolheu (`card-artifact-image.ts:23`).
- O log de falha leva `cardId` e o nome do erro, nunca a mensagem (o `logEvent` já proíbe objeto,
  `log.ts:22-25`).
- Apagar é irreversível. O que segura um erro de prazo: o corte usa `movedAt` com a raia ainda em
  `done`/`discarded`, o board com `0` sai antes de qualquer leitura de card, e a rodada tem teto de 50
  cards.
- Sem mudança em `proxy.ts` (nenhum header novo).

## 8. Testes

| Teste | Nível | O que prova |
|---|---|---|
| `packages/kanban-contract/__tests__/boardConfig.test.ts` (estender) | unit | default 90 sem o bloco; `0` aceito; `-1`, `1.5` e `3651` recusados com `too_small`/`wrong_type`/`too_big`; `imageRetentionDays` com config sem `retention` devolve 90 |
| `packages/kanban-contract/__tests__/artifactImage.test.ts` (estender) | unit | `imageRetentionCutoff(0)` é `null`; `imageRetentionCutoff(90, now)` é `now - 90 dias` |
| `apps/api/__tests__/cardEventMapper.test.ts` (estender) | unit | `artifact.expiredAt` `Timestamp` vira ISO; ausente vira `null`; artefato `file` não ganha o campo |
| `apps/api/__tests__/cardArtifactImage.test.ts` (estender) | unit | evento expirado sai com `previewUrl: null` e `signReadUrl` não é chamado |
| `apps/api/__tests__/artifactRetention.test.ts` (novo) | unit com `vi.mock` dos repositórios e de `@/(shared)/lib/storage` | board com `0` não lê cards; corte calculado do prazo do board; card sem capa ou apagado é pulado; caminhos apagados derivados dos eventos pendentes, nunca do prefixo; falha em `deleteObjects` não marca nem tira capa; falha em `markImagesExpired` não tira capa; segunda rodada sobre evento já marcado só tira a capa; teto de 50 cards; erro de um card não para os outros; erro de cota sobe |
| `apps/api/__tests__/cronArtifactRetentionRoute.test.ts` (novo) | rota com `vi.mock` de `@/env`, storage e da varredura, no molde de `cronCycleSchedulesRoute.test.ts` | 503 `CRON_NOT_CONFIGURED`; 401 `CRON_UNAUTHORIZED` nos quatro casos de header; 503 `STORAGE_NOT_CONFIGURED` sem chamar a varredura; 200 só com contagens; 503 de cota |
| `apps/api/__tests__/artifactRetention.emulator.test.ts` (novo) | emulador Firestore + Storage | prova o que o unitário não prova: a consulta real (`movedAt <=` com `orderBy desc`) devolve só cards da raia e do board certos e antes do corte, e não devolve card no fluxo; a atualização com caminho pontuado `artifact.expiredAt` volta pelo mapper como ISO; o objeto some do bucket e um print de outro card fica; a transação de `clearCover` não tira capa que mudou de `eventId`. O emulador não confere índice composto; o índice usado é o que já está em `firestore.indexes.json` |
| `apps/app/__tests__/cardArtifactsImages.test.tsx` (estender) | componente | print expirado mostra "Print expirado", sem `<img>` e com o botão desabilitado; print com link vencido continua com o texto de recarregar |
| `apps/app/__tests__/cardEventItem.test.tsx` (estender) | componente | print expirado é um chip sem `href` com "Print expirado" |

`boardListView.test.tsx` já cobre o card sem capa; não precisa de caso novo.

## 9. O que o `/test` vai percorrer

Pré-requisito: `pnpm emulators` (com Storage), `pnpm seed`, `pnpm dev`, `CRON_SECRET` de dev no
`apps/api/.env` (gitignored, nunca no relatório).

1. **Card concluído perde os prints.** Num board de QA com `retention.imageDays: 1` no `board.yml`
   (recarregar a config), subir dois prints num card por `POST /agent/artifacts` durante uma etapa, levar o
   card para Concluído e recuar o `movedAt` dele em dois dias no emulador do Firestore. Chamar
   `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3002/cron/artifact-retention`. Esperado:
   `cards: 1, images: 2`; no detalhe do card, as duas miniaturas mostram "Print expirado" e não abrem; na
   linha do tempo, os chips não são link; na Lista, o card aparece sem capa.
2. **Segunda chamada.** Repetir o `curl`: `cards: 0, images: 0`, sem erro.
3. **Card no fluxo não perde nada.** Outro card com prints numa etapa, `movedAt` também recuado: continua
   com miniaturas e capa.
4. **Prazo `0`.** Board com `retention.imageDays: 0` e card concluído antigo: `boards` não conta o board,
   prints continuam.
5. **Descartado.** Card descartado com prints e `movedAt` antigo: perde os prints como o concluído.

Temas: claro e escuro no detalhe do card (miniatura expirada e chip) e na Lista; viewport de 390 px no
detalhe. Papel: viewer abre o detalhe e vê o mesmo estado.

Sem infra externa não dá para observar: o cron disparado pela Vercel (vira 🔒; o `curl` local cobre a
lógica) e a exclusão num bucket real.

## 10. Blueprint técnico

### 10.1 Árvore de arquivos

```
packages/kanban-contract/src/boardConfig.ts                      editar (retentionConfigSchema, imageRetentionDays)
packages/kanban-contract/src/artifactImage.ts                    editar (imageRetentionCutoff)
packages/kanban-contract/__tests__/boardConfig.test.ts           editar
packages/kanban-contract/__tests__/artifactImage.test.ts         editar
packages/sdk/src/types/board/cardEvent.ts                        editar (expiredAt)
apps/api/(shared)/lib/storage.ts                                 editar (deleteObjects)
apps/api/(shared)/lib/card-artifact-image.ts                     editar (pula expirado)
apps/api/(shared)/lib/artifact-retention.ts                      novo
apps/api/(shared)/mappers/card-event.mapper.ts                   editar (toArtifact)
apps/api/(shared)/repositories/card.repository.ts                editar (listLeftFlowBefore, clearCover)
apps/api/(shared)/repositories/card-event.repository.ts          editar (markImagesExpired)
apps/api/app/(routes)/cron/artifact-retention/route.ts           novo
apps/api/vercel.json                                             editar (cron)
apps/api/__tests__/artifactRetention.test.ts                     novo
apps/api/__tests__/cronArtifactRetentionRoute.test.ts            novo
apps/api/__tests__/artifactRetention.emulator.test.ts            novo
apps/api/__tests__/cardEventMapper.test.ts                       editar
apps/api/__tests__/cardArtifactImage.test.ts                     editar
apps/app/.../boards/(components)/ArtifactImageGallery.tsx        editar
apps/app/.../boards/(components)/CardEventItem.tsx               editar
apps/app/__tests__/cardEventFixtures.ts                          editar (imageAt com expiredAt)
apps/app/__tests__/cardArtifactsImages.test.tsx                  editar
apps/app/__tests__/cardEventItem.test.tsx                        editar
packages/internationalization/.../pages/common/boards.ts         editar (images.expired)
kit/.kanban/board.yml                                            editar (bloco comentado)
docs/board/IMPORT.md                                             editar (linha retention.imageDays)
docs/board/CONTRACT.md                                           editar (prints expiram)
docs/PRE-PRODUCTION.md                                           editar (cron novo)
```

### 10.2 Forma do documento

```jsonc
// cardEvent/<eventId>, depois da varredura
{
  "boardId": "b1", "cardId": "b1__search-cards", "type": "artifact", "stageKey": "test",
  "artifact": { "kind": "image", "contentType": "image/png", "label": "Busca, tema claro",
                "expiredAt": Timestamp("2026-12-17T04:00:12Z") },
  "updatedAt": Timestamp("2026-12-17T04:00:12Z")
}
// card/<cardId>, depois da varredura
{ "lane": "done", "movedAt": Timestamp("2026-09-10T…"), "coverImage": null, "updatedAt": Timestamp("2026-12-17T04:00:12Z") }
```

### 10.3 Pseudo-diffs

```diff
// apps/api/(shared)/lib/card-artifact-image.ts
         events.map(async (event) => {
-            if (event.type !== "artifact" || event.artifact.kind !== "image") {
+            if (
+                event.type !== "artifact" ||
+                event.artifact.kind !== "image" ||
+                event.artifact.expiredAt !== null
+            ) {
                 return event;
             }
```

O evento expirado já sai do mapper com `previewUrl: null` (`card-event.mapper.ts:286`), então devolvê-lo
como veio basta.

```diff
// apps/api/(shared)/mappers/card-event.mapper.ts — toArtifact
             label: textOrNull(artifact.label),
             previewUrl: null,
+            expiredAt: instantOrNull(artifact.expiredAt),
```

```diff
// apps/api/(shared)/lib/storage.ts
+/** Unlike `deleteObjectQuietly`, a failure reaches the caller: a sweep must not record a picture as gone while it is still stored. */
+export async function deleteObjects(paths: string[]): Promise<void> {
+    await Promise.all(
+        paths.map((path) => bucket().file(path).delete({ ignoreNotFound: true }))
+    );
+}
```

```yaml
# kit/.kanban/board.yml, depois de secretScan
# Prazo dos prints das etapas. Um card concluído ou descartado há mais que imageDays dias perde os prints
# que as etapas subiram para o board; o card e a linha do tempo ficam, com "Print expirado" no lugar da
# imagem. Card ainda no fluxo não perde nada. 0 desliga.
# retention:
#   imageDays: 90
```

`docs/board/IMPORT.md`, linha na tabela depois de `secretScan.enabled`:

```
| `retention.imageDays` | `90` | Dias, a partir da saída do card do fluxo (Concluído ou Descartados), até o board apagar os prints das etapas; de 0 a 3650; 0 desliga |
```

### 10.4 Ordem de implementação e commit

1. `feat(kanban-contract): add image retention to board.yml`: schema, helpers e testes.
2. `feat(sdk): expose picture expiry on image artifacts`.
3. `feat(api): skip signing expired pictures`: mapper, `card-artifact-image.ts` e testes.
4. `feat(api): expire pictures of cards that left the flow`: storage, repositórios, varredura, rota,
   `vercel.json`, testes unit, de rota e de emulador.
5. `feat(app): show expired pictures in the card detail`: galeria, item da linha do tempo, fixtures e
   testes.
6. `feat(internationalization): add expired picture copy`.
7. `docs(kit): document retention in the board.yml template` e `docs: describe picture retention`
   (`IMPORT.md`, `CONTRACT.md`, `PRE-PRODUCTION.md`).
8. `docs(features): run-data-retention`.

### 10.5 Env e configuração

Nenhuma variável nova. Em produção: o `CRON_SECRET` já pedido pela agenda de ciclos precisa existir no
projeto da API na Vercel, e o deploy precisa ler o cron novo do `vercel.json`. Repositório importado não
precisa fazer nada: sem o bloco `retention`, vale 90 dias.

## 11. Pós-entrega

- Rollback: reverter os commits. Os prints já apagados não voltam; os eventos ficam com `expiredAt`, que
  um código anterior ignora (ele tentaria assinar e a imagem falharia com "Recarregue a página").
- `docs/PRE-PRODUCTION.md`: nova entrada "Expiração dos prints (spec `run-data-retention`)" com o cron, o
  segredo e o aviso da primeira rodada.

## 12. Decisões tomadas sem você

Nenhuma pergunta ficou aberta. Cada decisão abaixo traz a regra usada (`policy`, `spec`, `repo_pattern` ou
`least_impact`) e se é de produto.

| # | Decisão | Regra | Produto? |
|---|---|---|---|
| D1 | A chave no `board.yml` é `retention.imageDays`, inteiro de 0 a 3650, padrão 90, `0` desliga. | spec (padrão e `0`) + repo_pattern (bloco com `prefault`, como `secretScan`) | sim (nome visível no `board.yml`) |
| D2 | A data de saída do fluxo é `card.movedAt` com a raia em `done`/`discarded`. Nenhum campo novo de "concluído em". | repo_pattern (todos os caminhos de saída gravam `movedAt`) | não |
| D3 | `coverImage !== null` marca o card que ainda tem prints a varrer; a capa sai por último. Sem campo de controle novo no card. | least_impact | não |
| D4 | O evento de print ganha `artifact.expiredAt` (data), exposto no DTO como `expiredAt: string \| null`. | least_impact | não |
| D5 | Copy do estado novo: "Print expirado", na miniatura e no chip da linha do tempo. O texto de link vencido ("Recarregue a página") continua para o print que ainda existe. | least_impact | sim (copy) |
| D6 | Rota `GET /cron/artifact-retention`, diária às 04:00 UTC, mesmo `CRON_SECRET` e mesmos códigos do `cycle-schedules`; sem bucket responde 503 `STORAGE_NOT_CONFIGURED` antes de ler qualquer coisa. Nenhum código de erro novo. | repo_pattern | não |
| D7 | Candidatos pela consulta `boardId`, `lane`, `movedAt <=` com `orderBy desc`, que reaproveita o índice publicado; filtro de capa em memória. Sem índice novo. Guardar o corte da última rodada fica como evolução se o volume crescer. | least_impact | não |
| D8 | No máximo 50 cards por rodada; o resto fica para o dia seguinte, sem estado extra. | spec (lotes) + least_impact | não |
| D9 | A rotina apaga só os caminhos dos eventos de print listados, nunca o prefixo do card. Objetos órfãos sem evento ficam. | least_impact | não |
| D10 | Cards e boards apagados (soft delete) ficam fora da varredura; a tela de Configuração não mostra o prazo. | least_impact | sim (escopo) |
| D11 | O kit ganha o bloco comentado sem subir `KIT_VERSION`, como fez `secretScan`. | repo_pattern | não |
