# Plano: artefatos do card agrupados por etapa, com resumo

> Spec: [`artifacts-by-stage`](../../../../specs/features/artifacts-by-stage.md) (aprovada no board).
> Reaproveita a prévia entregue em [`artifact-preview`](../../artifact-preview/spec.md).
> Branch: `feat/artifacts-by-stage`. Análise feita em modo board, dentro de um ciclo: nenhuma pergunta ao
> usuário; as decisões estão na seção 11.

## 1. Contexto

A aba Artefatos do card é uma lista plana, do mais novo para o mais antigo, com o caminho de cada arquivo e
uma linha "Etapa: X". Os prints ficam numa seção à parte, o que veio antes de uma reabertura aparece misturado
com o resto e um `.html` abre como código. Quem acompanha pelo board, inclusive com o papel `viewer`, precisa
abrir arquivo por arquivo para saber o que cada etapa concluiu.

Esta tarefa acrescenta um `summary` opcional ao `attach_artifact`, agrupa a aba por etapa na ordem das
colunas, põe os prints no grupo da etapa, recolhe o que veio antes da última reabertura e abre `.html` num
`iframe` isolado.

### Corte de MVP (da spec, não re-litigado)

1. `attach_artifact` aceita `summary` opcional, texto puro de até 280 caracteres. O evento guarda o resumo e
   o board mostra como texto, sem markdown nem HTML.
2. A regra do modo board do kit pede o `summary` em todo `attach_artifact`.
3. A aba Artefatos agrupa por etapa, na ordem das colunas do `board.yml` (Rascunhos primeiro), com o nome da
   coluna como título do grupo. Cada arquivo mostra o nome, o resumo (ou "Sem resumo"), "Ler no board" e
   "Abrir no GitHub".
4. Os prints de uma etapa aparecem no grupo dela, em miniatura, abrindo a imagem inteira.
5. O que foi anexado antes da última reabertura fica num grupo recolhido, "Antes da reabertura de {date}".
6. Um `.html` abre no board num `iframe` com `sandbox` vazio e o conteúdo em `srcdoc`, dentro do limite de
   1 MiB que a prévia já tem.

### Fora de escopo (da spec)

- Ler o resumo do frontmatter do próprio arquivo.
- Editar o resumo pelo board.
- Ordenar à mão os arquivos dentro do grupo: vale a ordem em que a etapa os anexou.

Também fica fora (decisões D8 e D9): o `summary` no `get_card` dos agentes e no chip de artefato da linha do
tempo.

### Apps e pacotes impactados

| Camada | O que muda |
|--------|------------|
| `packages/kanban-contract` | `summary` no `attachArtifactInputSchema`; `html` em `ARTIFACT_PREVIEW_KINDS`; `KIT_VERSION` 5 → 6 |
| `packages/sdk` | `summary: string \| null` em `CardFileArtifactDTO` |
| `apps/api` | `agentEventFromTool` grava o `summary`; mapper lê o campo (ausente vira `null`); descrição da ferramenta no MCP; fake do GitHub e fixture da linha do tempo para o QA |
| `apps/app` | função pura de agrupamento em `latestArtifacts.ts`; `CardArtifacts` reescrito em grupos; `ArtifactContent` ganha o ramo `html` |
| `packages/internationalization` | "Sem resumo", "Sem etapa", "Antes da reabertura de {date}", título do `iframe` |
| `kit` + `.claude` | `board-mode.md` pede o `summary`; `kit-version` e digest |
| docs | `docs/board/CONTRACT.md` |

### Papel no board

Sem mudança. A lista de eventos (`GET /boards/:id/cards/:slug/events`) e a prévia
(`apps/api/app/(routes)/boards/[id]/cards/[slug]/artifacts/[eventId]/route.ts:24`, `requireBoardApi("view")`)
já aceitam `viewer`. Quem escreve o `summary` é só o agente, pelo token da execução.

## 2. Mapa do que existe (evidência)

