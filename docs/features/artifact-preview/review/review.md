# Revisão: ler os artefatos da etapa no próprio board

Escopo: `git diff origin/main...HEAD` na branch `feat/artifact-preview` (6 commits de código desde `1c05d713`) e o `develop/handoff.md`. Revisão por leitura e gates estáticos. Nada foi executado no produto.

## Branch

- `feat/artifact-preview`, definida pelo board (modo board). Reutilizada, sem renomear e sem criar outra. Base: `origin/main`, já mesclada.
- Regex de validação do nome: passou (`branch OK: feat/artifact-preview`). A forma sem `project` vale porque o diff cobre vários apps e pacotes.

## Resultado

Nenhum bloqueante. Duas correções aplicadas no working tree (cache sem limite na API e largura do diálogo entre 640 e 767 px). Uma afirmação do handoff não se confirma: o teste `cardArtifactsPreview.test.tsx` não existe no repositório.

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

| Severidade | Arquivo:linha | Problema | Ação |
|---|---|---|---|
| 🟡 | `apps/api/(shared)/lib/card-artifact-content.ts:11` (antes `:9`) | O cache de conteúdo usava `createTtlCache` sem limite de tamanho. O `Map` só apaga uma entrada vencida quando alguém lê a mesma chave de novo, e cada entrada guarda até 1 MiB de texto. Como a rota aceita `?path=`, um membro pode pedir arquivos diferentes do mesmo commit, e a memória da instância cresce sem teto. | Corrigido: `createTtlCache` ganhou o terceiro parâmetro opcional `maxEntries` (padrão infinito, então os caches dos guards não mudam) e o cache de artefato ficou limitado a 64 entradas, descartando a escrita mais antiga. |
| 🟡 | `ArtifactPreviewDialog.tsx:253` | O `DialogContent` do design system traz `sm:max-w-lg`, e o `max-w-none` da prévia não anula essa variante. Entre 640 e 767 px o diálogo ficava com altura de tela inteira, cantos retos e 32rem de largura. | Corrigido: `sm:max-w-none` na classe. A partir de 768 px vale o `md:max-w-4xl`, como antes. O `DetailOverlay` no modo modal tem o mesmo padrão, mas está fora deste diff e não foi tocado. |
| 🟡 | `develop/handoff.md` ("Testes" e "Medido por teste automatizado") | O handoff cita `cardArtifactsPreview.test.tsx` cobrindo "arquivo com prévia vira botão e mantém o ícone do GitHub; `.zip` e ausência de provider continuam como link". O arquivo não está em `apps/app/__tests__/` nem no histórico do git. O ramo botão/link do `CardArtifacts` e do `CardEventItem` não tem teste. | Registrado como lacuna para o `/test`. A revisão não cria teste. |

### 🟢 Sugestão / nit

- `ArtifactPreviewProvider.tsx:44`: ao fechar uma prévia aberta por link compartilhado, o `replaceState` troca o endereço por `window.location.pathname` e descarta qualquer outro parâmetro e o hash. Hoje a página do card não lê outro parâmetro, então não há efeito visível. Remover só `artifact` e `path` seria mais seguro se a página ganhar parâmetros.
- `ArtifactPreviewDialog.tsx:199`: o `setTimeout` que volta o botão "Copiar link" para o estado inicial não é cancelado ao desmontar nem em cliques seguidos. O segundo clique dentro de 2 s pode ter o rótulo "Copiado" trocado antes da hora.
- `ArtifactPreviewDialog.tsx:235`: com `?artifact=` apontando para um evento que não existe no card, `path` fica vazio e o `DialogTitle` sai sem texto. A mensagem de erro aparece, mas o diálogo não tem nome acessível.
- `useFindCardArtifact.tsx:25`: a convenção do app é `useFind<Recurso>By<Parâmetro>`. O nome atual não diz por qual parâmetro busca. Renomear mexe no mock do teste do diálogo, então ficou como está.
- `ArtifactContent.tsx:76`: os números da nota do CSV vão com `String()`, sem separador de milhar. Com mais de 999 linhas a nota mostra "Mostrando 200 de 12345 linhas."

