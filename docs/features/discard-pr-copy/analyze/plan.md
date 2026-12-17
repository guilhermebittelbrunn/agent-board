# Plano: textos da PR de um card em descarte

> Spec: [`discard-pr-copy`](../../../../specs/features/discard-pr-copy.md) (vai para `docs/features/discard-pr-copy/spec.md` na entrega).
> Depende de [`card-discard`](../../card-discard/spec.md), já entregue.
> Branch: `feat/discard-pr-copy`. Esforço P: só `apps/app` e `packages/internationalization`.

## 1. Contexto

Com `discard.via` no `board.yml`, o card descartado passa por uma etapa que abre uma PR para registrar o
descarte e só vai para Descartados quando essa PR é mergeada (`resolvePullRequestClosure`,
`packages/kanban-contract/src/pullRequest.ts:301-330`). Enquanto a PR está aberta, o detalhe do card mostra
o aviso "Descartando" (`CardDiscardBanner.tsx:53-62`) e, nos outros pontos da tela, três textos que
prometem Concluído. Quem vai fazer o merge lê que vai entregar a ideia quando vai descartá-la.

### Corte de MVP (da spec, não re-litigado)

- Com `card.discard?.pending === true`, os três textos dizem Descartados:
  - próximo passo: "A PR registra o descarte e espera os checks e o merge. O card vai para Descartados depois do merge.";
  - nota do painel da PR: "O board nunca mergeia sozinho: o merge só acontece quando alguém clica em Fazer merge. Quando a PR for mergeada, o card vai para Descartados.";
  - confirmação do merge: "O GitHub faz o {method} de {head} em {base}. O card vai para Descartados."
- Teste de componente do card em descarte para os três textos, ao lado dos testes de hoje.

### Fora de escopo (da spec)

- Layout e ações do painel da PR para o card em descarte.
- Os outros textos do painel, que não falam do destino do card.

### Correção de referência da spec

A spec aponta o primeiro texto como `turn.pullRequestOpen`, usado em `CardTurnBadge.tsx:123`. São duas chaves
com o mesmo nome em blocos diferentes:

| Chave | Valor | Onde aparece |
|-------|-------|--------------|
| `board.card.turn.pullRequestOpen` (`boards.ts:486`) | "PR aberta" | selo do card, `CardTurnBadge.tsx:119-125` (quadro, lista, detalhe) |
| `cardDetail.nextStep.pullRequestOpen` (`boards.ts:1095-1096`) | "A PR está aberta e espera os checks e o merge. O card vai para Concluído depois do merge." | linha "O que acontece agora", `nextStepOf.ts:116-121`, renderizada por `CardNextStep` (`CardDetailClient.tsx:226`) |

O texto que a spec quer trocar ("...espera os checks e o merge. O card vai para Descartados depois do merge.")
é a versão em descarte do segundo. "PR aberta" não fala do destino do card e cai no "Fora do corte". Então
quem muda é o `nextStepOf.ts`, e o `CardTurnBadge.tsx` fica como está. Decisão D1 na seção 11.

### Apps e pacotes impactados

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | nenhum: `isDiscarding` já existe (`cardDiscard.ts:55-57`) e é exportado pelo `index.ts:13` |
| `packages/sdk` | nenhum: `CardDTO.discard` já existe (`packages/sdk/src/types/board/card.ts:103`) |
| `apps/api` | nenhum |
| `apps/app` | `nextStepOf.ts` e `CardPullRequest.tsx` escolhem o texto por `isDiscarding(card)` |
| `packages/internationalization` | três chaves novas em `boards.ts` |
| Infra/env | nenhum |

## 2. Dados (Firestore)

N/A. Nenhum campo novo. O documento do card já guarda `discard` (`CardDiscard`, `cardDiscard.ts:11-21`),
com `pending: true` enquanto a etapa de registro ou a PR dela não termina.

## 3. Contrato `@repo/sdk`

N/A.

## 4. API

N/A.

## 5. Front-end

### 5.1 De onde vem o `card` em cada ponto

- `nextStepOf` recebe `card: CardDTO` no `NextStepInput` (`nextStepOf.ts:17-25`); `CardNextStep` passa o
  card do detalhe.
- `CardPullRequest` recebe `card` (`CardPullRequest.tsx:40-44`) e repassa para `OpenPullRequestState`
  (`:510-545`, onde está a nota, linha 542) e para `PullRequestActions` (`:318-438`, onde está a
  confirmação, linhas 416-420).
- Os três pontos já têm o `CardDTO` inteiro. Nenhuma prop nova.

### 5.2 Regra de escolha

Um predicado só, o do contrato: `isDiscarding(card)` (`card.discard?.pending === true`). É o mesmo que a API
usa para decidir o destino no merge (`resolvePullRequestClosure` lê `card.discard?.pending === true`), então
o texto e o comportamento não divergem.

