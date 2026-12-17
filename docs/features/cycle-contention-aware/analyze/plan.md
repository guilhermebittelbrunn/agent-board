# Plano: o ciclo não roda junto duas specs que mexem nos mesmos arquivos

- Spec: [`specs/features/cycle-contention-aware.md`](../../../../specs/features/cycle-contention-aware.md)
- Branch: `feat/cycle-contention-aware`
- Modo: board, dentro de um ciclo. Nenhuma pergunta ficou aberta; as decisões estão na seção 12.

## 1. Contexto

### 1.1 Problema e valor

O ciclo do board aceita concorrência 1 ou 2 (`packages/kanban-contract/src/cycle.ts:43-48`). Com 2, o
`advanceCycle` preenche as vagas com os primeiros itens `pending` na ordem do ciclo, sem olhar o que cada
spec altera (`cycle.ts:206-221`). O frontmatter das specs já declara `contends_on`, mas o parser do board
descarta o campo (`packages/kanban-contract/src/specFrontmatter.ts:3-8` e `:154-162`). Duas specs que
mexem no mesmo arquivo rodam em paralelo, e a segunda a chegar na base gasta uma etapa de resolução de
conflito ou volta para a pessoa.

O `/cycle` local já resolve isso por regra (`.claude/cycle-policy.md:157`, `.claude/commands/cycle.md:97`):
lote só com `contends_on` disjunto. Esta tarefa leva a mesma regra para o ciclo do board.

### 1.2 Corte de MVP (da spec, sem mudança)

1. O parser do contrato lê `contends_on` como lista de caminhos; ausente vale lista vazia.
2. Quando abre uma vaga, o ciclo escolhe o primeiro item pendente cujos arquivos não cruzam com os dos
   itens em andamento. Sem candidato, a vaga espera.
3. A tela do ciclo mostra, no item que espera, com qual spec ele disputa arquivos.
4. Com concorrência 1, nada muda.

### 1.3 Fora de escopo

- Inferir arquivos pelo plano do `/analyze` quando a spec não declara `contends_on`.
- Aplicar a regra a disparos manuais fora de ciclo.
- Glob, diretório como prefixo ou comparação sem diferenciar maiúsculas. A comparação é igualdade exata
  depois de normalizar (seção 12, D2).
- Contenção com itens que já saíram do ciclo mas ainda não foram para a base (`done` com `until: testing`,
  `waiting_input`). Só conta item `running` (seção 13, R2).
- Aviso de contenção na tela Novo ciclo. O aviso de dependência que existe lá
  (`CycleDependencyWarnings.tsx`) fica como está.

### 1.4 Apps impactados

| Camada | O que muda |
|--------|------------|
| `packages/kanban-contract` | `contendsOn` no `SpecFrontmatter` e no `CycleItemState`; normalização de caminho; escolha das vagas (`pickCycleStarts`) e motivo de espera (`cycleContentions`), ambos puros |
| `packages/sdk` | `contendsOn` em `CardSpecDTO` e em `CycleItemDTO` |
| `apps/api` | sync do backlog e aprovação de rascunho gravam `contendsOn` no card; o item do ciclo copia `contendsOn` do card na criação; `hasIdleSlot` passa a considerar contenção; mapper do ciclo e do card leem o campo; spec de amostra do emulador ganha `contends_on` |
| `apps/app` | linha de espera na tabela de andamento do ciclo |
| `packages/internationalization` | uma chave em `cycles.detail.progress` |
| Docs | `docs/board/ARCHITECTURE.md` (documentos `card` e `cycle`) e `specs/README.md` (o que o board faz com `contends_on`) |

Guard: nenhuma rota nova. As rotas do ciclo continuam com `requireBoardApi("view")` no `GET`
(`apps/api/app/(routes)/boards/[id]/cycles/[cycleId]/route.ts:13-14`) e o papel que já exigem para criar.

### 1.5 Fontes

A spec e o código citado. Não há card do ClickUp, wiki, Figma nem print. Não houve referência visual da
Uizze (o MCP não está ligado); a linha nova segue o padrão de texto secundário da própria tabela.

## 2. Dados (Firestore)

### 2.1 Documentos

Nenhuma coleção nova. Dois campos novos, ambos `string[]`, nunca `null`:

