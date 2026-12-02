# Plano: entrega do webhook do GitHub processada uma vez só

- Spec: [`spec.md`](../spec.md) (`done`, valor médio, esforço P; arquivada pelo `/spec --sync`)
- Modo: `/analyze` dentro de um `/cycle` autônomo. As decisões seguem `.claude/cycle-policy.md`, depois a recomendação da spec, o padrão do repo e o menor raio de impacto. Cada uma está em "Perguntas em aberto".
- Apps impactados: só `apps/api` (mais `firestore.indexes.json`, um script de dev e documentação).

## Etapa 1: análise

### 1. Contexto

A rota `POST /github/webhook` processa toda entrega que chega com assinatura válida. O identificador da entrega (`x-github-delivery`) só vai para o log (`apps/api/app/(routes)/github/webhook/route.ts:64`, `:70`, `:83`, `:93`). Quando a mesma entrega chega de novo (alguém clica em "Redeliver", ou um atacante reenvia uma entrega capturada), um `issue_comment` passa pelo caminho inteiro outra vez: `handlePullRequestWebhook` (`apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:268`) chama `applyToCard`, que regrava a PR do card e, se o comentário é um gatilho, chama `onPullRequestComment` (`orchestrator.ts:329`). Esse último dispara `/mediate` de novo quando o card não tem run ativa e o limite por hora deixa (`orchestrator.ts:350-359`); com run ativa, marca `unhandledCommentAt` (`orchestrator.ts:364-373`). Cada `/mediate` a mais é uma etapa de agente paga pela credencial de quem disparou.

Fatos conferidos fora do repo (GitHub Docs, coletados em 2026-12-02):

- "GitHub does not automatically redeliver failed deliveries" ([Handling failed webhook deliveries](https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries)). A spec diz que o GitHub reentrega sozinho quando a API responde erro ou demora; isso não procede. A reentrega é manual (botão ou API de redelivery). O corte de MVP não muda: o 503 continua sendo o que deixa a entrega reenviável à mão.
- "You can redeliver webhook deliveries that occurred in the past 3 days" ([Redelivering webhooks](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/redelivering-webhooks)). Os 7 dias de retenção que a spec recomenda cobrem essa janela com folga.
- Na reentrega, o `X-GitHub-Delivery` é o mesmo da entrega original (citado na spec, de [Best practices](https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks)).

**Objetivo:** uma entrega de evento de PR que já foi processada com efeito não é processada de novo por 7 dias.

**Corte de MVP (o da spec, sem mudança):**

1. A API grava o identificador da entrega só depois de processá-la com sucesso, com prazo de expiração.
2. Uma entrega com identificador já gravado responde 200 sem reprocessar, e o log registra a repetição.
3. Uma entrega que falhou (503) continua reprocessável na reentrega, porque o identificador não foi gravado.
4. Teste de rota cobrindo a repetição de `issue_comment` sem segundo processamento.

**Fora de escopo:** fila assíncrona no webhook; reentrega automática das falhas pela API do GitHub; deduplicação dos eventos `member` e `installation_repositories` (ver decisão D2); proteção contra um replay que troca o header `x-github-delivery` (ver D6).

**Papel no board:** N/A. A rota não tem sessão; a credencial é a assinatura HMAC do corpo (`docs/SECURITY.md:24`).

**Genérico × específico:** específico da API (`apps/api`). Nenhum pacote muda.

**Referências não lidas:** nenhuma.

### 2. Dados (Firestore)

Coleção nova `webhookDelivery` (singular, camelCase, como `boardMember` e `cardEvent`).

| Campo | Tipo | Default | `null`? | Por quê |
|-------|------|---------|---------|---------|
| id do documento | string | valor de `x-github-delivery` | não | A busca é por id, sem índice e sem consulta. `create()` com id fixo recusa a segunda gravação (`ALREADY_EXISTS`, `apps/api/(shared)/infra/firestore-errors.ts:11`) |
| `event` | string | valor de `x-github-event` | não | Diagnóstico no console, nada lê |
| `expiresAt` | Timestamp | `processedAt + 7 dias` | não | Campo da política de TTL, como `notification.expiresAt` (`apps/api/(shared)/lib/notifications.ts:30`, `firestore.indexes.json:60-67`) |
| `createdAt` / `updatedAt` | Timestamp | instante do processamento | não | Mesmo instante nos dois, como `BaseRepository.create` (`base.repository.ts:167-177`) |
| `deletedAt` | null | `null` | sim | `BaseRepository.findById` descarta documento com `deletedAt` preenchido (`base.repository.ts:152-155`); gravado `null` para a leitura herdada valer |

