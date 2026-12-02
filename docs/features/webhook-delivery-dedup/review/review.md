# Revisão: webhook-delivery-dedup

Revisão feita dentro de um `/cycle` autônomo, sem perguntas. Escopo: só os arquivos desta feature. O working
tree também carrega `board-e2e-flow`, `run-heartbeat-lease` e mudanças em `specs/`, que ficaram fora da
leitura e da edição.

## Branch

- Atual: `guilhermebittelbrunn/chore-claude-run-cycle`. O regex do padrão a reprova (o prefixo
  `guilhermebittelbrunn` não é projeto válido).
- Proposta para esta feature: `api/feat/webhook-delivery-dedup`. Passou no regex.
- Não criei nem troquei de branch: o `/cycle` não cria branch, e o working tree mistura três features.
  Quem decide é o `/review` no loop principal, ao separar os commits.
- O índice já tem dois renames preparados por outras features
  (`specs/features/board-e2e-flow.md`, `specs/features/run-heartbeat-lease.md`). `git diff --cached --stat`
  precisa sair vazio, ou com esses renames atribuídos ao commit certo, antes do primeiro commit desta feature.

## Achados

| Sev. | Arquivo:linha | Problema | Ação |
|------|---------------|----------|------|
| 🟡 | `apps/api/app/(routes)/github/webhook/route.ts:73-103` + `orchestrator.ts:351`, `:369` + `decide.ts:319` | Duas entregas iguais e simultâneas passam pela checagem (ler antes, gravar depois). O plano (D1) diz que o `CARD_RUN_ACTIVE` recusa a segunda run. Na leitura do código, a segunda chamada de `onPullRequestComment` não descarta o comentário: grava `unhandledCommentAt`, e o `prCommentFollowUp` dispara um `/mediate` quando a primeira run termina, se o limite por hora deixar. A corrida não gera duas runs em paralelo, mas gera uma segunda em sequência. | Registrado em Decisões em aberto. A janela é pequena (Redeliver manual clicado durante o processamento, ou replay simultâneo) e fechar exige gravar antes de processar, opção que o plano descartou por bom motivo. |
| 🟢 | `docs/PRE-PRODUCTION.md:497` | "o TTL apaga em até 24 horas" afirma prazo garantido; a documentação do Firestore fala em "typically within 24 hours". | Corrigido. |
| 🟢 | `apps/api/__tests__/firestoreRules.emulator.test.ts:29` | O teste de regras descobre coleções pelo regex `super(db, "<literal>"`, que não pega repositórios que passam constante (`WEBHOOK_DELIVERY_TABLE`, e também `card`, `run`, `runner` e mais sete). A coleção nova continua coberta pela regra `match /{document=**}` e pela sonda `rules-probe-<uuid>`, mas não aparece pelo nome. | Fora de escopo (lacuna anterior, afeta dez repositórios). Fica como sugestão para o backlog. |
| 🟢 | `route.ts:102` | `markProcessed` devolvendo `"duplicate"` (o sinal de que a corrida aconteceu) não gera log. | Não aplicado. Um log `webhook-delivery-raced` deixaria a corrida observável; vale junto com a decisão sobre D1. |

Nada bloqueante.

### Conferido e sem problema

- Desvio 503 na falha da leitura (`route.ts:39-54`, `:79-83`): antes desta feature, qualquer erro do
  Firestore no ramo de PR já virava `503 GITHUB_WEBHOOK_PROCESSING_FAILED` dentro de
  `handlePullRequestWebhook`. Responder igual na checagem mantém a mesma semântica, a entrega fica
  reenviável e não há 500. O erro de cota é relançado e o `withFirestoreQuota` o converte no
  `503 FIRESTORE_QUOTA_EXCEEDED`. O código já tem entrada em `apiErrors`. O desvio do plano procede.
- `firestore.indexes.json`: o `fieldOverrides` usa `collectionGroup`, `fieldPath`, `ttl: true` e
  `indexes: []`, o mesmo formato da entrada de `notification`, que o firebase-tools aceita. `indexes: []`
  tira o campo do índice de campo único, o que é recomendado para campo de TTL e não quebra nada, porque
  nenhuma consulta usa `expiresAt`. O valor gravado é `Date`, que o Admin SDK converte em `Timestamp`,
  tipo que a política exige.
- `firestore.rules`: `match /{document=**} { allow read, write: if false; }` cobre `webhookDelivery` sem
  mudança. A API usa o Admin SDK, que ignora as regras.
- Repositório: `create()` com id fixo, `ALREADY_EXISTS` vira `"duplicate"`, id inutilizável vira
  `"skipped"` sem tocar o banco, `deletedAt: null` gravado para o `findById` herdado valer. Sem mapper, como
  o `user`, porque nada lê os campos.
- A deduplicação roda depois da assinatura: chamada não assinada não lê nem grava na coleção.
- `member` e `installation_repositories` não passam pela coleção (`isPullRequestWebhook`).
- Comentários no código: os dois docblocks da rota explicam o porquê, e o da constante cita a restrição
  externa do GitHub. Nenhuma referência ao fluxo.
- Script `github-webhook.mjs`: `--delivery` usa o mesmo `option()` de `--login`/`--app`, com GUID novo
  quando ausente.