| Ponto | Onde | O que faz hoje |
|-------|------|----------------|
| Schema da ferramenta | `packages/kanban-contract/src/agentContract.ts:86` | `attachArtifactInputSchema` com `stage`, `path` (até 1.024) e `commitSha` |
| Schema no MCP | `apps/api/(shared)/lib/agent-contract/mcp.ts:148` | `z.toJSONSchema(AGENT_CONTRACT_TOOLS[name])`: o campo novo aparece sozinho |
| Descrição no MCP | `mcp.ts:91` | "Link a committed file (plan, handoff, review) to the card." |
| Validação HTTP | `apps/api/(shared)/lib/agent-contract/agent-tools.ts:246` | `safeParse` do contrato; falha → 400 `VALIDATION_FAILED` |
| Evento gravado | `apps/api/(shared)/lib/card-events.ts:90` | `artifact: { kind: "file", path, commitSha }` |
| Documento | `apps/api/(shared)/mappers/card-event.mapper.ts:41` | `CardArtifactDocument` (`file` sem resumo; `image` com `label: string \| null`) |
| Leitura | `card-event.mapper.ts:241` (`toArtifact`) | evento antigo sem `kind` lido como `file`; `textOrNull` (`:164`) já existe |
| DTO | `packages/sdk/src/types/board/cardEvent.ts:32` | `CardFileArtifactDTO` sem resumo |
| Reabertura | `cardEvent.ts:108`; escrita em `apps/api/(shared)/lib/card-discard-events.ts:32` | evento `reopened` com `target` e `createdAt`; só nasce ao reabrir um card descartado |
| Prints | `apps/api/app/(routes)/agent/artifacts/route.ts:50` e `:79` | o `stage` tem de ser o da execução; o evento leva `stageKey: stage.key` |
| Lista no app | `apps/app/.../boards/(components)/latestArtifacts.ts:32` e `:52` | um evento por caminho, do mais novo ao mais antigo; prints à parte |
| Aba | `apps/app/.../boards/(components)/CardArtifacts.tsx:35-166` | lista plana; prints no topo com o título "Prints" |
| Nome da coluna | `apps/app/.../boards/(components)/stageColumnName.ts:5` | `spec` → "Rascunhos"; etapa fora do `board.yml` → `null` (a aba cai no `stageKey` cru, `CardArtifacts.tsx:55`) |
| Ordem das colunas | `BoardConfig.stages` (array do `board.yml`) + `SPEC_STAGE_KEY` (`packages/kanban-contract/src/boardConfig.ts:77`) | a aba recebe `board.config` (`CardContentTabs.tsx:76`) |
| Eventos do card | `apps/api/(shared)/repositories/card-event.repository.ts:113` | `listByCard` devolve todos, do mais antigo ao mais novo, sem paginação |
| Prévia | `packages/kanban-contract/src/artifactPreview.ts:8` e `:29` | `markdown`, `text`, `csv`; `html` está em `TEXT_EXTENSIONS` |
| Rota da prévia | `.../artifacts/[eventId]/route.ts:48` | o `kind` sai de `artifactPreviewKindOf(path)`; teto de 1 MiB em `readArtifactFile` |
| Desenho da prévia | `apps/app/.../boards/(components)/ArtifactContent.tsx:86` | texto em `<pre>` para `text` |
| Grupo recolhido (precedente) | `apps/app/.../boards/(components)/NotReadyCards.tsx:135` | `Collapsible` + `CollapsibleTrigger` com chevron |
| Data | `apps/app/shared/lib/formatDisplayDateTime.ts:61` | `useFormatDisplayDateTime()` |
| CSP do app | `packages/security/middleware.ts:72-116`, aplicada em `apps/app/proxy.ts:58` | `img-src 'self' data: blob:` + hosts listados; `font-src 'self'`; `style-src 'self' 'unsafe-inline'`; `frame-src`/`child-src` só a origem de auth |
| Regra do kit | `kit/.claude/rules/board-mode.md:106` (igual em `.claude/rules/board-mode.md:106`) | "Ligue os artefatos com `mcp__kanban__attach_artifact` (caminho + sha do commit)." |
| Versão do kit | `packages/kanban-contract/src/kit.ts:1` (`KIT_VERSION = 5`), `kit/.kanban/kit-version`, `packages/kanban-contract/__tests__/kitSync.test.ts:18` | o digest cobre o `board-mode.md` inteiro do kit (`kitSync.test.ts:43`) |
| Fake do GitHub | `apps/api/(shared)/lib/github/github-fake-client.ts:108` | serve `plan.md`, `.csv`, `.json`, `.log` sob `docs/features/<slug>/` |
| Fixture da linha do tempo | `apps/api/scripts/fixtures/card-timeline.json` + `cardTimelineFixture.mjs:14` | 14 eventos, incluindo uma etapa `legacy` fora do `board.yml` |

## 3. Dados (Firestore)

Coleção `cardEvent`, sem campo novo no nível do documento. O `summary` entra no mapa `artifact` dos eventos
`kind: "file"`:

```ts
// card-event.mapper.ts
export type CardArtifactDocument =
    | { kind: "file"; path: string; commitSha: string; summary: string | null }
    | { kind: "image"; contentType: ArtifactImageType; label: string | null };
```

- Escrita: `summary` aparado; vazio ou só espaço vira `null`.
- Leitura: `textOrNull(artifact.summary)`. Evento gravado antes desta mudança não tem o campo e volta com
  `summary: null`; a aba mostra "Sem resumo" até a etapa rodar de novo. Sem migração nem backfill.
- Sem índice novo, sem regra nova (`firestore.rules` não expõe `cardEvent` ao cliente) e sem leitura a mais:
  a aba usa a mesma lista de eventos de hoje.

## 4. Contrato `@repo/kanban-contract`

### 4.1 `agentContract.ts`

