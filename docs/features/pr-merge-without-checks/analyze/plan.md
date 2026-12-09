# Plano: merge pelo board em repositório sem CI

> Spec: [`pr-merge-without-checks`](../../../../specs/features/pr-merge-without-checks.md) (aprovada no board).
> Branch: `feat/pr-merge-without-checks`.
> Análise feita em modo board, dentro de um ciclo: sem perguntas à pessoa. As decisões estão na seção 12.

## 1. Contexto

O board só libera "Fazer merge" quando todos os checks do commit da cabeça passaram. Num repositório sem
CI a lista de checks fica vazia, `summarizeChecks` devolve `pending` e o botão nunca habilita. Foi o que
aconteceu com a PR #9 do idea-lab, aberta pela Graduação para registrar um descarte: o repositório
precisou ganhar um workflow só para destravar o botão.

Esta tarefa acrescenta `stages[].pullRequest.requireChecks` ao `board.yml`. Com `false`, uma PR sem
nenhum check na cabeça pode ser mergeada pelo board; check com falha ou ainda rodando continua
bloqueando.

### Corte de MVP (da spec, não re-litigado)

- `stages[].pullRequest.requireChecks` no contrato, padrão `true`. Com `true` ou sem a opção, nada muda.
- Com `false`, PR aberta, fora de rascunho, mergeável e sem nenhum check no commit da cabeça pode ser
  mergeada. Check com falha ou em andamento continua recusando com `PULL_REQUEST_CHECKS_NOT_PASSING`.
- A mesma regra vale nos três lugares que decidem o merge: a rota, o botão e o "Sua vez" do card.
- Com a opção desligada e a lista vazia, o bloco Checks do detalhe do card diz "Sem checks".
- `docs/board/IMPORT.md` e `kit/.kanban/board.yml` documentam a opção.

### Fora de escopo

- Override pela tela de Configuração (como o `autoResolveConflicts` em `flowSettings.ts`). O valor vem só
  do `board.yml`.
- Detectar sozinho a falta de CI (ler `.github/workflows` ou liberar depois de um prazo).
- Mudar o texto da linha da PR no card do quadro (`BoardCardItem`, ponto e `sr-only` "checks pendentes").
  Fica como melhoria; ver decisão D6.
- Mudar o `.kanban/board.yml` deste repositório: ele tem CI e continua com o padrão.

### Apps e pacotes impactados

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | campo no `stagePullRequestSchema`, helper `pullRequestRequiresChecks`, `headChecks`, opção em `pullRequestActionRefusal` e `cardTurn`, comparação em `boardConfigDiff` |
| `packages/sdk` | nenhum: `BoardDTO.config` já é `BoardConfig` (`packages/sdk/src/types/board/board.ts:37`), o tipo novo chega sozinho |
| `apps/api` | a ação de PR passa a opção; o GitHub falso ganha uma branch sem checks para o QA |
| `apps/app` | botão "Fazer merge", "Sua vez" (badge, próxima ação, borda do card) e o texto "Sem checks" |
| `packages/internationalization` | uma chave: `cardDetail.pullRequest.checks.none` |
| `kit` / `docs` | `kit/.kanban/board.yml`, `kit/README.md`, `docs/board/IMPORT.md`, `docs/board/DECISIONS.md`, `docs/board/ARCHITECTURE.md` |
| Infra/env | nenhum |

### Papel no board

Nada muda. A rota de merge continua exigindo `operator` ou acima, e o botão continua escondido para quem
não pode disparar. A opção só mexe na regra de checks, que roda depois do guard.

## 2. Mapa do código atual (evidência)

### 2.1 Onde a decisão de merge mora

- `packages/kanban-contract/src/pullRequest.ts:494-512`: `summarizeChecks(checks, headSha)` filtra os
  checks da cabeça e devolve `failure` (algum em `FAILURE_CONCLUSIONS`), `success` (pelo menos um e todos
  em `SUCCESS_CONCLUSIONS`) ou `pending` (o resto, inclusive lista vazia).
- `pullRequest.ts:653-667`: `mergeRefusal` recusa com `PULL_REQUEST_NOT_MERGEABLE` para rascunho ou
  `mergeability` em `conflict`/`unknown`/`blocked`; depois, com `PULL_REQUEST_CHECKS_NOT_PASSING` quando o
  resumo não é `success`. `behind` não bloqueia o merge.
- `pullRequest.ts:682-707`: `pullRequestActionRefusal(action, { pullRequest, activeRunId, conflictCommand })`.
- `packages/kanban-contract/src/run.ts:307-317`: `readyToMerge` chama `pullRequestActionRefusal("merge", …)`
  com `conflictCommand: undefined`; `cardTurn` (`run.ts:323-347`) devolve `you` quando ele é verdadeiro.

### 2.2 Chamadores (grep completo)

