# Relatório de teste: arquivos alterados da branch no detalhe do card

Branch `feat/card-branch-changes`. Nenhum defeito de código de produção encontrado. Os critérios estão em
`criterios-aceite.md`: 17 verificados, 1 🔒 (GitHub real).

## Testes

| Comando | Resultado |
|---|---|
| `pnpm --filter api test` | 178 arquivos, 2411 testes, passam |
| `pnpm --filter app test` | 208 arquivos, 1813 testes, passam |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passam |
| `pnpm --filter api test apiErrorCodes` | 2 testes, passam |
| typecheck de app e api | sem erro |
| `biome check` nos 4 arquivos de teste tocados | sem achados |
| `pnpm test` (raiz) | falhou só em `api#test:emulator`, por ambiente |
| `pnpm stack:run pnpm test` (raiz, JDK 21) | 14/14 tarefas; `test:emulator` com 17 arquivos e 202 testes |

O `pnpm test` da raiz falhou com "Firestore and Storage emulators must be both running or both stopped": havia um
Firestore de outra sessão na porta 8080 sem o Storage. Pelo `stack:run`, que usa portas próprias, passou. Não usei
`--force`.

## Testes criados e decisões de custo

- `apps/api/__tests__/branchChangesRead.test.ts` (+1): PR aberta cujo compare devolve outra sha. Grava a sha da PR, e a
  segunda leitura não chama o compare.
- `apps/api/__tests__/cardBranchChangesMapper.test.ts` (+1): `toPersistence` descarta `id`, `patch` e chaves
  desconhecidas e preserva `etag: null`.
- `apps/api/__tests__/cardBranchChangesRoute.test.ts` (+1): erro que não vem do GitHub é relançado.
- `apps/api/__tests__/cardBranchChangesRepository.test.ts` (novo, 2 testes): `save` grava por id; lista acima de
  800 KB devolve `false`.

Nenhum teste de emulador: o repositório usa o `fakeFirestore` e `findByCardId` é um `findById`, sem consulta composta
nem índice. Onde já havia arquivo de teste, só acrescentei o cenário que faltava.

## Itens de "Verificar no /test"

| # | Veredito |
|---|---|
| 1 | Confirmado em parte. Carregar o card: 0 requisições a `/branch-changes` (log da API parado por 12 s e 15 s). Abrir a seção: +1. Fechar e reabrir em menos de 1 min: +0. O poll não rodou no emulador (card sem execução ativa), então "dois ciclos de poll" ficou sem medir. |
| 2 | Confirmado. `headSha` gravada igual à sha da PR. Depois de recarregar a página e reabrir, `updatedAt` do documento não mudou: saiu do cache. |
| 3 | Confirmado. `empty`: "Nenhuma mudança em relação a main." `missing`: aviso de branch fora do GitHub. `many`: `+300 −0`, 300 arquivos e aviso de corte. `error`: 502, texto de `GITHUB_UNAVAILABLE`, e "Tentar de novo" refez a chamada. |
| 4 | Confirmado. Com PR: `/pull/7/files#diff-<64 hex>`. Sem PR: `/compare/main...feat/qa-changes-many#diff-…`, com a barra preservada. `rel="noreferrer noopener"`. |
| 5 | Confirmado. Dono 200, `viewer` 200, conta sem vínculo 404 `BOARD_NOT_FOUND`, sem token 401. Logo após gravar o perfil, o guard devolveu 404 por cerca de 20 s (cache do guard), sem mudança de código. |
| 6 | Confirmado. Contraste dark: sucesso 8,9:1, destrutivo 6,8:1. Light: 5,7:1 e 6,0:1. Foco com outline de 2 px. Gatilho com 24 px. Sem rolagem horizontal em 375 px. |
| 7 | 🔒 Não mensurável no emulador: 304 com ETag entre tokens da instalação, compare por branch com barra, âncora `#diff-` abrindo o arquivo certo, corte real em 300. |
| 8 | Confirmado. Chaves do documento: `additions, base, boardId, cardId, changedFiles, createdAt, deletedAt, deletions, etag, files, head, headSha, source, totalsExact, truncated, updatedAt`. `deletedAt` e `etag` (com PR) são `null`; não há `id` no corpo. |

## Validação visual

Pilha própria via `pnpm stack:up`: app 62369, API 62370, Auth 62371, Firestore 62372, Storage 62374. O
`pnpm stack:down` liberou as portas (também 62373, 62375 e 62376, exit 0) e conferi com `curl` que nenhuma responde.

Login com a conta de seed do emulador, mais uma identidade GitHub fictícia (`qa-card-changes`) gravada no Firestore do
emulador, porque o popup do GitHub não concluiu dentro do `agent-browser`. Board `agent-board-demo/sample-app`, card em
Testando, com a branch trocada por cenário. Estado alterado só no emulador, descartado com a pilha.

Percorridos: `many` em dark e light (desktop), `error`, `empty`, `missing` (light), PR em light mobile e dark mobile,
sem PR em dark mobile, foco do gatilho em dark. Os PNGs ficam em `test/e2e/` e o `.gitignore` os descarta. Os
principais foram enviados ao board com `agent-board-upload`.

## Qualidade visual (impeccable)

`critique` e `audit` feitos por inspeção na passada do `agent-browser`; o detector automático não rodou. Sem achado
alto. Notas do audit: acessibilidade 3, tema 4, responsivo 3, anti-padrões 4, estados 4.

- Médio: a lista de 300 arquivos renderiza inteira e a página passa de 10 000 px. Falta altura máxima ou "mostrar
  mais" em `CardBranchChanges.tsx`.
- Médio (mobile): links de arquivo e "Ver no GitHub" medem 16 px de altura, abaixo dos 24 px do WCAG 2.2.
- Baixo: caminho renomeado quebra no meio da palavra ("d / ocs/notes.md").
- Baixo: o selo "Removido" fica neutro. Mantido: o `−N` vermelho ao lado já carrega o sinal.

## Lacunas herdadas do review

| Lacuna | Veredito |
|---|---|
| `CardBranchChangesRepository.save` sem teste | Fechada |
| `toPersistence` sem teste | Fechada |
| PR aberta com sha divergente em `branchChangesRead` | Fechada |
| `useFindCardBranchChanges` sem teste próprio | Aberta, baixa prioridade; a tela real cobriu `enabled` e `retry: false` |
| Poll do card sem requisição | Aberta: não medido no emulador |
| GitHub real (304, âncora, corte em 300) | Aberta, 🔒 |
| Sha exibida sem PR acima de 250 commits | Fora de escopo: só afeta o texto |
| Falha de gravação no Firestore virando 500 | Fora de escopo: escolha de comportamento |
| Estado `missing` não guardado | Fora de escopo: volume preso às aberturas da tela |

## Cross-check

Papéis: dono e `viewer` veem; sem vínculo recebe 404. Mobile e desktop, light e dark conferidos. Follow-ups: limite de
altura na lista longa e alvo de toque dos links no mobile.