- `docs/board/ARCHITECTURE.md`: a linha nova descreve o que o código faz. As mudanças desta feature estão
  nas linhas 96 e 111; a 104 (`run`) é da `run-heartbeat-lease`.
- Spec: o corte de MVP bate com o entregue. O texto da spec ainda diz que o GitHub reentrega sozinho em
  erro ou demora, o que a documentação do GitHub nega (D8 do plano). Corrigir o texto fica com o
  `/spec --sync`.

## Correções aplicadas

- `docs/PRE-PRODUCTION.md:496-498`: a frase sobre o prazo do TTL passou a dizer que o Firestore costuma
  apagar o documento vencido em até 24 horas, sem garantia de prazo.

## Raio de impacto

Nenhum contrato público muda: SDK, `@repo/kanban-contract` e i18n intocados. A resposta da rota ganha
`repeated: true` no caso repetido, lida só pelo GitHub. Coleção nova sem leitor fora da rota.

## Verificar no `/test`

1. Afirmação que sustenta o corte: a segunda entrega com o mesmo id não reprocessa contra o Firestore de
   verdade. Repro: emulador + seed + API com `GITHUB_WEBHOOK_SECRET`, card na etapa de PR, e
   `node apps/api/scripts/github-webhook.mjs <boardId> <slug> comment --delivery qa-dedup-1` duas vezes.
   Esperado: `200 {"data":{"handled":true}}`, depois `200 {"data":{"handled":false,"repeated":true}}`, um
   evento só na linha do tempo, `webhook-delivery-repeated` no log, e `webhookDelivery/qa-dedup-1` no
   emulador com `expiresAt` sete dias à frente.
2. `create()` no emulador devolve `code: 6` na segunda gravação (só provado no Firestore falso). No item 1
   a segunda chamada para antes de gravar, então ela não exercita isso. Repro: o item 4 abaixo, que leva as
   duas chamadas até `markProcessed`. Esperado: resposta 200 nas duas, sem `webhook-delivery-record-failed`
   no log, e `createdAt` do documento igual ao da primeira gravação.
3. Sem `--delivery`, duas chamadas processam as duas vezes.
4. Opcional, para a decisão sobre D1: duas chamadas simultâneas com o mesmo `--delivery` (`& ... & wait`).
   Esperado pela leitura do código: as duas respondem `handled: true` e o card fica com
   `unhandledCommentAt` preenchido.

Não verificável sem infra: o "Redeliver" real pelo GitHub App e a política de TTL apagando documentos em
produção.

## Lacunas de teste

- Script `github-webhook.mjs` sem teste para `--delivery`: continua aberta, baixa prioridade (ferramenta de
  dev).
- Corrida entre duas entregas iguais simultâneas sem teste: continua aberta. O item 4 acima mede o
  comportamento; um teste só faz sentido depois da decisão sobre D1.

## Decisões em aberto

1. Corrida entre entregas iguais simultâneas. A segunda barreira citada no plano adia o segundo `/mediate`
   em vez de recusar. Recomendação: aceitar o limite (a janela exige clique manual durante o processamento)
   e corrigir a justificativa de D1 no plano ou no `/spec --sync`. Se o limite importar, a saída é um
   `create()` de reserva antes de processar, com prazo curto, numa spec própria.
2. Branch: a atual não passa no regex. Recomendação: commitar esta feature em `api/feat/webhook-delivery-dedup`,
   criada a partir de `main` depois de as outras duas features saírem do working tree, ou a partir da
   branch atual se o `/review` preferir empilhar.

## Gates estáticos

| Gate | Resultado |
|------|-----------|
| `pnpm check` | 1154 arquivos, nenhum problema |
| `pnpm --filter api typecheck` | sem erros |
| `pnpm --filter api test apiErrorCodes` | 2 testes passando |

Suíte da API não rodada aqui (é do `/test`); o handoff registra 1737 testes passando, e a revisão não mudou
código.

## Plano de commits

1. `feat(api): skip GitHub webhook deliveries already processed`
   - `apps/api/(shared)/repositories/webhook-delivery.repository.ts`
   - `apps/api/app/(routes)/github/webhook/route.ts`
   - `apps/api/__tests__/webhookDeliveryRepository.test.ts`
   - `apps/api/__tests__/githubWebhookRoute.test.ts`
   - `firestore.indexes.json`
2. `chore(api): let the webhook script resend a fixed delivery id`
   - `apps/api/scripts/github-webhook.mjs`
3. `docs: record the webhook delivery collection and its TTL policy`
   - `docs/PRE-PRODUCTION.md`
   - `docs/board/ARCHITECTURE.md`, só os hunks das linhas 96 e 111. Com `git add -p` e `s` o arquivo se
     divide em três hunks: aceitar o da linha 96, recusar o da 104 (`run`), aceitar o da 111. Alternativa:
     commitar a `run-heartbeat-lease` antes, e aí o arquivo inteiro entra aqui.
4. `docs(features): webhook-delivery-dedup`
   - `docs/features/webhook-delivery-dedup/` (sem segredo: a varredura achou só o nome da variável
     `GITHUB_WEBHOOK_SECRET`, sem valor)

Título de PR sugerido: `feat(api): process each GitHub webhook delivery once`.

Commits realizados: _(preenchido pelo orquestrador)_