### ✅ OK

- Rota `GET .../artifacts/[eventId]`: `export const GET = requireBoardApi("view", ...)`; o card é buscado pelo board do guard e o evento por `findInCard(card.id, eventId)`. Evento de outro card, `image` ou não artefato devolve 404 `ARTIFACT_NOT_FOUND`, sem revelar existência.
- Repositório e commit nunca vêm do cliente: a leitura usa `ctx.board.repository` e `event.artifact.commitSha` (`route.ts:47` em diante). O `commitSha` já é validado por regex no contrato (`agentContract.ts:89`).
- `?path=`: Zod na borda com `normalizeArtifactPath` (recusa vazio, `/` inicial, `\`, `.` e `..`), teto de 1024 caracteres, 400 `VALIDATION_FAILED`. O `encodeFilePath` do cliente REST codifica cada segmento, então `%2e%2e` chega ao GitHub como nome literal.
- Erros novos com `error.code` e copy em `apiErrors`: `ARTIFACT_NOT_FOUND`, `ARTIFACT_TOO_LARGE`, `ARTIFACT_TYPE_NOT_PREVIEWABLE`.
- `readFileUpTo` é método novo no `GithubClient`; o `readFile` existente não mudou. Symlink e submódulo caem no ramo `{ type }` do schema, que descarta `sha`, e voltam `null` (404).
- SDK: `findArtifact` usa `this.client.request`, devolve `data.data`, propaga o erro cru e codifica o `eventId`. Os tipos ficam em `types/board/cardEvent.ts`; o tipo do domínio (`ArtifactPreviewKind`) vem do `@repo/kanban-contract`.
- App: chamada só pelo `apiClient`; `useAuthorizedQuery` com `enabled` coerente; `findCardArtifact` no mesmo arquivo devolve `undefined` sem parâmetro; chave em `queryKeys`. Erro passa por `handleClientError(new FormattedError(error, locale))`.
- Conteúdo de agente continua sendo dado: o markdown passa pelo `SpecMarkdown` (tokens do `marked` viram elementos React, HTML cru sai como texto), o texto vai num `<code>` e o CSV em células de texto. Link com outro esquema que não `http(s)` fica como texto.
- `SpecMarkdown`: `resolveSpecHref` mantém assinatura e comportamento. Os outros cinco usos (`SpecDraftDetail`, `BacklogAuditReportDialog`, `RequestPanel`, `CardEventItem` e a aba da spec no `CardDetailClient`) não passam `onOpenRepoFile`, então seguem abrindo o GitHub.
- `CardArtifacts` e `CardEventItem` sem o provider (fora do detalhe do card) continuam como link do GitHub.
- i18n: chaves novas no bloco `cardDetail.artifacts` com variáveis de nome descritivo (`previewCopy`, `artifactsCopy`). Nenhuma string solta em JSX.
- Comentários: nenhum cita o fluxo de agentes; os que existem explicam restrição externa (teto da Contents API, `encoding: "none"`).
- Sem motion novo no diff: só `transition-colors` em hover, que já é o padrão das linhas vizinhas. A revisão de animação não se aplica.

### Segurança (modo guidance, só leitura)

- Fronteira: membro do board (papel efetivo `view` ou acima) pede um arquivo do repositório do board, lido com o token do GitHub App.
- `?path=` lê qualquer arquivo do repositório no commit do evento, o que diverge do texto da spec ("nunca aceita um caminho vindo do cliente"). O plano registrou isso como D2. Pela leitura de `resolveEffectiveRole` (`packages/kanban-contract/src/roles.ts:30`), `viewer` exige `read` no GitHub e quem não tem papel efetivo recebe 404 do guard. A pessoa já lê esse arquivo no GitHub, então nenhuma fronteira é cruzada.
- O cache é por repositório, commit e caminho, e só é consultado depois do guard. Dois boards do mesmo repositório compartilham a entrada, e ambos exigem `read` no mesmo repositório.
- Achado de segurança confirmado: só o crescimento de memória do cache, corrigido acima (impacto restrito à instância da API, provocado por membro autenticado).

## Correções aplicadas

| Arquivo | O que mudou |
|---|---|
| `apps/api/(shared)/lib/guard-cache.ts` | `createTtlCache(ttlMs, now, maxEntries = Infinity)`. No `set`, a chave é apagada antes de regravar (a ordem do `Map` passa a ser a da última escrita) e, acima de `maxEntries`, a entrada mais antiga sai. Os três caches dos guards continuam sem limite. |
| `apps/api/(shared)/lib/card-artifact-content.ts` | `ARTIFACT_CONTENT_MAX_ENTRIES = 64`, passado ao `createTtlCache`. |
| `apps/app/.../boards/(components)/ArtifactPreviewDialog.tsx` | `sm:max-w-none` no `DialogContent`. |

## Raio de impacto

- `@repo/kanban-contract`: só adição (`artifactPreview.ts` exportado no `index`). Consumidores novos: API (rota, cache) e app (`CardArtifacts`, `CardEventItem`, `SpecMarkdown`, `ArtifactContent`). Nenhum uso no runner nem no kit.
- `@repo/sdk`: só adição (`findArtifact`, `CardArtifactContentDTO`, `CardArtifactContentQuery`). Nenhum consumidor fora do app.
- `GithubClient`: método novo obrigatório. Os implementadores são o cliente REST, o falso e o objeto montado em `boardAccess.test.ts`, todos atualizados.
- `createTtlCache`: parâmetro opcional novo. Os caches de guard (`session`, `profile`, `member`) passam a reordenar a chave a cada `set`; como não têm limite, nada muda no que fica guardado.
- `SpecMarkdown`: prop opcional nova; os usos existentes não mudam (lista em ✅ OK).
- `CardArtifacts` passou a ser `"use client"`. O único consumidor, `CardContentTabs`, já está sob o `CardDetailClient`, que é client.
- Chave `cardArtifact` sob `queryKeys.boards.cards(id)`: toda invalidação da lista de cards também invalida as prévias. Uma prévia aberta busca de novo, e a API responde do cache. Segue o padrão do `cardSpec`.

## Verificar no `/test`

1. Diálogo nos três modos do detalhe (página, modal, painel não modal): Esc fecha só a prévia; clicar dentro da prévia, no modo painel, não fecha o detalhe. Repro: `pnpm stack:up`, `pnpm seed`, `pnpm --filter api seed:timeline <boardId> <slug>`, abrir o card em cada modo pela preferência e abrir o `plan.md`.
2. Responsivo e tema: 390 px (tela inteira), 700 px (confere a correção do `sm:max-w-none`: largura cheia, sem caixa de 32rem) e 1280 px, claro e escuro. Rolagem lateral do `<pre>` e da tabela do CSV, barra de ações sem corte.
3. "Copiar link" e colar numa aba nova abre o card com a prévia; fechar tira `?artifact=` do endereço. Rodar `pnpm --filter app build` para confirmar que o `useSearchParams` sem `Suspense` não quebra o build. Pela leitura, a página do card é dinâmica (`await params` e cliente do servidor) e o `BoardMetricsClient` já usa o mesmo hook sem `Suspense`, então o risco é baixo.
4. Cmd/Ctrl+clique num link relativo dentro da prévia abre o GitHub no mesmo commit (só o handler foi testado em jsdom).
5. Trocar de arquivo por link relativo durante o carregamento não mostra o conteúdo anterior; "Voltar" em cadeia volta na ordem certa.
6. Os artefatos da fixture com o cliente falso: `plan.md` antigo (evento `03`) mostra o aviso de versão mais nova; `results.csv` corta em 200 de 250; `handoff.json` em bloco monoespaçado; `trace.large.log` mostra o erro de tamanho com o link; `screens.zip` fica só como link.
7. Papéis: `viewer` lê; quem não é membro recebe 404 numa chamada direta à rota com a sessão de outra conta.
8. Console sem aviso de hidratação nem de `<div>` dentro de `<p>` com o `DialogDescription asChild`.
9. Abrir `?artifact=<id-inexistente>`: conferir o estado de erro e o título vazio (nit acima).

## Lacunas de teste

| Lacuna | Veredito |
|---|---|
| `CardArtifacts` e `CardEventItem` como botão quando há prévia e provider; link para `.zip` e sem provider. O handoff dizia que o `cardArtifactsPreview.test.tsx` cobria isso, mas o arquivo não existe. | Aberta. |
| `ArtifactPreviewProvider`: trilha, "Voltar" em cadeia, `replaceState` ao fechar, abertura por `?artifact=`. | Aberta (herdada do handoff). |
| `artifactPreviewLink.ts`: montar e ler `?artifact=&path=`. | Aberta (herdada do handoff); helper puro, teste barato. |
| `createTtlCache` com `maxEntries`: a escrita mais antiga sai e regravar uma chave a renova. | Aberta, criada por esta revisão. |
| Leitura real na Contents API com arquivo acima de 1 MB num repositório de verdade. | Fora de alcance (🔒); coberta pelo teste do cliente REST e pelo cliente falso. |

## Divergências da spec

- `?path=` aceito do cliente, preso ao commit do evento e ao repositório do board (D2 do plano). A spec pedia o contrário e também pedia o link relativo; as duas coisas não cabem juntas.
- A data mostrada é a do anexo do artefato, não a do commit (D4).
- A prévia abre num `Dialog` sobre o detalhe nos três modos, em vez de seguir o painel ou o modal (D1).

## Decisões tomadas sem dono

| Decisão | Regra | Produto |
|---|---|---|
| Limitar o cache de artefato a 64 entradas, com parâmetro opcional no `createTtlCache` em vez de um cache novo. | `least_impact` | não |
| `sm:max-w-none` só no diálogo da prévia; o `DetailOverlay`, com o mesmo padrão, fica fora do diff. | `least_impact` | não |
| Manter o nome `useFindCardArtifact`. | `least_impact` | não |
| Aceitar o `?path=` do D2 como está, porque a leitura do modelo de acesso mostra que não cruza fronteira. | `spec` (decisão do plano) | não |

## Gates

Rodados depois das correções, sem `--force`:

- `pnpm --filter api typecheck`: sem erro.
- `pnpm --filter app typecheck`: sem erro.
- `pnpm --filter @repo/sdk typecheck`, `@repo/kanban-contract`, `@repo/internationalization`: sem erro.
- `pnpm check`: 1475 arquivos, sem erro.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passam.
- Suíte Vitest não rodada aqui (é do `/test`). O handoff registra 2254 testes na API e 1685 no app; as correções desta revisão não tocam código coberto por teste existente além do `cardArtifactRoute.test.ts`, que usa `artifactContentCache.clear()`, mantido.

## Plano de commits

1. `fix(api): cap the card artifact content cache`
   - `apps/api/(shared)/lib/guard-cache.ts`
   - `apps/api/(shared)/lib/card-artifact-content.ts`
2. `fix(app): keep the artifact preview full width on small tablets`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ArtifactPreviewDialog.tsx`
3. `docs(features): artifact-preview review`
   - `docs/features/artifact-preview/review/review.md`
   - `docs/features/artifact-preview/STATE.md`

Commits realizados: (preenchido pelo orquestrador)

## Commits realizados

- `34ec9f17` fix(api): cap the card artifact content cache
- `7f721d5e` fix(app): keep the artifact preview full width on small tablets
- `docs(features): artifact-preview review`, com este arquivo e o `STATE.md`

A execução veio do board, dentro de um ciclo, e o disparo valeu como aprovação do commit e do push. Os três commits foram enviados para `origin/feat/artifact-preview`.
