# Plano: avisos do board num webhook do Discord (`chat-webhook-notifications`)

- **Spec:** `specs/features/chat-webhook-notifications.md`
- **Branch:** `feat/chat-webhook-notifications`, base `main`
- **Apps e pacotes:** `packages/kanban-contract`, `packages/sdk`, `packages/internationalization`, `apps/api`, `apps/app`
- **Slices de referência:** `boardMember` (CRUD sob o board), `credential` (segredo cifrado), `webhookDelivery` (registro com `create`), web push (envio depois da resposta)

## Resumo

O dono do board cola a URL de um webhook do Discord na Configuração e marca quais avisos vão ao canal. A URL fica cifrada numa coleção própria, `chatWebhook`, e nenhuma resposta a devolve.

`emitBoardNotifications` (`apps/api/(shared)/lib/board-notifications.ts:129`) passa a agendar um segundo envio, por board, antes de resolver os membros. Cada aviso de um tipo marcado grava um registro em `chatWebhookDelivery` com `create()` e só então faz o `POST`. Se o registro já existe, a mensagem não sai de novo. O envio roda depois da resposta, com 5 s de limite, e qualquer falha vira log e "último erro" na tela.

O texto da mensagem é o mesmo do sino. Hoje essa cópia é montada dentro de `apps/app`; o plano a move para `@repo/sdk`, que a API já importa.

Sem env nova, sem índice composto e sem mudança em `firestore.rules`. Há uma política de TTL a publicar.

## Etapa 1: análise

### 1. Contexto

**Problema.** Cada aviso chega a uma pessoa, pelo sino ou pelo push do aparelho dela. O time que conversa no Discord não tem um lugar comum onde ver que um card espera resposta.

**Objetivos.**

- Um destino por board, configurado por quem tem `configure`.
- Uma mensagem por aviso, com título, corpo e link absoluto.
- Falha no Discord não atinge o aviso das pessoas, a etapa nem o webhook do GitHub.
- Quem configura vê se o canal aceita (teste) e qual foi o último erro.

**Corte de MVP.** Os 12 itens da "Proposta" da spec (linhas 54 a 65), sem acréscimo.

**Fora de escopo.** Slack, Teams e outros provedores; responder pelo chat; vários webhooks por board; embeds; desligar sozinho depois de N falhas; nova tentativa em 429. Este plano também deixa de fora o `thread_id` de canais de fórum: a URL com query é recusada.

### 1.1 Fontes

Lidas: a spec, `docs/feature-analysis-guide.md`, `docs/board/*`, `docs/SECURITY.md`, `docs/SETUP.md`, `docs/PRE-PRODUCTION.md` e o código citado abaixo.