```ts
export const MAX_ARTIFACT_SUMMARY = 280;

export const attachArtifactInputSchema = z.object({
    ...stageRef,
    path: z.string().min(1).max(MAX_ARTIFACT_PATH),
    commitSha: z.string().regex(COMMIT_SHA),
    summary: z.string().trim().max(MAX_ARTIFACT_SUMMARY).optional(),
});
```

Acima de 280 caracteres a chamada volta 400 `VALIDATION_FAILED`, como qualquer campo fora do schema. O
código `VALIDATION_FAILED` já existe, então não há entrada nova em `apiErrors`.

### 4.2 `artifactPreview.ts`

```ts
export const ARTIFACT_PREVIEW_KINDS = ["markdown", "text", "csv", "html"] as const;

const TEXT_EXTENSIONS = [ /* sem "html" */ ];

const KIND_BY_EXTENSION = {
    md: "markdown",
    markdown: "markdown",
    csv: "csv",
    html: "html",
    htm: "html",
    ...
};
```

A rota da prévia não muda: ela já devolve o `kind` calculado por `artifactPreviewKindOf`.

### 4.3 `kit.ts`

`KIT_VERSION = 6`.

## 5. Contrato `@repo/sdk`

```ts
// packages/sdk/src/types/board/cardEvent.ts
/** A committed file of the repository, linked by path and commit. */
export type CardFileArtifactDTO = {
    kind: "file";
    path: string;
    commitSha: string;
    /** What the stage said the file holds; plain text, `null` when it sent none. */
    summary: string | null;
};
```

`CardArtifactContentDTO.kind` passa a aceitar `"html"` pelo tipo do contrato, sem edição. Nenhuma action
nova.

Quem quebra no `typecheck` por montar `{ kind: "file", ... }` sem `summary`:
`apps/app/__tests__/cardEventFixtures.ts:42`, `apps/api/__tests__/cardEvents.test.ts`,
`cardArtifactImage.test.ts`, `cardArtifactRoute.test.ts`, `agentToolsRoutes.test.ts`. Todos ganham
`summary: null` (ou um texto, onde o teste é sobre o resumo).

## 6. API (`apps/api`)

Nenhuma rota nova, nenhum código de erro novo.

### 6.1 `card-events.ts`

```ts
case "attach_artifact": {
    const path = normalizeArtifactPath(event.input.path);
    if (path === null) {
        return { ok: false, code: "CARD_ARTIFACT_PATH_INVALID" };
    }
    return {
        ok: true,
        write: {
            ...base,
            type: "artifact",
            artifact: {
                kind: "file",
                path,
                commitSha: event.input.commitSha,
+               summary: event.input.summary || null,
            },
        },
    };
}
```

### 6.2 `card-event.mapper.ts`

```ts
return {
    kind: "file",
    path: text(artifact.path),
    commitSha: text(artifact.commitSha),
+   summary: textOrNull(artifact.summary),
};
```

Mais o tipo `CardArtifactDocument` da seção 3.

### 6.3 `mcp.ts:91`

```ts
attach_artifact:
    "Link a committed file (plan, handoff, review) to the card, with a plain-text summary of one or two sentences saying what it concludes.",
```

### 6.4 Apoio ao QA (sem efeito em produção)

- `github-fake-client.ts` (`syntheticArtifact`): `.html` devolve uma página pequena com `<style>` inline, um
  `<h1>`, uma `<img>` de host externo, um `<form>` e um `<script>` que, se rodasse, trocaria o texto do corpo
  por "SCRIPT RAN". É assim que o `/test` prova o `sandbox`.
- `cardTimelineFixture.mjs`: copia `event.artifact.summary ?? null` para o mapa `artifact` e `event.target ??
  null` para o documento.
- `fixtures/card-timeline.json`:
  - `summary` em `03`, `10`, `11` e `12`; `13` e `14` ficam sem, para mostrar "Sem resumo";
  - `15`: `artifact` na etapa `legacy` (fora do `board.yml`), `minutesAgo: 45`,
    `docs/features/{slug}/graduation/PORTFOLIO.md`, com resumo;
  - `16`: `reopened`, `target: "stage"`, `minutesAgo: 35`, autor pessoa;
  - `17`: `artifact` na etapa `test`, `minutesAgo: 12`, `docs/features/{slug}/screens/home.html`, com resumo.

  Com isso a fixture tem: Análise com o `plan.md` mais novo (o `03` some, porque o `10` o substitui),
  Executando, Testando com o HTML, e o grupo recolhido com `legacy` e o `PORTFOLIO.md`.
- `apps/api/__tests__/cardTimelineFixture.test.ts:55`: ao validar o artefato contra o schema, passar
  `summary: document.artifact.summary ?? undefined` (o schema não aceita `null`).

## 7. Front (`apps/app`)

### 7.1 Tela

`Aba Artefatos do card · objeto principal: os arquivos que cada etapa produziu · estados: carregando, vazio,
erro, cheio.`

- **Carregando / erro:** como hoje. `useListCardEvents` devolve a lista vazia enquanto carrega e a aba mostra
  o vazio; o erro da lista fica com a linha do tempo. Esta tarefa não muda isso.
