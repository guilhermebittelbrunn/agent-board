# Relatório de teste: webhook-delivery-dedup

QA feito dentro de um `/cycle` autônomo, sem perguntas. Branch atual:
`guilhermebittelbrunn/chore-claude-run-cycle` (não protegida). Nada foi para o índice do git e nada foi
commitado. O working tree também carrega `board-e2e-flow`, `run-heartbeat-lease` e `specs/`; nenhum desses
arquivos foi tocado.

Resultado: **aprovado**. Os quatro itens da lista "Verificar no `/test`" foram medidos contra o Firestore do
emulador, com a rota, os repositórios e o orquestrador de verdade. O item 4 confirmou o limite que a
revisão já tinha previsto; ele segue como decisão de produto em aberto, não como defeito.

## Verificar no `/test`

| # | Afirmação | Veredito | O que foi medido |
|---|-----------|----------|------------------|
| 1 | A segunda entrega com o mesmo id não reprocessa | **Confirmado** | Card na etapa `pr` com PR aberta. Primeira entrega: `200 {"data":{"handled":true}}`, runs com `trigger: pr_comment` de 0 para 1, eventos do card de 11 para 12, `commentRunsAt` com um instante. Segunda entrega com o mesmo id: `200 {"data":{"handled":false,"repeated":true}}`, runs continuam 1, eventos continuam 12, `unhandledCommentAt` continua `null`. Log: uma linha `webhook-received ... handled=true` e uma `webhook-delivery-repeated event=issue_comment delivery=<id>`. Documento `webhookDelivery/<id>`: `event: issue_comment`, `expiresAt` exatamente 7,0 dias depois de `createdAt` (ex.: `2026-12-02T05:26:11.608Z` para `2026-12-09T05:26:11.608Z`), tipo `Timestamp`, `deletedAt: null`; igual depois da segunda chamada |
| 2 | `create()` no emulador devolve código 6 na segunda gravação | **Confirmado** | Teste novo `webhookDeliveryRepository.emulator.test.ts`: a segunda `markProcessed` com o mesmo id devolve `"duplicate"`, e o documento mantém `event`, `createdAt` e `expiresAt` da primeira. Duas gravações simultâneas: uma `"created"`, uma `"duplicate"`. Pela rota (item 4), nenhuma linha `webhook-delivery-record-failed` em três rodadas de corrida, então a gravação perdedora não lançou |
| 3 | Sem `--delivery`, duas chamadas processam as duas vezes | **Confirmado** | Dois ids novos para o mesmo comentário: os dois `200 {"data":{"handled":true}}`, duas linhas `webhook-received ... handled=true`. A primeira abriu a run do `/mediate`; a segunda, com a run ativa, marcou `unhandledCommentAt`. Sem header nenhum, o resultado foi o mesmo, sem linha de deduplicação no log |
| 4 | Duas chamadas simultâneas com o mesmo id | **Confirmado (limite)** | Três rodadas, cada uma num card novo. Nas três, as duas respostas foram `200 {"data":{"handled":true}}`, com uma só run `pr_comment`, `unhandledCommentAt` preenchido e um único documento em `webhookDelivery`. A corrida não cria duas runs em paralelo, mas deixa um segundo `/mediate` agendado para quando a primeira run terminar |

🔒 Não verificável sem infra: o "Redeliver" real pelo GitHub App e a política de TTL apagando documentos em
produção. O emulador não aplica TTL.

## Como os itens 1, 3 e 4 foram medidos

Um teste temporário de emulador (`apps/api/__tests__/qaWebhookDedupHarness.emulator.test.ts`, mais uma
config `apps/api/vitest.qa-harness.config.mts`) criou o board `agent-board-demo--sample-app` com a config de
exemplo, levou cada card até a etapa `pr` pelo orquestrador e pelo executor falso, e chamou o `POST` da rota
com o corpo assinado como o `github-webhook.mjs` assina. Os dois arquivos foram apagados depois da medição,
e o `afterAll` apagou o board, os cards, as runs, os eventos e os documentos de `webhookDelivery` criados.

Achado no caminho, de configuração de teste: a `vitest.emulator.config.mts` não tem o alias
`@repo/kanban-contract/board-config-yaml` que a `vitest.config.mts` tem, então um teste de emulador que
importa a rota do webhook falha com `Unknown file extension ".ts"`. A config temporária acrescentou o alias.
Não afeta produção nem a suíte atual (nenhum teste de emulador importa essa rota); fica como sugestão para
quem quiser um teste de rota contra o emulador.