- Ownership: não há dono. É registro técnico da API, sem leitura pelo app.
- Soft delete: não se aplica. O documento some pela política de TTL.
- Consultas: só `doc(id).get()` e `doc(id).create()`. Nenhum índice composto.
- Regras do Firestore: `firestore.rules:32-33` nega tudo por padrão e a API usa o Admin SDK. Nada muda.
- Dados existentes: nenhum. Coleção nova, sem backfill.
- Custo: uma leitura a mais por entrega de evento de PR e uma escrita por entrega que teve efeito. O orçamento da `firestore-read-budget` não cobre webhook; o volume de eventos de PR de uso pessoal fica na casa das dezenas por dia.
- O emulador não aplica TTL. Em dev os documentos ficam até o emulador ser limpo, o que não muda comportamento.

### 3. Contrato `@repo/sdk`

N/A. Nenhum consumidor no app; a resposta da rota é lida só pelo GitHub (e aparece no "Recent Deliveries" do App). Sem DTO no SDK: o tipo do registro fica no repositório, como `BoardMemberRecord` e `CardRecord`.

### 4. API

#### 4.1 Rota

`POST /github/webhook` continua sem guard, envolvida por `withFirestoreQuota` (`route.ts:33`). A mudança fica no ramo de eventos de PR (`route.ts:77-91`):

1. Antes de `handlePullRequestWebhook`, a rota pergunta ao repositório se a entrega já foi processada. Se foi, registra `logEvent("github", "webhook-delivery-repeated", { event, delivery })` e responde `200 { data: { handled: false, repeated: true } }`.
2. Depois de `handlePullRequestWebhook` com `ok: true` e `handled: true`, grava o identificador. Uma falha nessa gravação é registrada (`webhook-delivery-record-failed`) e não muda a resposta 200: o trabalho já foi feito, e um 5xx aqui só faria o GitHub mostrar falha de algo que deu certo.
3. Com `ok: false` (400 ou 503), nada é gravado. A entrega continua reenviável.
4. Sem header `x-github-delivery`, ou com um valor que não serve de id de documento (`isUsableDocumentId`, `apps/api/(shared)/lib/pagination.ts:18`), a rota processa como hoje e não grava nada. O GitHub sempre manda um GUID; o caso só aparece em chamada forjada com assinatura válida, ou seja, de quem tem o segredo.

Erro na leitura de deduplicação: cota esgotada vira o 503 `FIRESTORE_QUOTA_EXCEEDED` do `withFirestoreQuota` (`firestore-quota.ts:17-30`). Outro erro sobe como hoje (o processamento também dependeria do Firestore logo depois).

#### 4.2 Validação

N/A. O corpo já é validado por evento (`github-webhook.schema.ts`); o header é checado por `isUsableDocumentId` dentro do repositório.

#### 4.3 Persistência

`apps/api/(shared)/repositories/webhook-delivery.repository.ts`, novo. Estende `BaseRepository<WebhookDeliveryRecord>` sem mapper, como `user` (`user.repository.ts:13`), porque nada converte `Timestamp` para leitura: a rota só quer saber se o documento existe. Métodos:

- `isProcessed(id)`: `findById(id) !== null` (o `findById` herdado já devolve `null` para id inutilizável, `base.repository.ts:145-147`).
- `markProcessed({ id, event, now })`: `doc(id).create(...)` com `expiresAt = now + WEBHOOK_DELIVERY_RETENTION_DAYS`. Devolve `"created"`, `"duplicate"` (quando `create` bate em `ALREADY_EXISTS`, como `notificationRepository.emitOnce`, `notification.repository.ts:97-120`) ou `"skipped"` (id inutilizável).