| Documento | Campo | Default | Origem |
|-----------|-------|---------|--------|
| `card` | `spec.contendsOn` | `[]` | `contends_on` da spec, lido no sync do backlog (`card-sync.ts:103-115`) ou na aprovação do rascunho (`spec-draft.ts:347-353`) |
| `cycle` | `items[].contendsOn` | `[]` | cópia de `card.spec.contendsOn` quando o ciclo é criado (`newItem`, `apps/api/(shared)/lib/orchestrator/cycle.ts:133-141`) |

Os caminhos já chegam normalizados pelo parser (sem espaço nas pontas, sem `./` no início, sem `/` no fim,
sem `//` repetido), sem repetição e com no máximo 20 entradas (`MAX_SPEC_CONTENDS_ON`). O template das
specs pede de 0 a 3 (`specs/reference/TEMPLATE.md:11`); o teto só protege o tamanho do documento.

`cycleItemsDocument` espalha o item inteiro (`cycle.mapper.ts:161-166`), então o campo novo é gravado sem
mudar o repositório. `toItem` (`cycle.mapper.ts:136-155`) e o mapper do card (`card.mapper.ts:567-573`)
leem com `stringList`, que devolve `[]` para documento antigo ou malformado.

### 2.2 Snapshot na criação do ciclo

O `advanceCycle` roda dentro da transação de `applyAdvance`, que lê só o documento do ciclo e o do board
(`cycle.repository.ts:204-243`). Ler os cards ali custaria uma consulta por avanço, dentro de uma
transação. Com o snapshot no item, a escolha da vaga continua pura e com as mesmas leituras de hoje. O
custo é que uma mudança de `contends_on` depois de o ciclo começar não vale para aquele ciclo; vale para
o próximo.

### 2.3 Consultas e leituras

Nenhuma consulta nova e nenhuma leitura extra. A tela deriva o motivo de espera dos itens que o
`GET .../cycles/[cycleId]` já devolve. Não há índice novo.

Um efeito de leitura que esta tarefa evita: `reconcileCycle` chama `advance` sempre que `hasIdleSlot` diz
que há vaga livre e item pendente (`cycle.ts:473-479`). Com contenção, uma vaga pode ficar livre de
propósito. Se `hasIdleSlot` continuasse contando só a vaga, cada `GET` da tela rodaria uma transação de
avanço que não inicia nada e ainda sobe a `revision` do board (`bumpBoardInTransaction`,
`cycle.repository.ts:237-243`), o que invalida a leitura por diferença da lista de cards
(`firestore-read-budget`). Por isso `hasIdleSlot` passa a perguntar à mesma função que escolhe as vagas.

### 2.4 Dados existentes

Cards sincronizados antes do deploy não têm `spec.contendsOn` e leem `[]`. Eles ganham o campo no próximo
"Sincronizar backlog", porque `sameFields` (`card-sync.ts:210-219`) passa a comparar `contendsOn` como já
compara `dependsOn`; sem isso, um card com o mesmo `sha` ficaria sem o campo até a spec mudar. Ciclos já
criados leem `[]` em todos os itens e se comportam como hoje.

## 3. Contrato

### 3.1 `@repo/kanban-contract`

`specFrontmatter.ts`:

```ts
export const MAX_SPEC_CONTENDS_ON = 20;

export type SpecFrontmatter = {
    id: string;
    title: string | null;
    status: string;
    dependsOn: string[];
    contendsOn: string[];
};

/** Trims, drops a leading `./`, a trailing `/` and repeated slashes; `""` when nothing is left. */
export function normalizeContendedPath(path: string): string;
```

`cycle.ts`:

```ts
export type CycleItemState = {
    slug: string;
    status: CycleItemStatus;
    code: string | null;
    startedAt: string | null;
    endedAt: string | null;
    /** Files the spec changes, copied from its frontmatter when the cycle was created. */
    contendsOn: string[];
};

/** The pending items that take the free slots, in cycle order, skipping one whose files cross a busy item's. */
export function pickCycleStarts<Item extends CycleItemState>(
    items: readonly Item[],
    slots: number
): string[];

export type CycleContention = {
    slug: string;
    /** Running items that change a file this one changes, in cycle order. */
    with: string[];
};

/** Pending items held back by a running one; empty with concurrency 1, where the order alone decides. */
export function cycleContentions(
    cycle: Pick<CycleState, "options" | "items">
): CycleContention[];
```