| `card.discard` | Texto |
|----------------|-------|
| `null` (card comum, ou reaberto pelo "Reabrir") | o de hoje, Concluído |
| `{ pending: true, ... }` | o novo, Descartados |
| `{ pending: false, ... }` (já descartado) | o de hoje. Na prática o card está na raia `discarded` e nenhum dos três textos aparece, mas o predicado não muda o texto |

### 5.3 Formulários, listas, rotas

N/A. Nenhuma tela, rota, hook ou query nova.

### 5.4 i18n

Três chaves irmãs das atuais, com sufixo `Discard`, no estilo das variantes vizinhas (`retryOffline`,
`usageLimitOffline`, `waitingRunnerBusy` no mesmo bloco `nextStep`). Decisão D2.

## 6. Autorização e segurança

N/A. Só texto. Quem vê o botão de merge continua decidido por `canTriggerStages` (`CardPullRequest.tsx:533`) e
pela API.

## 7. Testes (Vitest, nível componente/unidade)

Nenhum teste de emulador: não há infra no objeto do teste.

| Arquivo | Caso | Nível |
|---------|------|-------|
| `apps/app/__tests__/cardNextStep.test.tsx` (bloco do `nextStepOf`, ao lado do teste em `:489-495`) | `openPullRequestCard()` com `discard` pendente: `tone` `"waiting"` e `message` igual a `cardDetail.nextStep.pullRequestOpenDiscard` | unidade |
| idem | `openPullRequestCard()` com `discard` `pending: false`: `message` igual a `cardDetail.nextStep.pullRequestOpen` | unidade |
| `apps/app/__tests__/cardPullRequest.test.tsx` (bloco "CardPullRequest", ao lado de `:157-176`) | PR aberta com `discard` pendente: mostra a nota em descarte (literal) e não mostra `MERGE_NOTE` | componente |
| idem | PR aberta com `discard` `pending: false`: mostra `MERGE_NOTE` | componente |
| `apps/app/__tests__/cardPullRequest.test.tsx` (bloco "state, sync and actions", ao lado de `:501-523`) | card em descarte com `open()`: clicar em "Fazer merge" abre a confirmação com "O GitHub faz o squash de feat/login em main. O card vai para Descartados." e não com o texto de hoje | componente |

O caso `discard: null` (card comum e card reaberto) já é coberto pelos testes de hoje, que usam o
`runCard` com `discard: null` (`runCardFixtures.ts:74`): `cardPullRequest.test.tsx:175` (nota),
`:505-509` (confirmação) e `cardNextStep.test.tsx:489-495` (próximo passo). Esses testes não mudam.

Para a nota e a confirmação em descarte, o teste confere o literal pt-br, como os de hoje fazem com
`MERGE_NOTE`. Assim, um erro de digitação no dicionário aparece no teste.

Fixture sugerida (local a cada arquivo, sem mexer em `runCardFixtures.ts`):

```ts
const discarding = (pending = true): CardDTO["discard"] => ({
    reason: "Ideia fora do foco",
    stageKey: "test",
    by: { kind: "person", userId: "u1", login: "qa-discard" },
    at: "2026-12-08T10:00:00.000Z",
    pending,
    recorded: pending ? null : true,
});
```

## 8. O que o `/test` vai percorrer

Mudança só de texto em duas telas já existentes. Uma passada no detalhe do card, tema claro e escuro, e
mobile (a nota e o próximo passo quebram linha; a confirmação é um `AlertDialog` `size="sm"`).

Fluxos:

1. Card em descarte com PR aberta na etapa de PR: no detalhe, "O que acontece agora" mostra o texto em
   descarte; o painel "Pull request" mostra a nota em descarte; "Fazer merge" abre a confirmação com
   "O card vai para Descartados." Cancelar e não confirmar o merge.
2. Card comum na mesma etapa com PR aberta: os três textos continuam dizendo Concluído.
3. Card reaberto (`discard: null`) com PR aberta: textos de hoje.

Como produzir os estados: o seed (`apps/api/scripts/seed-emulator.mjs`) não cria card com PR nem descarte.
No emulador, gravar direto no documento do card, na etapa declarada como `pullRequest` do `board.yml` do
board de QA:

- `lane: "stage"`, `stageKey: <etapa de PR>`, `state: "idle"`, `activeRunId: null`;
- `pullRequest` com `state: "open"`, `draft: false`, `checksSummary: "success"`, `mergeability: "clean"`
  (sem isso o botão "Fazer merge" fica desabilitado e a confirmação não abre; e com a PR pronta para merge
  o próximo passo vira "Sua vez: ... faça o merge", que não fala de destino);
- `discard` com `pending: true` (fluxo 1) ou `null` (fluxos 2 e 3).