#### 4.4 Erros

Nenhum `error.code` novo. A resposta de repetição é 200. Sem entrada nova em `apiErrors`.

### 5. Front-end

N/A.

### 6. Autorização e segurança

- A deduplicação roda depois da checagem de assinatura (`route.ts:49-61`). Uma chamada sem assinatura válida nunca lê nem grava em `webhookDelivery`, então um anônimo não consegue envenenar a coleção com ids.
- Limite conhecido: o HMAC cobre só o corpo; o header `x-github-delivery` não é assinado. Quem capturou uma entrega pode reenviá-la com outro GUID e passar pela deduplicação. A spec pede o identificador da entrega e o GitHub documenta esse uso; a alternativa de chavear pelo hash do corpo fica registrada em D6. O limite de `maxPrCommentRunsPerHour` e o `activeRunId` continuam valendo como segunda barreira (`orchestrator.ts:350-351`).
- Nada sensível vai para o documento ou para o log: só o GUID da entrega e o nome do evento.

### 7. Testes

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Rota (`vi.mock` do repositório com um `Set` em memória) | `apps/api/__tests__/githubWebhookRoute.test.ts` (casos novos + mock do repositório) | `issue_comment` com o mesmo `x-github-delivery` duas vezes: `handlePullRequestWebhook` chamado uma vez, segunda resposta `200 { handled: false, repeated: true }` e uma linha `webhook-delivery-repeated` no log. Critério 4 da spec |
| Rota | idem | 503 na primeira (`handlePullRequestMock` devolve `ok: false`) não grava; a reentrega com o mesmo id processa (handler chamado duas vezes). Critério 3 |
| Rota | idem | `handled: false` não grava; a repetição processa de novo |
| Rota | idem | `markProcessed` rejeita: a resposta continua 200 com `handled: true` e o log tem `webhook-delivery-record-failed` |
| Rota | idem | Evento `member` e entrega sem header não tocam o repositório |
| Repositório (Firestore falso em memória, como `notificationRepository.test.ts`) | `apps/api/__tests__/webhookDeliveryRepository.test.ts` (novo) | `markProcessed` grava `expiresAt` = `now` + 7 dias, `createdAt`/`updatedAt` iguais e `deletedAt: null`; segunda gravação devolve `"duplicate"`; id com `/` devolve `"skipped"` sem escrever; `isProcessed` responde `true`/`false` e `false` para id inutilizável |

Sem teste de emulador. A semântica de `create` com `ALREADY_EXISTS` já está provada no falso e no padrão de `notificationRepository`, e o emulador não aplica TTL, então ele não provaria a expiração.

O mock novo em `githubWebhookRoute.test.ts` é obrigatório também para os testes que já existem: a rota passa a importar o repositório, que importa `infra/database`.

### 8. O que o `/test` percorre

Sem superfície de UI: nada de browser, temas ou viewports. O QA roda a suíte da `apps/api` e, se quiser o fluxo no emulador:

1. `pnpm emulators`, `pnpm seed`, API de pé com `GITHUB_WEBHOOK_SECRET` exportado, e um card na etapa de PR (mesmo preparo da `pr-flow`).
2. `node apps/api/scripts/github-webhook.mjs <boardId> <slug> comment --delivery qa-dedup-1` duas vezes. Esperado: primeira `200 {"data":{"handled":true}}`, segunda `200 {"data":{"handled":false,"repeated":true}}`; a timeline do card ganha um evento só; o log da API mostra `webhook-delivery-repeated`.
3. Sem `--delivery`, cada chamada gera um GUID novo e processa, como hoje.

Fica 🔒 (não verificável sem infra): o "Redeliver" de verdade pelo GitHub App e a política de TTL removendo documentos em produção.

### 9. Critérios de aceite (resumo para o `/test`)