`advanceCycle` troca o `map` de `cycle.ts:213-221` por `pickCycleStarts(settled.items, slots)` e marca
`running` os slugs devolvidos. A ordem de `start` continua a ordem do ciclo.

### 3.2 `@repo/sdk`

```ts
// packages/sdk/src/types/board/card.ts
export type CardSpecDTO = {
    path: string;
    sha: string;
    status: string;
    ref: string | null;
    dependsOn: string[];
    contendsOn: string[];
};

// packages/sdk/src/types/board/cycle.ts
export type CycleItemDTO = {
    slug: string;
    title: string;
    status: CycleItemStatus;
    code: string | null;
    startedAt: string | null;
    endedAt: string | null;
    /** Files the spec changes, as read when the cycle was created. */
    contendsOn: string[];
};
```

Nenhuma action nova. Quem quebra no typecheck: fixtures de teste que montam `CardSpecDTO`, `CycleItemDTO`
ou `CycleItemState` à mão (`apps/app/__tests__/runCardFixtures.ts:56`, `cycleProgress.test.ts`,
`apps/api/__tests__/cardSync.test.ts`, `cycleReconcile.test.ts:80-91`, `boardCyclesRoutes.test.ts`,
`packages/kanban-contract/__tests__/cycle.test.ts:53-69`, `specFrontmatter.test.ts:45` e `:71`). Todas
ganham `contendsOn: []`.

## 4. API

### 4.1 Rotas

Nenhuma rota nova nem alterada no contrato HTTP. `GET /boards/:id/cycles` e `GET /boards/:id/cycles/:cycleId`
passam a devolver `contendsOn` em cada item porque `toCycleDTO` espalha o item (`cycle.mapper.ts:225`).

### 4.2 Validação

Não há entrada nova de pessoa. `contends_on` vem do arquivo da spec no repositório e passa pelo parser,
que aceita só lista de textos não vazios (mesma regra de `depends_on`, `specFrontmatter.ts:72-79`),
normaliza, remove repetidos e corta em 20.

### 4.3 Persistência

| Arquivo | Mudança |
|---------|---------|
| `apps/api/(shared)/lib/card-sync.ts` | `BacklogSpec.contendsOn`; `readSpecFile` copia do parser (e `[]` quando o frontmatter não abre); `syncedFields` grava em `spec`; `sameFields` compara `contendsOn` |
| `apps/api/(shared)/lib/spec-draft.ts` | o patch de aprovação grava `contendsOn: parsed.spec.contendsOn` ao lado de `dependsOn` (`:352`) |
| `apps/api/(shared)/mappers/card.mapper.ts` | `contendsOn: stringList(spec.contendsOn)` |
| `apps/api/(shared)/mappers/cycle.mapper.ts` | `toItem` lê `contendsOn` com uma lista de textos (`[]` quando ausente) |
| `apps/api/(shared)/lib/orchestrator/cycle.ts` | `newItem` copia `card.spec.contendsOn`; `hasIdleSlot` usa `pickCycleStarts` |
| `apps/api/(shared)/lib/github/github-sample-repositories.ts` | `contends_on` em `search-cards` e `keyboard-shortcuts` (mesmo arquivo, um deles escrito com `./` na frente), para o emulador produzir a espera |

### 4.4 Erros

Nenhum `error.code` novo. Nenhuma entrada em `apiErrors`.

## 5. Front-end

### 5.1 Rotas

Nenhuma rota nova. Muda a tela do ciclo
(`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx:181-185`),
que já monta a tabela com `cycleProgress(detail.cycle, detail.cards, stages)`.

### 5.2 Dados

Nenhum hook novo nem `queryKey` novo. `useFindBoardCycleById` já traz `cycle.items`. O motivo de espera é
derivado no cliente com `cycleContentions(cycle)` do contrato, a mesma regra que o orquestrador usa para
escolher as vagas.

### 5.3 Tela

`Tela · item do ciclo que espera · estados: carregando (PageSkeleton existente), vazio (sem item pendente
em contenção: nada muda), erro (LoadErrorState existente), cheio (linha "Espera por …" abaixo do selo do
item)`.

- `cycleProgress.ts`: `CycleProgressRow` ganha `waitsFor: string[]` (títulos dos itens em andamento com
  quem disputa arquivos, na ordem do ciclo; `[]` quando não espera por contenção). A função recebe
  `Pick<CycleDTO, "items" | "options">`.
