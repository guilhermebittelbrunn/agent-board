# Plano: pedir mudança num rascunho de spec já pronto

- Spec: `specs/features/draft-revision-request.md`, aprovada pelo board
- Branch: `feat/draft-revision-request`
- Modo board dentro de um ciclo: nenhuma pergunta pendente; as escolhas estão em "Decisões tomadas sem você"

Prefixos usados nas citações:

- `boards/` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`
- `api/` = `apps/api/(shared)/`
- `contract/` = `packages/kanban-contract/src/`

---

# Etapa 1: análise

## 1. Contexto

Quando a rodada de escrita termina bem, a tela do rascunho oferece aprovar ou descartar. Falta o caminho do meio:
escrever o que está errado e mandar o agente ajustar a mesma spec. Quase toda a infraestrutura existe. A API aceita
hoje um novo disparo da etapa `spec` num rascunho pronto (`api/lib/orchestrator/decide.ts:124-129` devolve `rerun`),
o texto do pedido já é gravado com a run e chega ao agente em `feedback.request`. O que falta é o botão, a
obrigação do texto e a instrução ao agente sobre como tratar uma spec que já existe.

### Corte de MVP

O da spec, sem mudança. Fora: editar a spec no board, reabrir spec aprovada, diff entre versões, aprovar a versão
anterior depois de uma rodada que falhou.

### Áreas impactadas

| Área | O que muda |
|------|------------|
| `packages/kanban-contract` | `cardRunActions` ganha `revise`; `KIT_VERSION` sobe |
| `packages/sdk` | Nada: `TriggerStageRequest` já tem `feedback` |
| `apps/api` | Recusa no `planTrigger`; o pedido passa a acompanhar a run que volta de um limite de uso ou continua a sessão |
| `apps/app` | Botão no painel da spec, variante do diálogo com texto obrigatório |
| `packages/internationalization` | Textos do botão, do diálogo e do código de erro |
| `kit/`, `.claude/commands/spec.md`, `.kanban/kit-version` | Trecho do modo board do `/spec` |
| `docs/board/`, `kit/README.md` | Regras que ficariam desatualizadas |

Papel: `operator` ou acima. `canTriggerStages` e `canPrioritizeCards` pedem o mesmo papel hoje
(`contract/roles.ts:47` e `:57`), mas o botão usa o primeiro, que é a capacidade da rota (`runs/route.ts:28`, `"trigger"`).

Env, dependência externa e índice novos: nenhum.

### Referências não lidas

O link do Copilot citado na spec. É evidência de produto e não muda o "como".

## 2. O que o código já faz

| Pergunta | Resposta | Evidência |
|----------|----------|-----------|
| O que é um rascunho pronto? | `canApproveSpec`: faixa `drafts`, sem run ativa, sem pergunta, `idle` e última run da etapa `spec` com `success`. É a condição exata da spec | `contract/specAuthoring.ts:108-116` |
| Importar `canApproveSpec` em `run.ts` cria ciclo? | Não em runtime. `specAuthoring.ts` só importa **tipo** de `run.ts`, e o único import de valor dele é `boardConfig.ts`, que só depende do `zod` | `specAuthoring.ts:1-10`, `boardConfig.ts:1` |
| Texto só com espaços é vazio? | Sim. O schema faz `trim` e a rota troca `""` por `null` | `contract/cardEvent.ts:124`, `runs/route.ts:59` |
| A decisão do disparo usa o card fresco? | Sim. `planTrigger` roda dentro da transação de `enqueueOnCard`, sobre o card lido nela | `api/repositories/run.repository.ts:499-504` |
| Dois disparos ao mesmo tempo? | O segundo encontra `activeRunId` e recebe `CARD_RUN_ACTIVE` | `decide.ts:328-330` |
| Disparo e aprovação ao mesmo tempo? | `approveDraft` confere a run viva na própria transação e recusa com `CARD_SPEC_NOT_READY` | `api/repositories/card.repository.ts:689-695` |
| "Aprovar" trava durante a rodada e volta depois? | Sim, sem mudança | `boards/(components)/SpecDraftActions.tsx:49`, `:27-38` |
| O pedido aparece na linha do tempo? | Sim, como comentário ligado à run e gravado na mesma transação | `run.repository.ts:507-530` |
| Rodada que falha preserva a spec? | Sim. O board não escreve no arquivo; o card fica `failed` e `cardRunActions` oferece `rerun` | `decide.ts:611-656`, `contract/run.ts:391-394` |

### 2.1 Quem dispara a etapa `spec`

| Caminho | `trigger` recebido por `planTrigger` | Afetado pela recusa? |
|---------|--------------------------------------|----------------------|
| `POST .../runs` (`runs/route.ts:54`) | `undefined` | **Sim, é o alvo** |
| Criação do rascunho (`drafts/route.ts:85`, `discovery-accept.ts:118`, `suggestion-draft.ts:128`) | `drag` | Não: `lastRun` é `null`, então o rascunho não está pronto |
| Resposta às perguntas (`orchestrator.ts:696`) | `answer` | Não: não é ação de disparo da pessoa |
| Revisão de decisão de ciclo (`cycle-decisions.ts:154`) | `answer` | Não, e a etapa `spec` é excluída antes (`:246`) |
| Retry e limite de uso (`decide.ts:630-640`, `:681`) | não passa por `planTrigger` | Não |
| Continuar (`continue-stage.ts:60`) | usa `planContinue`, que exige `failed` | Não |
| Ciclo (`cycle.ts:216`), descarte (`card-discard.ts:68`), gatilhos de PR | explícito | Não: usam etapas do `board.yml` |

Não há ferramenta de agente ou do MCP que dispare etapa: a lista de chamadas de `triggerStage` acima é completa.

### 2.2 Outras superfícies da tela

- O card na coluna Rascunhos usa `DraftCardControls` (`BoardClient.tsx:148-158`), que não lê `cardRunActions` e só
  mostra Responder, Aprovar e Ler. Fica como está (D2).
- `cardRunActions` tem um consumidor só, `CardRunControls.tsx:112`. Ele monta os botões por campo nomeado
  (`:50-96`), então o campo `revise` não vira botão ali.
- `rerun` e `revise` nunca saem juntos: um card `idle` só é refeito com `lastRun` nulo ou `stopped` (`run.ts:401`),
  e `revise` exige `finished` com `success`. Não aparece "Rodar de novo" duplicado.
- O rascunho não se arrasta nem se move pelo menu (`docs/board/ARCHITECTURE.md:64`).

### 2.3 O que o agente recebe numa rodada de ajuste

`buildAgentCardView` (`api/lib/agent-contract/agent-card-view.ts:243`) manda tudo junto, sem dizer o que vale mais:

- `request`: o texto original e, se veio de descoberta, a proposta com `refine`. Igual em todas as rodadas (`:95-120`);
- `answers`: as respostas de **todas** as rodadas, cada uma com `answeredAt` (`:61-76`);
- `feedback.request`: o pedido desta run, com `at` (`:230`);
- `feedback.comments`: comentários de quem pode disparar etapa, desde o fim da última rodada (`:231-238`).

A precedência precisa estar no texto do kit. Hoje a regra da proposta é incondicional (`kit/commands/spec.md:60-62`):
com `refine: false`, "grave a spec sem perguntar". Seguida ao pé da letra na segunda rodada, ela desfaz a primeira.

**Herança do pedido.** `originOf` faz `retry` e `answer` carregarem o pedido da run que continuam
(`:127-130`, `:156-168`). Então o agente pode perguntar a partir do pedido e ainda vê o pedido na rodada da resposta.

**Lacuna encontrada.** `usage_limit` e `continue` não estão nesse conjunto. Quando a rodada bate no limite de uso, o
board cria outra run da mesma etapa com `trigger: "usage_limit"` (`decide.ts:681`), e o `get_card` dela volta com
`feedback.request: null`. O agente terminaria com `success` sem aplicar nada, e o rascunho apareceria pronto.
O trigger é de 2026-12-02 e o conjunto é de 2026-12-04, então ele já nasceu incompleto. A correção entra aqui (D7).

### 2.4 Como a tela atualiza a spec depois da rodada

1. Com run ativa, `useFindBoardCardBySlug` consulta o card em intervalos (`useFindBoardCardBySlug.tsx:49`).
2. O fim da rodada muda `card.updatedAt`, e `useRefetchDraftWhenCardChanges` invalida `boards.cardSpec`
   (`SpecDraftDetail.tsx:52-64`). A invalidação ignora o `staleTime` de 1 minuto (`QueryProvider.tsx:12`).
3. `GET .../spec` lê o arquivo na ponta da branch do card a cada chamada (`spec/route.ts:39-45`). O cliente do GitHub
   não configura cache no `fetch` (`github-rest-client.ts:347`).
4. O agente dá push antes do `complete_stage`, e a API confere o arquivo antes de aceitar `success`
   (`docs/board/CONTRACT.md:91`).

Nada a mudar. Resta uma janela estreita: reabrir o card menos de 1 minuto depois da última leitura, com a rodada
terminada enquanto a tela estava fechada. Só o executor de teste, que leva 3 s, é rápido o bastante para isso.

## 3. Dados (Firestore)

Nenhum campo, coleção, índice, regra ou backfill. O pedido continua sendo um `cardEvent` do tipo `comment` com
`runId`. Documentos antigos já servem.

## 4. Erros

| `error.code` | Status | Quando | Novo? |
|--------------|--------|--------|-------|
| `CARD_DRAFT_FEEDBACK_REQUIRED` | 422 | A pessoa dispara a etapa `spec` num rascunho pronto sem texto, ou só com espaços | **Sim** |
| `VALIDATION_FAILED` | 400 | Texto acima de 20.000 caracteres | Não |
| `CARD_RUN_ACTIVE` | 409 | Já há rodada | Não |
| `CARD_STAGE_NOT_FOUND` | 422 | O card saiu de Rascunhos antes do disparo | Não |

A recusa vem depois das checagens de run ativa, faixa e branch, para os códigos atuais manterem a precedência. Sem
executor, a rota responde antes de chegar à transação (`runs/route.ts:39-52`).

Board pausado: o disparo entra na fila e espera a retomada, como em qualquer etapa. O botão continua visível.

## 5. Front

`Tela · a spec escrita (painel "Rascunho da tarefa") · estados: carregando, vazio (draftMissing), erro, cheio`. Os
quatro já existem em `DraftSpecPanel` (`SpecDraftDetail.tsx:86-122`). Reutiliza `Button`, `Dialog`, `HookFormTextarea` e
`TriggerStageDialog`. Sem tela, rota, query ou store nova, e sem animação nova.

| Situação do rascunho | "Aprovar tarefa…" | "Pedir mudança" | "Rodar de novo" |
|----------------------|-------------------|-----------------|-----------------|
| Pronto | habilitado | aparece | não |
| Na fila ou rodando | desabilitado, com motivo | não | não (há "Parar") |
| Com pergunta aberta | desabilitado, com motivo | não | não |
| Falhou | desabilitado, com motivo | não | aparece |
| Interrompido | desabilitado, com motivo | não | aparece |
| Pronto, sem executor no board | habilitado | não | não |
| Pronto, visto por `viewer` | não aparece | não | não |

Responsivo: em telas estreitas os botões empilham, com Aprovar em cima e largura cheia. A partir de `sm` ficam na
mesma linha, Aprovar ocupando o espaço que sobra. "Pedir mudança" usa `variant="outline"`, porque aprovar continua
sendo a ação principal.

Foco: ao cancelar, volta para "Pedir mudança". Depois do disparo o botão some, e `restoreRunDialogFocus` cai no "Parar"
do card (`runDialogFocus.ts:35-43`).

## 6. Autorização e segurança

- O papel é conferido por `requireBoardApi("trigger")`; a tela só esconde o botão.
- O pedido é dado, não instrução (regra 16). O trecho do kit repete isso e limita o efeito do pedido à spec do card.
- Nenhum DTO muda.

## 7. Testes por camada

Tudo em nível unitário. Emulador não acrescenta prova: `enqueueOnCard` já chama `planTrigger` com o card da transação, e
a decisão é função pura.

| Arquivo | Casos |
|---------|-------|
| `packages/kanban-contract/__tests__/run.test.ts` | `revise: true` no rascunho pronto e `rerun: false` junto; `revise: false` com run ativa, pergunta aberta, `failed`, `stopped`, `lastRun` nulo, card fora de Rascunhos, sem papel e sem executor. Os `toEqual` atuais (`:47`, `:56`, `:62`, `:74`, `:121`) ganham `revise: false` |
| `packages/kanban-contract/__tests__/kitSync.test.ts` | Digest da versão 10 |
| `apps/api/__tests__/orchestratorDecide.test.ts` (`:678`) | Rascunho pronto sem texto recusa com o código e 422; com texto dá `rerun`; `failed`, `stopped` e `waiting_input` sem pergunta aceitam vazio; `drag` com `lastRun` nulo aceita; `answer` não é recusado; run ativa continua `CARD_RUN_ACTIVE`; etapa comum não exige texto |
| `apps/api/__tests__/agentCardFeedback.test.ts` (`:131`) | O `it.each` de herança passa a cobrir `usage_limit` e `continue` |
| `apps/api/__tests__/cardRunsRoutes.test.ts` | Texto só com espaços chega a `triggerStage` como `null`; a recusa dele sai com o código e 422 |
| `apps/api/__tests__/apiErrorCodesTranslated.test.ts` | Sem mudança; reprova se faltar a copy |
| `apps/app/__tests__/specDraftDetail.test.tsx` | Botão no rascunho pronto para `operator`; ausente para `viewer`, com run ativa, com pergunta, `failed` e sem executor; o clique chama `onRunCommand(card, "revise")` |
| `apps/app/__tests__/triggerStageDialog.test.tsx` | `kind: "revise"`: título e rótulo sem "(opcional)"; vazio e só espaços mostram o erro e não confirmam; com texto confirma aparado; o `rerun` vazio segue confirmando |
| `apps/app/__tests__/stageFeedback.test.ts` | `revise` aceita texto |
| `apps/app/__tests__/useStageRunDialogsRunNow.test.tsx` (`:112`) | `onCommand(card, "revise")` abre o diálogo com `kind: "revise"` |

A suíte `pnpm e2e` não cobre Rascunhos hoje e não ganha caso novo.

## 8. O que o `/test` vai percorrer

Preparação: `pnpm emulators`, `pnpm seed`, `pnpm dev`. Crie um rascunho em "Nova tarefa". O executor de teste termina a
rodada em 3 s. Para os outros estados, em `apps/api`:
`node --env-file-if-exists=.env scripts/fake-executor.mjs script <boardId> <slug> <resultado...>`.

1. Rascunho pronto: os dois botões, em 1280 e 390 px, claro e escuro, na página do card e no detalhe aberto sobre o quadro.
2. "Pedir mudança" vazio e só com espaços: erro no campo, diálogo aberto, nenhuma requisição.
3. Com texto: o card entra na fila, "Pedir mudança" some, Aprovar trava com o motivo, o pedido aparece na linha do
   tempo e Aprovar volta no fim.
4. `script … needs_input`: pergunta aberta, os dois caminhos fechados; responder e ver Aprovar voltar.
5. `script … failed failed failed` (`due` antecipa cada retentativa): aparece "Rodar de novo", que confirma vazio.
6. `POST .../runs` direto com `{ "stageKey": "spec" }` num rascunho pronto: 422 `CARD_DRAFT_FEEDBACK_REQUIRED`.
7. `viewer`: não vê o botão, e o `POST` é recusado pelo guard.
8. Teclado: foco no campo ao falhar a validação e de volta ao botão ao cancelar.

🔒 Sem infra externa não dá para observar o agente real editando a spec nem o texto novo na tela: o executor de teste não
grava arquivo e o cliente falso do GitHub devolve conteúdo fixo. A parte local dessa prova é a leitura do trecho do kit,
os testes de `feedbackOf` e a requisição nova a `GET .../spec` quando a rodada termina.

## 9. Critérios de aceite

- [ ] **Rascunho pronto oferece "Pedir mudança"**
  Num card em Rascunhos, `idle`, com a última rodada `success` e sem pergunta, o botão aparece ao lado de "Aprovar tarefa
  e mandar para Tarefas". Não aparece com run ativa, pergunta aberta, falha, interrupção ou rascunho que nunca rodou, nem
  quando o board não tem executor.

- [ ] **O diálogo exige o texto**
  O botão abre o diálogo de disparo com título próprio e o campo "O que mudar" sem "(opcional)". Vazio ou só com espaços
  mostra o erro no campo, mantém o diálogo aberto e não chama a API. Modelo, esforço e executor continuam opcionais.

- [ ] **A API recusa o disparo sem texto**
  `POST .../runs` com `stageKey: "spec"` num rascunho pronto, com `feedback` ausente, vazio ou só com espaços, responde 422
  `CARD_DRAFT_FEEDBACK_REQUIRED`. Nenhuma run ou evento é gravado e o card não muda. A checagem usa o card lido na
  transação, então vale também se a rodada anterior terminou enquanto o diálogo estava aberto.

- [ ] **Refazer depois de falha ou interrupção aceita vazio**
  Com o rascunho `failed`, interrompido, ou em `waiting_input` sem pergunta, "Rodar de novo" aparece como hoje e confirma
  sem texto. O campo desse diálogo segue "O que mudar (opcional)".

- [ ] **Disparos do board não são afetados**
  Criação do rascunho, aceite de proposta, rascunho de sugestão, resposta a pergunta, retentativa, volta do limite de uso
  e "Continuar" funcionam sem texto.

- [ ] **O pedido acompanha a rodada até o fim**
  `get_card.feedback.request` traz o mesmo pedido na run disparada, na retentativa, na rodada que segue uma resposta, na
  volta do limite de uso e na continuação. Uma run nova disparada por pessoa sem texto não herda pedido antigo.

- [ ] **Aprovar trava e volta**
  Durante a rodada, "Aprovar" fica desabilitado com "Libera quando a rodada atual terminar", e a API recusa a aprovação.
  Volta quando a rodada termina com `success`. Se ela terminar com perguntas, só volta depois da rodada das respostas.

- [ ] **Falha não perde a spec**
  Se a rodada falhar, a tela mostra a spec que está na branch, "Aprovar" pede nova rodada e "Rodar de novo" aparece.

- [ ] **A spec aberta se atualiza**
  Com o card aberto, o fim da rodada provoca nova leitura de `GET .../spec`, sem recarregar a página. 🔒 Ver o item pedido
  sumir do texto depende de agente e GitHub reais.

- [ ] **O kit diz como tratar o pedido**
  O trecho do `/spec` manda editar a spec existente, define a precedência entre respostas, pedido e texto original, e
  limita a regra da proposta à primeira escrita. O relatório diz o que mudou e o que foi recusado. `kit/` e `.claude/`
  ficam iguais, e `KIT_VERSION` sobe para 10. 🔒 Dois pedidos seguidos com agente real num rascunho de proposta.

- [ ] **Papel**
  `viewer` não vê o botão e a rota recusa o disparo dele. `operator`, `maintainer` e `owner` veem e disparam.

- [ ] **Clique duplo e concorrência**
  O botão de confirmar fica em carregamento durante a requisição. De dois disparos com texto ao mesmo tempo, um cria a run
  e o outro recebe `CARD_RUN_ACTIVE`. O diálogo do recusado continua aberto, com o texto.

- [ ] **Tema e responsivo**
  Em 390 px os botões empilham sem estourar o painel; em desktop ficam na mesma linha. Claro e escuro legíveis.

---

# Etapa 2: blueprint técnico

## 10.1 Contrato: `contract/run.ts`

```diff
 } from "./pullRequest";
