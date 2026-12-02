# Handoff do develop: webhook-delivery-dedup

Feito dentro de um `/cycle` autônomo, sem perguntas. Só `apps/api`, `firestore.indexes.json` e documentação.
Nada foi para o índice do git.

## Blueprint → arquivos

| Item do plano | Arquivo | Mudança |
|---------------|---------|---------|
| Repositório | `apps/api/(shared)/repositories/webhook-delivery.repository.ts` | novo: `isProcessed`, `markProcessed` (`created`/`duplicate`/`skipped`), `WEBHOOK_DELIVERY_RETENTION_DAYS = 7` |
| Rota | `apps/api/app/(routes)/github/webhook/route.ts` | ramo de PR extraído para `handlePullRequestDelivery`; checagem antes, gravação depois do `handled: true` |
| Teste do repositório | `apps/api/__tests__/webhookDeliveryRepository.test.ts` | novo, Firestore falso em memória (8 casos) |
| Teste da rota | `apps/api/__tests__/githubWebhookRoute.test.ts` | mock do repositório com um `Set`, helper `delivery()` aceita `deliveryId` (inclusive `null`), 9 casos novos |
| Script de dev | `apps/api/scripts/github-webhook.mjs` | opção `--delivery <id>` no uso, no docblock e no header |
| TTL | `firestore.indexes.json` | `fieldOverrides` de `webhookDelivery.expiresAt` |
| Pré-produção | `docs/PRE-PRODUCTION.md` | caixa na §10, frase de consequência na §10 e item "Expiração das entregas do webhook do GitHub" em Pendências registradas pelo pipeline |
| Arquitetura | `docs/board/ARCHITECTURE.md` | `webhookDelivery` na lista de coleções existentes (linha 96) e linha nova na tabela, depois de `discovery` |

Nenhum arquivo reservado foi tocado. `pull-request-webhook.ts` ficou intacto.

## Contrato

Sem mudança em SDK nem em `@repo/kanban-contract`. A resposta da rota ganha a forma `200 { data: { handled: false, repeated: true } }`, lida só pelo GitHub.

## Códigos de erro

Nenhum código novo. A falha na checagem reutiliza `GITHUB_WEBHOOK_PROCESSING_FAILED`, que já tem entrada em `apiErrors` (`translations/packages/shared/utils.ts:79`).

## Desvios do plano

1. **Plano errado na falha da leitura de deduplicação (corrigido).** O plano dizia que um erro que não fosse de cota "sobe como hoje". Hoje, porém, qualquer erro do Firestore no ramo de PR é pego por `handlePullRequestWebhook` e vira `503 GITHUB_WEBHOOK_PROCESSING_FAILED`. Deixar o erro da leitura subir faria o `withFirestoreQuota` relançá-lo e a rota responder 500, o que a política proíbe. A rota agora responde `503 GITHUB_WEBHOOK_PROCESSING_FAILED` sem processar, com a linha de log `webhook-delivery-check-failed`. Erro de cota continua sendo relançado e vira `503 FIRESTORE_QUOTA_EXCEEDED`. Não processar na dúvida mantém a entrega reenviável e evita um segundo `/mediate`.
2. **Extração de `handlePullRequestDelivery`.** O pseudo-diff inline estourava `noExcessiveCognitiveComplexity` no handler `POST`. O comportamento é o do pseudo-diff.
3. **`docs/PRE-PRODUCTION.md`.** Além da caixa na §10 que o plano pedia, entrou um item completo em "Pendências registradas pelo pipeline", no formato do arquivo (o que fazer, por quê, o que acontece sem, como verificar).
4. **`docs/board/ARCHITECTURE.md`.** Também acrescentei `webhookDelivery` à frase da linha 96 que lista as coleções existentes; sem isso a frase ficaria desatualizada. A linha da `run-heartbeat-lease` (~104) não foi tocada.

Afirmações do `PRE-PRODUCTION.md` conferidas de passagem: os índices listados na §10 batem com `firestore.indexes.json` (leitura do JSON com `python3`), e o prazo de 2 s do `/health/ready` bate com `PROBE_TIMEOUT_MS = 2000` em `lib/readiness.ts`. Nada a corrigir.

## Decisões em aberto

Nenhuma nova. D6 do plano (chave pelo header contra digest do corpo) segue como pergunta de produto e segurança para outra spec.

## Validação

| Gate | Comando | Resultado |
|------|---------|-----------|
| Lint | `pnpm check` | 0 erros (1154 arquivos) |
| Typecheck | `pnpm --filter api typecheck` | sem erros |
| Testes da API | `pnpm turbo run test --filter=api` | 132 arquivos, 1737 testes passando; 9 tasks do turbo ok |
| Arquivos tocados | `pnpm --filter api exec vitest run __tests__/webhookDeliveryRepository.test.ts __tests__/githubWebhookRoute.test.ts` | 36 testes passando |
| `apiErrors` | `pnpm --filter api exec vitest run apiErrorCodes` | 2 testes passando |

O que os testes medem (rota com repositório mockado, handler de PR mockado):

- `issue_comment` repetido com o mesmo `x-github-delivery`: handler chamado uma vez, segunda resposta `200 { handled: false, repeated: true }`, exatamente uma linha `[github] webhook-delivery-repeated event=issue_comment delivery=delivery-1`.
- 503 na primeira entrega: `markProcessed` não é chamado e a reentrega processa (handler chamado duas vezes).
- `handled: false`: nada gravado, repetição processa de novo.
- `markProcessed` rejeitando: resposta `200 { handled: true }` e linha `webhook-delivery-record-failed`.
- `isProcessed` rejeitando: `503 GITHUB_WEBHOOK_PROCESSING_FAILED`, handler não chamado, linha `webhook-delivery-check-failed`. Com erro de cota (`code: 8`): `503 FIRESTORE_QUOTA_EXCEEDED`.
- Sem header, evento `member` e assinatura inválida: repositório não é chamado.
- Repositório: `expiresAt` = `now` + 7 dias, `createdAt` = `updatedAt` = `now`, `deletedAt: null`; segunda gravação devolve `duplicate` sem sobrescrever; `a/b`, `""` e `__reserved__` devolvem `skipped` sem tocar o banco; outro erro do Firestore é relançado; `isProcessed` não lê para id inutilizável.

Smoke: nenhum. O diff não tem superfície de UI e os casos de rota estão cobertos pelos testes acima; não subi processo.

## A verificar no `/test`

- Fluxo no emulador, sem mock: com card na etapa de PR, `node apps/api/scripts/github-webhook.mjs <boardId> <slug> comment --delivery qa-dedup-1` duas vezes. Esperado: `200 {"data":{"handled":true}}` e depois `200 {"data":{"handled":false,"repeated":true}}`, um evento só na timeline do card, `webhook-delivery-repeated` no log da API e o documento `webhookDelivery/qa-dedup-1` no emulador com `expiresAt` sete dias à frente.
- Sem `--delivery`, duas chamadas processam as duas vezes.
- `create` de verdade no emulador devolvendo `ALREADY_EXISTS` (código 6) na segunda gravação: só foi provado no falso.
- Não verificável sem infra: "Redeliver" real pelo GitHub App e a política de TTL apagando documentos em produção.

## Lacunas de teste conhecidas

- Nenhum teste exercita o script `github-webhook.mjs` com `--delivery`; o `githubWebhookScript.test.ts` cobre só assinatura e recusa fora do emulador.
- Corrida entre duas entregas iguais simultâneas (D1 do plano) não tem teste; a segunda barreira é o `CARD_RUN_ACTIVE` do orquestrador.