| Função | Chamador | De onde vem a config |
|--------|----------|----------------------|
| `pullRequestActionRefusal` | `apps/api/(shared)/lib/pull-request/pull-request-actions.ts:295` (rota da ação) | `stage = findPullRequestStage(board.config)` em `:259` |
| `pullRequestActionRefusal` | `CardPullRequest.tsx:341` (botões) | `stage = findPullRequestStage(board.config)` em `:338` |
| `pullRequestActionRefusal` | `run.ts:311` (`readyToMerge`) | nenhuma hoje |
| `pullRequestActionRefusal` | `pullRequest.ts:733` (`autoConflictHead`, ação `resolve_conflicts`) | não precisa: a opção só afeta `merge` |
| `mergeRefusal` | só `pullRequestActionRefusal` (privada) | |
| `summarizeChecks` | `mergeRefusal`; `apps/api/(shared)/mappers/card.mapper.ts:645` (vira `checksSummary` do DTO) | |
| `checksSummary` (DTO) | `CardPullRequest.tsx:185-188` (resumo no título do bloco, só com lista não vazia); `BoardCardItem.tsx:63,70` (ponto e `sr-only` na linha da PR) | |
| `cardTurn` | `cardTurnStatus.ts:79`; `CardNextStep.tsx:56`; `BoardCardItem.tsx:174` | ver 2.3 |
| `cardTurnStatus` | `CardTurnBadge.tsx:51`; `CardNextStep.tsx:78` | ver 2.3 |

Na API ninguém chama `cardTurn`; só o app.

### 2.3 A config chega a todo lugar que decide "Sua vez"

| Componente | Config disponível |
|------------|-------------------|
| `CardNextStep` | prop `config: Pick<BoardConfig, "stages">` (`CardNextStep.tsx:39`), vinda de `CardDetailClient.tsx:229` |
| `CardTurnBadge` em `CardRunControls.tsx:104` | `board.config` (prop `board`, `CardRunControls.tsx:16`) |
| `CardTurnBadge` em `CardDetailClient.tsx:148` (`CardHeaderMeta`) | `board` (`CardSectionProps`) |
| `CardTurnBadge` em `BoardListView.tsx:122` (`RowBadges`) | `RowBadges` não recebe config; o pai `ListCardRow` tem `config: BoardConfig` (`BoardListView.tsx:75`) e renderiza `RowBadges` em `:217` |
| `BoardCardItem` (`BoardCardItem.tsx:174`) | não recebe config; o pai `ColumnCard` em `BoardColumns.tsx` tem `config: BoardConfig` (`:96`) e renderiza o item em `:164` |
| `CardPullRequest` | `board.config` (`CardPullRequest.tsx:548` em diante) |

### 2.4 Descarte via `discard.via`

`findDiscardStage` (`boardConfig.ts:327`) devolve a etapa de registro. Quando ela é a etapa de PR (caso
do idea-lab, `discard.via: graduate`), o card fica em `lane: "stage"` com `stageKey` igual ao da etapa de
PR, e `runPullRequestAction` o aceita pelo mesmo `findPullRequestStage` (`pull-request-actions.ts:259-266`).
O merge leva a Descartados por `settlePullRequest` → `resolvePullRequestClosure`
(`orchestrator.ts:494-520`). A opção vale por igual para PR de trabalho e PR de registro, sem caso
especial. Quando `discard.via` aponta outra etapa, ela não abre PR e a opção não se aplica.

### 2.5 Config guardada antes do campo existir

`toBoardConfig` (`apps/api/(shared)/mappers/board.mapper.ts:124-127`) faz parse de novo da config guardada,
e o `default(true)` preenche `requireChecks`. Uma config que o parse atual recusa fica como foi guardada,
sem o campo. Por isso o helper lê `?.pullRequest?.requireChecks ?? true`, como
`autoResolvesConflicts` já faz (`flowSettings.ts:101-107`).

### 2.6 O que o bloco Checks mostra hoje

`CardPullRequest.tsx:178-196`: o título do bloco só mostra o resumo quando `pullRequest.checks.length > 0`.
Com lista vazia, aparece o parágrafo `copy.checks.empty` = "Nenhum check concluído ainda"
(`boards.ts:1120`). A spec fala em "Checks pendentes"; o texto real é esse, que também passa a ideia de
espera. O alvo não muda: com a opção desligada e sem checks na cabeça, o bloco diz "Sem checks".

### 2.7 GitHub falso (emulador)

`github-fake-client.ts:445-463`: `listCheckSuites` sempre devolve uma suíte `fake-ci` (`success`, ou
`failure` na branch `feat/qa-pr-checks-failing`). Não há como produzir "sem checks" no emulador hoje.
As branches reservadas ficam em `:131-150` e estão documentadas em `docs/board/ARCHITECTURE.md:102-105`.

## 3. Semântica

| `requireChecks` | Checks da cabeça | Draft / mergeability | Resultado de `mergeRefusal` |
|-----------------|------------------|----------------------|-----------------------------|
| qualquer | qualquer | rascunho ou `conflict`/`unknown`/`blocked` | `PULL_REQUEST_NOT_MERGEABLE` (como hoje) |
| `true` ou ausente | vazia | `clean`/`behind` | `PULL_REQUEST_CHECKS_NOT_PASSING` (como hoje) |
| `true` ou ausente | todos verdes | `clean`/`behind` | `null` |
| `false` | **vazia** | `clean`/`behind` | **`null` (novo)** |
| `false` | algum `in_progress` ou status pendente | `clean`/`behind` | `PULL_REQUEST_CHECKS_NOT_PASSING` |
| `false` | algum com falha | `clean`/`behind` | `PULL_REQUEST_CHECKS_NOT_PASSING` |
| `false` | todos verdes | `clean`/`behind` | `null` |