- **Vazio:** o mesmo `empty` de hoje (`CardArtifacts.tsx:38`), quando não há arquivo nem print, nem antes nem
  depois da reabertura.
- **Cheio:** uma `section` por etapa, com `h3` no nome da coluna. Dentro, os arquivos na ordem em que foram
  anexados e, abaixo deles, a grade de prints da etapa (`ArtifactImageGallery`, a mesma de hoje, sem o título
  "Prints"). Depois dos grupos atuais, se houver reabertura com algo antes dela, um `Collapsible` fechado
  "Antes da reabertura de {date}" com os mesmos grupos por etapa dentro (título `h4`).
- Linha do arquivo: nome em destaque e sha curto à direita (como hoje), e embaixo o resumo em
  `text-muted-foreground text-sm`, ou "Sem resumo" em `text-muted-foreground text-xs italic`. O caminho
  completo e a linha "Etapa: X" saem da linha: o grupo já diz a etapa, e o caminho continua no `aria-label`, no
  `title` da linha e no cabeçalho da prévia.
- Ações: iguais às de hoje (`CardArtifacts.tsx:93-143`). A linha inteira é o botão "Ler {path} no board"
  quando há prévia; o ícone ao lado é "Abrir {path} no GitHub". Sem prévia, a linha é o link do GitHub.

Componentes reutilizados do `@repo/design-system`: `Collapsible`/`CollapsibleTrigger`/`CollapsibleContent`,
`buttonVariants`, `Dialog` (já dentro do `ArtifactImageGallery`). O padrão do trigger é o de
`NotReadyCards.tsx:139` (chevron que gira com `data-state=open`). Não há motion novo além do que o
`Collapsible` já faz no board, então a auditoria de animação não foi acionada. Sem referência visual da Uizze
(MCP não usado); a direção segue o sistema travado da `design-overhaul`.

### 7.2 Função pura de agrupamento (`latestArtifacts.ts`)

```ts
export type ArtifactStageGroup = {
    /** `null` only for an event written outside a stage. */
    stageKey: string | null;
    files: CardFileArtifactEvent[];
    images: CardImageArtifactEvent[];
};

export type ArtifactsByStage = {
    current: ArtifactStageGroup[];
    /** What was attached before the card's last reopening; `null` when nothing was. */
    beforeReopen: { reopenedAt: string; groups: ArtifactStageGroup[] } | null;
};

const oldestFirst = (left: CardArtifactEvent, right: CardArtifactEvent) =>
    left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id);

export function lastReopenedAt(events: CardEventViewDTO[]): string | null;

/**
 * Files (one per path, the latest attachment winning) and pictures, by the stage that
 * attached them: stages in `stageOrder` first, in that order, then stages the board no
 * longer has in the order they first appear, then events without a stage.
 */
export function groupArtifactsByStage(
    events: CardEventViewDTO[],
    stageOrder: readonly string[]
): ArtifactsByStage;
```

Regras, cada uma com caso de teste:

1. Os arquivos passam primeiro por `latestArtifacts` no card inteiro. Um caminho anexado antes e depois da
   reabertura aparece só uma vez, no grupo atual.
2. `reopenedAt` é o `createdAt` mais recente entre os eventos `reopened`. Arquivo ou print com
   `createdAt < reopenedAt` vai para `beforeReopen`; o resto fica em `current`. Sem reabertura, ou sem nada
   antes dela, `beforeReopen` é `null`.
3. Ordem dos grupos: `stageOrder`; depois as chaves desconhecidas, na ordem do primeiro evento; por último
   `stageKey === null`. Grupo sem arquivo e sem print não aparece.
4. Dentro do grupo, arquivos e prints do mais antigo ao mais novo (a ordem em que a etapa anexou).

`latestArtifacts` e `artifactImages` continuam exportados (usados pela função nova e pelos testes);
`newerArtifactOf` não muda.

A ordem vem de um helper ao lado do nome da coluna:

```ts
// stageColumnName.ts
/** Stage keys in the order the board shows their columns: Drafts first, then `board.yml`. */
export function stageKeysInColumnOrder(config: Pick<BoardConfig, "stages">): string[] {
    return [SPEC_STAGE_KEY, ...config.stages.map((stage) => stage.key)];
}
```

Título do grupo: `stageColumnName(config, stageKey, boardsDictionary) ?? stageKey ?? artifactsCopy.groups.noStage`.
Uma etapa que saiu do `board.yml` aparece com a chave crua, como a aba já faz hoje.

### 7.3 `CardArtifacts.tsx` (pseudo-diff)

