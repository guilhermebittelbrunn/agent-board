# Plano: ler os artefatos da etapa no próprio board

- Spec de origem: [`specs/features/artifact-preview.md`](../../../../specs/features/artifact-preview.md) (aprovada no board; o `status: proposed` do arquivo vale como `approved`).
- Branch: `feat/artifact-preview`.
- Modo: board, dentro de um ciclo. Nenhuma pergunta foi feita; as decisões estão em "Decisões tomadas", com a regra usada em cada uma.

## Resumo

Clicar num artefato de arquivo do card (na aba Artefatos ou no chip da linha do tempo) abre um diálogo dentro do board com o conteúdo daquele arquivo no commit que a etapa registrou. Markdown sai renderizado pelo `SpecMarkdown`, texto e código em bloco monoespaçado e CSV como tabela de até 200 linhas. Acima de 1 MB, ou num tipo sem prévia, aparece um aviso com o link do GitHub. Um link relativo dentro do markdown abre a prévia do outro arquivo no mesmo commit. O diálogo mostra sha curto e data, oferece "Abrir no GitHub" e "Copiar link" e avisa quando outro evento trouxe versão mais nova do mesmo caminho.

O slice toca `packages/kanban-contract` (tipos com prévia e teto), `packages/sdk` (`CardArtifactContentDTO` e `boardCard.findArtifact`), `apps/api` (rota `GET .../cards/[slug]/artifacts/[eventId]`, método novo no cliente do GitHub e cache por `commitSha` + caminho), `apps/app` (provider e diálogo da prévia, ajustes em `CardArtifacts`, `CardEventItem` e `SpecMarkdown`) e `packages/internationalization`. Não há coleção nova, campo novo no Firestore nem variável de ambiente.

---

## Etapa 1: análise

### 1. Contexto

**Problema (da spec, não re-litigado).** O resultado de cada etapa mora num arquivo (`plan.md`, `review.md`, `triage.md`) e o card só oferece o link para o GitHub (`CardArtifacts.tsx:52-58`, `CardEventItem.tsx:327-359`). Quem acompanha o board sai dele para ler, e no celular ou sem sessão no GitHub não lê. A spec do card já é lida pela API (`apps/api/app/(routes)/boards/[id]/cards/[slug]/spec/route.ts:19-60`) e renderizada (`SpecMarkdown.tsx:341-358`); o artefato não.

**Objetivo.** Ler qualquer artefato de arquivo do card sem sair do board, na versão do commit registrado.

**Corte de MVP (da spec):**

1. `GET /boards/[id]/cards/[slug]/artifacts/[eventId]` com papel `view`, que lê o `path` no `commitSha` gravado no evento com o token do App.
2. Prévia no card com "Abrir no GitHub" e "Copiar link".
3. `.md` pelo `SpecMarkdown`; texto e código em bloco monoespaçado; `.csv` como tabela até 200 linhas; outros tipos só com o link.
4. Teto de 1 MB por arquivo; acima disso, aviso e link.
5. Link relativo no markdown abre a prévia do outro arquivo no mesmo commit; link de fora do repositório abre fora.
6. Sha curto e data na prévia, com aviso e atalho quando existe versão mais nova do mesmo caminho.

