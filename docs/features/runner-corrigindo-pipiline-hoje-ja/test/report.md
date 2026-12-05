# Relatório de teste: runner corrige a pipeline da PR

Branch `feat/runner-corrigindo-pipiline-hoje-ja` (não protegida, já mergeada com `origin/main`).

## Resultado

Sem defeito de código. Testes verdes; tela conferida em claro, escuro e mobile nos três modos. Dois pontos
ficam 🔒 por ambiente: `api#test:emulator` no `pnpm test` do root e o `/fix-checks` contra GitHub e Vercel reais.

## Testes

| Comando | Resultado |
|---|---|
| `pnpm --filter api test` | 153 arquivos, 2051 testes, passou |
| `pnpm --filter app test` | 179 arquivos, 1507 testes, passou |
| `pnpm --filter runner test` | 26 arquivos, 350 testes, passou |
| `pnpm --filter @repo/kanban-contract test` | 28 arquivos, 530 testes, passou |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 2 testes, passou (nenhum `error.code` novo) |
| typecheck de api, app, runner e kanban-contract | sem erro |
| `pnpm test` (root, sem `--force`) | 12 de 14 tarefas ok; falhou só `api#test:emulator` |
| `pnpm turbo run test` | 13 de 13 ok |

`api#test:emulator` falhou antes de rodar teste: o script recusa o ambiente porque só um dos emuladores responde
nas portas fixas e o JDK do shell é o 17 (a suíte exige 21). É ambiente, não código. 🔒 não executado.

Conferi de novo os quatro arquivos de teste tocados nesta etapa: 4 arquivos, 156 testes, passou.

## Testes criados (Vitest com `vi.mock`)

- `apps/api/__tests__/pullRequestHeadChecks.test.ts` (novo, 6): junta suítes e status; `not_found` cai para as
  suítes; `rate_limited`, `unavailable`, `credentials_rejected` e erro que não é do GitHub sobem.
- `orchestratorDecide.test.ts` (+1): a tentativa não volta quando a cabeça da PR mudou.
- `agentToolsRoutes.test.ts` (+3): `checksReport` e `trigger` chegam a `completeRun`; `checksReport` sem `reason`
  e com 21 itens respondem 400 `VALIDATION_FAILED` sem chamar `completeRun`.
- `orchestratorPullRequest.test.ts` (+8): `appendUnfixableChecks` escreve o texto na linha do tempo; o `plan`
  recebe `checksUnfixable`; cinco combinações não escrevem nada; card sem PR não escreve.

Um teste de "outra etapa não devolve a tentativa" foi escrito e removido: depois de `resolveTransition` a posição
é sempre a etapa da run, então a condição não separa nada. Nenhum teste da faixa cara. O `CardDetailClient` não
ganhou teste de render porque depende de muitos hooks; a posição foi medida na tela.

## Itens de "Verificar no /test"

| # | Veredito |
|---|---|
| 1 `pending` velho | Confirmado por unit (fresco segura, 30 min depois solta); disparo real 🔒 |
| 2 run "nada corrigível" | Confirmado por unit (plan e evento na linha do tempo); HTTP real com emulador 🔒 |
| 3 cabeça diferente da tentativa | Confirmado por unit (novo) |
| 4 `checksReport` inválido | Confirmado na rota: 400 `VALIDATION_FAILED` |
| 5 webhook `status` | Confirmado por unit com repositório fake; Firestore real 🔒 |
| 6 `not_found` × `rate_limited` | Confirmado por unit (novo) |
| 7 PR abaixo de "Detalhes" | Confirmado na tela, três modos, claro, escuro e mobile |
| 8 "Em andamento" | Confirmado na tela |
| 9 `/fix-checks` real e `gh run view` com sandbox | 🔒 depende da permissão nova do App e de `gh` autenticado |

## Lacunas herdadas

Fechadas: `appendUnfixableChecks` e repasse em `agent-tools`; `listHeadChecks`; `planCompletion` com cabeça
diferente; posição do bloco da PR (por medição na tela, sem teste de render).

Abertas: webhook `status` com Firestore real; `/fix-checks` real e `gh run view` com sandbox; `GH_READ_TOOLS` não
barra escrita no modo `skip` (registrado no review); texto "A tentativa não contou" impreciso quando a cabeça
mudou (o estado fica certo); `pending` velho só solta quando alguém reavalia (desenho do gatilho).

## Validação visual

Pilha própria com `pnpm stack:up` (JDK 21 via `JAVA_HOME`): app 52591, API 52592, Auth 52593, Firestore 52594,
Storage 52596. O popup de login do emulador não completou no `agent-browser`; login e importação do board foram
feitos por script Playwright temporário fora do repo e o estado foi carregado no `agent-browser`. O card
`search-cards` recebeu no emulador uma PR aberta com `ci` em falha, status `Vercel – app` em andamento e suíte
`Vercel – app` aprovada.

- Página inteira, claro e escuro: Detalhes, Pull request e, na lateral, só Atividade e comentário. "ci" aparece
  como "Falhou", um "Vercel – app" como "Em andamento" e o outro como "Passou". Status e suíte de mesmo nome
  convivem como dois itens.
- Janela lado a lado e painel lateral: mesma ordem.
- Mobile 390 px, escuro: coluna única, `scrollWidth` 390, sem rolagem horizontal. O botão do Next dev tools
  sobrepõe um ponto da captura (ambiente de dev).
- Card sem PR (`keyboard-shortcuts`), claro e escuro: sem bloco de PR, layout como antes.

Capturas 01 a 08 em `test/e2e/` (gitignored); seis foram enviadas ao board com `agent-board-upload`. O
`impeccable` não rodou: o diff só reordena um bloco e acrescenta um rótulo, e não houve achado alto.

`pnpm stack:down` saiu com 0; as portas 52591 a 52598 foram liberadas (`lsof` sem listener em 52591 a 52594 e 52596).

## Estado de dev alterado

Só emuladores, mortos com a pilha: board de demonstração, conta do emulador e a PR gravada no card `search-cards`.
Nada em projeto Firebase real. Temporários em `/tmp/qa-fix`.

## Defeitos

Nenhum de código. De ambiente: JDK 17 no shell e emulador parcial nas portas fixas, que derrubam o
`test:emulator` no `pnpm test` do root.