- Repetição de `issue_comment` processado com efeito: 200 `repeated: true`, sem segundo `/mediate` nem segundo evento.
- Entrega que falhou com 503: reenvio processa normalmente.
- Entrega sem efeito (`handled: false`): reenvio processa de novo; nenhum documento gravado.
- Falha ao gravar o identificador: 200 mantido, linha de log própria.
- Sem header de entrega ou header inválido: comportamento atual, nenhum acesso à coleção.
- Assinatura inválida: 401 como hoje, sem leitura em `webhookDelivery`.
- `member` e `installation_repositories`: comportamento atual, sem deduplicação.

## Etapa 2: blueprint técnico

### Lista fechada de arquivos

| Arquivo | Mudança | Observação |
|---------|---------|------------|
| `apps/api/(shared)/repositories/webhook-delivery.repository.ts` | novo | repositório e `WEBHOOK_DELIVERY_RETENTION_DAYS` |
| `apps/api/app/(routes)/github/webhook/route.ts` | editado | checagem antes, gravação depois (único arquivo do `contends_on` da spec) |
| `apps/api/__tests__/webhookDeliveryRepository.test.ts` | novo | |
| `apps/api/__tests__/githubWebhookRoute.test.ts` | editado | mock do repositório + casos novos |
| `apps/api/scripts/github-webhook.mjs` | editado | opção `--delivery <id>` |
| `firestore.indexes.json` | editado | `fieldOverrides` de TTL em `webhookDelivery.expiresAt` |
| `docs/PRE-PRODUCTION.md` | editado | item na §10 "Índices, TTL e dados órfãos" |
| `docs/board/ARCHITECTURE.md` | editado (linhas próprias) | uma linha nova na tabela de coleções, depois de `discovery` |
| `docs/features/webhook-delivery-dedup/**` | artefatos | |

Nenhum dos arquivos reservados é tocado (`orchestrator.ts`, `runner-claim.ts`, `runner.repository.ts`, `retry-events.ts`, `kanban-contract/src/run.ts`, rota de finish do runner, `apps/e2e/**`, `hasActiveRun.ts`, `cardRunReason.ts`, `apps/runner/src/session.ts`, `kanban-contract/src/runner.ts`, `lib/runner/runner-job.ts`, `apps/runner/src/cli.ts`, `notification.ts` do SDK, `lib/board-notifications.ts`). `pull-request-webhook.ts` também fica intacto. Sem i18n.

`docs/board/ARCHITECTURE.md` já tem mudança não commitada da `run-heartbeat-lease` (a linha `run`, ~104). A linha nova entra depois de `discovery` (~110), a seis linhas dali: o `git diff` pode juntar as duas no mesmo hunk. Quem commitar separa com `git add -p` e `s` (split), ou commita a `run-heartbeat-lease` antes.

### Repositório

```ts
// apps/api/(shared)/repositories/webhook-delivery.repository.ts
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import db from "../infra/database";
import { isAlreadyExistsError } from "../infra/firestore-errors";
import { BaseRepository } from "./base.repository";

const WEBHOOK_DELIVERY_TABLE = "webhookDelivery";
const MS_PER_DAY = 86_400_000;

/** GitHub only redelivers the last 3 days, so a week covers any manual retry. */
export const WEBHOOK_DELIVERY_RETENTION_DAYS = 7;

export type WebhookDeliveryRecord = { id: string; event: string };

class WebhookDeliveryRepository extends BaseRepository<WebhookDeliveryRecord> {
    constructor() {
        super(db, WEBHOOK_DELIVERY_TABLE);
    }

    async isProcessed(id: string): Promise<boolean> {
        return (await this.findById(id)) !== null;
    }

    async markProcessed(input: {
        id: string;
        event: string;
        now: Date;
    }): Promise<"created" | "duplicate" | "skipped"> {
        if (!isUsableDocumentId(input.id)) {
            return "skipped";
        }
        try {
            await this.db.collection(this.table).doc(input.id).create({
                event: input.event,
                expiresAt: new Date(
                    input.now.getTime() + WEBHOOK_DELIVERY_RETENTION_DAYS * MS_PER_DAY
                ),
                createdAt: input.now,
                updatedAt: input.now,
                deletedAt: null,
            });
            return "created";
        } catch (error) {
            if (isAlreadyExistsError(error)) {
                return "duplicate";
            }
            throw error;
        }
    }
}

export const webhookDeliveryRepository = new WebhookDeliveryRepository();
```