Para ver o texto do próximo passo em descarte (status `pull_request_open`), a PR precisa estar aberta e
ainda não pronta para merge (por exemplo `checksSummary: "pending"`). A confirmação exige a PR pronta. São
dois estados do mesmo card, um depois do outro. O `card-discard` usou o mesmo atalho de gravar no emulador
(`docs/features/card-discard/test/report.md:81`).

Não observável sem infra externa: o merge real no GitHub e o card indo para Descartados. Esse comportamento
não muda aqui e já é coberto no contrato (`resolvePullRequestClosure`).

### Verificar no `/test`

- O texto do próximo passo em descarte aparece no detalhe de um card com `discard.pending` e PR aberta
  ainda não pronta.
- A nota do painel em descarte aparece abaixo das ações e não quebra o layout em mobile.
- A confirmação do merge em descarte mostra método, head e base preenchidos.
- Card comum na mesma etapa continua com os três textos de Concluído.
- O selo "PR aberta" continua igual nos dois casos (não foi alterado).

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Próximo passo de um card em descarte diz Descartados**
  Com `card.discard.pending === true`, card parado na etapa de PR e PR aberta que ainda não está pronta para
  merge, a linha "O que acontece agora" mostra "A PR registra o descarte e espera os checks e o merge. O card
  vai para Descartados depois do merge." O tom continua `waiting`. Com a PR pronta para merge, a linha mostra
  o texto de "Sua vez" de hoje, que não cita destino.

- [ ] **Nota do painel da PR de um card em descarte diz Descartados**
  Com `card.discard.pending === true` e PR aberta, o painel "Pull request" mostra abaixo das ações "O board
  nunca mergeia sozinho: o merge só acontece quando alguém clica em Fazer merge. Quando a PR for mergeada, o
  card vai para Descartados." O texto de hoje, com Concluído, não aparece. Vale também para quem não vê as
  ações (papel `viewer`), porque a nota fica fora do bloco de ações.

- [ ] **Confirmação do merge de um card em descarte diz Descartados**
  Com `card.discard.pending === true`, clicar em "Fazer merge" abre o diálogo com "O GitHub faz o {method} de
  {head} em {base}. O card vai para Descartados.", com método, head e base preenchidos como hoje. Cancelar não
  dispara o merge; confirmar dispara o mesmo `mergePullRequestMutation` de hoje.

- [ ] **Card comum mantém os textos de Concluído**
  Com `card.discard === null`, os três textos continuam os de hoje, com Concluído. É o caso do card que nunca
  foi descartado na mesma etapa de PR.

- [ ] **Card reaberto volta aos textos de hoje**
  Um card reaberto pelo "Reabrir" volta a `discard: null`. Se ele tiver PR aberta depois, os três textos dizem
  Concluído, porque o predicado olha só o `discard` atual.

- [ ] **`discard` presente com `pending: false` não usa os textos de descarte**
  Com `card.discard` preenchido e `pending: false` (descarte já registrado ou PR de registro fechada sem
  merge), o predicado devolve falso e os textos são os de hoje. Na tela esse card está na raia `discarded` e o
  painel não mostra PR aberta; o critério é verificado no teste de componente e de unidade.

- [ ] **Selo "PR aberta" inalterado**
  O selo do card (`CardTurnBadge`) continua "PR aberta" para o card comum e para o card em descarte, no
  quadro, na lista e no detalhe. Ele não cita destino e está fora do corte.

- [ ] **Tema e responsivo**
  Os textos novos aparecem legíveis em tema claro e escuro e quebram linha sem cortar no mobile, com as
  mesmas classes dos textos de hoje (`text-muted-foreground text-xs` na nota).

## 10. Blueprint técnico

### 10.1 i18n: `packages/internationalization/translations/apps/app/pages/common/boards.ts`

```diff
             nextStep: {
                 ...
                 pullRequestOpen:
                     "A PR está aberta e espera os checks e o merge. O card vai para Concluído depois do merge.",
+                pullRequestOpenDiscard:
+                    "A PR registra o descarte e espera os checks e o merge. O card vai para Descartados depois do merge.",
                 none: "Nada pendente agora.",
```

```diff
                 mergeNote:
                     "O board nunca mergeia sozinho: o merge só acontece quando alguém clica em Fazer merge. Quando a PR for mergeada, o card vai para Concluído.",
+                mergeNoteDiscard:
+                    "O board nunca mergeia sozinho: o merge só acontece quando alguém clica em Fazer merge. Quando a PR for mergeada, o card vai para Descartados.",
                 mergeability: {
```

```diff
                 mergeConfirm: {
                     title: "Fazer merge da PR #{number}?",
                     description:
                         "O GitHub faz o {method} de {head} em {base}. O card vai para Concluído.",
+                    descriptionDiscard:
+                        "O GitHub faz o {method} de {head} em {base}. O card vai para Descartados.",
                     confirm: "Fazer merge",
```