"Checks da cabeça" é o mesmo filtro que `summarizeChecks` já aplica: `check.headSha === headSha`, ou a
lista inteira quando `headSha` é `null`. Check de um commit anterior que chegou atrasado por webhook não
conta como check da cabeça; a regra de hoje também o ignora.

### `summarizeChecks` não ganha estado novo

Um estado `none` no resumo mudaria `PullRequestChecksSummary` (e o `checksSummary` do DTO no SDK), os
mapas tipados `SUMMARY_TONE` (`CardPullRequest.tsx:64`) e `CHECKS_DOT` (`BoardCardItem.tsx:37`), as duas
árvores de i18n de resumo (`boards.ts:452-456` e `:1121-1125`) e o teste
`pullRequest.test.ts:167`, que fixa `pending` para lista vazia. E diria "sem checks" também num
repositório com CI nos segundos entre o push e o registro da suíte, que é justamente o caso em que
`pending` está certo. A distinção fica no chamador: `summarizeChecks` continua igual e o contrato exporta
`headChecks`, que o resumo passa a usar por dentro e que `mergeRefusal` e o bloco Checks leem.

## 4. Dados (Firestore)

N/A. Nenhum documento muda. O `board.config` guardado ganha `requireChecks` no próximo parse (seção 2.5),
sem backfill. Nenhum índice e nenhuma regra.

## 5. Contrato

### 5.1 `packages/kanban-contract/src/boardConfig.ts`

```ts
export const stagePullRequestSchema = z.object({
    draft: z.boolean().default(true),
    mergeMethod: z.enum(PULL_REQUEST_MERGE_METHODS).default("merge"),
    /** The board runs the stage's `onConflict` by itself when the pull request conflicts with the base. */
    autoResolveConflicts: z.boolean().default(true),
    /** `false` lets the board merge a pull request whose head has no check at all; a failing or running check still blocks it. */
    requireChecks: z.boolean().default(true),
});

/** A stored config the schema no longer accepts may lack the field; the default stands in. */
export function pullRequestRequiresChecks(
    config: Pick<BoardConfig, "stages">
): boolean {
    return findPullRequestStage(config)?.pullRequest?.requireChecks ?? true;
}
```

O helper fica ao lado de `findPullRequestStage` (`boardConfig.ts:320-324`). O barrel já reexporta o
arquivo inteiro (`src/index.ts:9`, `export * from "./boardConfig"`), então não há edição nele.

### 5.2 `packages/kanban-contract/src/pullRequest.ts`

```ts
/** Only checks of the current head count: a push makes the older results stale. */
export function headChecks(
    checks: PullRequestCheck[],
    headSha: string | null
): PullRequestCheck[] {
    return headSha === null
        ? checks
        : checks.filter((check) => check.headSha === headSha);
}

export function summarizeChecks(checks, headSha): PullRequestChecksSummary {
    const current = headChecks(checks, headSha);
    // resto igual
}

function mergeRefusal(
    pullRequest: PullRequestActionTarget,
    requireChecks: boolean
): string | null {
    if (pullRequest.draft || UNMERGEABLE.includes(pullRequest.mergeability)) {
        return "PULL_REQUEST_NOT_MERGEABLE";
    }
    if (
        !requireChecks &&
        headChecks(pullRequest.checks, pullRequest.headSha).length === 0
    ) {
        return null;
    }
    return summarizeChecks(pullRequest.checks, pullRequest.headSha) === "success"
        ? null
        : "PULL_REQUEST_CHECKS_NOT_PASSING";
}

export function pullRequestActionRefusal(
    action: PullRequestAction,
    input: {
        pullRequest: PullRequestActionTarget | null;
        activeRunId: string | null;
        conflictCommand: string | undefined;
        /** `false` when the pull request stage sets `requireChecks: false`; absent means `true`. */
        requireChecks?: boolean;
    }
): string | null {
    // …
        case "merge":
            return mergeRefusal(pullRequest, input.requireChecks ?? true);
    // …
}
```

O comentário do `summarizeChecks` (`pullRequest.ts:493`) muda de lugar para `headChecks`, que é onde a
regra passa a morar.

### 5.3 `packages/kanban-contract/src/run.ts`

```ts
export type CardTurnOptions = {
    /** As `pullRequestRequiresChecks` of the board; absent means `true`. */
    requireChecks?: boolean;
};

function readyToMerge(card: CardTurnInput, options: CardTurnOptions): boolean {
    return (
        card.lane === "stage" &&
        card.state === "idle" &&
        pullRequestActionRefusal("merge", {
            pullRequest: card.pullRequest,
            activeRunId: card.activeRunId,
            conflictCommand: undefined,
            requireChecks: options.requireChecks,
        }) === null
    );
}

export function cardTurn(
    card: CardTurnInput,
    options: CardTurnOptions = {}
): CardTurn {
    // … igual, com readyToMerge(card, options)
}
```