**Fora de escopo (da spec, fica fora):** leitura por quem não tem acesso ao repositório; diff entre versões; imagem embutida no markdown apontando para o repositório (continua como link, como o `SpecMarkdown` já faz em `SpecMarkdown.tsx:138-155`); edição do arquivo.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`, `packages/internationalization`. O `apps/runner` e o kit não mudam: o `attach_artifact` continua igual (`docs/board/CONTRACT.md:82`).

**Papel no board.** Ver a prévia exige `view`, o mesmo papel da rota da spec (`spec/route.ts:19-20`). Todo membro tem esse papel, e o papel efetivo nunca passa da permissão no repositório (`docs/board/ACCESS.md:49`), então todo membro tem ao menos `read` no GitHub e já pode ler aqueles arquivos lá. Quem não é membro recebe `BOARD_NOT_FOUND` 404 do guard (`apps/api/(shared)/lib/board-access.ts:75`).

**Dependências externas.** GitHub App (Contents API), já usado pela rota da spec. Sem env nova. No emulador, o cliente falso (`github-fake-client.ts`) responde.

**Genérico ou específico.** Os tipos com prévia e o teto vão para `@repo/kanban-contract`, porque API e app precisam do mesmo número (regra de ouro 12 e spec, "Impacto por camada"). O resto é do produto e fica em `apps/*`.

**Dependência citada pela spec.** A `preciso-que-voce-faca-melhorias` entregou o modo de abrir o detalhe: página inteira, modal (`Dialog`) ou painel (`Sheet` não modal), pela preferência `useDetailOpenMode` (`DetailOverlay.tsx:115-194`). O `STATE.md` dela está com `test: blocked` por um 🟡 de layout, mas o código do overlay está em `main`. Dentro do detalhe, a prévia de um print já abre num `Dialog` por cima, nos três modos (`ArtifactImageGallery.tsx:92-132`). A prévia do artefato segue esse padrão (ver D1).

#### 1.1 Fontes e links

- Spec lida por completo. Referências dela lidas: `docs/board/CONTRACT.md:82,133` (`attach_artifact`, `CARD_ARTIFACT_PATH_INVALID`) e `docs/board/ACCESS.md:40-50`.
- Sem Figma, print ou wiki. Sem referência visual da Uizze (o MCP não foi usado); a forma da tela segue os playbooks e os componentes que o detalhe do card já usa.

### 2. Dados (Firestore)

**N/A para coleção ou campo novo.** A feature lê o que o evento `artifact` já grava.

Origem de cada elemento exigido:

| Elemento da prévia | Origem real | Já existe? |
|---|---|---|
| Caminho do arquivo | `cardEvent.artifact.path` (`card-event.mapper.ts:233-236`), normalizado no `attach_artifact` por `normalizeArtifactPath` (`apps/api/(shared)/lib/card-events.ts:33-46,90-105`) | sim |
| Commit | `cardEvent.artifact.commitSha`, validado como sha pelo contrato (`packages/kanban-contract/src/agentContract.ts:86-90`) | sim |
| Data | `cardEvent.createdAt` (`packages/sdk/src/types/board/cardEvent.ts:25`). A data real do commit exigiria `GET /commits/{sha}` a mais por abertura (ver D4) | sim |
| Conteúdo | Contents API no `commitSha` | lacuna: rota nova |
| Tamanho | campo `size` da Contents API, hoje descartado pelo `contentSchema` (`github-rest-client.ts:52-61`) | lacuna: método novo no cliente |
| Versão mais nova do mesmo caminho | eventos do card já em cache no app (`useListCardEvents`); `latestArtifacts` já agrupa por caminho (`latestArtifacts.ts:31-49`) | sim, falta o helper de comparação |

**Consultas.** Duas leituras por abertura: `cardRepository.findBySlug(board.id, slug)` e `cardEventRepository.findInCard(card.id, eventId)` (`card-event.repository.ts:166-172`, que lê por id e confere o `cardId`). É o mesmo escopo que a rota `events/[eventId]` usa (`events/[eventId]/route.ts:24-46`). Nenhum índice novo, nenhuma regra do Firestore muda.

**Dados existentes.** Todo evento `artifact` de `kind: "file"` já tem `path` e `commitSha`. Eventos de `kind: "image"` respondem `ARTIFACT_NOT_FOUND` nesta rota (o print já tem prévia própria por link assinado). Sem backfill.

### 3. Contrato

**`@repo/kanban-contract`:** módulo novo `artifactPreview.ts` com `ARTIFACT_PREVIEW_MAX_BYTES` (1 MiB), `ARTIFACT_CSV_PREVIEW_MAX_ROWS` (200), `ArtifactPreviewKind` (`markdown` | `text` | `csv`) e `artifactPreviewKindOf(path)`, exportados pelo barril (`packages/kanban-contract/src/index.ts`).

**`@repo/sdk`:** `CardArtifactContentDTO` e `CardArtifactContentQuery` em `packages/sdk/src/types/board/cardEvent.ts`, ao lado de `CardFileArtifactDTO`; ação `findArtifact` em `BoardCardActions` (`packages/sdk/src/actions/boardCard/action.ts`), no mesmo formato de `findSpec` (`action.ts:94-103`). Não há `Create`/`UpdateRequest`: a rota só lê. Nenhum consumidor quebra, porque tudo é adição.

O DTO não carrega "motivo de não mostrar": tamanho acima do teto e tipo sem prévia voltam como `error.code`, pela regra de ouro 3 (ver D6).

### 4. API

**Rota:** `GET /boards/[id]/cards/[slug]/artifacts/[eventId]`, arquivo `apps/api/app/(routes)/boards/[id]/cards/[slug]/artifacts/[eventId]/route.ts`.

- **Guard:** `requireBoardApi<ArtifactRouteParams>("view", ...)`, como em `spec/route.ts:19`.
- **Escopo:** card pelo slug dentro de `ctx.board.id`; evento por `findInCard(card.id, eventId)`. Evento de outro card ou board, evento que não é `artifact` ou artefato `image` respondem `ARTIFACT_NOT_FOUND` 404, sem revelar existência.
- **Repositório e commit nunca vêm do cliente.** O repositório é `ctx.board.repository`; o ref é sempre `event.artifact.commitSha`.
- **Caminho.** Sem query, a rota lê exatamente `event.artifact.path`. Com `?path=`, que só o link relativo usa, a rota normaliza o valor com `normalizeArtifactPath` (o mesmo filtro do `attach_artifact`: recusa vazio, barra inicial, `\`, `.` e `..`) e lê esse caminho no mesmo `commitSha` e no mesmo repositório. O motivo da escolha está em D2.
- **Validação na borda:** `parseArtifactContentQuery(req)` em `apps/api/(shared)/validation/card-artifact.schema.ts`, no molde de `parseCardDetailQuery` (`card.schema.ts:78-86`): `path` opcional, string até 1.024 caracteres (o mesmo `MAX_ARTIFACT_PATH` do contrato, `agentContract.ts:26`) que precisa sobreviver a `normalizeArtifactPath`. Falha devolve `VALIDATION_FAILED` 400.
- **Tipo:** `artifactPreviewKindOf(path) === null` devolve `ARTIFACT_TYPE_NOT_PREVIEWABLE` 422 antes de chamar o GitHub.
- **Leitura:** método novo `readFileUpTo(repo, path, ref, maxBytes)` no `GithubClient` (`github-client.ts:71-125`), implementado no cliente REST e no falso. Ele devolve `{ sha, size, content }`, com `content: null` quando o arquivo passa do teto ou quando o GitHub não manda o corpo. A Contents API devolve o base64 só até 1 MB; entre 1 e 100 MB responde `encoding: "none"` e `content: ""`. Hoje o `contentSchema` descarta isso e o `readFile` devolve `null` (`github-rest-client.ts:393-396`), o que confundiria "grande demais" com "não existe". O `readFile` atual fica intacto para os chamadores de hoje.
- **Cache:** `createTtlCache` (`apps/api/(shared)/lib/guard-cache.ts:19-54`) com TTL de 5 minutos, chave `owner/name@commitSha:path` em minúsculas no dono e no nome (o GitHub não diferencia maiúsculas nesses dois, como já assume `github-permission-cache.ts:11-14`). Guarda só o que foi achado, incluindo a resposta "grande demais", como o `guardCache` faz (`guard-cache.ts:61`). O conteúdo de um commit não muda, então o cache nunca serve dado velho; o TTL só limita a memória por instância.
- **Erros do GitHub:** `githubErrorResponse(error)` (`github-errors.ts:74-80`) e `githubAppNotConfiguredResponse()`, como na rota da spec (`spec/route.ts:32-58`).

**Códigos novos:**

| `error.code` | Status | Quando |
|---|---|---|
| `ARTIFACT_NOT_FOUND` | 404 | Evento inexistente, de outro card, que não é artefato de arquivo, ou arquivo ausente naquele commit |
| `ARTIFACT_TOO_LARGE` | 422 | Arquivo acima de `ARTIFACT_PREVIEW_MAX_BYTES`, ou o GitHub não mandou o corpo |
| `ARTIFACT_TYPE_NOT_PREVIEWABLE` | 422 | Extensão fora dos tipos com prévia |

Os três entram em `apiErrors` (`packages/internationalization/translations/packages/shared/utils.ts`, perto de `CARD_ARTIFACT_PATH_INVALID`, linha 121). O teste `apps/api/__tests__/apiErrorCodesTranslated.test.ts` cobra isso.

Códigos já existentes que a rota pode devolver: `BOARD_NOT_FOUND` 404 (guard), `CARD_NOT_FOUND` 404, `VALIDATION_FAILED` 400, `GITHUB_APP_NOT_CONFIGURED`, `GITHUB_REPOSITORY_NOT_ACCESSIBLE` 404, `GITHUB_RATE_LIMITED` 503, `GITHUB_UNAVAILABLE` 502.

### 5. Front-end

**Onde aparece.** No detalhe do card (página, modal ou painel), em dois pontos que já mostram o artefato:

- aba Artefatos (`CardArtifacts.tsx`, renderizado em `CardContentTabs.tsx:73-81`);
- chip de arquivo na linha do tempo (`CardEventItem.tsx:327-359`, dentro de `CardTimeline` e `CardActivityPanel`).

**Abertura.** Um `ArtifactPreviewProvider` envolve o corpo do card em `CardPageBody` (`CardDetailClient.tsx:396-513`), que contém tanto as abas quanto a atividade, inclusive na faixa `drafts`. O provider expõe `open(target)` por contexto e renderiza um único `ArtifactPreviewDialog`. Sem provider (contexto `null`), os dois pontos continuam com o link do GitHub de hoje.

**Diálogo.** `Dialog` do design system por cima do detalhe, como a galeria de prints (`ArtifactImageGallery.tsx:92-132`). No celular ocupa a tela inteira, com as mesmas classes do modo modal do overlay (`DetailOverlay.tsx:151`: `h-dvh max-h-dvh max-w-none rounded-none`, e no `md` `max-h-[90dvh] rounded-xl`). Largura no desktop: `md:max-w-4xl`. Corpo com rolagem própria.

**Tela · conteúdo de um artefato num commit · estados: carregando, vazio, erro, cheio.**

- Cabeçalho: nome do arquivo (`DialogTitle`), caminho em mono, sha curto (`shortSha`) e data (`useFormatDisplayDateTime`), etapa (`stageColumnName`).
- Barra de ações: "Voltar" (só depois de seguir um link relativo), "Copiar link" e "Abrir no GitHub" (`githubFileUrl(owner, name, commitSha, path)`).
- Aviso de versão mais nova, quando houver, com o botão "Ver a mais nova".
- Corpo: skeleton enquanto carrega; `markdown` pelo `SpecMarkdown`; `text` em `<pre>` monoespaçado com as classes do bloco de código do `SpecMarkdown` (`SpecMarkdown.tsx:282-291`); `csv` em tabela com as classes do `TableBlock` (`SpecMarkdown.tsx:203-250`) e a nota "Mostrando 200 de N linhas" quando corta; arquivo vazio mostra `Empty` com "Arquivo vazio"; erro mostra o texto traduzido do `error.code` (`handleClientError(new FormattedError(error, locale))`) com o "Abrir no GitHub" da barra sempre disponível.
- Componentes reutilizados: `Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `Button`, `Skeleton`, `Empty`, `Alert` (aviso de versão), `SpecMarkdown`.

**Links relativos.** `SpecMarkdown` ganha a prop opcional `onOpenRepoFile?: (path: string) => void`. Quando presente, um link que resolve para caminho do repositório com tipo de prévia continua sendo `<a href>` para o GitHub (clique do meio e Cmd+clique seguem abrindo fora), mas o clique simples chama `onOpenRepoFile(caminhoResolvido)`. Link externo, link de tipo sem prévia e imagem seguem como hoje. Os outros usos do `SpecMarkdown` (aba da spec, comentários, pedido) não passam a prop e não mudam.

A base dos links da prévia é `{ owner, name, ref: commitSha, documentPath: caminhoAtual }`, então o link para o GitHub aponta para o mesmo commit e a resolução parte da pasta do arquivo aberto (`resolveRepoPath(folderOf(documentPath), path)`, `SpecMarkdown.tsx:70`).

**Navegação.** O provider guarda uma trilha de alvos `{ eventId, path | null }`. Seguir um link relativo empilha `{ eventId: mesmo, path: resolvido }`; "Voltar" desempilha; fechar limpa a trilha.

**Copiar link.** Copia o endereço do card no board com a prévia aberta: `routes.boards.card(id, slug).url` (`paths.ts:34-39`) mais `?artifact=<eventId>` e, se for arquivo seguido por link, `&path=<caminho>`. O provider lê esses parâmetros com `useSearchParams` ao montar e abre a prévia. Ao fechar uma prévia aberta por parâmetro, o provider tira os parâmetros do endereço com `window.history.replaceState`, como o overlay já mexe no histórico sem navegação do Next. O botão segue o padrão de cópia do `RunnerCommandLine` (`RunnerCommandLine.tsx:45-54`): `navigator.clipboard.writeText`, estado `copied`/`failed` por 2 s.

**Versão mais nova.** Helper puro `newerArtifactOf(events, { path, createdAt })` em `latestArtifacts.ts`: devolve o evento de arquivo mais recente com o mesmo caminho e `createdAt` maior, ou `null`. Para o arquivo principal compara com o próprio evento. Para um arquivo seguido por link compara com qualquer evento de artefato desse caminho, já que ele também pode ter sido anexado por outra etapa.

**Itens da lista e do chip.** Quando `artifactPreviewKindOf(path)` não é `null` e há provider:

- em `CardArtifacts`, a linha vira `<button>` que abre a prévia, e um botão-ícone separado (`ExternalLink`, `aria-label` "Abrir {path} no GitHub") fica à direita;
- em `CardEventItem`, o chip vira `<button>` com o mesmo visual, e o link do GitHub fica no diálogo.

Tipo sem prévia mantém o link de hoje.

**Dados.**

- `queryKeys.boards.cardArtifact(id, slug, eventId, path)` → `[...cards(id), "artifact", slug, eventId, path ?? ""]` em `apps/app/shared/lib/queryKeys.ts`.
- Hook `useFindCardArtifact(boardId, slug, eventId, path)` + `findCardArtifact` no mesmo arquivo, com `useAuthorizedQuery`, `enabled: Boolean(boardId && slug && eventId)` e `staleTime: Number.POSITIVE_INFINITY` (o conteúdo de um commit não muda), no molde de `useFindCardSpecBySlug.tsx`. Sem prefetch no servidor: a prévia é aberta pela pessoa, e a página do card já evita ler o GitHub no RSC (`page.tsx:18`).
- Sem `fetch`/axios direto: tudo por `apiClient.boardCard.findArtifact`.

**CSV.** `parseCsvPreview(content, maxRows)` em `(components)/artifactCsv.ts`: separador vírgula, aspas duplas com `""` escapado, quebra de linha dentro de aspas, CRLF; devolve `{ header, rows, totalRows }`, com `rows` cortado em `maxRows`. Sem dependência nova.

**Motion.** Nenhuma animação nova; o diálogo usa a transição padrão do `Dialog` do design system, a mesma da galeria de prints.

### 6. i18n

Bloco novo `cardDetail.artifacts.preview` em `packages/internationalization/translations/apps/app/pages/common/boards.ts` (o bloco `artifacts` está nas linhas 1328-1343), mais `openPreview` e os três `apiErrors`. Árvore na seção 10.6.

### 7. Autorização e segurança

- Guard `requireBoardApi("view")` em toda leitura; o app nunca é a única barreira.
- O repositório vem do board e o ref vem do evento. O cliente escolhe só o evento (que tem de ser do card do board) e, opcionalmente, um caminho, que passa pelo mesmo filtro do `attach_artifact` e vai para a URL com `encodeFilePath` (`github-rest-client.ts:211`). Não há como apontar para outro repositório nem outro commit.
- Ler outro arquivo do mesmo repositório não amplia acesso: o papel efetivo exige ao menos `read` no repositório (`ACCESS.md:49`).
- Conteúdo de agente é dado (regra 16). Markdown passa só pelo lexer do `marked`, sem HTML cru (`SpecMarkdown.tsx:322-326`); texto e CSV vão como nós de texto do React. Nada de `dangerouslySetInnerHTML` na prévia.
- O token do App fica no servidor (regra 15); o DTO não leva sha de blob, token nem URL assinada.
- Memória: no pior caso o cache guarda 1 MB por arquivo aberto, por instância, por 5 minutos. Para uso pessoal é aceitável; se virar problema, o `createTtlCache` ganha teto de entradas (registrado em Riscos).

### 8. Testes (Vitest)

| Nível | Arquivo | O que prova |
|---|---|---|
| Unit (contrato) | `packages/kanban-contract/__tests__/artifactPreview.test.ts`, ao lado de `artifactImage.test.ts` | `artifactPreviewKindOf`: `.md`/`.markdown` → `markdown`; `.csv` → `csv`; `.json`, `.yml`, `.ts`, `.txt` → `text`; `.png`, `.zip`, sem extensão → `null`; extensão em maiúsculas; ponto em pasta (`a.b/file`) não conta como extensão |
| Unit (cliente REST) | `apps/api/__tests__/githubRestClient.test.ts` | `readFileUpTo`: base64 abaixo do teto decodifica; `size` acima do teto → `content: null`; `encoding: "none"` → `content: null`; 404 e diretório → `null` |
| Unit (cliente falso) | `apps/api/__tests__/githubFakeClient.test.ts` | arquivos sintéticos de artefato por caminho; o `.large.` volta com `content: null` e `size` de 2 MB |
| Unit (cache) | junto do teste da rota, ou `artifactContentCache.test.ts` | segunda leitura do mesmo `commitSha` + caminho não chama o cliente; chave ignora maiúsculas no dono e no nome |
| Unit (schema) | `apps/api/__tests__/cardArtifactSchema.test.ts` | `path` ausente ok; `..`, `/abs`, `a\\b`, vazio e mais de 1.024 caracteres → `VALIDATION_FAILED` |
| Rota (`vi.mock` do guard, dos repositórios e de `getGithubClient`) | `apps/api/__tests__/cardArtifactRoute.test.ts`, no molde de `boardCardsRoutes.test.ts:127` | 200 com o DTO; lê no `commitSha` do evento e no repositório do board (asserção nos argumentos do mock); evento de outro card → 404 `ARTIFACT_NOT_FOUND`; evento `image` → 404; card inexistente → 404 `CARD_NOT_FOUND`; arquivo ausente → 404 `ARTIFACT_NOT_FOUND`; grande → 422 `ARTIFACT_TOO_LARGE`; `.zip` → 422 `ARTIFACT_TYPE_NOT_PREVIEWABLE` sem chamar o GitHub; `?path=` lê no mesmo commit; `?path=../x` → 400; App sem configurar → `GITHUB_APP_NOT_CONFIGURED`; `GithubApiError` de cota → 503 |
| Unit (app) | `apps/app/__tests__/artifactCsv.test.ts` | aspas, vírgula e quebra de linha dentro de aspas, CRLF, corte em 200 com `totalRows` real, arquivo vazio |
| Unit (app) | `apps/app/__tests__/latestArtifacts.test.ts` (já existe) | `newerArtifactOf`: devolve o mais novo do mesmo caminho; `null` quando o atual é o mais novo; ignora imagens e outros caminhos |
| Componente | `apps/app/__tests__/specMarkdown.test.tsx` (já existe) | com `onOpenRepoFile`, clique num link relativo `.md` chama o callback com o caminho resolvido e mantém o `href` do GitHub; link externo e `.png` não chamam; sem a prop, nada muda |
| Componente | `apps/app/__tests__/artifactPreviewDialog.test.tsx`, com `apiClient` mockado | markdown renderizado; texto em `<pre>`; CSV em tabela com a nota de corte; erro `ARTIFACT_TOO_LARGE` mostra o texto traduzido e o link do GitHub; link relativo abre o outro arquivo e "Voltar" retorna; aviso de versão mais nova aparece e troca de evento; "Copiar link" escreve o endereço com `?artifact=` |
| Componente | `apps/app/__tests__/cardArtifactsImages.test.tsx` (já existe) ou teste novo de `CardArtifacts` | arquivo com prévia vira botão que abre o diálogo; tipo sem prévia continua link; sem provider continua link |
| Fixture | `apps/api/__tests__/cardTimelineFixture.test.ts` | segue verde com os eventos novos da fixture |

Nenhum teste exige emulador ou app de pé: o objeto aqui é lógica de rota, cliente HTTP e renderização, não infraestrutura.

### 9. O que o `/test` vai percorrer

**Preparação.** `pnpm emulators`, `pnpm seed`, `pnpm --filter api seed:timeline <boardId> <slug>` e `pnpm dev`, com o cliente falso do GitHub. A fixture (`apps/api/scripts/fixtures/card-timeline.json`) ganha artefatos para produzir cada estado (seção 10.5): `plan.md` em dois commits (mais antigo e mais novo), `results.csv` com 250 linhas, `handoff.json`, `trace.large.log` (2 MB) e `screens.zip`.

**Fluxos:**

1. Aba Artefatos → `plan.md`: diálogo abre com markdown renderizado, sha curto e data. A linha `<script>` do arquivo aparece como texto.
2. No `plan.md`, link relativo para `notes.md` e para `specs/README.md`: abre a prévia do outro arquivo no mesmo sha; "Voltar" volta ao `plan.md`. Link `https://example.com` abre em aba nova. A imagem continua como link.
3. Linha do tempo → chip do `plan.md` antigo: aviso "Há uma versão mais nova"; "Ver a mais nova" troca para o sha novo.
4. `results.csv`: tabela com 200 linhas e a nota "Mostrando 200 de 250 linhas".
5. `handoff.json`: bloco monoespaçado.
6. `trace.large.log`: aviso de arquivo grande com o link, sem travar.
7. `screens.zip`: sem botão de prévia, só o link do GitHub, como hoje.
8. "Copiar link", colar o endereço numa aba nova: o card abre com a prévia aberta; fechar tira `?artifact=` do endereço.
9. Repetir 1 com o detalhe em modo página, modal e painel.
10. Papéis: um `viewer` lê a prévia; uma conta que não é membro recebe 404 na rota (por chamada direta, já que a tela nem abre o board).

**Combinações:** tema claro e escuro; desktop 1280 px e celular 390 px (diálogo em tela inteira, tabela do CSV com rolagem lateral, `<pre>` sem estourar a largura).

**Fora do alcance sem infra externa (🔒):** leitura real na Contents API com arquivo acima de 1 MB num repositório de verdade. O caso fica coberto pelo teste unitário do cliente REST e pelo cliente falso.

### 10. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Prévia de markdown no board**
  Clicar num artefato `.md` na aba Artefatos abre um diálogo sobre o detalhe do card com o conteúdo renderizado pelo `SpecMarkdown`, na versão do `commitSha` do evento. HTML cru do arquivo (por exemplo, uma linha `<script>`) aparece como texto e nunca executa. O diálogo funciona com o detalhe em modo página, modal e painel.

- [ ] **Prévia a partir da linha do tempo**
  O chip de arquivo de um evento `artifact` na linha do tempo abre o mesmo diálogo, para aquele evento específico (não para a versão mais recente do caminho). Chip de print (`kind: "image"`) continua com a prévia de imagem atual, sem mudança.

- [ ] **Texto e código em bloco monoespaçado**
  `.txt`, `.json`, `.yml`, `.yaml`, `.ts` e as demais extensões de texto do contrato aparecem num bloco monoespaçado, com o conteúdo exatamente como está no arquivo. Linhas longas rolam na horizontal dentro do bloco, sem estourar a largura do diálogo no celular.

- [ ] **CSV como tabela com corte em 200 linhas**
  Um `.csv` aparece como tabela, com a primeira linha como cabeçalho. Com mais de 200 linhas de dados, mostra as 200 primeiras e a nota "Mostrando 200 de N linhas", com N real. Campos entre aspas com vírgula ou quebra de linha ficam numa célula só. CSV vazio mostra o estado "Arquivo vazio".

- [ ] **Tipo sem prévia continua só com o link**
  Um artefato `.zip`, `.png` ou sem extensão não ganha botão de prévia: a linha e o chip continuam sendo o link "Abrir no GitHub" de hoje. Chamada direta à rota para esse evento responde 422 `ARTIFACT_TYPE_NOT_PREVIEWABLE` sem consultar o GitHub.

- [ ] **Teto de 1 MB**
  Um artefato acima de 1 MB (2 MB na fixture) abre o diálogo com o aviso traduzido de `ARTIFACT_TOO_LARGE` e o botão "Abrir no GitHub", sem travar a tela. A rota responde 422 `ARTIFACT_TOO_LARGE`. Um arquivo para o qual o GitHub não manda o corpo (`encoding: "none"`) recebe o mesmo tratamento.

- [ ] **Link relativo abre outro arquivo no mesmo commit**
  No markdown da prévia, um link relativo para outro arquivo do repositório com tipo de prévia (por exemplo, `notes.md` ou `../../../../specs/README.md`) abre a prévia desse arquivo no mesmo `commitSha`, e "Voltar" retorna ao anterior. Cmd+clique ou clique do meio abre o arquivo no GitHub, no mesmo commit. Link que sai da raiz do repositório vira texto, como no `SpecMarkdown` atual.

- [ ] **Link externo e imagem abrem fora**
  Link `http(s)` abre em aba nova com `rel="noreferrer noopener"`. Imagem do markdown continua como link com o texto alternativo, nunca `<img>`. Link relativo para tipo sem prévia (`.png`) abre o GitHub.

- [ ] **Sha curto, data e etapa**
  O cabeçalho do diálogo mostra o nome do arquivo, o caminho completo, o sha curto (7 caracteres), a data do evento formatada pelo locale e a etapa que anexou o artefato. Num arquivo seguido por link, sha e data são os do evento de origem.

- [ ] **Aviso de versão mais nova**
  Ao abrir um evento cujo caminho foi anexado de novo por um evento posterior, o diálogo avisa que há versão mais nova, com o sha curto dela, e "Ver a mais nova" troca a prévia para esse evento. Abrindo a versão mais recente, o aviso não aparece. Num arquivo seguido por link que também foi anexado depois, o aviso aparece da mesma forma.

- [ ] **Abrir no GitHub e Copiar link**
  "Abrir no GitHub" abre `github.com/<dono>/<repo>/blob/<commitSha>/<caminho>` em aba nova. "Copiar link" copia o endereço do card no board com `?artifact=<eventId>` (e `&path=` num arquivo seguido por link) e mostra "Copiado" por 2 s, ou "Não foi possível copiar" se o navegador recusar. Colar o endereço numa aba nova abre o card com a prévia aberta, e fechar a prévia tira os parâmetros do endereço.

- [ ] **Escopo da rota: o cliente não escolhe repositório nem commit**
  A rota lê sempre no repositório do board e no `commitSha` gravado no evento. Um `eventId` de outro card ou de outro board responde 404 `ARTIFACT_NOT_FOUND`, igual a um id inexistente. `?path=` com `..`, barra inicial, `\`, vazio ou acima de 1.024 caracteres responde 400 `VALIDATION_FAILED`.

- [ ] **Papéis**
  `viewer`, `operator`, `maintainer` e `owner` leem a prévia. Quem não é membro do board recebe 404 `BOARD_NOT_FOUND`. Sem sessão, 401 do guard.

- [ ] **Falhas do GitHub**
  App não configurado responde `GITHUB_APP_NOT_CONFIGURED`; cota esgotada, 503 `GITHUB_RATE_LIMITED`; GitHub fora, 502 `GITHUB_UNAVAILABLE`. Em todos os casos o diálogo mostra o texto traduzido e mantém o "Abrir no GitHub"; nenhum stack trace chega à tela.

- [ ] **Cache por commit**
  Abrir o mesmo arquivo duas vezes em 5 minutos na mesma instância da API faz uma só leitura no GitHub (provado em teste unitário). No app, reabrir a mesma prévia na sessão não refaz a requisição, porque o conteúdo de um commit não muda.

- [ ] **Antes e depois**
  Sem o provider (fora do detalhe do card) a linha e o chip continuam sendo o link do GitHub. Os outros usos do `SpecMarkdown` (spec, comentários, pedido) mantêm os links relativos apontando para o GitHub, como antes.

- [ ] **Tema e responsivo**
  O diálogo, o aviso, o bloco de texto e a tabela do CSV ficam legíveis em tema claro e escuro, com os tokens do design system. A 390 px o diálogo ocupa a tela inteira, a barra de ações cabe sem cortar rótulos e a tabela rola na horizontal.

- [ ] **Clique repetido e troca rápida**
  Clicar várias vezes no mesmo artefato abre um só diálogo. Trocar de arquivo por link relativo enquanto o anterior ainda carrega mostra o arquivo novo, sem piscar o conteúdo do anterior (chave de query por `eventId` + caminho).

---

## Etapa 2: blueprint técnico

### 10.1 Contrato: `packages/kanban-contract/src/artifactPreview.ts`

```ts
const BYTES_PER_KIB = 1024;

/** The Contents API of GitHub only sends a file's body inline up to 1 MB. */
export const ARTIFACT_PREVIEW_MAX_BYTES = BYTES_PER_KIB * BYTES_PER_KIB;