```tsx
- const artifacts = latestArtifacts(events);
- const images = artifactImages(events);
+ const formatDateTime = useFormatDisplayDateTime();
+ const { current, beforeReopen } = groupArtifactsByStage(
+     events,
+     stageKeysInColumnOrder(config)
+ );

- if (artifacts.length === 0 && images.length === 0) { ...empty }
+ if (current.length === 0 && beforeReopen === null) { ...empty }

+ return (
+     <div className="flex flex-col gap-6">
+         {current.map((group) => (
+             <ArtifactStageSection group={group} headingLevel={3} ... />
+         ))}
+         {beforeReopen ? (
+             <Collapsible className="flex flex-col gap-2">
+                 <CollapsibleTrigger className={buttonVariants({ variant: "ghost", className: "group w-fit gap-2 px-2 font-medium text-sm [&[data-state=open]>svg]:rotate-180" })}>
+                     {fillMessage(artifactsCopy.groups.beforeReopen, { date: formatDateTime(beforeReopen.reopenedAt) })}
+                     <ChevronDownIcon aria-hidden className="size-4 transition-transform" />
+                 </CollapsibleTrigger>
+                 <CollapsibleContent className="flex flex-col gap-6">
+                     {beforeReopen.groups.map((group) => (
+                         <ArtifactStageSection group={group} headingLevel={4} ... />
+                     ))}
+                 </CollapsibleContent>
+             </Collapsible>
+         ) : null}
+     </div>
+ );
```

`ArtifactStageSection` e a linha do arquivo ficam no mesmo arquivo, como componentes locais. A linha atual
(`CardArtifacts.tsx:51-143`) vira `ArtifactFileRow`, sem a linha do caminho e sem a linha "Etapa: X", com o
resumo no lugar. O resumo é um nó de texto do React, nunca `dangerouslySetInnerHTML` nem `SpecMarkdown`.

### 7.4 `ArtifactContent.tsx` (ramo `html`)

```tsx
+ if (kind === "html") {
+     return (
+         <iframe
+             className="h-[70dvh] w-full rounded-md border border-border bg-white"
+             referrerPolicy="no-referrer"
+             sandbox=""
+             srcDoc={content}
+             title={fillMessage(previewCopy.htmlFrame, { path: links.documentPath })}
+         />
+     );
+ }
```

- `sandbox=""` desliga script, formulário, popup, navegação do topo e dá ao documento uma origem opaca: ele não
  lê cookie, `localStorage` nem o DOM do board.
- `bg-white` é o fundo padrão de uma página HTML. Sem ele, o `iframe` fica transparente e uma página sem fundo
  próprio mostra texto escuro sobre o tema escuro do board.
- O comentário do componente ("every kind goes in as text nodes, never as markup") muda para dizer que o HTML
  vai num documento isolado sem script.
- O diálogo da prévia (`ArtifactPreviewDialog.tsx:335`) já tem a área rolável `flex-1`; o `iframe` com altura
  fixa cabe nela. No celular o diálogo ocupa a tela inteira (`h-dvh`), e o `/test` confere se 70 dvh deixa o
  cabeçalho visível.

### 7.5 CSP e o `iframe`

Avaliação feita lendo `packages/security/middleware.ts:72-116`:

- Um documento `srcdoc` não é buscado pela rede. `frame-src`/`child-src` (hoje só a origem de auth) controlam
  requisições de navegação, então não bloqueiam o `about:srcdoc`. O `/test` confirma no navegador.
- O documento `srcdoc` herda a CSP do board. Na prática: `<style>` inline funciona (`style-src
  'unsafe-inline'`); imagem `data:` funciona; imagem, fonte e folha de estilo de host externo são bloqueadas
  (`img-src`, `font-src` e `style-src` não listam o host); script já não roda pelo `sandbox`.
- A spec dizia que fontes e imagens externas "ainda carregam". Com a CSP atual elas não carregam, e a decisão
  D6 mantém assim: afrouxar a CSP do app inteiro para isso abriria `img-src` para qualquer host. As telas de
  rascunho com CSS inline e imagem embutida aparecem completas; as que dependem de CDN aparecem sem estilo,
  com o botão "Abrir no GitHub" ao lado.
- Um link dentro do HTML tenta navegar o próprio `iframe` e cai no `frame-src`, que recusa. `target="_blank"`
  precisa de `allow-popups`, que não está no `sandbox`.

## 8. i18n (pt-br)

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, bloco
`cardDetail.artifacts` (linha 1392):

```ts
artifacts: {
    ...
    noSummary: "Sem resumo",
    groups: {
        noStage: "Sem etapa",
        beforeReopen: "Antes da reabertura de {date}",
    },
    preview: {
        ...
        htmlFrame: "Prévia de {path}",
    },
    images: {
        // title: "Prints"  ← sai se ficar sem uso
        ...
    },
},
```

Nenhum código novo em `apiErrors`.

## 9. Kit e docs

- `kit/.claude/rules/board-mode.md:106`:

  ```markdown
  - Ligue os artefatos com `mcp__kanban__attach_artifact` (caminho + sha do commit) e mande em `summary`, em
    texto puro, uma ou duas frases (até 280 caracteres) com o que o arquivo conclui. O board mostra o resumo
    ao lado do arquivo, no grupo da etapa.
  ```