### 5.4 `packages/kanban-contract/src/boardConfigDiff.ts`

`sameValue` (`:29-44`) passa a comparar a opção, e o type guard (`:46-52`) ganha o campo:

```diff
         return (
             left.draft === right.draft &&
             left.mergeMethod === right.mergeMethod &&
-            left.autoResolveConflicts === right.autoResolveConflicts
+            left.autoResolveConflicts === right.autoResolveConflicts &&
+            (left.requireChecks ?? true) === (right.requireChecks ?? true)
         );
 ...
     autoResolveConflicts?: boolean;
+    requireChecks?: boolean;
```

O `?? true` evita que uma config guardada sem o campo, comparada com a recarga que já o traz como `true`,
apareça como "etapa de PR mudou" na linha do tempo. A troca aparece como `fields: ["pullRequest"]`, cujo
rótulo já existe; não há copy nova.

### 5.5 `@repo/sdk`

N/A. `BoardDTO.config: BoardConfig` (`packages/sdk/src/types/board/board.ts:37`) passa a ter
`requireChecks` no tipo sem edição. `checksSummary` não muda.

## 6. API (`apps/api`)

### 6.1 Rota da ação

Sem rota nova, sem guard novo, sem código de erro novo. Só a chamada em
`apps/api/(shared)/lib/pull-request/pull-request-actions.ts:295`:

```diff
     const refusal = pullRequestActionRefusal(action, {
         pullRequest: fresh.pullRequest,
         activeRunId: fresh.activeRunId,
         conflictCommand: stage.onConflict,
+        requireChecks: pullRequestRequiresChecks(board.config),
     });
```

A rota relê a PR no GitHub antes de decidir (`syncCardPullRequest` com `force: true`, `:269-281`), então
os checks avaliados são os do momento do clique. Exemplo:

```http
POST /boards/agent-board-demo--idea-lab/cards/graduate-x/pull-request/merge
{ "expectedHeadSha": "a1b2…" }
```

| Situação | Resposta |
|----------|----------|
| `requireChecks: false`, sem checks, PR pronta | `200 { "data": <CardDTO com pullRequest.state "merged"> }` (igual ao merge de hoje) |
| `requireChecks: false`, check rodando ou com falha | `409 { "error": { "code": "PULL_REQUEST_CHECKS_NOT_PASSING" } }` |
| qualquer valor, rascunho/conflito/`unknown`/`blocked` | `409 { "error": { "code": "PULL_REQUEST_NOT_MERGEABLE" } }` |
| `requireChecks` ausente ou `true`, sem checks | `409 { "error": { "code": "PULL_REQUEST_CHECKS_NOT_PASSING" } }` (como hoje) |

Os dois códigos já existem em `apiErrors` (`translations/packages/shared/utils.ts:69-72`).

### 6.2 GitHub falso (para o QA)

`apps/api/(shared)/lib/github/github-fake-client.ts`:

```diff
 export const FAKE_PULL_REQUEST_CHECKS_FAILING_BRANCH =
     "feat/qa-pr-checks-failing";
+export const FAKE_PULL_REQUEST_NO_CHECKS_BRANCH = "feat/qa-pr-no-checks";
 ...
 const RESERVED_BRANCHES = [
     …
+    FAKE_PULL_REQUEST_NO_CHECKS_BRANCH,
 ];
 ...
         listCheckSuites(repo, sha) {
             return settle(() => {
                 findSample(repo);
                 const entry = …;
+                if (entry?.head === FAKE_PULL_REQUEST_NO_CHECKS_BRANCH) {
+                    return [];
+                }
                 return [ … ];
```

Sem isso o estado "sem checks" não existe no emulador e o `/test` não tem o que percorrer.
`RESERVED_BRANCHES` serve para o falso reconhecer o número de uma PR reservada que ainda não está em
memória (`recall`, `:285-291`); as outras branches de estado (`behind`, `conflict`, `checks-failing`)
estão nela, e a nova entra pelo mesmo motivo.

## 7. Front (`apps/app`)

Nenhuma rota, hook, query key ou formulário novo. Três ajustes de leitura de config.

### 7.1 `CardPullRequest.tsx`

- `PullRequestActions` (`:338-344`): passa `requireChecks: pullRequestRequiresChecks(board.config)` para
  `pullRequestActionRefusal`. O botão "Fazer merge" e o motivo de recusa seguem o mesmo caminho de hoje.
- `CardPullRequest` (`:548`) calcula `const requireChecks = pullRequestRequiresChecks(board.config)` e passa
  a `PullRequestDetails` um booleano `checksOptional` (= `!requireChecks`).
- `PullRequestDetails` (`:178-196`):