export const ARTIFACT_CSV_PREVIEW_MAX_ROWS = 200;

export const ARTIFACT_PREVIEW_KINDS = ["markdown", "text", "csv"] as const;
export type ArtifactPreviewKind = (typeof ARTIFACT_PREVIEW_KINDS)[number];

const KIND_BY_EXTENSION: Record<string, ArtifactPreviewKind> = {
    md: "markdown",
    markdown: "markdown",
    csv: "csv",
    txt: "text", log: "text", json: "text", jsonc: "text",
    yml: "text", yaml: "text", toml: "text", ini: "text", xml: "text",
    ts: "text", tsx: "text", js: "text", jsx: "text", mjs: "text", cjs: "text",
    css: "text", scss: "text", html: "text", sh: "text", py: "text",
    rb: "text", go: "text", rs: "text", java: "text", kt: "text",
    sql: "text", graphql: "text", prisma: "text", rules: "text",
    diff: "text", patch: "text",
};

export function artifactPreviewKindOf(path: string): ArtifactPreviewKind | null {
    const fileName = path.split("/").at(-1) ?? "";
    const dot = fileName.lastIndexOf(".");
    if (dot <= 0) {
        return null;
    }
    return KIND_BY_EXTENSION[fileName.slice(dot + 1).toLowerCase()] ?? null;
}
```

```diff
 // packages/kanban-contract/src/index.ts
 export * from "./artifactImage";
