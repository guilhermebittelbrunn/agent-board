# Handoff do develop: ler os artefatos da etapa no próprio board

Plano seguido por inteiro, sem mudar nenhuma decisão D1 a D12. Nada foi commitado.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---|---|
| 10.1 Contrato | `packages/kanban-contract/src/artifactPreview.ts` (novo), `src/index.ts`, `__tests__/artifactPreview.test.ts` |
| 10.2 SDK | `packages/sdk/src/types/board/cardEvent.ts` (`CardArtifactContentDTO`, `CardArtifactContentQuery`), `packages/sdk/src/actions/boardCard/action.ts` (`findArtifact`) |
| 10.3 Cliente GitHub | `apps/api/(shared)/lib/github/github-client.ts` (`GithubFileReadout`, `readFileUpTo`), `github-rest-client.ts`, `github-fake-client.ts` (`syntheticArtifact`) |
| 10.3 Cache, schema, rota | `apps/api/(shared)/lib/card-artifact-content.ts`, `(shared)/validation/card-artifact.schema.ts`, `app/(routes)/boards/[id]/cards/[slug]/artifacts/[eventId]/route.ts` |
| 10.5 Fixture | `apps/api/scripts/fixtures/card-timeline.json` (eventos `10` a `14`, depois da pergunta pendente `04`) |
| 10.4 App, dados | `apps/app/shared/lib/queryKeys.ts` (`cardArtifact`), `boards/(hooks)/useFindCardArtifact.tsx` |
| 10.4 App, prévia | `boards/(components)/`: `artifactPreviewContext.ts`, `ArtifactPreviewProvider.tsx`, `ArtifactPreviewDialog.tsx`, `ArtifactContent.tsx`, `artifactCsv.ts`, `artifactPreviewLink.ts`, `latestArtifacts.ts` (`newerArtifactOf`) |
| 10.4 App, ajustes | `SpecMarkdown.tsx` (`onOpenRepoFile`, `resolveRepoLinkPath`), `CardArtifacts.tsx`, `CardEventItem.tsx`, `(pages)/[id]/cards/[slug]/CardDetailClient.tsx` |
| 10.6 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts` (`artifacts.openPreview`, `artifacts.preview`), `translations/packages/shared/utils.ts` (3 `apiErrors`) |
| Testes | API: `cardArtifactRoute`, `cardArtifactSchema`, casos novos em `githubRestClient` e `githubFakeClient`, mock de `readFileUpTo` em `boardAccess`. App: `artifactCsv`, `artifactPreviewDialog`, `cardArtifactsPreview`, casos novos em `latestArtifacts` e `specMarkdown` |

## Contrato e raio de impacto

- Tudo é adição. `GithubClient` ganhou `readFileUpTo`; o único objeto que monta o tipo inteiro nos testes (`boardAccess.test.ts`) foi atualizado.
- `resolveSpecHref` manteve a assinatura e agora usa `resolveRepoLinkPath`. Os outros usos do `SpecMarkdown` não passam `onOpenRepoFile`.
- `CardArtifacts` virou `"use client"` por causa do `useContext`.
- Nenhum consumidor no runner, no kit nem no `attach_artifact`.

## Códigos de erro novos

`ARTIFACT_NOT_FOUND` (404), `ARTIFACT_TOO_LARGE` (422) e `ARTIFACT_TYPE_NOT_PREVIEWABLE` (422), todos com copy em `apiErrors`. `pnpm --filter api test apiErrorCodes` passa (2 testes).

## Desvios do plano

- **Provider:** o plano pedia o provider dentro de `CardPageBody`. Embrulhei a chamada de `CardPageBody` no `CardDetailClient`, o que cobre o mesmo conteúdo (abas, atividade e faixa `drafts`) com um diff menor.
- **Texto `loading`:** `"Carregando o arquivo"` sem reticências (o plano trazia `…`). Vai como `aria-label` do skeleton.
- **`close` e `body` do plano:** cortei as chaves `close` e `title`/`description` do bloco `preview`, porque o `Dialog` do design system já traz o botão de fechar com rótulo próprio.
- **Complexidade:** o Biome recusou o dialog e o parser de CSV como o plano os esboçava. O dialog foi dividido em `describePreview`, `useCopyPreviewLink` e `PreviewBody`; o parser ficou numa função `step` pura. O comportamento é o do plano.
- **Cliente falso:** só os caminhos sob `docs/features/<slug>/` têm conteúdo sintético; `.log` e `.txt` ganharam um texto curto. `.large.` devolve `size` de 2 MiB com `content: null` quando o teto é menor.
- **Doc de rotas:** não existe lista de rotas de board em `docs/`, então não toquei nada lá.

## Decisões em aberto

Nenhuma nova. As três perguntas do plano (leitura por link relativo, data do anexo em vez da do commit, modal sobre o detalhe) seguem com a recomendação aplicada.

## Validação (comandos rodados)

- `pnpm check` → sem erros (1475 arquivos).
- `pnpm --filter api typecheck`, `app`, `@repo/sdk`, `@repo/kanban-contract`, `@repo/internationalization` → sem erro de tipo.
- `pnpm --filter api test` → 169 arquivos, 2254 testes passam.
- `pnpm --filter app test` → 196 arquivos, 1685 testes passam.
- `pnpm --filter @repo/kanban-contract test` → 35 arquivos, 666 testes passam (rodado antes do último ajuste de lint no teste novo; o teste mudou só uma constante).
- `pnpm --filter api test apiErrorCodes` → 2 passam.

Smoke local não feito: nada subiu (portas 3000 e 3002 livres) e nenhum screenshot foi tirado.

## Medido por teste automatizado

- Rota (`cardArtifactRoute.test.ts`, repositórios e guard mockados): lê no `commitSha` e no repositório do board; `?path=` lê no mesmo commit; `../x` dá 400; evento de outro card, `image` e não-artefato dão 404 `ARTIFACT_NOT_FOUND`; `.zip` dá 422 sem chamar o GitHub; corpo retido dá 422 `ARTIFACT_TOO_LARGE`; cota esgotada dá 503; segunda leitura do mesmo commit e caminho chama o cliente uma vez.
- Cliente REST (`githubRestClient.test.ts`): base64 abaixo do teto decodifica; `size` acima do teto e `encoding: "none"` dão `content: null`; 404 e diretório dão `null`.
- `SpecMarkdown` (`specMarkdown.test.tsx`): link relativo `.md` chama o callback e mantém o `href` do GitHub; Cmd+clique, link externo e `.zip` não chamam.
- Diálogo (`artifactPreviewDialog.test.tsx`, hooks de dados mockados): markdown com `<script>` sai como texto; `<pre>` para texto; CSV corta em 200 com a nota "Mostrando 200 de 250 linhas."; arquivo vazio; erro `ARTIFACT_TOO_LARGE` traduzido com link do GitHub; link relativo e "Voltar"; aviso de versão mais nova e "Ver a mais nova"; "Copiar link" escreve um endereço com `artifact=p1`.
- `CardArtifacts` (`cardArtifactsPreview.test.tsx`): arquivo com prévia vira botão e mantém o ícone do GitHub; `.zip` e ausência de provider continuam como link.

## A verificar no `/test`

Nada abaixo foi medido; não há instrumento no `/develop`.

1. Tema claro e escuro, 1280 px e 390 px: diálogo em tela inteira no celular, barra de ações sem corte, rolagem lateral do `<pre>` e da tabela. Repro: `pnpm emulators`, `pnpm seed`, `pnpm --filter api seed:timeline <boardId> <slug>`, `pnpm dev`, `agent-browser`.
2. Diálogo por cima do detalhe nos três modos (página, modal, painel): foco, Esc fechando só a prévia, e se o painel não modal deixa o diálogo abrir sem fechar o detalhe.
3. "Copiar link" e colar numa aba nova: o card abre com a prévia (o provider lê `useSearchParams` ao montar) e fechar tira `?artifact=` do endereço. Se o `useSearchParams` pedir `Suspense` no build, o plano já prevê a saída; rodar `pnpm --filter app build` ou subir em produção.
4. Cmd+clique num link relativo dentro da prévia abre o GitHub no mesmo commit (só o handler foi testado em jsdom).
5. Clique repetido no mesmo artefato abre um só diálogo; trocar de arquivo por link relativo durante o carregamento não mostra o conteúdo anterior (a chave da query inclui `eventId` e caminho, mas isso não foi exercido com latência real).
6. Os cinco artefatos da fixture com o cliente falso: `plan.md` antigo (evento `03`) mostra o aviso; `results.csv` (250 linhas), `handoff.json`, `trace.large.log` (aviso de tamanho) e `screens.zip` (só link).
7. Papéis: `viewer` lê; quem não é membro recebe 404 por chamada direta (`curl` com cookie de outra conta).
8. `DialogDescription` recebe um `div` com `asChild`: conferir que não gera aviso de hidratação ou de `<div>` dentro de `<p>` no console.

## Lacunas de teste conhecidas

- `ArtifactPreviewProvider` (trilha, `Voltar` em cadeia, `replaceState` ao fechar) e `CardEventItem` com chip em botão não têm teste próprio; passam só pelo diálogo e pelo `CardArtifacts`.
- `artifactPreviewLink.ts` (monta e lê `?artifact=&path=`) só é coberto indiretamente pelo teste de "Copiar link".
- Leitura real na Contents API com arquivo acima de 1 MB num repositório de verdade fica fora do alcance (🔒): coberta pelo teste do cliente REST e pelo cliente falso.