- `CycleProgressTable.tsx`: abaixo do `Badge` do item (`:153-162`), quando `row.waitsFor.length > 0`, um
  `<p className="mt-1 text-pretty text-muted-foreground text-xs">` com
  `fillMessage(progressCopy.contention, { list: row.waitsFor.join(", ") })`.
- Reutiliza `Badge`, `fillMessage` e as classes da própria tabela (`text-muted-foreground text-xs`, como
  em `reworkLoop`, `:76`). Sem componente novo, sem ícone, sem cor nova. Direção visual da
  `design-overhaul` mantida.
- Sem motion: a linha aparece e some com o refetch da tela (`cycleRefetch.ts`), sem transição.

### 5.4 i18n e a11y

Uma chave em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, bloco
`cycles.detail.progress` (`:780-789`):

```ts
contention: "Espera por {list}: mexem nos mesmos arquivos.",
```

O texto é parágrafo comum dentro do `<th scope="row">`, então o leitor de tela lê junto com o nome da
tarefa e o status. Não precisa de `aria-label`.

## 6. Autorização e segurança

Nada muda no acesso: quem vê o ciclo (`view`) passa a ver também os caminhos que as specs declaram, e
esses caminhos já estão no repositório que a pessoa vê. O parser trata o frontmatter como dado, com as
mesmas proteções de hoje (chave duplicada recusada, tag desconhecida recusada, orçamento de alias do
`yaml`, `specFrontmatter.ts:99-113`). O teto de 20 caminhos limita o tamanho que um arquivo de spec põe no
documento do card e do ciclo.

## 7. Testes (Vitest)

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Função pura | `packages/kanban-contract/__tests__/specFrontmatter.test.ts` | `contends_on` ausente vira `[]`; lista com valor não texto vira `[]`; texto solto vira `[]`; `./a/b.ts`, ` a/b.ts `, `a//b.ts` viram `a/b.ts`; caminho que normaliza para vazio sai; repetidos saem; corte em 20; o teste que lê todas as specs do repositório continua passando (a própria `cycle-contention-aware.md` tem `contends_on` com parênteses e colchetes) |
| Função pura | `packages/kanban-contract/__tests__/cycle.test.ts` | cenário da spec: A e B com o mesmo arquivo, C livre, concorrência 2 → começam A e C; A termina → começa B. Sem candidato: B pendente e A rodando com vaga livre → `start` vazio e o ciclo não termina. Concorrência 1 com itens que disputam arquivos → mesma sequência de hoje. Itens sem `contendsOn` → mesma sequência de hoje. Dois pendentes que disputam entre si e nenhum rodando → começa só o primeiro. `pickCycleStarts` com `slots = 0` devolve `[]`. `cycleContentions`: só com concorrência 2, só para `pending`, só contra `running`, `with` na ordem do ciclo |
| Mapper | `apps/api/__tests__/cycleMapper.test.ts` | `toItem` lê `contendsOn` e devolve `[]` para item sem o campo ou com valor malformado |
| Função da API | `apps/api/__tests__/cardSync.test.ts` | `contendsOn` vai para `card.spec`; card com o mesmo `sha` e sem `contendsOn` gravado é atualizado (não conta como `unchanged`) |
| Função da API | `apps/api/__tests__/specDraft.test.ts` | a aprovação do rascunho grava `contendsOn` do frontmatter |
| Função da API com `vi.mock` | `apps/api/__tests__/cycleReconcile.test.ts` | ciclo `running`, concorrência 2, um item rodando e o único pendente disputando arquivo com ele → `reconcileCycle` devolve `false` e não chama `applyAdvance` |
| Rota com `vi.mock` | `apps/api/__tests__/boardCyclesRoutes.test.ts` | `POST .../cycles` grava em cada item o `contendsOn` do card; com três cards (os dois primeiros com o mesmo arquivo) e concorrência 2, dispara o primeiro e o terceiro |
| Função do app | `apps/app/__tests__/cycleProgress.test.ts` | `waitsFor` traz o título do item em andamento; `[]` com concorrência 1 e para item sem contenção |
| Componente | `apps/app/__tests__/cycleDetailClient.test.tsx` | a linha "Espera por …" aparece no item que espera e não aparece nos outros |

Nenhum teste de emulador: não há consulta nova, índice nem regra do Firestore. O campo é gravado pelo
mesmo `cycleItemsDocument` que os testes de emulador do ciclo já cobrem.