```tsx
const noHeadChecks =
    checksOptional &&
    headChecks(pullRequest.checks, pullRequest.headSha).length === 0;
…
<h3 className={SUBHEADING_CLASS}>
    {copy.checks.title}
    {pullRequest.checks.length > 0 && !noHeadChecks ? ( …resumo… ) : null}
</h3>
{noHeadChecks ? (
    <p className="text-muted-foreground text-sm">{copy.checks.none}</p>
) : pullRequest.checks.length === 0 ? (
    <p className="text-muted-foreground text-sm">{copy.checks.empty}</p>
) : (
    <ul>…</ul>
)}
```

Com a opção ligada (padrão), o bloco fica idêntico ao de hoje. Com ela desligada e só checks antigos na
lista (webhook atrasado de um commit anterior), o bloco diz "Sem checks", alinhado com a regra do merge.

### 7.2 "Sua vez"

- `cardTurnStatus.ts:74-79`: `options` ganha `requireChecks?: boolean` e repassa para
  `cardTurn(card, { requireChecks: options.requireChecks })`. `yourTurnReason` já cai em `"merge"`.
- `CardTurnBadge.tsx`: prop nova `requireChecks: boolean`, repassada a `cardTurnStatus`.
  Chamadores: `CardRunControls.tsx:104` (`pullRequestRequiresChecks(board.config)`),
  `CardDetailClient.tsx:148` (idem com `board.config`), `BoardListView.tsx:122` (`RowBadges` ganha a prop,
  vinda de `ListCardRow` em `:217`, que tem `config`).
- `CardNextStep.tsx:56,78`: calcula `pullRequestRequiresChecks(config)` uma vez e passa a `cardTurn` e a
  `cardTurnStatus`. A prop `config: Pick<BoardConfig, "stages">` já basta.
- `BoardCardItem.tsx:174`: prop nova `requireChecks: boolean`, usada em `cardTurn(card, { requireChecks })`.
  `BoardColumns.tsx:164` passa `pullRequestRequiresChecks(config)`.

A prop é obrigatória nos componentes (`requireChecks: boolean`), para o `tsc` apontar qualquer lugar que
fique sem ela. Nas funções do contrato ela é opcional com padrão `true` (decisão D3).

### 7.3 Estados

| Tela | Objeto | Estados |
|------|--------|---------|
| Detalhe do card · bloco PR | checks e botão "Fazer merge" | lista com checks (igual), vazia com opção ligada ("Nenhum check concluído ainda", igual), vazia com opção desligada ("Sem checks", novo), check rodando com opção desligada (botão desabilitado, igual) |
| Quadro e lista · badge de vez | "Sua vez: faça o merge" | aparece também sem checks quando a opção está desligada |

Sem tela nova, sem componente novo do design system, sem motion. Direção visual inalterada: o texto
"Sem checks" usa a mesma classe do parágrafo vazio de hoje. As skills de design (`impeccable`, `hallmark`,
`ui-design`) não se aplicam a um texto num bloco existente; não houve busca de referência visual.

## 8. i18n

`packages/internationalization/translations/apps/app/pages/common/boards.ts`, bloco
`cardDetail.pullRequest.checks` (`:1118`):

```diff
 checks: {
     title: "Checks",
     empty: "Nenhum check concluído ainda",
+    none: "Sem checks",
     summary: { … },
```

Nenhum código novo em `apiErrors`.

## 9. Documentação e kit

- `kit/.kanban/board.yml` (`:66-72`), dentro do bloco `pullRequest`, comentado como as outras chaves:

```yaml
      # true: "Fazer merge" só libera com todos os checks da cabeça da PR passando.
      # false: libera também uma PR sem nenhum check (repositório sem CI); check falhando
      # ou ainda rodando continua bloqueando. Mantenha true se o repositório tem CI.
      requireChecks: true
```

  O `board.yml` do kit é modelo, não trecho gerenciado (`kit/README.md:30-33`): não sobe `KIT_VERSION`.
- `docs/board/IMPORT.md:46`: linha nova na tabela, depois de `autoResolveConflicts`:
  `stages[].pullRequest.requireChecks` | `true` | "Com `false`, o board mergeia pelo botão uma PR sem
  nenhum check na cabeça (repositório sem CI). Check com falha ou rodando continua bloqueando, e a proteção
  de branch do GitHub continua valendo."
- `kit/README.md:113-115`: "Duas chaves da etapa" passa a citar também `pullRequest.requireChecks`.
- `docs/board/DECISIONS.md:140`: "com checks passando" passa a "com checks passando (ou sem nenhum check,
  quando a etapa declara `requireChecks: false`)".
- `docs/board/ARCHITECTURE.md:102-105`: incluir `feat/qa-pr-no-checks` na lista de branches do GitHub
  falso.

## 10. Testes

Todos no nível mais barato, sem emulador. Nenhum teste aqui depende de infra.