- `KIT_VERSION = 6` em `packages/kanban-contract/src/kit.ts`, `6` em `kit/.kanban/kit-version`, digest novo
  em `MANAGED_DIGESTS[6]` (`kitSync.test.ts:18`; o teste imprime o valor esperado quando falha) e
  `node kit/apply.mjs . --update --yes` na raiz para levar a mudança ao `.claude/rules/board-mode.md` deste
  repositório.
- `docs/board/CONTRACT.md:82`: a linha do `attach_artifact` ganha `summary` (opcional, texto puro, até 280
  caracteres, mostrado como texto no grupo da etapa; acima disso, `VALIDATION_FAILED`).
- `kit/README.md`: nada a mudar; o procedimento da seção "Mudar um trecho gerenciado" é o que esta tarefa
  segue.

Repositórios com o kit antigo continuam funcionando: o campo é opcional, e o board mostra "Sem resumo" até
eles atualizarem o kit (o aviso de versão atrasada aparece na Configuração).

## 10. Testes (Vitest)

Todos no nível mais barato. Nenhum precisa de emulador: não há consulta, índice, regra nem serialização nova
de `Timestamp`.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `packages/kanban-contract/__tests__/agentContract.test.ts` | schema | `summary` ausente aceito; 280 aceito; 281 recusado; espaços nas pontas aparados |
| `packages/kanban-contract/__tests__/artifactPreview.test.ts` | função pura | `x.html`, `x.HTM` → `html`; `.htm` também |
| `packages/kanban-contract/__tests__/kitSync.test.ts` | existente | versão 6 com digest novo; `.claude` em dia com o kit |
| `apps/api/__tests__/cardEvents.test.ts` | função pura | `agentEventFromTool` grava o `summary`; `""` e ausente → `null` |
| `apps/api/__tests__/cardEventMapper.test.ts` | mapper | documento sem `summary` → `null`; com → string; imagem não ganha o campo |
| `apps/api/__tests__/agentToolsRoutes.test.ts` | rota com repositório falso | `attach_artifact` com 281 caracteres → 400 `VALIDATION_FAILED`; com resumo válido, o evento gravado o contém |
| `apps/api/__tests__/agentMcp.test.ts` | existente | o `inputSchema` de `attach_artifact` lista `summary` (um `expect` a mais) |
| `apps/api/__tests__/cardArtifactRoute.test.ts` | rota com GitHub falso | `.html` responde `kind: "html"` |
| `apps/api/__tests__/cardTimelineFixture.test.ts` | existente, ajustado | a fixture nova continua passando pelo mapper e pelo contrato |
| `apps/app/__tests__/latestArtifacts.test.ts` | função pura | as quatro regras da seção 7.2, `lastReopenedAt` com duas reaberturas, etapa desconhecida, `stageKey` nulo, `stageKeysInColumnOrder` |
| `apps/app/__tests__/cardArtifactsGroups.test.tsx` (novo) | componente | títulos na ordem das colunas; resumo com `**negrito**` e `<b>` aparece literal; "Sem resumo"; print dentro do grupo da etapa; grupo de reabertura fechado e aberto ao clicar |
| `apps/app/__tests__/cardArtifactsImages.test.tsx` e `cardArtifactsPreview.test.tsx` | existentes, ajustados | continuam valendo com a estrutura em grupos |
| `apps/app/__tests__/artifactContent.test.tsx` (novo, ou no teste do diálogo) | componente | `html` vira `iframe` com `sandbox` igual a `""`, `srcdoc` com o conteúdo e `title` traduzido |

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto? |
|---|---------|-------|----------|
| D1 | O campo se chama `summary`, como no `complete_stage`. | spec | sim |
| D2 | `summary` vazio ou só espaço é gravado como `null`; acima de 280 caracteres a chamada volta 400 `VALIDATION_FAILED`, sem truncar. | repo_pattern | não |
| D3 | O resumo fica dentro do mapa `artifact` do evento, como o `label` do print. Evento antigo é lido com `summary: null`, sem migração. | repo_pattern | não |
| D4 | O grupo recolhido usa só a última reabertura. Um arquivo reanexado depois dela aparece uma vez, no grupo atual. Dentro do recolhido, os arquivos seguem agrupados por etapa. | least_impact | sim |
| D5 | Etapa que saiu do `board.yml` vira grupo próprio depois das colunas atuais, com a chave crua como título (o fallback de hoje). Evento sem etapa vai para "Sem etapa", por último. | repo_pattern | sim |
| D6 | A CSP do app não muda: dentro do `iframe`, imagem, fonte e CSS de host externo ficam bloqueados (a spec previa que carregassem). Abrir `img-src` para qualquer host valeria para o board inteiro. | least_impact | não |
| D7 | A linha do arquivo mostra nome, sha curto e resumo; o caminho completo sai da linha e fica no `aria-label`, no `title` e na prévia. "Ler no board" continua sendo a linha clicável, como hoje. | spec | sim |
| D8 | O `get_card` dos agentes não devolve o `summary`: a spec não pede, e o resumo é texto de agente que outro agente leria. | least_impact | não |
| D9 | O chip de artefato da linha do tempo (`CardEventItem`) não mostra o resumo nesta tarefa. | least_impact | sim |
| D10 | `.htm` também abre como HTML, junto com `.html`. | least_impact | não |
| D11 | `KIT_VERSION` sobe para 6, porque o texto do `board-mode.md` do kit muda. | repo_pattern | não |
| D12 | O `iframe` tem fundo branco fixo e altura de 70 dvh dentro do diálogo da prévia que já existe. | least_impact | não |