+export * from "./artifactPreview";
```

### 10.2 SDK

```ts
// packages/sdk/src/types/board/cardEvent.ts
import type { ArtifactPreviewKind, ... } from "@repo/kanban-contract";

/** A committed file read at the commit its artifact event recorded. */
export type CardArtifactContentDTO = {
    eventId: string;
    /** The path read: the event's, or the one a relative link pointed to. */
    path: string;
    commitSha: string;
    /** When the stage attached the artifact. */
    attachedAt: string;
    kind: ArtifactPreviewKind;
    size: number;
    content: string;
};

/** `path` opens another file of the repository at the same commit. */
export type CardArtifactContentQuery = { path?: string };
```

```ts
// packages/sdk/src/actions/boardCard/action.ts
async findArtifact(
    boardId: string,
    slug: string,
    eventId: string,
    query: CardArtifactContentQuery = {}
): Promise<CardArtifactContentDTO> {
    const { data } = await this.client.request<Response<CardArtifactContentDTO>>({
        url: `${cardPath(boardId, slug)}/artifacts/${encodeURIComponent(eventId)}`,
        method: "GET",
        params: query.path ? { path: query.path } : {},
    });
    return data.data;
}
```

Os tipos novos saem pelo barril que já existe: `packages/sdk/src/types/board/index.ts:6` reexporta `cardEvent.ts`.

### 10.3 API

**Cliente do GitHub (`github-client.ts`):**

```ts
/** `content: null` when the file is over `maxBytes` or GitHub withheld its body. */
export type GithubFileReadout = { sha: string; size: number; content: string | null };