| Nível | Arquivo | Casos |
|-------|---------|-------|
| unit contrato | `packages/kanban-contract/__tests__/pullRequest.test.ts` (`describe("pullRequestActionRefusal")`, `:584`) | sem a opção, lista vazia → `PULL_REQUEST_CHECKS_NOT_PASSING` (mesmo resultado de hoje); `requireChecks: true`, vazia → idem; `false`, vazia → `null`; `false`, um `in_progress` → `CHECKS_NOT_PASSING`; `false`, uma falha → `CHECKS_NOT_PASSING`; `false`, todos verdes → `null`; `false`, vazia mas rascunho → `NOT_MERGEABLE`; `false`, vazia com `conflict`/`unknown`/`blocked` → `NOT_MERGEABLE`; `false`, só checks de outro `headSha` → `null`; `false` não muda `update_branch`/`resolve_conflicts` |
| unit contrato | `pullRequest.test.ts` (`describe("summarizeChecks")`, `:157`) | o teste de `:167` (`[]` → `pending`) fica como está; um caso para `headChecks` (filtra por `headSha`, devolve tudo com `null`) |
| unit contrato | `packages/kanban-contract/__tests__/run.test.ts` (`describe("cardTurn")`, `:321`) | PR aberta, pronta, sem checks: `none` sem opção e com `requireChecks: true`; `you` com `false`; com check rodando, `none` mesmo com `false` |
| unit contrato | `packages/kanban-contract/__tests__/boardConfig.test.ts` | `requireChecks` ausente → `true`; `false` aceito; não booleano recusado; ajustar os `toEqual` de `:212-217` e `:319-324`, que passam a incluir `requireChecks: true` |
| unit contrato | `boardConfigYaml.test.ts:26-32` | o `toEqual` do bloco `pullRequest` lido do kit passa a incluir `requireChecks: true`. O valor vem do `default` do schema, então o teste quebra no commit do contrato, com ou sem a chave no kit |
| unit contrato | `boardConfig.test.ts` ou `flowSettings.test.ts` | `pullRequestRequiresChecks`: sem etapa de PR → `true`; etapa sem o campo (config crua) → `true`; `false` → `false` |
| unit contrato | `packages/kanban-contract/__tests__/boardConfigDiff.test.ts` (`:80`) | troca de `requireChecks` aparece como `fields: ["pullRequest"]`; campo ausente de um lado e `true` do outro não aparece |
| unit API (mocks) | `apps/api/__tests__/pullRequestActions.test.ts` (`describe("merge")`, `:404`) | board com `requireChecks: false` e `listCheckSuites` → `[]` mergeia (chama `mergePullRequest` com o sha e o método); mesmo board com suíte `in_progress` recusa `PULL_REQUEST_CHECKS_NOT_PASSING`; board padrão com `[]` recusa (caso explícito de "como hoje") |
| unit API | `apps/api/__tests__/githubFakeClient.test.ts` (`:367`, ao lado do caso de checks falhando) | PR em `feat/qa-pr-no-checks` → `listCheckSuites` devolve `[]` |
| componente | `apps/app/__tests__/cardPullRequest.test.tsx` | config com `pullRequest: { requireChecks: false }` e `checks: []`: texto "Sem checks", sem "Nenhum check concluído ainda", "Fazer merge" habilitado; mesma PR com config padrão: texto e botão desabilitado de hoje (já coberto em `:158-173` e `:475`) |
| componente | `apps/app/__tests__/cardTurnBadge.test.tsx` | PR pronta sem checks: badge de vez só com `requireChecks={false}`; os casos existentes passam a mandar `requireChecks` |
| componente | `apps/app/__tests__/cardNextStep.test.tsx` | PR pronta sem checks e config com `requireChecks: false` → próxima ação "faça o merge" |
| componente | `boardListView.test.tsx` e testes que renderizam `BoardCardItem` (`cardPullRequest.test.tsx:585`) | só atualizar props; sem caso novo |

O `apps/api/__tests__/pullRequestActionRoutes.test.ts` não ganha caso: a regra está provada no contrato e
na ação, e o caminho do guard não muda.

## 11. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`, GitHub falso.

Preparação do estado "sem checks":

1. No board `sample-app`, levar um card até a etapa `pr` com a branch `feat/qa-pr-no-checks` (o GitHub
   falso abre a PR sem suíte).
2. Desligar a opção no documento do board guardado no emulador: `config.stages[<pr>].pullRequest.requireChecks = false`
   (PATCH na REST do Firestore emulator com `updateMask`, ou um script `firebase-admin` apontado para o
   emulador). O parse do mapper preserva `false`. Não clicar em "Recarregar configuração", que relê o
   `board.yml` do repositório falso e volta a `true`.

Fluxos:

| # | Fluxo | Esperado |
|---|-------|----------|
| F1 | Detalhe do card, PR em rascunho, opção desligada | bloco Checks diz "Sem checks"; "Fazer merge" desabilitado com o motivo de `PULL_REQUEST_NOT_MERGEABLE` |
| F2 | "Marcar como pronta", opção desligada | "Fazer merge" habilita; badge do card e "próxima ação" dizem que é sua vez de fazer o merge |
| F3 | Confirmar o merge | PR mergeada, card vai para Concluído |
| F4 | Mesmo card com a opção ligada (padrão) | bloco diz "Nenhum check concluído ainda", botão desabilitado, sem "Sua vez" (comportamento de hoje) |
| F5 | Branch `feat/qa-pr-checks-failing` com a opção desligada | "Checks falhando", botão desabilitado com "Os checks da PR ainda não passaram." |
| F6 | Quadro e vista Lista | borda de "Sua vez" e badge no card de F2 |