O comentário da constante é a exceção legítima da regra de comentários (restrição externa do GitHub).

### Rota (pseudo-diff)

```diff
 import { readCappedBody } from "@/(shared)/lib/read-capped-body";
+import { webhookDeliveryRepository } from "@/(shared)/repositories/webhook-delivery.repository";
 import { env } from "@/env";
 ...
+async function recordDelivery(delivery: string, event: string): Promise<void> {
+    try {
+        await webhookDeliveryRepository.markProcessed({ id: delivery, event, now: new Date() });
+    } catch {
+        logEvent("github", "webhook-delivery-record-failed", { event, delivery });
+    }
+}
 ...
     let handled = outcome.handled;
     if (!handled && isPullRequestWebhook(event)) {
+        if (delivery && (await webhookDeliveryRepository.isProcessed(delivery))) {
+            logEvent("github", "webhook-delivery-repeated", { event, delivery });
+            return Response.json({ data: { handled: false, repeated: true } });
+        }
         const result = await handlePullRequestWebhook(event, payload, { delivery });
         if (!result.ok) {
             ...
             return errorResponse(result.code, result.status);
         }
         handled = result.handled;
+        if (handled && delivery) {
+            await recordDelivery(delivery, event);
+        }
     }
```

Se `recordDelivery` pegar um erro de cota, o `catch` engole e loga; é a escolha certa aqui, porque o processamento já gravou o card.

### Exemplo de troca

```http
POST /github/webhook
X-GitHub-Event: issue_comment
X-GitHub-Delivery: 72d3162e-cc78-11e3-81ab-4c9367dc0958
X-Hub-Signature-256: sha256=...
```

| Situação | Status | Corpo |
|----------|--------|-------|
| primeira entrega, card atualizado | 200 | `{ "data": { "handled": true } }` |
| mesma entrega de novo | 200 | `{ "data": { "handled": false, "repeated": true } }` |
| falha ao gravar o card | 503 | `{ "error": { "code": "GITHUB_WEBHOOK_PROCESSING_FAILED" } }` (inalterado, nada gravado) |
| cota do Firestore na checagem | 503 | `{ "error": { "code": "FIRESTORE_QUOTA_EXCEEDED" } }` (inalterado) |

Documento gravado:

```json
// webhookDelivery/72d3162e-cc78-11e3-81ab-4c9367dc0958
{
  "event": "issue_comment",
  "expiresAt": "<Timestamp: processamento + 7 dias>",
  "createdAt": "<Timestamp>",
  "updatedAt": "<Timestamp>",
  "deletedAt": null
}
```

### `firestore.indexes.json`

```diff
   "fieldOverrides": [
     {
       "collectionGroup": "notification",
       "fieldPath": "expiresAt",
       "ttl": true,
       "indexes": []
-    }
+    },
+    {
+      "collectionGroup": "webhookDelivery",
+      "fieldPath": "expiresAt",
+      "ttl": true,
+      "indexes": []
+    }
   ]
```

### Script de dev

`apps/api/scripts/github-webhook.mjs`: `const delivery = option("--delivery", crypto.randomUUID());` junto de `--login`/`--app` (`:52-53`), usado no header (`:91`), e o `USAGE`/docblock ganham `[--delivery <id>]`. Sem teste novo: o script é ferramenta de dev e `githubWebhookScript.test.ts` cobre só assinatura e recusa fora do emulador.

### Documentação

- `docs/PRE-PRODUCTION.md` §10: item "A política de TTL em `webhookDelivery.expiresAt` ativa no console", ao lado do item de `notification.expiresAt` (`:219-221`), e uma frase no parágrafo de consequências: sem a política, os identificadores passam dos 7 dias e ficam no banco; a deduplicação continua funcionando, só o armazenamento cresce.
- `docs/board/ARCHITECTURE.md`: linha `webhookDelivery` na tabela de coleções: "entregas de evento de PR do webhook do GitHub já processadas com efeito: evento e `expiresAt` (7 dias, apagado pela política de TTL). O id do documento é o `X-GitHub-Delivery`; uma entrega com id já gravado responde 200 sem reprocessar".