**Referências não lidas.** A documentação do Discord ([Execute Webhook](https://discord.com/developers/docs/resources/webhook#execute-webhook)). A sessão não tem acesso à web. A spec pedia que o `/analyze` conferisse estes pontos, e isso não aconteceu. Eles ficam como hipótese:

| Hipótese | Onde o desenho depende dela | Se estiver errada |
|---|---|---|
| A URL é `https://<host>/api/webhooks/<id>/<token>`, em `discord.com`, `discordapp.com`, `ptb.` ou `canary.` | validação da URL | uma URL legítima é recusada com `CHAT_WEBHOOK_URL_INVALID`; o ajuste é numa constante |
| O texto vai em `content`, até 2000 caracteres | corpo do envio | o Discord recusa e o código HTTP aparece na tela |
| `allowed_mentions: { parse: [] }` desliga as menções | corpo do envio | a mensagem também quebra `@everyone` e `@here` com um caractere invisível, então o texto não casa com a menção |
| `?wait=true` faz o Discord responder com o resultado do envio | query do envio | o parâmetro é ignorado; qualquer 2xx conta como aceito |
| Webhook apagado responde 404; excesso responde 429 | nenhuma regra | qualquer status fora de 2xx é gravado como está |

### 1.2 O que existe e de onde sai cada dado

| O que a spec pede | Origem | Situação |
|---|---|---|
| Ponto único dos avisos | `board-notifications.ts:129`, `emitBoardNotifications` | existe. `emitNotification` só é chamado por `emitNotificationQuietly`, que só este arquivo usa: nenhum aviso nasce por fora |
| Produtores | `pull-request-sync.ts:182`, `pull-request-closure.ts:43`, `pull-request-base-checks.ts:70`, `pull-request-open.ts:299`, `cycle-schedule.ts:130` e `:187`, `orchestrator.ts:312` e `:398`, `cycle.ts:309` | nenhum muda |
| Chave contra repetição | `BoardNotificationDraft.dedupeKey` (`board-notifications.ts:43`) | existe em todos os rascunhos |
| Envio depois da resposta | `web-push/schedule-push.ts:7`, `schedulePush` | reaproveitado como está |
| Cifra | `credentials/secret-box.ts`, `credentials/credentials-key.ts` | reaproveitados como estão |
| Texto do aviso | `apps/app/shared/lib/notifications.ts:165`, `describeNotification` | existe só no app. O `pushMessageFor` da API (`push-notifications.ts:82`) cobre três tipos e não trata `failedBody`, `ownerLostBody` nem o nome da raia |
| Caminho do link | `apps/app/shared/lib/notifications.ts:52`, `notificationPath` | existe só no app |
| Permissão | `requireBoardApi("configure")`; `canConfigureBoard` (`packages/kanban-contract/src/roles.ts:79`) é só `owner` | existe |
| Registro na atividade | `recordBoardActivity`, `BOARD_ACTIVITY_KINDS` (`packages/kanban-contract/src/boardActivity.ts:19`) | faltam dois tipos |
| Configuração, registro de envio, rotas e tela | nenhuma | novo |

**Onde o código difere da spec.**

- As linhas andaram: `emitBoardNotifications` está em `:129`, `quietly` em `:178`, `pushMessageFor` em `:82`.
- A spec diz que o texto pode sair da cópia que `pushMessageFor` usa. A cópia serve; a função não, porque só aceita os três tipos do push. A montagem completa está no app.
- `cycle_schedule_failed` também usa `recipientIds`. A spec cita só `runner_offline` e `base_checks_failed`.
- A spec prevê impacto nenhum em `packages/kanban-contract`. Há dois: a validação da URL, usada pela API e pelo formulário, e os tipos novos da atividade.

### 2. Dados (Firestore)

#### 2.1 `chatWebhook`: a configuração

Id do documento = `boardId`, porque há no máximo um webhook por board.

| Campo | Tipo | Default | Para quê |
|---|---|---|---|
| `boardId` | string | - | igual ao id |
| `sealed` | string ou `null` | - | URL cifrada (AES-256-GCM, `aad = "chatWebhook:<boardId>"`); `null` depois de remover |
| `events` | string[] | os cinco padrão | tipos marcados |
| `lastError` | `{ at, reason, status }` ou `null` | `null` | última falha de entrega |
| `createdAt`, `updatedAt`, `deletedAt` | data | - | padrão do repo |

A configuração não vai no documento do board por dois motivos: `toBoardView` espalha o `BoardDTO` inteiro na resposta, e o documento do board é escrito em toda transição de card.

#### 2.2 `chatWebhookDelivery`: o que já foi ao canal

Id = `<boardId>_<type>_<dedupeKey>`. Campos: `boardId`, `type`, `expiresAt` (90 dias, `NOTIFICATION_RETENTION_DAYS`), `createdAt`, `updatedAt`, `deletedAt: null`.

O `type` faz parte do id porque o resultado da etapa e o `card_moved` usam o mesmo `runId` como `dedupeKey`.

A gravação vem antes do envio, então a regra é "no máximo uma vez": se o Discord recusar, aquela mensagem não é reenviada quando o produtor rodar de novo. A spec deixou nova tentativa fora do corte, e a tela mostra o erro. O registro só é gravado quando o tipo está marcado e a URL abriu.

#### 2.3 Custo

- Uma leitura a mais (`chatWebhook/<boardId>`) por chamada de `emitBoardNotifications`, também em board sem webhook. Não há consulta.
- Uma escrita por mensagem enviada, mais uma em `chatWebhook` quando há falha ou quando um envio aceito limpa a falha anterior.

Nenhuma consulta com filtro, então nenhum índice composto. O limite do `BaseRepository` (sem paginação) não se aplica.

#### 2.4 Dados existentes

Sem migração. Board sem documento lê como "não configurado". Não existe rota que apague board, então não há limpeza a fazer.

### 3. Contrato

- `@repo/kanban-contract`: hosts aceitos, `normalizeDiscordWebhookUrl`, `discordWebhookUrlSchema` e os tipos `chat_webhook_save` e `chat_webhook_remove` da atividade.
- `@repo/sdk`: lista de eventos, DTO, requisição, `BoardChatWebhookActions` e a cópia do aviso (`describeNotification`, `notificationPath`).

Quem quebra: os imports de `describeNotification` em `apps/app` (três arquivos). Nenhum DTO existente muda.

### 4. API

| Método e caminho | Guard | Resposta |
|---|---|---|
| `GET /boards/:id/chat-webhook` | `configure` | 200 `{ data: BoardChatWebhookDTO }` |
| `PUT /boards/:id/chat-webhook` | `configure` | 200 `{ data: BoardChatWebhookDTO }` |
| `DELETE /boards/:id/chat-webhook` | `configure` | 204 |
| `POST /boards/:id/chat-webhook/test` | `configure` | 200 `{ data: ChatWebhookTestDTO }` |

`PUT` sem `url` troca só os eventos e mantém a URL salva. Assim a pessoa muda os avisos sem ter de achar a URL de novo, já que a tela nunca a mostra.

O teste usa o webhook salvo, não uma URL no corpo. Ele grava ou limpa o último erro e não entra na atividade.

| `error.code` | Status | Quando |
|---|---|---|
| `CHAT_WEBHOOK_URL_INVALID` | 422 | `url` fora do formato do Discord |
| `CHAT_WEBHOOK_URL_REQUIRED` | 422 | `PUT` sem `url` e sem webhook salvo |
| `CHAT_WEBHOOK_NOT_FOUND` | 404 | `DELETE` ou teste sem webhook |
| `CHAT_WEBHOOK_ENCRYPTION_NOT_CONFIGURED` | 503 | `PUT` com `url`, ou teste, sem `CREDENTIALS_ENCRYPTION_KEY` válida |
| `VALIDATION_FAILED` (existente) | 400 | corpo malformado, evento desconhecido, `runner_offline` ou lista vazia |

O guard já responde `BOARD_NOT_FOUND` (404), `BOARD_REPOSITORY_ACCESS_LOST` e `BOARD_ROLE_INSUFFICIENT` (403).

**Abuso do teste.** `proxy.ts` já conta todo `POST` no orçamento de 60 por minuto por endereço e pessoa, quando há chave do Arcjet. A rota exige `owner`, e o botão trava enquanto o envio corre. Não há limitador novo.

### 5. Front (`apps/app`)

#### 5.1 Onde entra

Item "Discord" no menu da Configuração (`BoardSettingsClient.tsx`), depois de "Tarefas agendadas" e antes de "Atividade". Aparece só com `canConfigureBoard(role)`, no molde do item "Atividade". Sem prefetch no servidor: a leitura acontece ao abrir a seção.

#### 5.2 Tela

Tela · o webhook do canal · estados: carregando, vazio (sem webhook), erro de leitura, cheio (configurado).

| Estado | O que aparece |
|---|---|
| Carregando | `Spinner` em `min-h-40`, como `BoardActivitySection` |
| Erro de leitura | `LoadErrorState` |
| Sem chave de cifra | aviso cinza no molde de `ScheduledTaskTable.tsx`; formulário oculto; "Remover" continua se houver webhook salvo |
| Sem webhook | campo da URL, 12 switches com os cinco padrão ligados, aviso de privacidade, "Salvar" |
| Configurado | "Há um webhook configurado", campo vazio com a dica de deixar em branco, switches salvos, "Enviar teste", "Remover", "Salvar" |
| Último erro | `Alert` com data e código HTTP, ou o motivo quando não houve resposta |

Componentes reaproveitados: `SettingsSection`, `SettingsHelp`, `Form`, `HookFormInputPassword`, `HookFormSwitch`, `Footer`, `Alert`, `Dialog`, `Button`, `Spinner`, `LoadErrorState`. O campo da URL é do tipo senha porque quem tem a URL posta no canal.

Direção visual: o sistema já travado em `design-overhaul`, sem token, fonte ou motion novo. Não houve busca de referência visual externa.

#### 5.3 i18n e a11y

- Os rótulos dos 12 eventos vêm de `account.notifications.types[type].label`, que já existem. As descrições de lá não servem, porque falam com a pessoa ("Uma etapa que você disparou").
- Os switches ficam num `fieldset` com `legend`.
- O aviso de último erro usa `role="alert"` do `Alert`; o resultado do teste vai em toast.

### 6. Autorização e segurança

- **Papel.** As quatro rotas usam `requireBoardApi("configure")`, que resolve o papel efetivo. O item escondido no menu é só conveniência.
- **SSRF.** A URL é aceita por host exato, `https:`, sem porta, credencial, query nem fragmento, e com caminho fixo. O valor guardado é reconstruído, não o texto colado. O envio usa `redirect: "manual"`: um 3xx vira falha com o código e ninguém segue o destino. A URL é validada outra vez depois de decifrada.
- **Segredo.** `sealed` é lido à parte e nunca entra no `ChatWebhookRecord` nem no DTO. O `fetch` inclui a URL na mensagem de erro quando ela é inválida, então `sendDiscordMessage` captura tudo e devolve só um motivo. Nenhum log leva a URL, o título do card ou o erro bruto.
- **Menções.** `allowed_mentions: { parse: [] }`, mais a quebra de `@everyone` e `@here` no texto.
- **Texto livre.** Título do card, nome do board, colunas, nome do check e login passam por escape de markdown. Um título como `[clique](https://...)` chega como texto.
- **Privacidade.** O aviso fica visível no formulário, acima de "Salvar".

### 7. Testes

Todos no nível de unidade, menos um.

| Arquivo | O que prova |
|---|---|
| `packages/kanban-contract/__tests__/chatWebhook.test.ts` (novo) | os quatro hosts passam; outro host, `http:`, porta, usuário, query, fragmento, subdomínio parecido e caminho a mais são recusados |
| `packages/kanban-contract/__tests__/boardActivity.test.ts` | exemplo dos dois tipos em `VALID_DETAILS`; detalhe com `url` é recusado |
| `apps/app/__tests__/notificationCopy.test.ts` | import novo; as asserções atuais não mudam |
| `apps/api/__tests__/chatMessage.test.ts` (novo) | os 12 tipos sem `{placeholder}` sobrando; escape; `@everyone` quebrado; link de card, ciclo, descoberta e agenda; sem `NEXT_PUBLIC_APP_URL`, sem link; pior caso abaixo de 2000 |
| `apps/api/__tests__/discordSend.test.ts` (novo) | corpo, `redirect`, `wait=true`; 204 e 200 aceitos; 302, 404 e 429 viram falha com status; timeout e rede; a URL não aparece no `console` |
| `apps/api/__tests__/chatNotices.test.ts` (novo) | tipo desmarcado não envia; repetido não envia; falha grava o erro; sucesso limpa; URL que não abre; nunca lança |
| `apps/api/__tests__/chatWebhookRepository.test.ts` (novo, `fakeFirestore`) | criar, trocar URL (zera o erro), só eventos (preserva `sealed`), remover, `recordDelivery` ignorado quando `sealed` mudou |
| `apps/api/__tests__/chatWebhookRoutes.test.ts` (novo) | guard por papel, cada código de erro, resposta sem URL, atividade gravada só quando algo mudou |
| `apps/api/__tests__/boardNotifications.test.ts` | canal chamado uma vez por lote, também sem membros e quando a leitura dos membros falha |
| `apps/api/__tests__/boardNotificationsReadBudget.test.ts` | cada lista de `fake.reads` ganha `chatWebhook/b1` antes de `boardMember?query` |
| `apps/api/__tests__/chatWebhookDelivery.emulator.test.ts` (novo) | o segundo `create()` com o mesmo id responde "duplicate". Exige emulador porque o `fakeFirestore.create` do repo aceita id repetido |
| `apps/app/__tests__/chatWebhookSchema.test.ts`, `boardChatWebhookSection.test.tsx` (novos) | URL obrigatória só sem webhook; ao menos um evento; estados da seção; URL limpa depois de salvar |
| `apps/app/__tests__/boardActivityItem.test.tsx`, `boardSettingsClient.test.tsx` | textos da atividade; item do menu só para `owner` |

`apiErrorCodesTranslated.test.ts` cobra a tradução dos quatro códigos novos sem mudança nele.

### 8. O que o `/test` vai percorrer

Temas claro e escuro; larguras desktop e 390 px. Board do seed: `agent-board-demo--sample-app`.

O `/test` não tem webhook real. Para ver um envio aceito, interceptar o `fetch` da API com um arquivo de preload **fora do repositório** (`NODE_OPTIONS="--require <arquivo>"`) que responda por `discord.com` e registre o corpo recebido. Nenhuma requisição deve sair para o Discord.

| Fluxo | Como produzir |
|---|---|
| Sem webhook, salvar, configurado | `owner` abre `?section=chat`, cola uma URL com id e token de mentira |
| URL recusada | `https://exemplo.com/api/webhooks/1/abc` |
| Trocar só eventos | desligar um switch, URL em branco, salvar |
| Teste aceito e recusado | preload respondendo 204 e depois 404 |
| Último erro e limpeza | 404, recarregar a tela, depois 204 |
| Aviso real | `pnpm --filter api fake-executor script agent-board-demo--sample-app <slug> needs_input`, depois disparar a etapa; repetir com `failed` |
| PR aberta | levar o card até a coluna da PR com o executor de teste |
| PR em conflito | card com slug `qa-pr-conflict`: o GitHub falso trata `feat/qa-pr-conflict` como em conflito (`github-fake-client.ts:155`) |
| PR mergeada e reenvio | `pnpm --filter api github-webhook agent-board-demo--sample-app <slug> merged`, com `GITHUB_WEBHOOK_SECRET` igual na API; repetir o comando e conferir que não há segunda mensagem |
| `@everyone` no título | gravar o título no documento do card no emulador antes de disparar; ler o corpo que o preload registrou |
| Remover | dialog, confirmar, conferir documento com `sealed: null` |
| Sem chave de cifra | `CREDENTIALS_ENCRYPTION_KEY=invalida` na API |
| Papel sem `configure` | entrar como `maintainer`: item ausente; `GET` direto responde 403 |
| Vazamento | procurar o token de mentira na saída da API, nas respostas e no documento |

**Só com webhook real (pendência externa):** aceitação de verdade, 404 e 429 reais, efeito de `allowed_mentions`, aparência do negrito e do escape, limite de 2000, hosts `ptb.`, `canary.` e `discordapp.com`, efeito de `wait=true` e prévia do link.

### 9. Critérios de aceite

No fim do arquivo, no formato do §9.1 do guia.

## Etapa 2: blueprint técnico

Vale para todo o código abaixo: não comentar por padrão e não citar este plano, a spec ou etapas do fluxo no código.

### 10.1 `packages/kanban-contract`

`src/chatWebhook.ts` (novo) e `export * from "./chatWebhook";` em `src/index.ts`, em ordem alfabética.

```ts
import { z } from "zod";

export const DISCORD_WEBHOOK_HOSTS = [
    "discord.com",
    "discordapp.com",
    "ptb.discord.com",
    "canary.discord.com",
] as const;

const MAX_URL_LENGTH = 300;
const WEBHOOK_PATH = /^\/api\/webhooks\/[\w-]+\/[\w.~-]+$/;
const WHITESPACE = /\s/;

// The API POSTs to this URL, so any other host would let a member aim the server anywhere.
export function normalizeDiscordWebhookUrl(value: string): string | null {
    const trimmed = value.trim();
    if (trimmed.length > MAX_URL_LENGTH || WHITESPACE.test(trimmed)) {
        return null;
    }
    let url: URL;
    try {
        url = new URL(trimmed);
    } catch {
        return null;
    }
    const accepted =
        url.protocol === "https:" &&
        url.username === "" &&
        url.password === "" &&
        url.port === "" &&
        url.search === "" &&
        url.hash === "" &&
        (DISCORD_WEBHOOK_HOSTS as readonly string[]).includes(url.hostname) &&
        WEBHOOK_PATH.test(url.pathname);
    return accepted ? `https://${url.hostname}${url.pathname}` : null;
}

export const discordWebhookUrlSchema = z.string().transform((value, ctx) => {
    const url = normalizeDiscordWebhookUrl(value);
    if (url === null) {
        ctx.addIssue({ code: "custom", message: "invalid" });
        return z.NEVER;
    }
    return url;
});
```

`src/boardActivity.ts`:

```ts
// BOARD_ACTIVITY_KINDS
"chat_webhook_save",
"chat_webhook_remove",

export const CHAT_WEBHOOK_CHANGES = ["created", "replaced", "events"] as const;
export type ChatWebhookChange = (typeof CHAT_WEBHOOK_CHANGES)[number];

// BoardActivityDetail
| { kind: "chat_webhook_save"; change: ChatWebhookChange }
| { kind: "chat_webhook_remove" }

// boardActivityDetailSchema
z.object({ kind: z.literal("chat_webhook_save"), change: z.enum(CHAT_WEBHOOK_CHANGES) }).strict(),
z.object({ kind: z.literal("chat_webhook_remove") }).strict(),
```

### 10.2 `packages/sdk`

`src/types/notification/chatWebhook.ts` (novo, exportado no `index.ts` da pasta):

```ts
import type { NotificationType } from "./notification";

/** What a board may send to its chat channel; the first five come checked. */
export const CHAT_WEBHOOK_EVENTS = [
    "waiting_input",
    "stage_failed",
    "pr_conflict",
    "pr_opened",
    "pr_merged",
    "stage_finished",
    "card_moved",
    "retry_scheduled",
    "base_checks_failed",
    "discovery_finished",
    "cycle_finished",
    "cycle_schedule_failed",
] as const satisfies readonly NotificationType[];

export type ChatWebhookEvent = (typeof CHAT_WEBHOOK_EVENTS)[number];

export const DEFAULT_CHAT_WEBHOOK_EVENTS: readonly ChatWebhookEvent[] = [
    "waiting_input",
    "stage_failed",
    "pr_conflict",
    "pr_opened",
    "pr_merged",
];
```

`src/types/board/chatWebhook.ts` (novo, exportado no `index.ts` da pasta):

```ts
export const CHAT_WEBHOOK_FAILURE_REASONS = [
    "http",
    "timeout",
    "network",
    "secret_unreadable",
] as const;
export type ChatWebhookFailureReason =
    (typeof CHAT_WEBHOOK_FAILURE_REASONS)[number];

/** `status` is the HTTP status, present only when `reason` is `http`. */
export type ChatWebhookErrorDTO = {
    at: string;
    reason: ChatWebhookFailureReason;
    status: number | null;
};

/** Never carries the URL. `encryptionEnabled` is false when the API has no key to seal it. */
export type BoardChatWebhookDTO = {
    encryptionEnabled: boolean;
    configured: boolean;
    events: ChatWebhookEvent[];
    lastError: ChatWebhookErrorDTO | null;
};

/** Without `url`, the saved one stays. */
export type SaveBoardChatWebhookRequest = {
    url?: string;
    events: ChatWebhookEvent[];
};

export type ChatWebhookTestDTO = {
    accepted: boolean;
    lastError: ChatWebhookErrorDTO | null;
};
```

`src/types/notification/describe.ts` (novo): mover de `apps/app/shared/lib/notifications.ts`, sem mudar comportamento, `textParam` (exportada como `notificationTextParam`), `boardPath`, `notificationPath`, `displayParams`, `interpolate` e `describeNotification`. O SDK não depende do pacote de i18n, então a cópia entra por tipo estrutural:

```ts
type NotificationTypeCopy = {
    title: string;
    body: string;
    failedBody?: string;
    ownerLostBody?: string;
};

export type NotificationCopy = {
    lanes: Record<string, string>;
    types: Record<NotificationType, NotificationTypeCopy>;
    fallback: { title: string; body: string };
    unknownStage: string;
    unknownRunner: string;
};

export function isNotificationType(type: string): type is NotificationType {
    return (NOTIFICATION_TYPES as readonly string[]).includes(type);
}
```

`src/actions/boardChatWebhook/action.ts` (novo), no molde de `boardCredential/action.ts`, com `find(boardId)`, `save(boardId, body)`, `remove(boardId)` e `sendTest(boardId)`. Registrar `boardChatWebhook` em `src/client/index.ts`, nos três pontos onde `boardCredential` aparece (linhas 10, 33 e 58).

### 10.3 `apps/api`

#### Mapper e repositórios

`(shared)/mappers/chat-webhook.mapper.ts`, no molde de `credential.mapper.ts`:

```ts
export const CHAT_WEBHOOK_TABLE = "chatWebhook";

export type ChatWebhookRecord = {
    id: string;
    boardId: string;
    events: ChatWebhookEvent[];
    lastError: ChatWebhookErrorDTO | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};

export const chatWebhookAad = (boardId: string) => `chatWebhook:${boardId}`;
```

- `toDTO` descarta evento desconhecido, normaliza `lastError.at` e devolve `lastError: null` se `reason` não estiver em `CHAT_WEBHOOK_FAILURE_REASONS`.
- `toBoardChatWebhookDTO(record | null, encryptionEnabled)`: sem registro, `configured: false`, `events` = padrão, `lastError: null`.
- Reusar `toSealedSecret` de `credential.mapper.ts`.

`(shared)/repositories/chat-webhook.repository.ts`:

```ts
class ChatWebhookRepository extends BaseRepository<ChatWebhookRecord> {
    findWithSealed(boardId: string): Promise<{
        webhook: ChatWebhookRecord;
        sealed: string;
    } | null>;

    /** `null` when there is no URL to keep. */
    save(input: {
        boardId: string;
        events: ChatWebhookEvent[];
        url: { value: string; key: Buffer } | null;
        now: Date;
    }): Promise<{
        webhook: ChatWebhookRecord;
        change: ChatWebhookChange | null;
    } | null>;

    remove(boardId: string, now: Date): Promise<boolean>;

    recordDelivery(input: {
        boardId: string;
        sealed: string;
        failure: Omit<ChatWebhookErrorDTO, "at"> | null;
        now: Date;
    }): Promise<void>;
}
```

Regras, cada método de escrita numa transação:

- `save` com `url`: cifra, zera `lastError`; `change` é `"replaced"` se havia documento vivo, `"created"` se não.
- `save` sem `url`: exige documento vivo com `sealed`; preserva `sealed` e `lastError`; `change` é `"events"` se o conjunto mudou, `null` se é igual.
- `remove`: `sealed: null`, `lastError: null`, `deletedAt: now`; `false` se não havia documento vivo.
- `recordDelivery`: só escreve se o documento está vivo e `data.sealed === input.sealed`. Um envio que começou antes da troca da URL não marca erro na URL nova. Com `failure: null`, só escreve se havia `lastError`.

`(shared)/repositories/chat-webhook-delivery.repository.ts`, cópia do molde `webhook-delivery.repository.ts`:

```ts
markSent(input: {
    boardId: string;
    type: ChatWebhookEvent;
    dedupeKey: string;
    now: Date;
}): Promise<"created" | "duplicate" | "skipped">;
```

`skipped` é o id que o Firestore não aceita (`isUsableDocumentId`). Nesse caso a mensagem não sai, porque não haveria como garantir que ela não se repete.

#### `(shared)/lib/chat-webhook/discord-send.ts`

```ts
const SEND_TIMEOUT_MS = 5000;

export type DiscordSendResult =
    | { ok: true }
    | { ok: false; reason: "http" | "timeout" | "network"; status: number | null };

/** Never throws: a `fetch` error can carry the URL, which is a secret, in its message. */
export async function sendDiscordMessage(
    url: string,
    content: string
): Promise<DiscordSendResult> {
    try {
        const response = await fetch(`${url}?wait=true`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
            redirect: "manual",
            cache: "no-store",
            signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        });
        await response.body?.cancel();
        return response.ok
            ? { ok: true }
            : { ok: false, reason: "http", status: response.status };
    } catch (error) {
        const timedOut = error instanceof Error && error.name === "TimeoutError";
        return { ok: false, reason: timedOut ? "timeout" : "network", status: null };
    }
}
```

#### `(shared)/lib/chat-webhook/chat-message.ts`

```ts
export type ChatNotice = {
    type: NotificationType;
    dedupeKey: string;
    params: Record<string, NotificationParamValue>;
};