Temas e viewports: light, dark e mobile no detalhe do card (F1, F2) e no quadro (F6). Papéis: `operator`
vê o botão; `viewer` vê o bloco "Sem checks" e nenhum botão.

Fica 🔒 (exige repositório real): o merge de uma PR de registro de descarte levando o card a Descartados
no idea-lab, e um app que registra suíte sem check run (`listCheckSuites` descarta,
`github-rest-client.ts:551-552`). O primeiro está coberto por código já existente (`settlePullRequest`); o
segundo é o mesmo caminho da lista vazia.

### Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Sem a opção, nada muda**
  Num `board.yml` sem `requireChecks` (ou com `true`), uma PR aberta, pronta e sem nenhum check continua
  com "Fazer merge" desabilitado, e a rota responde 409 `PULL_REQUEST_CHECKS_NOT_PASSING`. O bloco Checks
  segue dizendo "Nenhum check concluído ainda" e o card não mostra "Sua vez". O teste do contrato fixa esse
  resultado para lista vazia sem a opção.

- [ ] **Merge liberado sem checks com `requireChecks: false`**
  Com a opção desligada na etapa de PR, uma PR aberta, fora de rascunho, com `mergeability` `clean` ou
  `behind` e nenhum check no commit da cabeça pode ser mergeada pelo botão. A rota responde 200, o GitHub
  recebe o merge com o sha esperado e o método da etapa, e o card vai para Concluído. Um segundo clique
  durante o merge fica bloqueado pelo `isPending`, como hoje.

- [ ] **Check rodando ou com falha continua bloqueando**
  Com a opção desligada, basta um check da cabeça em andamento (suíte `in_progress` ou commit status
  pendente) ou com falha para o botão ficar desabilitado. A rota responde 409
  `PULL_REQUEST_CHECKS_NOT_PASSING` com a mensagem "Os checks da PR ainda não passaram.". Checks todos
  verdes liberam como hoje.

- [ ] **Rascunho, conflito e bloqueio continuam recusando**
  Com a opção desligada e sem checks, PR em rascunho ou com `mergeability` `conflict`, `unknown` ou
  `blocked` continua recusada com `PULL_REQUEST_NOT_MERGEABLE`. Proteção de branch que exige checks no
  GitHub chega como `blocked` e o board recusa igual.

- [ ] **Mesma regra na rota, no botão e no "Sua vez"**
  Para a mesma PR e a mesma config, a rota, o botão "Fazer merge" e o "Sua vez" (badge do card, próxima
  ação no detalhe e borda no quadro) dão a mesma resposta. Uma PR sem checks com a opção desligada mostra
  "Sua vez: faça o merge" nos três lugares; com a opção ligada, em nenhum.

- [ ] **Bloco Checks diz "Sem checks"**
  Com a opção desligada e nenhum check na cabeça, o bloco Checks do detalhe do card mostra "Sem checks",
  sem resumo no título. Com a opção ligada e a lista vazia, o texto é "Nenhum check concluído ainda". Com
  checks na lista, a lista e o resumo aparecem como hoje, nos temas claro e escuro e no mobile.

- [ ] **Check de commit anterior não conta**
  Com a opção desligada, um check gravado de um commit anterior ao da cabeça (webhook atrasado) não impede
  o merge nem aparece como resumo; o bloco diz "Sem checks". O filtro é o mesmo `headSha` que o resumo já
  usa.

- [ ] **PR de registro de descarte segue a mesma regra**
  Quando `discard.via` é a etapa de PR, a PR aberta para registrar o descarte libera o merge sem checks com
  a opção desligada, e o merge leva o card a Descartados. Não existe caso especial para o descarte.

- [ ] **Validação do `board.yml`**
  `requireChecks` aceita só booleano; outro tipo recusa o `board.yml` na importação ou na recarga, como as
  outras chaves do bloco. A chave só tem efeito no bloco `pullRequest` da etapa de PR.

- [ ] **Troca registrada na recarga**
  Recarregar a configuração com `requireChecks` trocado registra a etapa de PR como alterada
  (`fields: ["pullRequest"]`) na linha do tempo do board. Uma config guardada antes do campo existir não
  gera alteração falsa na primeira recarga.

- [ ] **Papéis**
  `operator` ou acima vê e usa o botão; `viewer` vê o bloco Checks com "Sem checks" e nenhum botão de
  ação. Chamada direta à rota de merge por `viewer` continua recusada pelo guard, independente da opção.

- [ ] **Documentação**
  `docs/board/IMPORT.md` lista `stages[].pullRequest.requireChecks` com padrão `true` e o risco de
  desligar em repositório com CI; `kit/.kanban/board.yml` traz a chave comentada no bloco `pullRequest`.

## 12. Decisões tomadas sem você