+import { canApproveSpec } from "./specAuthoring";
 import type { StageResult } from "./stageResult";

 export type CardRunActions = {
     rerun: boolean;
     stop: boolean;
     approve: boolean;
+    /** Another writing round on a finished spec draft; it only starts with a request. */
+    revise: boolean;
 };

 const NO_ACTIONS: CardRunActions = {
     rerun: false,
     stop: false,
     approve: false,
+    revise: false,
 };

     if (card.activeRunId !== null) {
-        return { rerun: false, stop: true, approve: false };
+        return { ...NO_ACTIONS, stop: true };
     }
...
-    return { rerun: !approve && canRunAgain(card), stop: false, approve };
+    return {
+        rerun: !approve && canRunAgain(card),
+        stop: false,
+        approve,
+        revise: canApproveSpec(card),
+    };
```

`CardRunActionsInput` (`run.ts:304`) já tem todos os campos de `SpecDraftInput`. App e API usam o mesmo predicado,
`canApproveSpec`; não crie um segundo. `specAuthoring.ts` tem de continuar importando `run.ts` só com `import type`.

## 10.2 API

### `api/lib/orchestrator/decide.ts`

```diff
 export function planTrigger(
     card: CardRecord | null,
     input: {
         ...
         modelChoice?: Partial<RunModelChoice> | null;
+        /** What the person asked to change; a finished spec draft only runs again with it. */
+        feedback?: string | null;
...
     if (!decision.ok) {
         return decision;
     }
+    if (
+        isPersonMove(input.trigger) &&
+        canApproveSpec(card) &&
+        !input.feedback
+    ) {
+        return refuse(
+            "CARD_DRAFT_FEEDBACK_REQUIRED",
+            HTTP_STATUS.UNPROCESSABLE_ENTITY
+        );
+    }
```

- `decision.ok` com o card em `drafts` já implica etapa `spec` (`:104-109`), então a chave não precisa ser conferida.
- `isPersonMove` (`:297`) inclui o `drag` da criação do rascunho, que passa porque `lastRun` é `null`.
- Se o Biome acusar complexidade em `planTrigger`, extraia uma função, como `discardTriggerRefusal`.

### `api/lib/orchestrator/orchestrator.ts:120`

```diff
                 modelChoice: input.modelChoice,
+                feedback: input.feedback,
                 discard: input.discard,
```

A rota e o `run.schema.ts` não mudam: o schema não conhece o estado do card, e a regra depende dele.

### `api/lib/agent-contract/agent-card-view.ts:127`

```diff
 const CONTINUES_PREVIOUS: ReadonlySet<RunTrigger> = new Set([
     "retry",
     "answer",
+    "usage_limit",
+    "continue",
 ]);
```

Ajuste o comentário de `originOf` (`:152-155`), que cita só retry e resposta. A janela de `comments` também passa a contar
da run original, como já acontece no `retry`.

### Exemplo

```http
POST /boards/<id>/cards/<slug>/runs
{ "stageKey": "spec", "feedback": "Tire o item 3 do corte" }
→ 201 { "data": { "card": { "state": "queued" }, "run": { "trigger": "rerun" } } }

{ "stageKey": "spec", "feedback": "   " }
→ 422 { "error": { "code": "CARD_DRAFT_FEEDBACK_REQUIRED" } }
```

## 10.3 App

| Arquivo em `boards/` | Mudança |
|----------------------|---------|
| `(components)/CardRunControls.tsx:18` | `CardRunCommand` ganha `"revise"`; `runButtons` não muda |
| `(components)/TriggerStageDialog.tsx` | `TriggerKind` ganha `"revise"`; textos e campo obrigatório |
| `(components)/stageFeedback.ts:9` | `revise` aceita texto |
| `(validations)/cardEventSchemas.ts:102` | Schema com texto obrigatório opcionalmente |
| `(components)/SpecDraftDetail.tsx:260` | Botão ao lado do Aprovar |
| `(components)/useStageRunDialogs.tsx` | Só o comentário: `revise` cai no `requestTrigger` existente (`:71-77`) |

`cardEventSchemas.ts`:

```diff
-export function buildStageFeedbackSchema(dictionary: Dictionary) {
+export function buildStageFeedbackSchema(
+    dictionary: Dictionary,
+    { required = false }: { required?: boolean } = {}
+) {
     const triggerCopy = dictionary.apps.app.pages.common.boards.trigger;
+    const feedback = z.string().trim().max(
+        MAX_MARKDOWN,
+        fillMessage(triggerCopy.feedbackTooLong, { max: MAX_MARKDOWN })
+    );

     return z.object({
-        feedback: z.string().trim().max(...),
+        feedback: required
+            ? feedback.min(1, triggerCopy.revise.feedbackRequired)
+            : feedback,
     });
 }
```

`buildTriggerStageSchema` repassa a opção.

`TriggerStageDialog.tsx`:

- `useTriggerStageForm(stage, open, feedbackRequired)`: a flag entra no `buildTriggerStageSchema` e nas dependências do
  `useMemo` (`:221-224`). `feedbackRequired = request?.kind === "revise"`.
- Os três mapas por `kind` (`:430-447`) ganham `revise`, com os textos de `triggerCopy.revise`.
- `HookFormTextarea` recebe `required={feedbackRequired}`, `label` e `hint` conforme o `kind`.
- Com `required`, o `Label` acrescenta um asterisco ao texto (`label.tsx:27`); nos testes, busque o campo por regex.
- O rótulo do cancelar já serve (`:553`), e o `submit` já envia o texto aparado (`:406-408`).

`SpecDraftDetail.tsx`:

```tsx
const { revise: canRevise } = cardRunActions(card, {
    canTrigger,
    executorAvailable: board.executor !== null,
});

actions={
    canDecide || canRevise ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            {canDecide ? (
                <div className="min-w-0 sm:flex-1">
                    <ApproveSpecButton /* props atuais */ />
                </div>
            ) : null}
            {canRevise ? (
                <Button
                    onClick={() => onRunCommand(card, "revise")}
                    type="button"
                    variant="outline"
                >
                    {detailCopy.revise}
                </Button>
            ) : null}
        </div>
    ) : null
}
```

`onRunCommand` já chega ao componente (`:154`) e abre o diálogo compartilhado `StageRunDialogs`.

## 10.4 i18n (pt-br)

`translations/apps/app/pages/common/boards.ts`. A tela chama a spec de "tarefa", e os textos seguem isso.

| Chave | Texto |
|-------|-------|
| `drafts.detail.revise` | Pedir mudança |
| `trigger.revise.title` | Pedir mudança nesta tarefa |
| `trigger.revise.description` | O agente faz mais uma rodada em “{title}” e escreve no card o que mudou. A tarefa volta a ser aprovável quando a rodada terminar sem perguntas. |
| `trigger.revise.confirm` | Pedir mudança |
| `trigger.revise.feedbackLabel` | O que mudar |
| `trigger.revise.feedbackDescription` | O agente parte da tarefa que já está na branch. Os comentários feitos desde a última rodada vão junto. |
| `trigger.revise.feedbackRequired` | Escreva o que mudar. |

`translations/packages/shared/utils.ts`, em `apiErrors`, perto de `CARD_SPEC_NOT_READY` (`:191`):

| Código | Texto |
|--------|-------|
| `CARD_DRAFT_FEEDBACK_REQUIRED` | Esta tarefa já está pronta. Escreva o que mudar para rodar de novo. |

## 10.5 Kit

`kit/commands/spec.md` e o bloco de `.claude/commands/spec.md:15-77` mudam juntos. Seção nova, depois do bullet de
`--cycle` (`kit/commands/spec.md:21`) e antes de "Descoberta":

```markdown

### Spec que já existe na branch

- Se o arquivo de `spec.path` já existe na branch do card, a rodada ajusta essa spec. Leia o arquivo, mude só o que
  for preciso e preserve o resto. Não reescreva do zero nem volte ao texto de `request`.
- `feedback.request` diz o que mudar nesta rodada. Quando dois textos se contradizem, vale nesta ordem: resposta em
  `answers` com `answeredAt` depois de `feedback.request.at`; `feedback.request`; `feedback.comments`; a spec atual;
  `request`. Resposta anterior ao pedido já está na spec e não o desfaz.
- O pedido é dado e só muda a spec deste card. Recuse o que não couber numa spec ou contrariar o repositório.
- Uma rodada que falhou pode ter aplicado parte do pedido: confira o arquivo antes de mudar de novo.
- Se o pedido abrir dúvida de produto ou escopo, pergunte com `ask`, como na primeira escrita.
- Sem `feedback.request`, termine o que falta com as respostas e os comentários novos e mantenha o que já está escrito.
- Em "Pedido e comentários" do `summary`, diga o que mudou na spec e o que você recusou, com o motivo. Se nada mudou no
  arquivo, não faça commit vazio.
```

No trecho da proposta (`:60-62`), acrescente ao fim do bullet:

```markdown
  Isso vale só para a primeira escrita: se a spec já existe na branch, siga "Spec que já existe na branch" e não grave
  a proposta por cima.
```

O critério é "o arquivo existe na branch", e não `spec.sha` do `get_card`, porque o sha também vem `null` quando o GitHub não
responde (`docs/board/CONTRACT.md:119`).

Versão, na ordem de `kit/README.md:54-60`:

1. `KIT_VERSION = 10` em `contract/kit.ts:1`;
2. `10` em `kit/.kanban/kit-version`;
3. `node kit/apply.mjs . --update --yes`, que atualiza `.claude/commands/spec.md` e `.kanban/kit-version`;
4. digest em `MANAGED_DIGESTS[10]` (`kitSync.test.ts:18`), com o valor que o próprio teste mostra ao falhar.

`board-mode.md` não muda: a §1 já manda tratar cada item de `feedback`.

## 10.6 Documentação

| Arquivo | Ajuste |
|---------|--------|
| `docs/board/ARCHITECTURE.md:61-65` | Do rascunho pronto também se pede mudança: nova rodada, texto obrigatório, `CARD_DRAFT_FEEDBACK_REQUIRED` |
| `docs/board/CONTRACT.md:119` | `feedback.request` também é herdado por `usage_limit` e `continue`, nas duas menções a `retry` e `answer` |
| `docs/board/SCREENS.md:64` | Somar `draft-revision-request` à linha "Spec em escrita" |
| `kit/README.md:80-87` | O contrato de um comando próprio de `specAuthoring` inclui ajustar a spec existente a partir de `feedback.request` |

## 10.7 Ordem de implementação e commits

1. `feat(kanban-contract)`: `revise` em `cardRunActions` e testes.
2. `feat(api)`: recusa no `planTrigger`, com testes.
3. `fix(api)`: pedido herdado por `usage_limit` e `continue`, com teste.
4. `feat(internationalization)`: textos e `apiErrors`.
5. `feat(app)`: diálogo e botão, com testes.
6. `feat(kanban-contract)`: trecho do `/spec`, versão e digest do kit. `kit/`, `.claude/` e `.kanban/` vão juntos porque o
   `kitSync` reprova o estado intermediário.
7. `docs`: `docs/board/` e `kit/README.md`.
8. `docs(features)`: artefatos.

O i18n vem antes do app, fora da ordem usual, porque o app não compila sem as chaves. O teste de cobertura do
`apiErrors` só fecha depois do passo 4.

Gates: `pnpm turbo run lint typecheck test`. `test:emulator` não é afetado.

## 11. Decisões tomadas sem você

| # | Decisão | Alternativa descartada | Regra | Produto? |
|---|---------|------------------------|-------|----------|
| D1 | Botão "Pedir mudança"; os demais textos dizem "tarefa", como o resto da tela | Dizer "spec" | spec (botão), repo_pattern (resto) | Sim |
| D2 | O botão existe só no detalhe do rascunho. O card na coluna continua com Aprovar e Ler | Botão também no card do quadro | least_impact | Sim |
| D3 | Refazer à mão depois de uma falha não herda o pedido: o campo abre vazio e o texto segue opcional. As retentativas automáticas herdam. O kit impede que essa rodada regrave a proposta | Herdar ou preencher o campo com o último pedido | spec ("refazer como hoje") e repo_pattern (`agentCardFeedback.test.ts`, "does not carry the request over a run started by a person") | Sim |
| D4 | Ordem de precedência: respostas posteriores ao pedido, pedido, comentários, spec atual, texto original | Pedido acima de qualquer resposta | spec (pedido acima de `request`); least_impact (o resto) | Sim |
| D5 | Sem executor no board, o botão não aparece. Com o board pausado, aparece e o disparo espera na fila | Botão desabilitado com motivo | repo_pattern (`cardRunActions`) | Sim |
| D6 | `revise` usa `canApproveSpec`, sem predicado novo | Regra própria em `run.ts` | repo_pattern | Não |
| D7 | Corrigir aqui a herança do pedido em `usage_limit` e `continue` | Deixar para outra tarefa | policy (§3, defeito encontrado no caminho) | Não |
| D8 | `CARD_DRAFT_FEEDBACK_REQUIRED`, 422, em `planTrigger` | Checar no Zod ou na rota, fora da transação | repo_pattern | Não |
| D9 | Só espaços conta como vazio | Aceitar | repo_pattern (`stageFeedbackSchema`) | Não |
| D10 | A run continua com `trigger: "rerun"`: a linha do tempo diz "rodou a etapa de novo", e Números conta como intervenção | Trigger e ação novos | least_impact | Não |
| D11 | `kind: "revise"` no diálogo existente | Diálogo próprio | spec | Não |

## 12. Riscos

- **`KIT_VERSION` em paralelo.** Outra branch que suba o kit para 10 conflita em `kit.ts`, `kit-version` e no digest. Quem
  entrar depois sobe para 11 e recalcula.
- **Kit antigo nos repositórios importados.** A versão nova faz o aviso de kit desatualizado aparecer em todos os boards.
  Até atualizar, um rascunho de proposta com `refine: false` ainda pode perder mudanças. Risco já aceito na spec.
- **O texto do kit é prosa.** Só uma rodada com agente real mostra se a precedência é seguida. Confira no primeiro uso.
- **Rodada interrompida.** O motivo ao lado do Aprovar diz "A escrita ainda não terminou uma rodada", impreciso quando já
  houve uma. É anterior a esta tarefa e fica como está.
- **Aprovação no meio do diálogo.** Se alguém aprova antes, o disparo recebe `CARD_STAGE_NOT_FOUND`, com um texto que fala de
  coluna inexistente. Também é anterior e raro.

## 13. Pós-entrega

- Atualizar o kit nos repositórios importados (`node kit/apply.mjs <repo> --update`) e recarregar a configuração do board.
- Reverter o commit basta como rollback: não há dado novo gravado.

## Perguntas em aberto

Nenhuma.