## 8. O que o `/test` percorre

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`, board do `sample-app` (backlog em
`github-sample-repositories.ts`), executor fake.

1. Sincronizar o backlog. `search-cards` e `keyboard-shortcuts` declaram o mesmo arquivo; `dark-theme`
   não declara nada.
2. Novo ciclo com `search-cards`, `keyboard-shortcuts` e `dark-theme`, nessa ordem, "até 2 ao mesmo
   tempo". Esperado: `search-cards` e `dark-theme` rodando; `keyboard-shortcuts` em "Aguardando a vez" com
   a linha "Espera por Busca por texto nos cards: mexem nos mesmos arquivos."
3. Quando `search-cards` sai do ciclo, `keyboard-shortcuts` começa e a linha some.
4. Repetir com "uma por vez": a ordem é 1, 2, 3 e nenhuma linha de espera aparece.
5. Ciclo pausado com o item em espera: a linha continua (o item continua impedido pelo arquivo).
6. Temas claro e escuro; viewport de 390 px (a tabela rola dentro da própria caixa e a linha quebra sem
   empurrar a coluna).

Se o executor fake terminar as etapas rápido demais para ver o passo 2, pausar o ciclo logo depois de
criar deixa o estado parado na tela.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **O parser lê `contends_on`**
  `parseSpecFrontmatter` devolve `contendsOn` com os caminhos da spec, sem espaço nas pontas, sem `./` no
  início, sem `/` no fim e sem barra repetida. Sem o campo, com valor que não é lista ou com algum item
  que não é texto, devolve `[]`. Caminhos repetidos depois da normalização aparecem uma vez, e a lista
  para em 20.

- [ ] **O card guarda `contends_on` da spec**
  Depois de "Sincronizar backlog", o card de cada spec tem `spec.contendsOn` igual ao frontmatter
  normalizado. Um card sincronizado antes da mudança, com o mesmo `sha`, é regravado no próximo sync e
  passa a ter o campo. Aprovar um rascunho de spec grava o `contendsOn` do arquivo aprovado.

- [ ] **O item do ciclo copia os arquivos do card**
  Ao criar um ciclo, cada item guarda o `contendsOn` do card naquele momento. Mudar a spec depois não muda
  o ciclo que já existe. Ciclos criados antes da mudança leem `[]` e rodam como antes.

- [ ] **A vaga pula a spec que disputa arquivo**
  Com concorrência 2, ao abrir uma vaga o ciclo inicia o primeiro item pendente cujos arquivos não cruzam
  com os dos itens `running` nem com os que começam no mesmo avanço. Com A e B declarando o mesmo arquivo
  e C livre, começam A e C; B começa quando A sai do ciclo, por qualquer resultado (`done`, `failed`,
  `waiting_input`, `skipped`, `stopped`).

- [ ] **Sem candidata, a vaga espera**
  Se todos os pendentes disputam arquivo com algum item rodando, nenhum começa e o ciclo não termina. Ler
  a tela do ciclo nesse estado não dispara avanço nem escrita no Firestore (`reconcileCycle` devolve
  `false`).

- [ ] **Concorrência 1 não muda**
  Com uma vaga, os itens rodam na ordem do ciclo, um por vez, declarem ou não os mesmos arquivos, e a tela
  não mostra linha de espera.

- [ ] **Spec sem `contends_on` continua paralelizável**
  Item com `contendsOn` vazio nunca espera por contenção e nunca impede outro item.

- [ ] **A tela mostra com quem o item disputa arquivos**
  Na tabela "Andamento", o item pendente impedido por um item rodando mostra, abaixo do selo, "Espera por
  <título>: mexem nos mesmos arquivos." com os títulos separados por vírgula quando há mais de um. A linha
  some quando o item começa. Item pendente sem contenção, item rodando e item que já saiu do ciclo não
  mostram a linha. Vale nos temas claro e escuro e em 390 px.

## 10. Blueprint técnico

### 10.1 Contrato: `specFrontmatter.ts`

```ts
export const MAX_SPEC_CONTENDS_ON = 20;

export function normalizeContendedPath(path: string): string {
    let normalized = path.trim().replace(/\/{2,}/g, "/");
    while (normalized.startsWith("./")) {
        normalized = normalized.slice(2);
    }
    return normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
}