| # | Decisão | Regra | Produto? |
|---|---------|-------|----------|
| D1 | A opção fica em `stages[].pullRequest.requireChecks`, junto de `mergeMethod`, padrão `true`. | `spec` | sim |
| D2 | `summarizeChecks` não ganha estado `none`; a distinção fica no chamador, com `headChecks` exportado. Um estado novo mudaria o DTO, dois mapas tipados, duas árvores de i18n e o teste de lista vazia, e diria "sem checks" no intervalo entre push e suíte num repositório com CI. | `least_impact` | não |
| D3 | `requireChecks` é opcional (padrão `true`) em `pullRequestActionRefusal` e `cardTurn`, para não tocar `autoConflictHead` nem os testes atuais; nos componentes do app a prop é obrigatória, para o `tsc` apontar todo lugar que decide "Sua vez". | `least_impact` | não |
| D4 | Helper `pullRequestRequiresChecks(config)` com `?? true`, como `autoResolvesConflicts` faz, para cobrir config guardada que o parse atual recusa. | `repo_pattern` | não |
| D5 | Texto exato "Sem checks", numa chave nova `cardDetail.pullRequest.checks.none`, no lugar de "Nenhum check concluído ainda" só quando a opção está desligada e não há check na cabeça. | `spec` | sim |
| D6 | A linha da PR no card do quadro (ponto e `sr-only` "checks pendentes") fica como está; só a borda de "Sua vez" muda ali. A spec limita o texto novo ao bloco Checks. | `spec` | sim |
| D7 | O GitHub falso ganha a branch `feat/qa-pr-no-checks` sem suítes, e o QA desliga a opção no documento do board no emulador. Uma amostra de repositório inteira com a opção desligada daria mais trabalho sem provar mais. | `least_impact` | não |
| D8 | Sem override na tela de Configuração e sem mudar o `.kanban/board.yml` deste repositório, que tem CI. | `spec` | não |
| D9 | `boardConfigDiff` compara `requireChecks ?? true` para não gerar alteração falsa na primeira recarga de um board antigo. | `least_impact` | não |
| D10 | Sem bump de `KIT_VERSION`: o `board.yml` do kit é modelo, não trecho gerenciado. | `repo_pattern` | não |

## 13. Perguntas em aberto

Nenhuma. A única pergunta da spec (bloco da etapa ou topo do `board.yml`) veio decidida: bloco da etapa
(D1).

## 14. Blueprint: ordem de implementação e commits

1. `feat(kanban-contract): let the pull request stage merge without checks`
   `boardConfig.ts` (campo + `pullRequestRequiresChecks`), `pullRequest.ts` (`headChecks`, `mergeRefusal`,
   `pullRequestActionRefusal`), `run.ts` (`cardTurn`) e os testes do contrato (`pullRequest`, `run`,
   `boardConfig`, `boardConfigYaml`).
2. `feat(kanban-contract): report a requireChecks change on reload`
   `boardConfigDiff.ts` + `boardConfigDiff.test.ts`.
3. `feat(api): pass requireChecks to the pull request merge`
   `pull-request-actions.ts` + casos em `pullRequestActions.test.ts`.
4. `test(api): add a fake pull request branch without checks`
   `github-fake-client.ts` + `githubFakeClient.test.ts`.
5. `feat(app): follow requireChecks on the merge button and the turn badge`
   `CardPullRequest.tsx`, `cardTurnStatus.ts`, `CardTurnBadge.tsx`, `CardNextStep.tsx`, `BoardCardItem.tsx`,
   `BoardColumns.tsx`, `BoardListView.tsx`, `CardRunControls.tsx`, `CardDetailClient.tsx` + testes de
   componente.
6. `feat(internationalization): add the no checks label`
   `boards.ts` (`checks.none`). Como o app lê a chave, o `typecheck` do app só passa com ela; se o revisor
   preferir commits que compilam sozinhos, a chave sobe antes do passo 5.
7. `docs(kit): document requireChecks in the board template` e `docs(board): …` para `kit/.kanban/board.yml`,
   `kit/README.md`, `docs/board/IMPORT.md`, `DECISIONS.md`, `ARCHITECTURE.md`.
8. `docs(features): pr-merge-without-checks`.

Nota: `boardConfigYaml.test.ts` lê `kit/.kanban/board.yml` (`:8`), mas o `requireChecks: true` que ele
passa a esperar vem do `default` do schema. Acrescentar a chave comentada ao kit no passo 7 não muda o
resultado do teste.

Env nova: nenhuma.

## 15. Pós-entrega

- Nenhuma variável, índice, regra ou webhook.
- Rollback: reverter os commits. Um `board.yml` que já declare `requireChecks` continua válido no schema
  antigo, porque `stagePullRequestSchema` é um `z.object` sem `.strict()` e descarta a chave desconhecida;
  o board volta ao comportamento de hoje.
- Repositório importado que quiser usar: acrescentar `requireChecks: false` ao bloco `pullRequest` do
  `.kanban/board.yml` e clicar em "Recarregar configuração". No idea-lab, isso permite apagar o workflow
  `check` criado só para destravar o botão (decisão do dono daquele repositório, fora desta tarefa).