## 12. O que o `/test` vai percorrer

Ambiente: `pnpm emulators` + `pnpm seed` + `pnpm dev`. Entrar pelo GitHub no popup do emulador, criar o board
do `agent-board-demo/sample-app`, "Sincronizar backlog" e rodar
`pnpm --filter api seed:timeline agent-board-demo--sample-app search-cards`. O fake do GitHub responde a
prévia de qualquer arquivo da fixture. Temas claro e escuro; desktop (1440 px) e celular (390 px).

1. **Grupos na ordem das colunas.** Aba Artefatos do `search-cards`: grupos Análise, Executando e Testando,
   nessa ordem; dentro de Testando, `results.csv`, `trace.large.log`, `home.html` e `screens.zip` do mais
   antigo ao mais novo.
2. **Resumo.** `plan.md`, `handoff.json`, `results.csv` e `home.html` mostram a frase da fixture;
   `trace.large.log` e `screens.zip` mostram "Sem resumo".
3. **Antes da reabertura.** Abaixo dos grupos, "Antes da reabertura de {data}" fechado; ao abrir, grupo
   `legacy` com `PORTFOLIO.md`. O `plan.md` antigo (`03`) não aparece em lugar nenhum.
4. **HTML isolado.** "Ler home.html no board": a página aparece com o título e o estilo inline; o texto
   "SCRIPT RAN" não aparece; o `iframe` tem `sandbox=""` no DOM; no console, a imagem externa bloqueada pela
   CSP é o único aviso esperado. Nenhum erro de `frame-src` para o `about:srcdoc`.
5. **Prints no grupo.** Com o Storage do emulador, emitir um token (`node apps/api/scripts/agent-token.mjs
   <boardId> <slug>` para um card com execução viva) e enviar um PNG por `POST /agent/artifacts` com
   `stage` da execução: a miniatura aparece no grupo daquela etapa e amplia ao clicar. Sem execução viva no
   seed, o QA registra o caso como coberto só pelo teste de componente.
6. **Contrato pela API.** Com o mesmo token: `attach_artifact` com `summary` de 281 caracteres → 400
   `VALIDATION_FAILED`; com `summary` contendo `**x**` e `<b>y</b>` → a aba mostra os caracteres literais.
7. **Celular (390 px).** Sem rolagem horizontal da aba; no diálogo da prévia do HTML, o cabeçalho e os botões
   continuam visíveis acima do `iframe`.
8. **Contraste.** "Sem resumo" e o resumo em `text-muted-foreground`, medidos nos dois temas (WCAG AA para
   texto pequeno).

## 13. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **`attach_artifact` aceita `summary` opcional**
  A ferramenta, pelo MCP e por `POST /agent/tools/attach_artifact`, aceita `summary` de até 280 caracteres e
  grava o texto aparado no evento. Sem o campo, ou com texto vazio, o evento fica com `summary: null` e a
  chamada responde `{ "eventId" }` como hoje. Com 281 caracteres a resposta é 400 `VALIDATION_FAILED` e nada é
  gravado.

- [ ] **Resumo aparece como texto puro**
  O resumo aparece sob o nome do arquivo como nó de texto. Markdown (`**x**`) e HTML (`<b>y</b>`) aparecem
  como caracteres literais, sem formatação nem marcação interpretada. Arquivo sem resumo mostra "Sem resumo".

- [ ] **Eventos antigos continuam legíveis**
  Um evento gravado antes desta mudança, sem o campo, é lido com `summary: null` e aparece no grupo da etapa
  com "Sem resumo". Nenhuma migração roda e nenhum card antigo quebra a aba.

- [ ] **Grupos por etapa na ordem das colunas**
  A aba mostra um grupo por etapa com o nome da coluna como título: Rascunhos primeiro, depois as etapas na
  ordem do `board.yml`. Etapa sem arquivo nem print não gera grupo. Uma etapa que saiu do `board.yml` aparece
  depois das atuais, com a chave como título, e um evento sem etapa vai para "Sem etapa", no fim.

- [ ] **Ordem dentro do grupo e um arquivo por caminho**
  Dentro do grupo, os arquivos aparecem na ordem em que a etapa os anexou, do mais antigo ao mais novo. Um
  caminho anexado mais de uma vez aparece uma vez só, com o commit e o resumo do anexo mais recente.