function contendsOnOf(value: unknown): string[] {
    const paths = textListOf(value)
        .map(normalizeContendedPath)
        .filter((path) => path.length > 0);
    return [...new Set(paths)].slice(0, MAX_SPEC_CONTENDS_ON);
}
```

`dependsOnOf` vira `textListOf` (mesma regra: lista de textos ou `[]`) e é usada pelos dois campos. No
retorno de `parseSpecFrontmatter`: `contendsOn: contendsOnOf(record.contends_on)`.

### 10.2 Contrato: `cycle.ts`

```ts
const crosses = (a: readonly string[], b: readonly string[]): boolean =>
    a.length > 0 && b.length > 0 && a.some((path) => b.includes(path));

export function pickCycleStarts<Item extends CycleItemState>(
    items: readonly Item[],
    slots: number
): string[] {
    const busy = items.filter((item) => item.status === "running");
    const start: string[] = [];
    for (const item of items) {
        if (start.length >= slots) {
            break;
        }
        if (
            item.status !== "pending" ||
            busy.some((other) => crosses(item.contendsOn, other.contendsOn))
        ) {
            continue;
        }
        busy.push(item);
        start.push(item.slug);
    }
    return start;
}

export function cycleContentions(
    cycle: Pick<CycleState, "options" | "items">
): CycleContention[] {
    if (cycle.options.concurrency === 1) {
        return [];
    }
    const running = cycle.items.filter((item) => item.status === "running");
    return cycle.items.flatMap((item) => {
        if (item.status !== "pending") {
            return [];
        }
        const holders = running.filter((other) =>
            crosses(item.contendsOn, other.contendsOn)
        );
        return holders.length === 0
            ? []
            : [{ slug: item.slug, with: holders.map((other) => other.slug) }];
    });
}
```

Em `advanceCycle`, no lugar de `cycle.ts:206-221`:

```diff
-    const start: string[] = [];
-    const items = settled.items.map((item) => {
-        if (slots === 0 || item.status !== "pending") {
-            return item;
-        }
-        slots -= 1;
-        start.push(item.slug);
-        return { ...item, status: "running" as const, startedAt: at };
-    });
+    const start = pickCycleStarts(settled.items, slots);
+    const items = settled.items.map((item) =>
+        start.includes(item.slug)
+            ? { ...item, status: "running" as const, startedAt: at }
+            : item
+    );
```

`slots` deixa de ser `let`. Com concorrência 1, `pickCycleStarts` só recebe `slots = 1` quando nada está
`running`, então `busy` começa vazio e o primeiro pendente sempre entra: a sequência é a de hoje.

### 10.3 SDK

Os dois campos da seção 3.2. Nada mais.

### 10.4 API

```diff
 // apps/api/(shared)/lib/orchestrator/cycle.ts
 const newItem = (card: CardRecord): CycleItemRecord => ({
     slug: card.slug,
     cardId: card.id,
     title: card.title,
     status: "pending",
     code: null,
     startedAt: null,
     endedAt: null,
+    contendsOn: card.spec.contendsOn,
 });
@@
 function hasIdleSlot(cycle: CycleRecord): boolean {
     const running = cycle.items.filter(
         (item) => item.status === "running"
     ).length;
-    return (
-        cycle.items.some((item) => item.status === "pending") &&
-        running < cycle.options.concurrency
-    );
+    const slots = cycle.options.concurrency - running;
+    return slots > 0 && pickCycleStarts(cycle.items, slots).length > 0;
 }
```

O comentário de `hasIdleSlot` (`cycle.ts:483-486`) ganha a regra: uma vaga livre ao lado de pendentes que
disputam arquivo com um item rodando é espera, não avanço perdido.

```diff
 // apps/api/(shared)/mappers/cycle.mapper.ts, toItem
         startedAt: instantOrNull(item.startedAt),
         endedAt: instantOrNull(item.endedAt),
+        contendsOn: textList(item.contendsOn),
```

`textList` é um helper local igual ao `stringList` do `card.mapper.ts:369` (o mapper do ciclo não importa
do mapper do card hoje; se o `desenvolvedor` preferir exportar o de lá, também serve).

```diff
 // apps/api/(shared)/mappers/card.mapper.ts
                 dependsOn: stringList(spec.dependsOn),