Nenhum `apiErrors` novo.

Ponto de atenção: `nextStepOf.ts:114` faz `stepCopy[status.reason]` com `YourTurnReason`. A chave nova não é um
`YourTurnReason`, então o tipo não muda.

### 10.2 `nextStepOf.ts`

```diff
-import type { BoardConfig } from "@repo/kanban-contract";
+import { type BoardConfig, isDiscarding } from "@repo/kanban-contract";
 ...
         case "pull_request_open":
             return {
                 tone: "waiting",
                 needsRunner: false,
-                message: stepCopy.pullRequestOpen,
+                message: isDiscarding(card)
+                    ? stepCopy.pullRequestOpenDiscard
+                    : stepCopy.pullRequestOpen,
             };
```

### 10.3 `CardPullRequest.tsx`

```diff
 import {
     canTriggerStages,
     findPullRequestStage,
+    isDiscarding,
     type PullRequestAction,
```

Em `PullRequestActions` (`:416-420`):

```diff
-                            {fillMessage(copy.mergeConfirm.description, {
+                            {fillMessage(
+                                isDiscarding(card)
+                                    ? copy.mergeConfirm.descriptionDiscard
+                                    : copy.mergeConfirm.description,
+                                {
                                     method: copy.mergeConfirm.method[method],
                                     head: pullRequest.headRef,
                                     base: pullRequest.baseRef,
-                            })}
+                                }
+                            )}
```

Em `OpenPullRequestState` (`:542`):

```diff
-            <p className="text-muted-foreground text-xs">{copy.mergeNote}</p>
+            <p className="text-muted-foreground text-xs">
+                {isDiscarding(card) ? copy.mergeNoteDiscard : copy.mergeNote}
+            </p>
```

Sem comentário no código: o nome do predicado já diz a regra.

### 10.4 Arquivos afetados

```
packages/internationalization/translations/apps/app/pages/common/boards.ts   (3 chaves)
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/nextStepOf.ts
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx
apps/app/__tests__/cardNextStep.test.tsx
apps/app/__tests__/cardPullRequest.test.tsx
```

### 10.5 Ordem de implementação e commits

O app lê chaves que não existem sem o dicionário, então o typecheck do app só passa com as duas partes. A
ordem de commit do repo põe i18n por último; cada commit compila só no par. Plano:

1. `feat(app): tell the discard destination on the pull request of a discarding card` (`nextStepOf.ts`,
   `CardPullRequest.tsx` e os dois testes).
2. `feat(internationalization): add the discard copy for the pull request texts` (`boards.ts`).
3. `docs(features): discard-pr-copy`.

Se o `/review` preferir que cada commit compile sozinho, inverta 1 e 2 (chaves sem uso não quebram nada).

### 10.6 Env e config

Nenhuma.

## 11. Decisões tomadas sem pergunta

Análise em modo board dentro de um ciclo. Escada: `.claude/cycle-policy.md` → spec → padrão do repo → menor impacto.

| # | Decisão | Regra | Produto? |
|---|---------|-------|----------|
| D1 | O primeiro texto ("selo" na spec) é `cardDetail.nextStep.pullRequestOpen`, em `nextStepOf.ts`. O selo `CardTurnBadge` ("PR aberta") fica como está, porque não cita destino e está no "Fora do corte". | spec (intenção e texto proposto) + least_impact | não |
| D2 | Chaves novas em vez de variável `{destination}`: `nextStep.pullRequestOpenDiscard`, `pullRequest.mergeNoteDiscard`, `pullRequest.mergeConfirm.descriptionDiscard`. Sufixo no estilo de `retryOffline`/`waitingRunnerBusy`. | spec (recomendação da pergunta em aberto) + repo_pattern | sim (texto visível, decidido pela spec) |
| D3 | O predicado é `isDiscarding(card)` do `@repo/kanban-contract`, o mesmo que a API usa no merge, e não um `card.discard?.pending` repetido no app. | repo_pattern (regra de ouro 12) | não |
| D4 | `discard` com `pending: false` usa os textos de hoje. | spec (corte fala só de `pending`) | não |
| D5 | Testes de unidade (`nextStepOf`) e de componente (`CardPullRequest`), nos arquivos de hoje, com fixture local. Sem teste de emulador e sem mexer em `runCardFixtures.ts`. | policy (nível mais barato) + least_impact | não |
| D6 | Nenhum teste novo para o `CardTurnBadge`: ele não muda e o teste de hoje (`cardNextStep.test.tsx:502-515`) cobre o "PR aberta". | least_impact | não |

## 12. Perguntas em aberto

Nenhuma. A única pergunta da spec já tinha recomendação (D2).

## 13. Pendências de infra

Nenhuma.