const MAX_VALUE_LENGTH = 150;
const FREE_TEXT_PARAMS = [
    "cardTitle",
    "boardName",
    "stageTitle",
    "toStageTitle",
    "checkName",
    "ownerLogin",
] as const;

function plainText(value: string): string {
    const oneLine = value.replace(/\s+/g, " ").trim();
    const characters = Array.from(oneLine);
    const short =
        characters.length > MAX_VALUE_LENGTH
            ? `${characters.slice(0, MAX_VALUE_LENGTH - 1).join("")}…`
            : oneLine;
    return short
        .replace(/[\\*_~`|<>#[\]]/g, "\\$&")
        .replace(/@(everyone|here)/gi, "@\u200b$1");
}

export function chatMessage(
    notice: Pick<ChatNotice, "type" | "params">,
    appUrl: string | undefined
): string;
export function chatTestMessage(
    board: { id: string; name: string },
    appUrl: string | undefined
): string;
```

- Expressões regulares em constantes no topo do módulo, como o Biome pede.
- Só os campos de `FREE_TEXT_PARAMS` passam por `plainText`. `reason`, `toLane` e os ids ficam crus: `describeNotification` compara `reason` e `toLane`, e `notificationPath` monta o link com os ids.
- Formato: `**<título>**\n<corpo>\n<link>`. Sem link, só as duas primeiras linhas.
- Link: `appUrl` sem barra final + `/<locale>` + `notificationPath(...)`, com `resolveLocale(null)`. O link de teste aponta para `/boards/<id>`.
- Quatro valores de 150 caracteres, todos dobrados pelo escape, dão 1200. Com o texto fixo e o link, a mensagem fica abaixo de 2000 sem corte final.

Exemplo:

```text
**O agente tem perguntas**
Login pelo GitHub espera a sua resposta em Desenvolvimento, no board agent-board.
https://app.exemplo.com/pt-br/boards/acme--site/cards/login-github
```

#### `(shared)/lib/chat-webhook/chat-notices.ts`

Lê `process.env` em vez de `@/env`, pelo mesmo motivo de `push-notifications.ts:46`.

```ts
export type ChatDelivery =
    | { ok: true }
    | { ok: false; reason: ChatWebhookFailureReason; status: number | null };

/** The saved URL, checked again after it is opened; `null` when the key no longer opens it. */
function openChatUrl(boardId: string, sealed: string, key: Buffer): string | null {
    const opened = openSecret(key, sealed, chatWebhookAad(boardId));
    return opened === null ? null : normalizeDiscordWebhookUrl(opened);
}

/** Used by the test route; the caller records the result. */
export async function deliverToChat(
    boardId: string,
    sealed: string,
    key: Buffer,
    content: string
): Promise<ChatDelivery> {
    const url = openChatUrl(boardId, sealed, key);
    return url === null
        ? { ok: false, reason: "secret_unreadable", status: null }
        : await sendDiscordMessage(url, content);
}

export async function sendChatNotices(
    boardId: string,
    notices: ChatNotice[],
    now: Date
): Promise<void>;
```

`sendChatNotices`, tudo dentro de um `try/catch` que só registra `error.name`:

1. `findWithSealed(boardId)`. Sem webhook, sai.
2. Filtra os avisos por `webhook.events`. Nenhum, sai.
3. `credentialsKey(...)`. Sem chave, registra `chat-key-missing` no log e sai, sem gravar erro: a tela já mostra o estado "sem chave".
4. `openChatUrl`. Se a URL não abre, grava `secret_unreadable` uma vez e sai sem marcar nenhum aviso como enviado.
5. Para cada aviso, em sequência: `markSent`; se não for `created`, próximo; `sendDiscordMessage`; em falha, `logEvent("notifications", "chat-send-failed", { boardId, type, reason, status })`.
6. `recordDelivery` uma vez, com o resultado do último envio do lote.

Se todos os avisos do lote já tinham ido, não há resultado e o passo 6 não acontece.

#### Integração em `board-notifications.ts`

```diff
+async function resolveNamedBoard(board: NotifiedBoard): Promise<Audience["board"] | null> {
+    return board.name === undefined
+        ? await boardRepository.findById(board.id)
+        : { ...board, name: board.name };
+}
+
-async function resolveAudience(board: NotifiedBoard): Promise<Audience | null> {
-    const named = ...;
-    if (named === null) { return null; }
+async function resolveAudience(named: Audience["board"]): Promise<Audience> {
-    const members = await boardMemberRepository.listByBoard(board.id);
+    const members = await boardMemberRepository.listByBoard(named.id);
```

```diff
-    const audience = await resolveAudience(board);
-    if (audience === null) {
+    const named = await resolveNamedBoard(board);
+    if (named === null) {
         return 0;
     }
+    const notices = drafts.map((draft) => ({
+        type: draft.type,
+        dedupeKey: draft.dedupeKey,
+        params: paramsFor(named, draft),
+    }));
+    schedulePush(() => sendChatNotices(named.id, notices, now));
+    const audience = await resolveAudience(named);
```

- O canal é agendado antes da leitura dos membros. Se ela falhar ou vier vazia, o canal ainda recebe.
- `notices` não leva `reply` nem `recipientIds`. O filtro de `runner_offline` acontece por `CHAT_WEBHOOK_EVENTS`: o tipo não pode ser marcado.
- O retorno de `emitBoardNotifications` continua contando só os avisos das pessoas.

#### Validação e rotas

`(shared)/validation/chat-webhook.schema.ts`, no molde de `credential.schema.ts`:

```ts
const saveSchema = z.object({
    url: discordWebhookUrlSchema.optional(),
    events: z
        .array(z.enum(CHAT_WEBHOOK_EVENTS))
        .min(1)
        .transform((events) => [...new Set(events)]),
});
```

Problema em `url` com `code !== "invalid_type"` responde `CHAT_WEBHOOK_URL_INVALID` (422). O resto responde `VALIDATION_FAILED` (400).

`app/(routes)/boards/[id]/chat-webhook/route.ts`, trecho do `PUT`:

```ts
export const PUT = requireBoardApi("configure", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseSaveChatWebhook(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }
    const { url, events } = parsed.value;
    const key = credentialsKey(env);
    if (url !== undefined && key === null) {
        return errorResponse(
            "CHAT_WEBHOOK_ENCRYPTION_NOT_CONFIGURED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    const saved = await chatWebhookRepository.save({
        boardId: ctx.board.id,
        events,
        url: url !== undefined && key !== null ? { value: url, key } : null,
        now: new Date(),
    });
    if (saved === null) {
        return errorResponse(
            "CHAT_WEBHOOK_URL_REQUIRED",
            HTTP_STATUS.UNPROCESSABLE_ENTITY
        );
    }
    if (saved.change !== null) {
        await recordBoardActivity(
            { ...ctx, boardId: ctx.board.id },
            { kind: "chat_webhook_save", change: saved.change }
        );
    }
    return Response.json({
        data: toBoardChatWebhookDTO(saved.webhook, key !== null),
    });
});
```

`GET` lê por `findById` e responde com `toBoardChatWebhookDTO`. `DELETE` chama `remove`, grava `chat_webhook_remove` e responde 204; não exige a chave.

`app/(routes)/boards/[id]/chat-webhook/test/route.ts`: `findWithSealed` (404 sem webhook), chave (503), `deliverToChat` com `chatTestMessage`, `recordDelivery` e resposta. A `lastError` da resposta usa o mesmo `now` gravado.

Requisição e respostas:

```json
{ "url": "https://discord.com/api/webhooks/<id>/<token>", "events": ["waiting_input", "pr_opened"] }
```

```json
{ "data": { "encryptionEnabled": true, "configured": true, "events": ["waiting_input", "pr_opened"], "lastError": null } }
```

```json
{ "data": { "accepted": false, "lastError": { "at": "2026-12-23T12:00:00.000Z", "reason": "http", "status": 404 } } }
```

Documento em `chatWebhook/<boardId>`:

```json
{ "boardId": "acme--site", "sealed": "v1.<iv>.<tag>.<corpo>", "events": ["waiting_input"], "lastError": null, "createdAt": "<Timestamp>", "updatedAt": "<Timestamp>", "deletedAt": null }
```

`firestore.indexes.json`, em `fieldOverrides`:

```json
{ "collectionGroup": "chatWebhookDelivery", "fieldPath": "expiresAt", "ttl": true, "indexes": [] }
```

### 10.4 `apps/app`

Caminho base: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

```text
(components)/BoardChatWebhookSection.tsx    leitura, estados, último erro, teste, remover
(components)/BoardChatWebhookForm.tsx       formulário
(components)/RemoveChatWebhookDialog.tsx    molde RemoveScheduledTaskDialog
(components)/boardActivityText.ts           dois casos novos
(hooks)/useFindBoardChatWebhook.tsx         findBoardChatWebhook + hook, enabled: Boolean(boardId)
(hooks)/useBoardChatWebhookCrud.tsx         saveMutation, removeMutation, testMutation
(validations)/chatWebhookSchema.ts          schema do formulário e conversão
(pages)/[id]/settings/BoardSettingsClient.tsx   item de menu e conteúdo
apps/app/shared/lib/queryKeys.ts            boards.chatWebhook(id)
apps/app/shared/lib/notifications.ts        usa o SDK
```

**Extração da cópia.** `notifications.ts` importa de `@repo/sdk/src/types` o que ainda usa (`notificationPath`, `notificationTextParam`, `isNotificationType`) e apaga as versões locais. `NotificationItem.tsx`, `useBrowserNotifications.ts` e `notificationCopy.test.ts` passam a importar `describeNotification` do SDK. Sem reexport no arquivo do app.

**Formulário.**

| Campo | Componente | Regra |
|---|---|---|
| `url` | `HookFormInputPassword`, `autoComplete="off"`, `placeholder` do dicionário | obrigatória sem webhook; opcional com webhook; valida com `normalizeDiscordWebhookUrl` |
| `events.<tipo>` (12) | `HookFormSwitch` | ao menos um ligado; erro sob a lista |

```ts
export type ChatWebhookFormValues = {
    url: string;
    events: Record<ChatWebhookEvent, boolean>;
};

export function toChatWebhookRequest(
    values: ChatWebhookFormValues
): SaveBoardChatWebhookRequest {
    const url = values.url.trim();
    return {
        ...(url ? { url } : {}),
        events: CHAT_WEBHOOK_EVENTS.filter((event) => values.events[event]),
    };
}
```

- O erro "marque ao menos um" vai no caminho `events`. Mostre `form.formState.errors.events` num `<p role="alert">` e confira no teste se o resolver o entrega em `events.root` ou em `events`.
- `Footer` com `showBack={false}`, `sticky={false}` e `disabled={configured && !isDirty}`.
- Depois de salvar com sucesso, chame `form.reset` com os valores devolvidos e a URL vazia. Trocar só a URL não muda `configured` nem `events`, então um efeito não bastaria para limpar o campo.
- O efeito que sincroniza o formulário depende só de `configured` e `events`. `lastError` muda a cada teste e não pode apagar uma edição em curso.

**Mutations.** `saveMutation` grava o DTO no cache. `testMutation` atualiza só `lastError` no cache e escolhe o toast por `accepted`. `removeMutation` invalida `queryKeys.boards.chatWebhook(id)`. As de salvar e remover também invalidam `queryKeys.boards.activity(id)`.

**Teste com edição pendente.** O botão envia pelo webhook salvo. A dica ao lado diz isso.

**Menu.**

```tsx
...(canReload
    ? [{ key: "chat", label: settingsCopy.menu.chat, icon: <MessageSquareIcon aria-hidden /> }]
    : []),
```

e em `sectionContent`: `chat: canReload ? <BoardChatWebhookSection board={board} /> : null`.

Layout: switches em `grid gap-3 sm:grid-cols-2`; aviso de privacidade em `rounded-md bg-muted px-3 py-2 text-muted-foreground text-sm`, logo acima do `Footer`.

### 10.5 i18n (pt-br)

`apps/app/pages/common/boards.ts`:

```ts
settings.menu.chat: "Discord",
settings.help.chatWebhook: {
    short: "O canal recebe uma mensagem por aviso marcado.",
    full: "Crie um webhook nas configurações do canal do Discord, copie a URL e cole aqui. O board manda uma mensagem por aviso, sem mencionar ninguém. A URL fica cifrada e não aparece de novo nesta tela.",
},
settings.chatWebhook: {
    title: "Avisos no Discord",
    configured: "Há um webhook configurado neste board.",
    notConfigured: "Nenhum webhook configurado.",
    disabled: "O webhook do Discord está desligado neste ambiente: falta a chave que cifra a URL.",
    url: "URL do webhook",
    urlPlaceholder: "https://discord.com/api/webhooks/…",
    urlKeepHint: "Deixe em branco para manter a URL atual.",
    urlRequired: "Cole a URL do webhook.",
    urlInvalid: "Use a URL de um webhook do Discord, sem nada depois do token.",
    events: "Avisos que vão ao canal",
    eventsRequired: "Marque ao menos um aviso.",
    privacy: "O nome do board e o título dos cards vão para o canal. Quem lê o canal lê os dois.",
    save: "Salvar",
    saved: "Webhook do Discord salvo.",
    test: "Enviar teste",
    testHint: "O teste usa o webhook salvo.",
    testAccepted: "O Discord aceitou a mensagem de teste.",
    testRefused: "A mensagem de teste não chegou. Veja o erro nesta seção.",
    remove: "Remover webhook",
    removed: "Webhook do Discord removido.",
    removeDialog: {
        title: "Remover o webhook do Discord?",
        description: "O canal para de receber os avisos deste board. Para voltar, cole a URL de novo.",
        cancel: "Cancelar",
        confirm: "Remover",
        removing: "Removendo…",
    },
    lastError: {
        title: "O último envio falhou",
        http: "O Discord respondeu HTTP {status} em {date}.",
        timeout: "O Discord não respondeu em 5 segundos, em {date}.",
        network: "A API não conseguiu falar com o Discord em {date}.",
        secret_unreadable: "A URL salva não abre mais com a chave deste ambiente ({date}). Cole a URL de novo.",
    },
},
activity.kinds: {
    chat_webhook_created: "{login} configurou o webhook do Discord",
    chat_webhook_replaced: "{login} trocou o webhook do Discord",
    chat_webhook_events: "{login} mudou os avisos do webhook do Discord",
    chat_webhook_remove: "{login} removeu o webhook do Discord",
},
```

`apps/app/shared/notifications.ts`:

```ts
chatTest: {
    title: "Teste do board",
    body: "Os avisos marcados na Configuração do board {boardName} chegam neste canal.",
},
```

`packages/shared/utils.ts`, em `apiErrors`:

```ts
CHAT_WEBHOOK_URL_INVALID: "Use a URL de um webhook do Discord, no formato https://discord.com/api/webhooks/<id>/<token>.",
CHAT_WEBHOOK_URL_REQUIRED: "Cole a URL do webhook para configurar o canal.",
CHAT_WEBHOOK_NOT_FOUND: "Este board não tem webhook do Discord.",
CHAT_WEBHOOK_ENCRYPTION_NOT_CONFIGURED: "O webhook do Discord está desligado neste ambiente: falta a chave que cifra a URL.",
```

### 10.6 Docs a atualizar no `/develop`

| Arquivo | O quê |
|---|---|
| `docs/board/ARCHITECTURE.md` (`:125` e tabela, depois da `:142`) | coleções `chatWebhook` e `chatWebhookDelivery` |
| `docs/SECURITY.md` (`:224`) | item ao lado do push: hosts aceitos, sem redirecionamento, URL cifrada |
| `docs/SETUP.md` (`:69`, `:130`, parágrafo `:136`) | a chave também cifra a URL do webhook; `NEXT_PUBLIC_APP_URL` na API monta o link |
| `apps/api/.env.example` (`:67`) | mesmo ajuste no comentário da chave |
| `docs/PRE-PRODUCTION.md` (`:223` a `:242`, `:509` e seção nova) | as pendências do item 10.8 |
| `docs/board/SCREENS.md` (`:40`) | seção Discord da Configuração |
| `docs/board/ACCESS.md` (`:48`) | `owner` configura o webhook do Discord |

### 10.7 Ordem de implementação e commits

1. `feat(kanban-contract): add discord webhook url rules and activity kinds`
2. `feat(sdk): add board chat webhook contract and shared notification copy`
3. `feat(internationalization): add discord webhook copy`
4. `feat(api): store the board chat webhook` (mapper, repositórios, TTL em `firestore.indexes.json`)
5. `feat(api): send board notices to the discord webhook` (lib e integração)
6. `feat(api): add board chat webhook routes`
7. `refactor(app): use the notification copy from the sdk`
8. `feat(app): configure the discord webhook in board settings`
9. `docs: describe the board discord webhook`
10. `docs(features): chat-webhook-notifications`

A ordem padrão do repo põe o i18n por último. Aqui ele vem antes da API porque a mensagem de teste sai de lá, e porque `apiErrorCodesTranslated.test.ts` falha enquanto um código não tem tradução.

### 10.8 Env, infra e reversão

Nenhuma variável nova. Pendências fora do código:

- Publicar o TTL de `chatWebhookDelivery.expiresAt` com `firebase deploy --only firestore:indexes`. Sem ele, os registros vencidos ficam na coleção; a deduplicação continua certa.
- `CREDENTIALS_ENCRYPTION_KEY` na API de produção. Sem ela, a seção aparece desligada. Trocar a chave obriga a colar a URL de novo.
- `NEXT_PUBLIC_APP_URL` na API de produção. Sem ela, a mensagem sai sem link.
- Conferir com um webhook real os pontos do fim da seção 8.

Para reverter, desfazer os commits. As duas coleções ficam sem leitor.

## Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Só quem configura o board vê e usa a seção**
  O item "Discord" aparece no menu da Configuração para `owner` e some para `maintainer`, `operator` e `viewer`. As quatro rotas respondem 403 `BOARD_ROLE_INSUFFICIENT` para esses papéis, mesmo chamadas direto. Abrir `?section=chat` sem permissão não mostra a seção.

- [ ] **Cadastro com os cinco avisos padrão**
  Sem webhook, o campo da URL aparece vazio e vêm ligados `waiting_input`, `stage_failed`, `pr_conflict`, `pr_opened` e `pr_merged`. Os outros sete tipos aparecem desligados e `runner_offline` não aparece. Salvar mostra confirmação e a seção passa a dizer que há um webhook configurado.

- [ ] **A URL nunca volta**
  As respostas de `GET`, `PUT` e do teste, e o `GET` do board, não trazem a URL nem parte dela. O documento `chatWebhook/<boardId>` guarda só `sealed`, em formato `v1.…`. Depois de salvar, o campo fica vazio, inclusive quando a pessoa trocou só a URL.

- [ ] **URL fora do Discord é recusada**
  `PUT` com `https://exemplo.com/api/webhooks/1/abc` responde 422 `CHAT_WEBHOOK_URL_INVALID` e não grava nada. O mesmo vale para `http:`, porta explícita, usuário na URL, query, fragmento e hosts parecidos como `discord.com.exemplo.com`. O formulário mostra o erro no campo antes de chamar a API.

- [ ] **Trocar os avisos sem colar a URL de novo**
  Com webhook salvo, mudar um switch e salvar com a URL em branco mantém o webhook funcionando. Sem webhook salvo, `PUT` sem `url` responde 422 `CHAT_WEBHOOK_URL_REQUIRED`. Salvar sem nenhum aviso marcado é barrado no formulário e responde 400 `VALIDATION_FAILED` na API.

- [ ] **Um aviso marcado gera uma mensagem**
  Um card que passa a esperar resposta gera uma única mensagem, qualquer que seja o número de membros do board. Ela traz o título do aviso, o título do card, o nome do board e o link absoluto que abre o card. Um tipo desmarcado não gera mensagem nem registro em `chatWebhookDelivery`.

- [ ] **Avisos sem card apontam para o lugar certo**
  Ciclo encerrado leva a `/cycles/<id>`, descoberta concluída leva a `/discoveries/<id>` e agenda que falhou leva a `/settings`. As variantes de falha usam o texto próprio. Nenhuma mensagem sai com `{chave}` sem preencher; sem `NEXT_PUBLIC_APP_URL`, ela sai sem a linha do link.

- [ ] **O mesmo aviso não se repete**
  Reprocessar a mesma conclusão de etapa ou reenviar o mesmo evento de PR não gera segunda mensagem. Dois envios simultâneos com a mesma chave resultam em um só, porque o registro é criado antes do `POST`. Um envio que falhou também não se repete.

- [ ] **Ninguém é mencionado**
  Um card com `@everyone` ou `@here` no título gera uma mensagem com `allowed_mentions: { parse: [] }` e com o texto da menção quebrado. Markdown e links no título chegam como texto. O efeito no Discord real fica como pendência externa.

- [ ] **Falha do Discord não atinge mais nada**
  Com o webhook respondendo 404, 429, 302 ou sem responder em 5 s, a etapa termina, o aviso das pessoas é gravado e o webhook do GitHub responde como antes. O 302 não é seguido. O log traz board, tipo, motivo e status, sem a URL.

- [ ] **Enviar teste mostra o resultado na hora**
  O botão aparece só com webhook salvo e trava enquanto o envio corre, então dois cliques geram um envio. Aceito, mostra confirmação; recusado, mostra o erro e atualiza o último erro na seção. O teste não apaga uma edição em curso no formulário nem entra na atividade.

- [ ] **Último erro com data e código**
  Depois de uma falha HTTP, a seção mostra a data e o código, também após recarregar. Sem resposta HTTP, mostra o motivo no lugar do código. Um envio aceito, de aviso ou de teste, limpa o erro; trocar a URL também.

- [ ] **Aviso de privacidade antes de salvar**
  O formulário diz, acima do botão "Salvar", que o nome do board e o título dos cards vão para o canal. O texto fica visível sem abrir dica nem diálogo, tanto no cadastro quanto na edição.

- [ ] **Remover para o envio**
  "Remover webhook" pede confirmação. Confirmado, o documento fica com `sealed: null`, a seção volta ao estado sem webhook e nenhum aviso novo sai. `DELETE` ou teste sem webhook respondem 404 `CHAT_WEBHOOK_NOT_FOUND`.

- [ ] **A atividade do board registra a mudança**
  Configurar, trocar a URL, mudar os avisos e remover geram cada um uma linha com quem fez, sem a URL. Salvar sem mudar nada não gera linha.

- [ ] **Sem a chave de cifra, a seção degrada**
  Com `CREDENTIALS_ENCRYPTION_KEY` ausente fora do emulador, ou inválida, a API sobe e a seção mostra que o recurso está desligado. `PUT` com `url` e o teste respondem 503 `CHAT_WEBHOOK_ENCRYPTION_NOT_CONFIGURED`. Se a chave mudou, o último erro pede para colar a URL de novo.

- [ ] **Tela correta nos dois temas e em 390 px**
  Os estados carregando, sem webhook, configurado, com último erro e sem chave aparecem sem corte nem rolagem horizontal, em claro e escuro. Os switches têm rótulo, o grupo tem legenda e o foco volta ao botão ao fechar o diálogo.

## Decisões tomadas sem você

1. A configuração fica na coleção `chatWebhook`, e não no documento do board, que é espalhado na resposta e escrito a cada transição. Regra: `least_impact`. `product: false`
2. A seção some para quem não tem `configure`, em vez de aparecer desabilitada como as outras. Os papéis abaixo de `owner` não sabem pela tela que há um webhook, mas `maintainer` vê a mudança na Atividade. Regra: `spec`. `product: true`
3. `PUT` aceita `url` opcional: sem ela, mantém a salva e troca só os avisos. Regra: `least_impact`. `product: false`
4. É preciso marcar ao menos um aviso; para silenciar o canal, remove-se o webhook. Regra: `least_impact`. `product: true`
5. "Enviar teste" usa o webhook salvo, não a URL digitada, e o resultado conta para o último erro. Regra: `least_impact`. `product: true`
6. O registro do envio é gravado antes do `POST`. Uma mensagem que falhou não é reenviada, nem quando o produtor roda de novo. Regra: `spec`. `product: false`
7. O registro de envio vence em 90 dias, a mesma retenção dos avisos das pessoas. Regra: `repo_pattern`. `product: false`
8. A montagem do texto do aviso sai do app e vai para `@repo/sdk`, em vez de ganhar uma terceira versão na API. O push continua com a dele. Regra: `policy`. `product: false`
9. A mensagem reusa os textos do sino, inclusive "espera a sua resposta", que num canal fala com o time. Regra: `spec`. `product: true`
10. Título, nome do board e colunas passam por escape de markdown e são cortados em 150 caracteres na mensagem. Regra: `least_impact`. `product: false`
11. São aceitos os hosts `discord.com`, `discordapp.com`, `ptb.` e `canary.`, sem query. Webhook de tópico de fórum (`thread_id`) fica recusado. A lista vem da spec e não foi conferida na documentação. Regra: `spec`. `product: false`
12. O envio espera 5 s, não segue redirecionamento e aceita qualquer 2xx. Regra: `repo_pattern`. `product: false`
13. Sem resposta HTTP não há código a mostrar; a seção mostra o motivo (sem resposta, sem conexão, URL que não abre com a chave). Regra: `spec`. `product: true`
14. A falta da chave ganha um código próprio, porque o texto do código existente fala das credenciais da nuvem. Regra: `least_impact`. `product: false`
15. `cycle_schedule_failed` e `base_checks_failed` podem ir ao canal mesmo sendo avisos de poucas pessoas; só `runner_offline` fica fora. Regra: `spec`. `product: false`
16. O teste não ganha limitador próprio: vale o orçamento de 60 por minuto do proxy. Regra: `repo_pattern`. `product: false`
17. Os rótulos dos avisos na seção são os mesmos de "Minha conta", e o item do menu se chama "Discord". Regra: `repo_pattern`. `product: true`
18. O commit de i18n vem antes dos da API, porque um teste da API cobra a tradução dos códigos. Regra: `least_impact`. `product: false`
19. O único teste com emulador é o do `create()` repetido, que o Firestore falso do repo não reproduz. Regra: `policy`. `product: false`

## Perguntas em aberto

Nenhuma.
