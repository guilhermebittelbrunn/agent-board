---
id: webhook-delivery-dedup
title: Entrega do webhook do GitHub processada uma vez só
status: done
value: médio
effort: P
audience: confianca
phase: 2
area: [apps/api]
depends_on: []
contends_on: ["apps/api/app/(routes)/github/webhook/route.ts"]
feature: webhook-delivery-dedup
updated: 2026-12-02
---

# Entrega do webhook do GitHub processada uma vez só

> **Resumo**
> - **O quê:** a API guarda o identificador de cada entrega do webhook do GitHub já processada e ignora uma entrega repetida, sem impedir a reentrega de uma que falhou.
> - **Por quê:** uma entrega repetida de comentário de PR podia disparar o `/mediate` de novo, gastando uma etapa de agente, e o identificador da entrega só ia para o log.
> - **Status:** `done` em 2026-12-02 · valor médio · esforço P · confianca. Corte entregue; a corrida entre entregas iguais simultâneas ficou como limite conhecido, descrito em "Entrega".
> - **Próximo passo:** nenhum nesta spec. Os achados de teste vistos no caminho viraram o A34 e o A35 do [`AUDIT.md`](../../../specs/reference/AUDIT.md#achados-e-pendências).

## Problema

O GitHub **não** reentrega sozinho uma entrega que falhou: a reentrega é manual, pelo botão "Redeliver" ou pela
API de redelivery, e vale para entregas dos últimos 3 dias. Segundo a documentação, um atacante que interceptou
uma entrega também pode reenviá-la. A assinatura HMAC continua válida na repetição, então ela não protege contra
isso. A API trata o fechamento de PR de forma idempotente pelo estado do card, mas um `issue_comment` repetido
passava por todo o caminho de novo e só parava no limite de `activeRunId` e de `maxPrCommentRunsPerHour`. Cada
`/mediate` a mais é uma etapa de agente paga pela credencial de quem disparou.

A versão aprovada desta spec dizia que o GitHub reentrega o evento quando a API responde erro ou demora. Isso
estava errado (ver "Referências"); o corte não muda, porque o 503 continua sendo o que deixa a entrega marcada
como falha e reenviável à mão.

## O que já existia no repo

Retrato de 2026-12-01, antes da entrega:

- `apps/api/app/(routes)/github/webhook/route.ts:20`: corpo limitado a 1 MiB; `:64` lia `x-github-delivery` e só
  o usava no log (`:70-95`).
- `apps/api/(shared)/lib/github/github-webhook-signature.ts:18`: HMAC com `timingSafeEqual`.
- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:309-313`: falha de processamento devolve 503, e a
  entrega fica como falha no "Recent Deliveries", de onde se pode reenviá-la.
- `apps/api/(shared)/lib/pull-request/pull-request-closure.ts:10`: o fechamento não se repete na timeline.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:328-364`: comentário de PR dispara `/mediate` se não há
  run ativa e o limite por hora permite.
- **Lacuna:** nenhum registro das entregas processadas.

## Referências

- [Best practices for using webhooks](https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks)
  (GitHub Docs, coletado em 2026-12-01): "you can use the `X-GitHub-Delivery` header to ensure that each
  delivery is unique per event"; "If you request a redelivery, the `X-GitHub-Delivery` header will be the same as
  in the original delivery"; o servidor deve responder rápido, porque o GitHub encerra a conexão e conta a
  entrega como falha se demorar.
- [Handling failed webhook deliveries](https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries)
  (GitHub Docs, coletado em 2026-12-02 pelo `/analyze`): "GitHub does not automatically redeliver failed
  deliveries".
- [Redelivering webhooks](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/redelivering-webhooks)
  (GitHub Docs, coletado em 2026-12-02 pelo `/analyze`): "You can redeliver webhook deliveries that occurred in the
  past 3 days".
- [`DECISIONS.md`](../../board/DECISIONS.md#riscos-e-mitigações): risco de loop queimando tokens.

## Proposta — corte de MVP

- [x] A API grava o identificador da entrega só depois de processá-la com sucesso, com prazo de expiração.
- [x] Uma entrega com identificador já gravado responde sucesso sem reprocessar, e o log registra a repetição.
- [x] Uma entrega que falhou (503) continua reprocessável na reentrega, porque o identificador não foi gravado.
- [x] Teste de rota cobrindo a repetição de `issue_comment` sem segundo disparo de `/mediate`.

### Fora do corte

- Processar o webhook em fila, respondendo antes de tratar: muda a arquitetura da rota e a resposta 503 que
  marca a entrega como falha.
- Reentregar automaticamente as falhas pela API do GitHub depois de uma queda.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum |
| `packages/sdk` | Nenhum |
| `apps/api` | Coleção pequena com TTL; checagem e gravação na rota do webhook |
| `apps/app` | Nenhum |
| Infra/env | Política de TTL na coleção nova (`docs/PRE-PRODUCTION.md`, item de índices e TTL) |

## Riscos e trade-offs

- Uma leitura e uma escrita a mais por entrega. Com o volume de eventos de PR de um uso pessoal, o custo é
  pequeno, mas entra na conta da `firestore-read-budget`.
- Duas entregas iguais ao mesmo tempo podem passar pela checagem juntas. O `/analyze` manteve a gravação depois
  do processamento; o efeito medido está em "Entrega", como limite conhecido.

## Sinais de pronto

- Reenviar pelo GitHub, com "Redeliver", um comentário de PR já processado não cria segunda execução de
  `/mediate` nem segundo evento na timeline. Medido no emulador com a rota e o orquestrador reais; o "Redeliver"
  pelo GitHub App de verdade não foi feito (🔒 infra).

## Entrega

Fechada em 2026-12-02 pelo `/spec --sync webhook-delivery-dedup`, na branch
`guilhermebittelbrunn/chore-claude-run-cycle` (o `/review` propôs `api/feat/webhook-delivery-dedup`). Os quatro
itens do corte estão no código:

- Repositório `webhookDelivery` (`apps/api/(shared)/repositories/webhook-delivery.repository.ts`): o id do
  documento é o `X-GitHub-Delivery`, `markProcessed` grava com `create()` e devolve `"duplicate"` se o id já existe
  (`:25-54`), com `expiresAt` 7 dias depois (`WEBHOOK_DELIVERY_RETENTION_DAYS`, `:10`). A política de TTL está em
  `firestore.indexes.json:67-72`; ativá-la em produção é item do `docs/PRE-PRODUCTION.md`.
- A rota checa antes de processar e responde `200 { handled: false, repeated: true }`, com a linha
  `webhook-delivery-repeated` no log (`apps/api/app/(routes)/github/webhook/route.ts:78-88`). Só os quatro eventos
  de PR passam por aí (`:152`).
- A gravação acontece depois do processamento, e só quando a entrega mudou algum card (`route.ts:101-103`). Uma
  entrega que falhou com 503 ou que não teve efeito não é gravada e roda de novo na reentrega.
- Testes de rota em `apps/api/__tests__/githubWebhookRoute.test.ts:307-446` (repetição de `issue_comment`, 503
  reenviável, entrega sem efeito, falha de gravação, falha de checagem, cota, sem header, `member`, assinatura
  inválida), mais `webhookDeliveryRepository.test.ts` e `webhookDeliveryRepository.emulator.test.ts`, que prova a
  recusa atômica do `create()` no Firestore de verdade.

Desvio aceito no `/review`: uma falha ao ler a coleção responde 503 `GITHUB_WEBHOOK_PROCESSING_FAILED` sem
processar (`route.ts:39-55`), em vez de 500. A entrega fica como falha e pode ser reenviada.

### Limite conhecido: entregas iguais simultâneas

Duas entregas com o mesmo id que chegam ao mesmo tempo passam juntas pela checagem, porque a API lê antes e grava
depois. O `/test` mediu isso no emulador em três rodadas: as duas respostas saem `200 { handled: true }`, só uma run
de `/mediate` é criada e só um documento é gravado, mas a segunda chamada preenche `unhandledCommentAt`
(`orchestrator.ts:369`). Quando a primeira run termina, o `prCommentFollowUp` (`decide.ts:307`) dispara um segundo
`/mediate`, se o limite por hora deixar. Não há duas runs em paralelo; há uma segunda em sequência.

A janela exige um "Redeliver" clicado à mão enquanto a primeira entrega ainda processa, ou um replay simultâneo.
Fechá-la pede reservar o id antes de processar e apagá-lo em caso de erro, opção que o plano descartou porque um
503 deixaria o id reservado e impediria a reentrega. Se o limite passar a importar, abra uma spec para isso; um
log `webhook-delivery-raced` quando `markProcessed` devolve `"duplicate"` (`route.ts:102`) deixaria a corrida
visível antes.

## Perguntas em aberto

- Por quanto tempo guardar o identificador? Resolvida: 7 dias, mais que os 3 dias em que o GitHub permite
  reentregar.