export type GithubClient = {
    // ...
    readFileUpTo(
        repo: GithubRepositoryRef,
        path: string,
        ref: string,
        maxBytes: number
    ): Promise<GithubFileReadout | null>;
};
```

**REST (`github-rest-client.ts`):**

```ts
const sizedContentSchema = z.union([
    z.object({
        type: z.literal("file"),
        sha: z.string(),
        size: z.number().int().nonnegative(),
        encoding: z.string(),
        content: z.string(),
    }),
    z.object({ type: z.string() }),
    z.array(z.unknown()),
]);

async readFileUpTo(repo, path, ref, maxBytes) {
    const response = await send(/* mesma URL do readFile */);
    if (response.status === HTTP_STATUS.NOT_FOUND) return null;
    if (!response.ok) throw classify(response);
    const body = await readJson(response, sizedContentSchema);
    if (Array.isArray(body) || !("sha" in body)) return null;
    // Between 1 and 100 MB the Contents API answers `encoding: "none"` and an empty body.
    if (body.size > maxBytes || body.encoding !== "base64") {
        return { sha: body.sha, size: body.size, content: null };
    }
    return {
        sha: body.sha,
        size: body.size,
        content: Buffer.from(body.content, "base64").toString("utf8"),
    };
}
```

**Falso (`github-fake-client.ts`):** `readFileUpTo` procura `sample.files[path]` em qualquer ref e, sem achar, chama `syntheticArtifact(path)`, que só responde para caminhos sob `docs/features/<slug>/`:

| Caminho | Conteúdo sintético |
|---|---|
| `.../analyze/plan.md` | título, tabela, lista de tarefas, uma linha `<script>alert(1)</script>`, `[notas](notes.md)`, `[backlog](../../../../specs/README.md)`, `[externo](https://example.com)`, `![print](print.png)` |
| `.../notes.md` | markdown curto com `[voltar ao plano](plan.md)` |
| `*.csv` | cabeçalho + 250 linhas, uma delas com campo entre aspas contendo vírgula |
| `*.json` | objeto pequeno formatado |
| `*.large.*` | `{ sha, size: 2 * 1024 * 1024, content: null }` quando `maxBytes` é menor |

O sha sintético reusa `blobSha` (`github-fake-client.ts:23-29`). O `readFile` do falso não muda.

**Leitura com cache (`apps/api/(shared)/lib/card-artifact-content.ts`):**

```ts
import { ARTIFACT_PREVIEW_MAX_BYTES } from "@repo/kanban-contract";
import { createTtlCache } from "./guard-cache";

const ARTIFACT_CONTENT_TTL_MS = 300_000;

export const artifactContentCache =
    createTtlCache<GithubFileReadout>(ARTIFACT_CONTENT_TTL_MS);

const cacheKey = (repo: GithubRepositoryRef, commitSha: string, path: string) =>
    `${repo.owner.toLowerCase()}/${repo.name.toLowerCase()}@${commitSha}:${path}`;

/** What a commit holds never changes, so a hit is never stale. */
export async function readArtifactFile(
    client: GithubClient,
    repo: GithubRepositoryRef,
    commitSha: string,
    path: string
): Promise<GithubFileReadout | null> {
    const key = cacheKey(repo, commitSha, path);
    const cached = artifactContentCache.get(key);
    if (cached) return cached;
    const file = await client.readFileUpTo(repo, path, commitSha, ARTIFACT_PREVIEW_MAX_BYTES);
    if (file) artifactContentCache.set(key, file);
    return file;
}
```

**Validação (`apps/api/(shared)/validation/card-artifact.schema.ts`):**

```ts
const MAX_ARTIFACT_PATH = 1024;

const artifactContentQuerySchema = z.object({
    path: z
        .string()
        .max(MAX_ARTIFACT_PATH)
        .transform((value, ctx) => {
            const normalized = normalizeArtifactPath(value);
            if (normalized === null) {
                ctx.addIssue({ code: "custom" });
                return z.NEVER;
            }
            return normalized;
        })
        .optional(),
});

export function parseArtifactContentQuery(req: Request): Parsed<{ path?: string }> {
    const params = new URL(req.url).searchParams;
    const parsed = artifactContentQuerySchema.safeParse({
        path: params.get("path") ?? undefined,
    });
    return parsed.success ? { ok: true, value: parsed.data } : validationFailed();
}
```

`normalizeArtifactPath` vem de `@/(shared)/lib/card-events` (já exportado, `card-events.ts:33`).

**Rota (`apps/api/app/(routes)/boards/[id]/cards/[slug]/artifacts/[eventId]/route.ts`):**

```ts
type ArtifactRouteParams = { id: string; slug: string; eventId: string };

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/** Reads at the commit the event recorded, in the board's repository; the caller picks neither. */
export const GET = requireBoardApi<ArtifactRouteParams>("view", async (req, ctx) => {
    const query = parseArtifactContentQuery(req);
    if (!query.ok) return query.response;

    const card = await cardRepository.findBySlug(ctx.board.id, ctx.params.slug);
    if (!card) return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);

    const event = await cardEventRepository.findInCard(card.id, ctx.params.eventId);
    if (!(event?.type === "artifact" && event.artifact.kind === "file")) {
        return errorResponse("ARTIFACT_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }

    const path = query.value.path ?? event.artifact.path;
    const kind = artifactPreviewKindOf(path);
    if (kind === null) {
        return errorResponse("ARTIFACT_TYPE_NOT_PREVIEWABLE", HTTP_STATUS.UNPROCESSABLE_ENTITY);
    }

    const client = getGithubClient();
    if (!client) return githubAppNotConfiguredResponse();

    try {
        const file = await readArtifactFile(client, ctx.board.repository, event.artifact.commitSha, path);
        if (!file) return errorResponse("ARTIFACT_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
        if (file.content === null) {
            return errorResponse("ARTIFACT_TOO_LARGE", HTTP_STATUS.UNPROCESSABLE_ENTITY);
        }
        const data: CardArtifactContentDTO = {
            eventId: event.id,
            path,
            commitSha: event.artifact.commitSha,
            attachedAt: event.createdAt,
            kind,
            size: file.size,
            content: file.content,
        };
        return Response.json({ data });
    } catch (error) {
        const response = githubErrorResponse(error);
        if (!response) throw error;
        return response;
    }
});
```

**Exemplo de requisição e resposta:**

```http
GET /boards/b_123/cards/search-cards/artifacts/evt_9f2?path=specs/README.md
```

```json
{
  "data": {
    "eventId": "evt_9f2",
    "path": "specs/README.md",
    "commitSha": "3f2a9c1e7b4d5a6f8e9c0b1a2d3e4f5a6b7c8d9e",
    "attachedAt": "2026-12-08T10:15:00.000Z",
    "kind": "markdown",
    "size": 1834,
    "content": "# Backlog\n\n..."
  }
}
```

```json
{ "error": { "code": "ARTIFACT_TOO_LARGE" } }
```

**Tabela `error.code` → status:**

| `error.code` | Status |
|---|---|
| `ARTIFACT_NOT_FOUND` | 404 |
| `ARTIFACT_TOO_LARGE` | 422 |
| `ARTIFACT_TYPE_NOT_PREVIEWABLE` | 422 |
| `CARD_NOT_FOUND` | 404 |
| `VALIDATION_FAILED` | 400 |
| `BOARD_NOT_FOUND` (guard) | 404 |
| `GITHUB_APP_NOT_CONFIGURED`, `GITHUB_REPOSITORY_NOT_ACCESSIBLE`, `GITHUB_RATE_LIMITED`, `GITHUB_UNAVAILABLE` | os de `github-errors.ts` |

**Persistência:** nenhuma escrita. Sem mapper ou repositório novo.

### 10.4 Front: árvore de arquivos

```
apps/app/shared/lib/queryKeys.ts                       (+ cardArtifact)
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (hooks)/useFindCardArtifact.tsx                      (novo: findCardArtifact + useFindCardArtifact)
  (components)/artifactPreviewContext.ts               (novo: contexto + tipo ArtifactPreviewTarget)
  (components)/ArtifactPreviewProvider.tsx             (novo: trilha, parâmetros da URL, renderiza o diálogo)
  (components)/ArtifactPreviewDialog.tsx               (novo: cabeçalho, ações, aviso de versão, estados)
  (components)/ArtifactContent.tsx                     (novo: markdown | text | csv)
  (components)/artifactCsv.ts                          (novo: parseCsvPreview)
  (components)/artifactPreviewLink.ts                  (novo: monta e lê ?artifact=&path=)
  (components)/latestArtifacts.ts                      (+ newerArtifactOf)
  (components)/SpecMarkdown.tsx                        (+ prop onOpenRepoFile)
  (components)/CardArtifacts.tsx                       (linha vira botão + ícone do GitHub)
  (components)/CardEventItem.tsx                       (chip vira botão)
  (pages)/[id]/cards/[slug]/CardDetailClient.tsx       (CardPageBody envolto no provider)
```

**Contexto:**

```ts
// artifactPreviewContext.ts
export type ArtifactPreviewTarget = { eventId: string; path: string | null };
export type ArtifactPreviewContextValue = { open: (target: ArtifactPreviewTarget) => void };
export const ArtifactPreviewContext = createContext<ArtifactPreviewContextValue | null>(null);
```

**Provider (esboço):**

```tsx
"use client";
export function ArtifactPreviewProvider({ board, card, boardsDictionary, children }: Props) {
    const searchParams = useSearchParams();
    const [trail, setTrail] = useState<ArtifactPreviewTarget[]>(() => {
        const initial = artifactTargetFromSearch(searchParams);
        return initial ? [initial] : [];
    });
    const value = useMemo(() => ({ open: (target) => setTrail([target]) }), []);
    const current = trail.at(-1) ?? null;
    const close = () => {
        setTrail([]);
        if (artifactTargetFromSearch(new URLSearchParams(window.location.search))) {
            window.history.replaceState(null, "", window.location.pathname);
        }
    };
    return (
        <ArtifactPreviewContext.Provider value={value}>
            {children}
            <ArtifactPreviewDialog
                board={board}
                boardsDictionary={boardsDictionary}
                canGoBack={trail.length > 1}
                card={card}
                onBack={() => setTrail((items) => items.slice(0, -1))}
                onClose={close}
                onOpenRepoFile={(path) => current && setTrail((items) => [...items, { eventId: current.eventId, path }])}
                onReplace={(target) => setTrail([target])}
                target={current}
            />
        </ArtifactPreviewContext.Provider>
    );
}
```

**Diálogo (pontos que importam):**

- `useListCardEvents(board.id, card.slug)` dá o evento de origem (sha, data, etapa) sem nova leitura; se o evento não estiver na lista (link copiado de evento que sumiu), o diálogo usa o que vier da API.
- `useFindCardArtifact(board.id, card.slug, target.eventId, target.path)`.
- `newerArtifactOf(events, { path: caminhoAtual, createdAt: evento.createdAt })` → `Alert` com "Ver a mais nova" → `onReplace({ eventId: newer.id, path: null })`.
- `ArtifactContent` recebe `kind`, `content` e a base de links `{ owner, name, ref: commitSha, documentPath: path }`, e repassa `onOpenRepoFile` ao `SpecMarkdown`.

**`SpecMarkdown` (pseudo-diff):**

```diff
 type SpecMarkdownProps = {
     content: string;
     links: SpecLinkBase;
     className?: string;
+    /** Opens a repository file with a preview inside the board instead of on GitHub. */
+    onOpenRepoFile?: (path: string) => void;
 };

 type RenderContext = {
     links: SpecLinkBase;
+    onOpenRepoFile?: (path: string) => void;
     ...
 };

+export function resolveRepoLinkPath(href: string, links: SpecLinkBase): string | null
+// mesmo filtro de resolveSpecHref, devolvendo o caminho no repositório (sem âncora) ou null
+// para link externo, âncora, esquema estranho ou caminho fora da raiz

 case "link": {
     const href = resolveSpecHref(link.href, ctx.links);
+    const repoPath = ctx.onOpenRepoFile ? resolveRepoLinkPath(link.href, ctx.links) : null;
+    const previewable = repoPath !== null && artifactPreviewKindOf(repoPath) !== null;
     ...
     <a
         className={LINK_CLASS}
         href={href}
+        onClick={previewable ? (event) => {
+            if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
+            event.preventDefault();
+            ctx.onOpenRepoFile?.(repoPath);
+        } : undefined}
         rel="noreferrer noopener"
         target="_blank"
     >
```

`resolveSpecHref` continua com a mesma assinatura e passa a usar `resolveRepoLinkPath` por dentro, então os testes atuais (`specMarkdown.test.tsx:60-75`) seguem valendo. O `SpecInlineMarkdown` não muda.

**`CardArtifacts` (pseudo-diff):**

```diff
+const preview = useContext(ArtifactPreviewContext);
 {artifacts.map((event) => {
+    const canPreview = preview !== null && artifactPreviewKindOf(path) !== null;
     return (
-        <li key={path}><a href={githubFileUrl(...)} ...>{conteúdo}</a></li>
+        <li className="flex items-start gap-1" key={path}>
+            {canPreview ? (
+                <button aria-label={fillMessage(artifactsCopy.openPreview, { path })}
+                        className="group flex min-w-0 flex-1 items-start gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent"
+                        onClick={() => preview.open({ eventId: event.id, path: null })}
+                        type="button">
+                    {conteúdo}
+                </button>
+            ) : (
+                <a ...link de hoje...>{conteúdo}</a>
+            )}
+            {canPreview ? (
+                <a aria-label={fillMessage(artifactsCopy.openOnGithub, { path })}
+                   className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
+                   href={githubFileUrl(owner, name, commitSha, path)}
+                   rel="noreferrer noopener" target="_blank">
+                    <ExternalLink aria-hidden />
+                </a>
+            ) : null}
+        </li>
     );
 })}
```

O componente vira `"use client"` por causa do `useContext` (hoje é importado por `CardContentTabs`, que já é client, então nada muda no bundle).

**`CardEventItem` (pseudo-diff):**

```diff
 const { path, commitSha } = event.artifact;
+const canPreview = preview !== null && artifactPreviewKindOf(path) !== null;
+if (canPreview) {
+    return (
+        <button aria-label={fillMessage(detailCopy.artifacts.openPreview, { path })}
+                className="flex w-fit max-w-full items-center gap-2 rounded-md border border-border bg-card px-2 py-1 text-left text-sm transition-colors hover:bg-accent"
+                onClick={() => preview.open({ eventId: event.id, path: null })}
+                type="button">
+            {o mesmo FileText + path + shortSha}
+        </button>
+    );
+}
 return (<a ...link de hoje...>);
```

O `preview` vem de `useContext(ArtifactPreviewContext)` no componente que renderiza o corpo do evento.

**`CardDetailClient` (pseudo-diff):**

```diff
 function CardPageBody(...) {
     ...
-    if (card.lane === "drafts") { return sideBySide ? (...) : draft; }
-    ...
-    return (<div className=...>{main}<aside>{activity}</aside></div>);
+    return (
+        <ArtifactPreviewProvider board={board} boardsDictionary={boardsDictionary} card={card}>
+            {o mesmo conteúdo de hoje, em todos os ramos}
+        </ArtifactPreviewProvider>
+    );
 }
```

Como o `CardDetailClient` usa `useParams` e a página é dinâmica (lê cookies no `getServerApiClient`), o `useSearchParams` do provider não exige `Suspense` novo. Se o build reclamar, o provider ganha um `Suspense` com o próprio `children` como fallback.

**Hook:**

```ts
// (hooks)/useFindCardArtifact.tsx
export async function findCardArtifact(
    boardId: string | undefined,
    slug: string | undefined,
    eventId: string | undefined,
    path: string | null
): Promise<CardArtifactContentDTO | undefined> {
    if (!(boardId && slug && eventId)) return;
    return await apiClient.boardCard.findArtifact(boardId, slug, eventId, path ? { path } : {});
}

export function useFindCardArtifact(boardId, slug, eventId, path) {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.cardArtifact(boardId ?? "", slug ?? "", eventId ?? "", path),
        queryFn: () => findCardArtifact(boardId, slug, eventId, path),
        enabled: Boolean(boardId && slug && eventId),
        staleTime: Number.POSITIVE_INFINITY,
        retry: false,
    });
    return { data, isLoading, error };
}
```

`retry: false` porque `ARTIFACT_TOO_LARGE` e `ARTIFACT_NOT_FOUND` não mudam numa nova tentativa.

### 10.5 Fixture do `/test`

Em `apps/api/scripts/fixtures/card-timeline.json`, eventos `artifact` novos (chaves e `minutesAgo` escolhidos para não mexer na pergunta pendente `"04"`):

| Caminho | `commitSha` | Para quê |
|---|---|---|
| `docs/features/{slug}/analyze/plan.md` | sha novo, mais recente que o do evento `"03"` | aviso de versão mais nova no evento `"03"` |
| `docs/features/{slug}/test/results.csv` | qualquer | tabela com corte |
| `docs/features/{slug}/develop/handoff.json` | qualquer | bloco de texto |
| `docs/features/{slug}/test/trace.large.log` | qualquer | aviso de arquivo grande |
| `docs/features/{slug}/test/screens.zip` | qualquer | tipo sem prévia |

O `cardTimelineFixture.test.ts` precisa seguir verde; se ele conta eventos, o número sobe junto.

### 10.6 i18n

```ts
// packages/internationalization/translations/apps/app/pages/common/boards.ts
// cardDetail.artifacts
openPreview: "Ler {path} no board",
preview: {
    back: "Voltar",
    copyLink: "Copiar link",
    copied: "Copiado",
    copyFailed: "Não foi possível copiar",
    openOnGithub: "Abrir no GitHub",
    close: "Fechar",
    meta: "Commit {sha} · {date}",
    loading: "Carregando o arquivo…",
    empty: "Arquivo vazio",
    csvTruncated: "Mostrando {shown} de {total} linhas.",
    newer: {
        title: "Há uma versão mais nova deste arquivo",
        body: "A etapa {stage} anexou o commit {sha} em {date}.",
        action: "Ver a mais nova",
    },
},
```

```ts
// packages/internationalization/translations/packages/shared/utils.ts (apiErrors)
ARTIFACT_NOT_FOUND:
    "Este arquivo não está no commit que a etapa registrou.",
ARTIFACT_TOO_LARGE:
    "O arquivo passa de 1 MB, o limite da leitura no board. Abra no GitHub para ver.",
ARTIFACT_TYPE_NOT_PREVIEWABLE:
    "Este tipo de arquivo não tem leitura no board. Abra no GitHub para ver.",
```

O texto final passa pela skill `/i18n-sync` no `/develop`.

### 10.7 Arquivos tocados

| Camada | Arquivo | Mudança |
|---|---|---|
| contrato | `packages/kanban-contract/src/artifactPreview.ts` | novo |
| contrato | `packages/kanban-contract/src/index.ts` | export |
| contrato | `packages/kanban-contract/__tests__/artifactPreview.test.ts` | novo |
| SDK | `packages/sdk/src/types/board/cardEvent.ts` | `CardArtifactContentDTO`, `CardArtifactContentQuery` |
| SDK | `packages/sdk/src/actions/boardCard/action.ts` | `findArtifact` |
| API | `apps/api/(shared)/lib/github/github-client.ts` | `GithubFileReadout`, `readFileUpTo` no tipo |
| API | `apps/api/(shared)/lib/github/github-rest-client.ts` | `sizedContentSchema`, `readFileUpTo` |
| API | `apps/api/(shared)/lib/github/github-fake-client.ts` | `readFileUpTo`, `syntheticArtifact` |
| API | `apps/api/(shared)/lib/card-artifact-content.ts` | novo: cache + `readArtifactFile` |
| API | `apps/api/(shared)/validation/card-artifact.schema.ts` | novo |
| API | `apps/api/app/(routes)/boards/[id]/cards/[slug]/artifacts/[eventId]/route.ts` | novo |
| API | `apps/api/scripts/fixtures/card-timeline.json` | eventos de artefato |
| API | `apps/api/__tests__/cardArtifactRoute.test.ts`, `cardArtifactSchema.test.ts` | novos |
| API | `apps/api/__tests__/githubRestClient.test.ts`, `githubFakeClient.test.ts` | casos novos |
| API | mocks de `GithubClient` em testes que montam o tipo inteiro | `readFileUpTo` no objeto, se o tipo exigir |
| app | `apps/app/shared/lib/queryKeys.ts` | `cardArtifact` |
| app | `(hooks)/useFindCardArtifact.tsx` | novo |
| app | `(components)/artifactPreviewContext.ts`, `ArtifactPreviewProvider.tsx`, `ArtifactPreviewDialog.tsx`, `ArtifactContent.tsx`, `artifactCsv.ts`, `artifactPreviewLink.ts` | novos |
| app | `(components)/latestArtifacts.ts` | `newerArtifactOf` |
| app | `(components)/SpecMarkdown.tsx` | `onOpenRepoFile`, `resolveRepoLinkPath` |
| app | `(components)/CardArtifacts.tsx`, `CardEventItem.tsx` | botão de prévia |
| app | `(pages)/[id]/cards/[slug]/CardDetailClient.tsx` | provider |
| app | `apps/app/__tests__/artifactCsv.test.ts`, `artifactPreviewDialog.test.tsx` | novos |
| app | `apps/app/__tests__/latestArtifacts.test.ts`, `specMarkdown.test.tsx`, `cardArtifactsImages.test.tsx` | casos novos |
| i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` | `artifacts.openPreview`, `artifacts.preview` |
| i18n | `packages/internationalization/translations/packages/shared/utils.ts` | três `apiErrors` |
| docs | `docs/board/ARCHITECTURE.md` ou a lista de rotas de board, se houver | a rota nova, numa linha |

### 10.8 Ordem de implementação e commits

1. `feat(kanban-contract): add artifact preview kinds and size cap` (módulo + teste).
2. `feat(sdk): add card artifact content dto and action`.
3. `feat(api): read a file up to a size cap from github` (tipo, REST, falso e testes dos clientes).
4. `feat(api): serve card artifact content at the recorded commit` (cache, schema, rota e testes).
5. `chore(api): add artifact events to the timeline fixture`.
6. `feat(app): open repository links in place from spec markdown` (`SpecMarkdown` + teste).
7. `feat(app): preview card artifacts inside the board` (hook, query key, contexto, provider, diálogo, conteúdo, CSV, link, `latestArtifacts`, `CardArtifacts`, `CardEventItem`, `CardDetailClient` e testes).
8. `feat(internationalization): add artifact preview copy and error codes`.
9. `docs(features): artifact-preview` (último).

### 10.9 Env e configuração

Nenhuma. A Contents API já é lida com a permissão `contents: read` do App, a mesma da rota da spec. Repositório importado não precisa ajustar kit nem `.kanban/board.yml`.

---

## Decisões tomadas

| # | Decisão | Regra | Produto? |
|---|---|---|---|
| D1 | A prévia abre num `Dialog` sobre o detalhe, em tela inteira no celular, nos três modos de abertura. É o que a galeria de prints já faz dentro do detalhe (`ArtifactImageGallery.tsx:92-132`), com o tamanho do modo modal do overlay (`DetailOverlay.tsx:151`). | repo_pattern | sim |
| D2 | Link relativo: a rota aceita `?path=` opcional, normalizado por `normalizeArtifactPath` e lido sempre no `commitSha` do evento e no repositório do board. Sem `path`, lê só o caminho do evento. Todo membro já tem `read` no repositório, então restringir mais (por exemplo, exigir que o link exista no arquivo de origem) dobraria leituras sem ganho de segurança. | least_impact | não |
| D3 | Tipos com prévia por extensão, numa lista fechada no contrato (`md`/`markdown`, `csv` e extensões de texto e código comuns). Arquivo sem extensão fica sem prévia. | spec | não |
| D4 | A data mostrada é a do evento de artefato (`createdAt`), anexado logo após o commit. A data real do commit exigiria `GET /commits/{sha}` a mais por abertura. | least_impact | sim |
| D5 | Teto de 1 MiB (`1024 * 1024`) no contrato. Resposta do GitHub com `encoding: "none"` também conta como grande demais, porque a Contents API não manda o corpo acima de 1 MB. | spec | não |
| D6 | Grande demais e tipo sem prévia voltam como `error.code` (422), não como campo de motivo no DTO. O diálogo mostra o texto do `apiErrors` com o link do GitHub. | repo_pattern | não |
| D7 | Método novo `readFileUpTo` no `GithubClient` em vez de mudar o retorno do `readFile`, que tem outros chamadores. | least_impact | não |
| D8 | Cache em memória com `createTtlCache` (`guard-cache.ts`), TTL de 5 min, chave dono/nome em minúsculas + `commitSha` + caminho. No app, `staleTime` infinito e `retry: false`. | repo_pattern | não |
| D9 | "Copiar link" copia o endereço do card no board com `?artifact=<eventId>` (e `&path=`), que abre a prévia ao carregar. Atende quem não tem sessão no GitHub, o caso que motivou a spec. | spec | sim |
| D10 | O CSV é interpretado no app, com parser próprio e pequeno; a API manda o texto cru. Sem dependência nova. | policy | não |
| D11 | Fixture do `seed:timeline` e cliente falso ganham artefatos sintéticos (markdown com links, CSV de 250 linhas, JSON, arquivo de 2 MB, `.zip`) para o `/test` produzir cada estado sem GitHub real. | repo_pattern | não |
| D12 | Botão "Voltar" com trilha de arquivos dentro do diálogo, para retornar depois de seguir um link relativo. | least_impact | sim |

## Perguntas em aberto

Nada bloqueia a implementação. Ficam para revisão humana, com a recomendação já aplicada:

1. **Leitura por link relativo amplia o que a rota lê além do caminho do evento.** A spec diz que a rota "nunca aceita um caminho vindo do cliente" e, no mesmo corte, pede que o link relativo abra outro arquivo no mesmo commit. Aplicado: D2 (caminho opcional, preso ao commit do evento e ao repositório do board, normalizado). Alternativa mais restrita: só seguir links para caminhos que também são artefatos do card, o que deixaria o `founder/board.md` do exemplo da spec sem prévia.
2. **Data do commit ou data do anexo.** Aplicado: D4 (data do evento). Se a diferença importar, uma leitura extra por abertura traz a data real do commit, também cacheável pelo sha.
3. **Modal sobre o detalhe em vez de seguir o modo painel.** Aplicado: D1. A alternativa seria trocar o corpo do painel pelo artefato quando o detalhe está em modo painel, o que exige navegação própria dentro do overlay.

## Pendências de infraestrutura

Nenhuma, como a spec previa. A permissão `contents: read` do App já existe.

## Riscos

- Memória do cache: até 1 MB por arquivo aberto, por instância da API, por 5 minutos. Se o uso crescer, o `createTtlCache` ganha um teto de entradas.
- Markdown de quase 1 MB gera muitos elementos React. O teto da spec limita o pior caso; se travar no celular, a saída é baixar o teto do markdown, não mudar o renderizador.
- Leitura no GitHub por abertura sem cache quente: a cota é por instalação, e o cache por sha absorve reaberturas.

## Referências não lidas

Nenhuma. A spec não aponta Figma, print nem documento externo.