+                contendsOn: stringList(spec.contendsOn),
```

```diff
 // apps/api/(shared)/lib/card-sync.ts
 export type BacklogSpec = {
     ...
     dependsOn: string[];
+    contendsOn: string[];
     frontmatterError: SpecFrontmatterError | null;
 };
 // readSpecFile: `contendsOn: []` no ramo de erro; `contendsOn` do parser no ramo ok
 // syncedFields: spec.contendsOn = spec.contendsOn
 // sameFields:
         JSON.stringify(card.spec.dependsOn) ===
             JSON.stringify(fields.spec.dependsOn) &&
+        JSON.stringify(card.spec.contendsOn) ===
+            JSON.stringify(fields.spec.contendsOn) &&
```

```diff
 // apps/api/(shared)/lib/spec-draft.ts (aprovação)
                 dependsOn: parsed.spec.dependsOn,
+                contendsOn: parsed.spec.contendsOn,
```

O card criado como rascunho (`spec-draft.ts:216-221`) não grava `dependsOn` nem `contendsOn`; o mapper lê
`[]`. Fica assim.

Amostra do emulador (`github-sample-repositories.ts`):

```diff
 const SEARCH_CARDS_SPEC = `---
 id: search-cards
 title: Busca por texto nos cards
 status: approved
+contends_on: ["apps/app/board/Board.tsx"]
 ---
@@
 const KEYBOARD_SHORTCUTS_SPEC = `---
 id: keyboard-shortcuts
 status: approved
+contends_on: ["./apps/app/board/Board.tsx"]
 ---
```

O comentário acima de `SAMPLE_BACKLOG_FILES` (`:279-284`) ganha "duas que disputam o mesmo arquivo".

### 10.5 App

```diff
 // (components)/cycleProgress.ts
+import { cycleContentions } from "@repo/kanban-contract";
 export type CycleProgressRow = {
     slug: string;
     title: string;
     position: number;
     status: CycleItemStatus;
     cells: CycleProgressCell[];
+    /** Titles of the running items this pending one shares a file with. */
+    waitsFor: string[];
 };
@@
 export function cycleProgress(
-    cycle: Pick<CycleDTO, "items">,
+    cycle: Pick<CycleDTO, "items" | "options">,
     cards: readonly CardDTO[],
     stages: readonly Stage[]
 ): CycleProgressRow[] {
     const bySlug = new Map(cards.map((card) => [card.slug, card]));
+    const titles = new Map(cycle.items.map((item) => [item.slug, item.title]));
+    const waits = new Map(
+        cycleContentions(cycle).map((entry) => [
+            entry.slug,
+            entry.with.map((slug) => titles.get(slug) ?? slug),
+        ])
+    );
     return cycle.items.map((item, index) => ({
         ...
         cells: cellsOf(bySlug.get(item.slug), stages),
+        waitsFor: waits.get(item.slug) ?? [],
     }));
 }
```

```diff
 // (components)/CycleProgressTable.tsx, depois do <Badge> do item
+                                    {row.waitsFor.length > 0 ? (
+                                        <p className="mt-1 text-pretty text-muted-foreground text-xs">
+                                            {fillMessage(progressCopy.contention, {
+                                                list: row.waitsFor.join(", "),
+                                            })}
+                                        </p>
+                                    ) : null}
```

### 10.6 i18n

```diff
 progress: {
     ...
     reworkLoop: "volta {loop}",
     queuedHint: "O andamento aparece quando o ciclo começar.",
+    contention: "Espera por {list}: mexem nos mesmos arquivos.",
 },