- [ ] **Prints no grupo da etapa**
  Os prints aparecem no grupo da etapa que os enviou, em miniatura abaixo dos arquivos, e abrem a imagem
  inteira num diálogo. Não existe mais a seção "Prints" separada. Um print com link expirado continua
  mostrando o aviso e não abre.

- [ ] **Grupo recolhido antes da última reabertura**
  Se o card foi reaberto, tudo o que foi anexado antes da reabertura mais recente fica num grupo fechado,
  "Antes da reabertura de {data}", com os grupos por etapa dentro. Um caminho reanexado depois da reabertura
  aparece só no grupo atual. Sem reabertura, ou sem nada antes dela, o grupo não aparece; com tudo antes dela,
  só o grupo recolhido aparece.

- [ ] **Ações por arquivo**
  Arquivo com prévia: a linha abre "Ler {path} no board" e o ícone ao lado abre o GitHub no commit do evento.
  Arquivo sem prévia (`.zip`, imagem versionada): a linha é o link do GitHub. Os `aria-label` continuam com o
  caminho completo.

- [ ] **HTML abre isolado no board**
  Um `.html` ou `.htm` abre na prévia dentro de um `iframe` com `sandbox=""` e o conteúdo em `srcdoc`. Script
  não roda, formulário não envia, link não navega para fora e o documento não acessa cookie nem DOM do board.
  CSS inline aparece; imagem, fonte e CSS de host externo ficam bloqueados pela CSP do board.

- [ ] **Limite de 1 MiB vale para HTML**
  Um `.html` acima de 1 MiB não abre no `iframe`: a prévia mostra `ARTIFACT_TOO_LARGE` como hoje, com o link
  do GitHub.

- [ ] **Kit pede o resumo**
  `kit/.claude/rules/board-mode.md` e `.claude/rules/board-mode.md` pedem o `summary` em todo
  `attach_artifact`, `KIT_VERSION` é 6, `kit/.kanban/kit-version` é 6 e `kitSync.test.ts` passa.

- [ ] **Tema e tela pequena**
  Nos temas claro e escuro, títulos, resumo e "Sem resumo" têm contraste AA. A 390 px a aba não rola na
  horizontal e o diálogo da prévia do HTML mantém o cabeçalho e as ações visíveis.

- [ ] **Leitura com papel `viewer`**
  Quem tem o papel `viewer` vê os grupos, os resumos e a prévia do HTML. Não membro recebe 404
  `BOARD_NOT_FOUND` na lista de eventos e na prévia, como hoje.

## 14. Ordem de implementação e commits

1. `feat(kanban-contract): accept a summary on attach_artifact` (schema + teste).
2. `feat(kanban-contract): preview html artifacts` (`artifactPreview.ts` + teste).
3. `feat(sdk): add summary to file artifacts`.
4. `feat(api): store the artifact summary` (`card-events.ts`, mapper, `mcp.ts`, testes de rota, mapper e
   MCP).
5. `test(api): add summary, reopening and html to the timeline fixture` (fake do GitHub, fixture, builder e
   teste da fixture).
6. `feat(app): group card artifacts by stage` (`latestArtifacts.ts`, `stageColumnName.ts`, `CardArtifacts.tsx`
   e testes).
7. `feat(app): preview html artifacts in a sandboxed frame` (`ArtifactContent.tsx` + teste).
8. `feat(internationalization): copy for artifact groups and summaries`.
9. `feat(claude): ask agents for an artifact summary` (kit, `.claude`, `KIT_VERSION`, `kit-version`, digest).
   O `KIT_VERSION` mora em `packages/kanban-contract`; se o revisor preferir um commit por pacote, a versão e o
   digest vão num `chore(kanban-contract): bump kit version to 6` logo depois.
10. `docs(board): document the artifact summary`.
11. `docs(features): artifacts-by-stage`.

## 15. Env e config

Nenhuma variável nova, nenhum índice, nenhuma regra do Firestore, nenhuma mudança de CSP.

## 16. Riscos

- **HTML de agente no navegador de quem lê.** O `sandbox` vazio impede script e dá origem opaca. O resto do
  isolamento é a CSP herdada, que já bloqueia fetch para fora. O risco que sobra é visual (página que tenta
  imitar o board dentro do `iframe`), limitado à área da prévia.
- **Telas que dependem de CDN aparecem sem estilo.** Consequência da D6. Se virar incômodo no idea-lab, a
  saída é pedir HTML autocontido na regra do comando `/screens` de lá, sem mexer na CSP.
- **Kit desatualizado nos repositórios importados.** Até atualizarem, os cards mostram "Sem resumo". O aviso
  de versão na Configuração já cobre isso.
- **Fixtures de teste.** O `summary` obrigatório no DTO quebra o `typecheck` de cinco arquivos de teste; o
  conserto é mecânico (seção 5).
- **`recordReopenEvent` engole falha de escrita** (`card-discard-events.ts:48`). Se o evento `reopened` não for
  gravado, a aba não separa o que veio antes. É comportamento existente e raro; fica registrado aqui, sem
  correção nesta tarefa.
