---
id: webhook-delivery-dedup
title: Entrega do webhook do GitHub processada uma vez só
status: approved
value: médio
effort: P
audience: confianca
phase: 2
area: [apps/api]
depends_on: []
contends_on: ["apps/api/app/(routes)/github/webhook/route.ts"]
feature: null
updated: 2026-12-01
---

# Entrega do webhook do GitHub processada uma vez só

> **Resumo**
> - **O quê:** a API guarda o identificador de cada entrega do webhook do GitHub já processada e ignora uma entrega repetida, sem impedir a reentrega de uma que falhou.
> - **Por quê:** hoje uma entrega repetida de comentário de PR pode disparar o `/mediate` de novo, gastando uma etapa de agente, e o identificador da entrega só vai para o log.
> - **Status:** `approved` · valor médio · esforço P · confianca
> - **Próximo passo:** `/analyze webhook-delivery-dedup` (aprovada pelo usuário em 2026-12-01)

## Problema

O GitHub reentrega um evento quando a API responde erro ou demora, quando alguém clica em "Redeliver" e,
segundo a documentação, um atacante que interceptou uma entrega pode reenviá-la. A assinatura HMAC continua
válida na repetição, então ela não protege contra isso. A API trata o fechamento de PR de forma idempotente
pelo estado do card, mas um `issue_comment` repetido passa por todo o caminho de novo e só para no limite de
`activeRunId` e de `maxPrCommentRunsPerHour`. Cada `/mediate` a mais é uma etapa de agente paga pela credencial
de quem disparou.

## O que já existe no repo

- `apps/api/app/(routes)/github/webhook/route.ts:20`: corpo limitado a 1 MiB; `:64` lê `x-github-delivery` e só
  o usa no log (`:70-95`).
- `apps/api/(shared)/lib/github/github-webhook-signature.ts:18`: HMAC com `timingSafeEqual`.
- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:309-313`: falha de processamento devolve 503, o
  que faz o GitHub reentregar.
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
- [`DECISIONS.md`](../../docs/board/DECISIONS.md#riscos-e-mitigações): risco de loop queimando tokens.

## Proposta — corte de MVP

- [ ] A API grava o identificador da entrega só depois de processá-la com sucesso, com prazo de expiração.
- [ ] Uma entrega com identificador já gravado responde sucesso sem reprocessar, e o log registra a repetição.
- [ ] Uma entrega que falhou (503) continua reprocessável na reentrega, porque o identificador não foi gravado.
- [ ] Teste de rota cobrindo a repetição de `issue_comment` sem segundo disparo de `/mediate`.

### Fora do corte

- Processar o webhook em fila, respondendo antes de tratar: muda a arquitetura da rota e a resposta 503 que
  provoca a reentrega.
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
- Duas entregas iguais ao mesmo tempo podem passar pela checagem juntas; o `/analyze` decide se grava com
  `create` (falha se existe) antes de processar e apaga em caso de erro.

## Sinais de pronto

- Reenviar pelo GitHub, com "Redeliver", um comentário de PR já processado não cria segunda execução de
  `/mediate` nem segundo evento na timeline.

## Perguntas em aberto

- Por quanto tempo guardar o identificador? — **recomendação:** 7 dias, mais que a janela em que se reentrega
  algo à mão.