### Ordem de implementação e commits

Sem SDK, app ou i18n. Proposta:

1. `feat(api): skip GitHub webhook deliveries already processed` (repositório, rota, os dois testes, `firestore.indexes.json`)
2. `chore(api): let the webhook script resend a delivery id` (`github-webhook.mjs`)
3. `docs: record the webhook delivery collection and its TTL policy` (`PRE-PRODUCTION.md`, linha própria do `ARCHITECTURE.md`)
4. `docs(features): webhook-delivery-dedup`

`firestore.indexes.json` vai no commit 1 porque é a declaração da coleção que o código cria.

### Env

Nenhuma variável nova.

### Pré-requisitos manuais de infra (para `docs/PRE-PRODUCTION.md`)

- `firebase deploy --only firestore:indexes` no projeto de produção, que envia o `fieldOverrides` novo.
- Conferir no console (Firestore, Time-to-live) que a política em `webhookDelivery.expiresAt` aparece ativa.

Nenhum dos dois reprova a entrega: sem eles a deduplicação funciona e só a limpeza não acontece.

### Rollback

Reverter o commit 1. Os documentos de `webhookDelivery` ficam órfãos e somem pelo TTL (ou ficam, sem leitor, se a política não foi ativada).

## Perguntas em aberto

Decididas sem pergunta, porque o ciclo roda sozinho. Cada uma pode ser revista antes do `/develop`.

| # | Pergunta | Opções | Adotada | Por quê |
|---|----------|--------|---------|---------|
| D1 | Gravar o identificador antes ou depois de processar? | (a) ler antes e gravar depois do sucesso; (b) `create` antes de processar e apagar no erro | (a) | É o corte da spec. Em (b), uma execução interrompida no meio (timeout da função) deixa o id gravado e a entrega fica ignorada por 7 dias sem ninguém saber. O custo de (a) é a corrida entre duas entregas iguais simultâneas; como o GitHub não reentrega sozinho, isso só ocorre com "Redeliver" clicado durante o processamento ou replay simultâneo, e mesmo aí `triggerStage` recusa a segunda run com `CARD_RUN_ACTIVE` (`orchestrator.ts:352-362`) |
| D2 | Deduplicar todo evento ou só os de PR? | (a) todos; (b) só `isPullRequestWebhook` | (b) | `member` e `installation_repositories` só invalidam cache em memória (`github-webhook-events.ts:27-60`) e repetir é inofensivo. (b) evita uma leitura por evento que não precisa dela |
| D3 | Gravar quando `handled: false`? | (a) sempre que `ok`; (b) só com `handled: true` | (b) | Repetir uma entrega sem efeito não custa etapa de agente; não gravar economiza escrita. Se o card passou a existir entre as duas entregas, reprocessar é o certo |
| D4 | Retenção | 3, 7 ou 30 dias | 7 dias | Recomendação da spec; o GitHub só reentrega os últimos 3 dias |
| D5 | Corpo da resposta à repetição | (a) `{ handled: false }`; (b) `{ handled: false, repeated: true }` | (b) | Aditivo, e o "Recent Deliveries" do App mostra o corpo: deixa claro por que nada aconteceu. Só o GitHub lê a resposta |
| D6 | Chave: header da entrega ou hash do corpo? | (a) `x-github-delivery`; (b) digest do HMAC do corpo | (a) | Recomendação da spec e uso documentado pelo GitHub. (b) também pegaria um replay com header trocado, mas foge do corte. Fica como pergunta de produto/segurança para uma spec futura, se o replay com header trocado importar |
| D7 | Falha ao gravar o identificador depois do sucesso | (a) 200 + log; (b) 5xx | (a) | O trabalho já foi feito; 5xx só faria o GitHub mostrar falha falsa e convidar um "Redeliver" que reprocessaria |
| D8 | Reentrega automática pela spec | | Registrado | A spec afirma que o GitHub reentrega em erro ou demora; a documentação diz que não. O corte não muda, mas o texto do "Problema" pode ser corrigido no `/spec --sync` |