```

### 10.7 Docs

- `docs/board/ARCHITECTURE.md:126`: o `card` guarda em `spec` também `dependsOn` e `contendsOn`.
- `docs/board/ARCHITECTURE.md:133`: os itens do `cycle` guardam `contendsOn` copiado do card na criação;
  com concorrência 2, uma vaga só recebe item cujos arquivos não cruzam com os de um item rodando.
- `specs/README.md:38`: o comentário de `contends_on` diz que o ciclo do board também usa o campo.

### 10.8 Ordem de implementação e commits

1. `feat(kanban-contract): read contends_on and skip contended items in the cycle`: parser, tipos,
   `pickCycleStarts`, `cycleContentions`, `advanceCycle` e testes do contrato.
2. `feat(sdk): expose contendsOn on card spec and cycle item`.
3. `feat(api): store contendsOn on cards and cycle items`: card-sync, spec-draft, mappers, `newItem`,
   amostra do emulador e testes.
4. `fix(api): keep reconcile from advancing a cycle whose free slot waits on contention`: `hasIdleSlot` e
   o teste de `cycleReconcile`.
5. `feat(app): show what a cycle item waits for`: `cycleProgress`, `CycleProgressTable` e testes (com os
   ajustes de fixture do app).
6. `feat(internationalization): add cycle contention copy`.
7. `docs(board): document contends_on on cards and cycles` (`ARCHITECTURE.md` e `specs/README.md`).

O passo 1 quebra o typecheck da API e do app até os passos 2, 3 e 5 entrarem; os gates rodam no fim.

### 10.9 Env

Nenhuma variável nova.

## 11. Pendências de infraestrutura

Nenhuma. Sem índice, sem regra do Firestore, sem env, sem bucket. Depois do deploy, quem quiser o
`contendsOn` nos cards que já existem precisa clicar em "Sincronizar backlog" uma vez; isso é uso, não
infra.

## 12. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| D1 | `contends_on` é copiado para o item na criação do ciclo, a partir de `card.spec.contendsOn`. A escolha da vaga não lê cards nem a spec no GitHub; mudança na spec depois disso vale só para o próximo ciclo. | least_impact | não |
| D2 | Comparação por igualdade exata depois de normalizar no parser (trim, sem `./` no início, sem `/` no fim, sem `//`), sensível a maiúsculas, sem glob nem prefixo de diretório. | least_impact | não |
| D3 | O motivo de espera é derivado na leitura (`cycleContentions` sobre os itens que o `GET` já traz). Nada novo é persistido além de `contendsOn`. | least_impact | não |
| D4 | `hasIdleSlot` usa `pickCycleStarts`, para a leitura da tela não rodar avanço vazio a cada `GET` quando a vaga espera por contenção. | repo_pattern | não |
| D5 | Só item `running` impede outro. Item que saiu do ciclo sem ir para a base (`done` com `until: testing`, `waiting_input`) não conta. | spec | sim |
| D6 | Pendentes que disputam entre si e nenhum rodando: começa o primeiro, e o segundo espera por ele (o que começa no mesmo avanço conta como ocupado). | spec | não |
| D7 | `contends_on` segue a regra de forma de `depends_on`: lista com item que não é texto vira `[]`. Teto de 20 caminhos, repetidos removidos. | repo_pattern | não |
| D8 | `contendsOn` entra em `CardSpecDTO` (como `dependsOn`) e em `CycleItemDTO`. | repo_pattern | não |
| D9 | Texto da tela: "Espera por {list}: mexem nos mesmos arquivos.", abaixo do selo do item, com os títulos separados por vírgula. Sem linha com concorrência 1. | spec | sim |
| D10 | `sameFields` do sync compara `contendsOn`, para cards já sincronizados ganharem o campo no próximo sync mesmo com o mesmo `sha`. | repo_pattern | não |
| D11 | Duas specs aprovadas da amostra do emulador ganham o mesmo arquivo em `contends_on`, uma escrita com `./`, para o `/test` ver a espera e a normalização. | repo_pattern | não |
| D12 | A tela Novo ciclo não avisa contenção; só a tela do ciclo mostra a espera, como pede o corte. | spec | sim |

## 13. Riscos

- **R1. `contends_on` declarado à mão.** Spec sem o campo ou com o caminho errado roda em paralelo como hoje.
  Os preprints citados na spec mostram que arquivo disjunto reduz conflito sem eliminar.
- **R2. Contenção só entre itens rodando.** Com `until: testing`, o item `done` para antes da PR e a branch
  dele ainda não está na base; o próximo item que mexe no mesmo arquivo começa e pode conflitar na hora da
  PR. Fica fora do corte.
- **R3. Cards antigos.** Até o primeiro sync depois do deploy, os cards leem `contendsOn: []` e o ciclo não
  vê contenção.
- **R4. Prioridade.** Pular a spec impedida muda a ordem do ciclo (o terceiro roda antes do segundo). A spec
  aceita esse custo para não desperdiçar a vaga, e a linha de espera explica o salto na tela.
- **R5. Conflito com `cycle-schedule`.** Essa spec também declara `apps/api/(shared)/lib/orchestrator/cycle.ts`
  em `contends_on`; não rodar as duas no mesmo lote.