Não usei o `stack:up` nem o script `github-webhook.mjs` contra uma API de pé: o seed não cria board nem card
com PR, e montar isso pela UI exigiria uma passada de browser que o diff não justifica. O teste temporário
exercita a mesma rota e os mesmos repositórios, sem mock.

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter api test` | 132 arquivos, 1737 testes passando |
| `pnpm --filter api exec vitest run apiErrorCodes` | 2 testes passando |
| `pnpm --filter api typecheck` | sem erros |
| `pnpm exec biome check apps/api/__tests__/webhookDeliveryRepository.emulator.test.ts` | sem problemas |
| `pnpm stack:run pnpm test` (raiz, sem `--force`) | 14 tasks do turbo ok: `api:test` 1737, `api:test:emulator` 12 arquivos e 175 testes (inclui os 2 novos), `app:test` 1052, `kanban-contract` 392, `auth` 211, `design-system` 164, `runner` 117, `security` 65, `shared` 51, `analytics` 41, `e2e` 40, `next-config` 34, `internationalization` 33, `sdk` 16 |
| `pnpm stack:run pnpm --filter api test:emulator` (depois do ajuste de lint no teste novo) | 12 arquivos, 175 testes passando |

`pnpm check` não foi remedido: a revisão mediu 0 problemas e o único arquivo novo desta etapa passou no
`biome check` individual.

### Teste criado

`apps/api/__tests__/webhookDeliveryRepository.emulator.test.ts` (faixa cara, emulador):

- a segunda `markProcessed` do mesmo id devolve `"duplicate"` e preserva as datas da primeira;
- duas `markProcessed` simultâneas: exatamente uma devolve `"created"`.

O que ele prova que o unitário não prova: o `create()` do Firestore de verdade recusa id existente com o
código que `isAlreadyExistsError` reconhece, e a recusa é atômica sob concorrência. O teste do repositório
com Firestore falso só prova que o código trata o código 6 quando o falso o devolve.

Correção no próprio teste: a primeira versão usava `7 * 86_400_000` e o Biome recusou
(`noMagicNumbers`); passou a usar `WEBHOOK_DELIVERY_RETENTION_DAYS` exportado pelo repositório.

## Decisões de custo de teste

| Módulo | Decisão |
|--------|---------|
| `webhook-delivery.repository.ts` | O unitário existente (8 casos, Firestore falso) cobre id inutilizável, `expiresAt` e erro relançado. Criado o teste de emulador acima, porque o objeto é a semântica de `create()` do Firestore |
| `github/webhook/route.ts` | O teste de rota existente, com repositório mockado, cobre repetição, 503 reenviável, `handled: false`, falha de gravação, falha de checagem, cota, sem header, `member` e assinatura inválida. Nenhum teste permanente novo: o fluxo real foi medido com o teste temporário |
| `scripts/github-webhook.mjs` | Sem teste novo. A opção `--delivery` só repassa o valor para o header; ferramenta de dev |
| `firestore.indexes.json` | Sem teste. O emulador não aplica TTL |

## Critérios de aceite

| Critério | Status | Meio |
|----------|--------|------|
| Entrega repetida não reprocessa | PASS | rota (mock) + emulador (temporário) |
| Documento com expiração de 7 dias | PASS | unitário + emulador (temporário): 7,0 dias, `Timestamp` |
| Segunda gravação não sobrescreve | PASS | emulador (teste novo) |
| Entrega que falhou continua reenviável | PASS | rota (mock) |
| Entrega sem efeito não é gravada | PASS | rota (mock) |
| Falha ao gravar o id não muda a resposta | PASS | rota (mock) |
| Falha na checagem responde 503 sem processar | PASS | rota (mock), cota incluída |
| Sem header, comportamento anterior | PASS | rota (mock) + emulador (temporário) |
| Id novo a cada chamada processa sempre | PASS | emulador (temporário) |
| Assinatura inválida não toca a coleção | PASS | rota (mock) |
| Eventos fora do ramo de PR não deduplicados | PASS | `member` pela rota (mock); `installation_repositories` e `ping` por leitura de código (`isPullRequestWebhook` só aceita os quatro eventos de PR) e pelo teste de `ping` |
| Limite: entregas iguais simultâneas | Confirmado como descrito | emulador (temporário), 3 de 3 rodadas. Decisão em aberto |
| Reentrega real e TTL em produção | 🔒 não coberto | infra |

## Validação visual

Não executada. O diff só mexe em `apps/api`, `firestore.indexes.json`, um script de dev e documentação; não
há tela, componente ou texto de UI. Nenhum browser foi aberto.

## Ambiente

- Pilha isolada via `pnpm stack:run`: os emuladores do teste temporário usaram as portas 62163 a 62168; os
  `stack:run` seguintes reservaram outras portas livres. Nenhuma porta fixa (3000, 3002, 8080, 9099, 9199,
  4400, 4500) foi usada.
- Cada `stack:run` encerrou os emuladores pelo `emulators:exec` e liberou as portas. No fim não havia
  `firebase.test-stack*.json` na raiz, nem processo `emulators:exec` vivo, nem nada escutando nas portas
  62163 a 62168. Nenhum processo foi morto à mão.
- JDK 21 por `JAVA_HOME=/opt/homebrew/opt/openjdk@21`.
- Nenhum `apps/*/AGENTS.md` foi gerado.

## Lacunas

| Lacuna | Situação |
|--------|----------|
| `create()` real devolvendo código 6 (handoff e review) | Fechada pelo teste de emulador novo |
| Corrida entre entregas iguais simultâneas sem teste (handoff e review) | Medida (item 4). O teste de rota permanente continua aberto até a decisão sobre o limite; a atomicidade da gravação já tem teste de emulador |
| Script `github-webhook.mjs` sem teste para `--delivery` | Aberta, baixa prioridade |
| Alias `board-config-yaml` ausente na config do emulador | Nova, fora de escopo; sugestão para o backlog |
| Redeliver real e TTL em produção | 🔒 aberta (infra) |

## Estado de dev alterado

Nenhum. Tudo rodou em emuladores efêmeros; nenhuma conta foi criada e nada tocou projeto Firebase real. O
`docs/PRE-PRODUCTION.md` não muda nesta etapa.

## Decisão em aberto (herdada da revisão)

Corrida entre entregas iguais simultâneas, confirmada como a revisão leu. Recomendação mantida: aceitar o
limite (exige clique manual de "Redeliver" durante o processamento, ou replay simultâneo) e, se ele
importar, abrir uma spec para reservar o id antes de processar.
