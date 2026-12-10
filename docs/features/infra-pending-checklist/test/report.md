# Relatório de teste: pendências de infraestrutura marcáveis

Branch `feat/infra-pending-checklist`. Veredito: **testes automatizados verdes; validação visual não executada**. Nenhum defeito de código encontrado.

## Comandos e resultados

| Comando | Resultado |
|---|---|
| `pnpm install --frozen-lockfile` | necessário, o ambiente não tinha `node_modules` |
| `pnpm --filter app test` | 205 arquivos, 1785 testes, pass |
| `pnpm --filter api test` | 171 arquivos, 2338 testes, pass |
| `pnpm --filter @repo/kanban-contract test` | 37 arquivos, 746 testes, pass |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, pass |
| `pnpm --filter api test apiErrorCodes` | 2 testes, pass |
| `pnpm --filter app|api|@repo/sdk typecheck` | sem erro |
| `pnpm check` | 1508 arquivos, sem erro (rodado de novo após o teste novo) |
| `pnpm stack:run pnpm test` (raiz, inclui `test:emulator`, JDK 21 presente) | 14 tasks, todas ok |
| `pnpm stack:run pnpm --filter api test:emulator` | 17 arquivos, 199 testes, pass; `cardInfraPending.emulator.test.ts` 2/2 |
| `pnpm --filter app exec vitest run __tests__/cardPullRequest.test.tsx` | 43 testes, pass (inclui o novo) |

Sem `--force`; cache do turbo não foi suspeito.

## Verificar no `/test`

1. Escrita real no Firestore: **confirmado**. O teste de emulador passou (mapa regravado sem perder chaves, `Timestamp` volta como ISO).
2. Fluxo ponta a ponta no navegador: **🔒 não verificado**. As partes de rota (marca, repetição sem duplicar, reabrir, 404s, 400) e de componente (lista, botões, diálogo do merge) estão cobertas por testes com fake de repositório e jsdom, mas ninguém percorreu o fluxo numa tela.
3. Viewer: 403 `BOARD_ROLE_INSUFFICIENT` **confirmado** em `cardEventsRoutes.test.ts` (guard real); botão ausente **confirmado** em jsdom. Não medido com `curl` contra a pilha.
4. Ciclo: **confirmado em jsdom** (`cycleInfraPending`, `cycleDetailClient`); sem passada no navegador.
5. Claro, escuro e 390 px: **🔒 não verificado**.
6. Painel aberto direto no detalhe, sem piscar: **🔒 não verificado**.
7. Leitor de tela: **confirmado** por teste novo, cada botão aponta para o texto do próprio item.

## Critérios de aceite

| Critério | Status | Meio |
|---|---|---|
| CA1 relatório com pendências | PASS | jsdom (`cardEventItem*`); 🔒 na tela |
| CA2 painel da PR | PASS | jsdom |
| CA3 marcar | PASS | rota + jsdom |
| CA4 sem duplicar | PASS | rota (segunda marca não grava ação) |
| CA5 reabrir | PASS | rota + jsdom |
| CA6 merge | PASS | jsdom |
| CA7 viewer | PASS | rota (guard real) + jsdom |
| CA8 404 | PASS | rota + `apiErrorCodes` |
| CA9 ciclo | PASS | jsdom |
| CA10 kit | PASS | `kitSync.test.ts` |
| CA11 métricas | PASS | `flowMetrics.test.ts` |
| CA12 tema/mobile | 🔒 não verificado | exige navegador |
| CA13 persistência | PASS | emulador |
| CA14 leitor de tela | PASS | jsdom (teste novo) |

## Decisões de custo

- Rota `infra-pending`: o `cardEventsRoutes.test.ts` (faixa barata) já cobre validação, guard, ownership e 404s. Nada novo.
- Faixa cara: o `cardInfraPending.emulator.test.ts` prova a regravação do mapa dentro da transação e a volta de `Timestamp` como ISO, que o fake do repositório não provaria. Rodado, passou.
- Componentes: criei um teste em `cardPullRequest.test.tsx` para o `aria-describedby`.

## Evidências e2e

Validação visual não executada: a pilha subiu (`stack:up`) e o Chrome abre, mas chegar a um card com PR e relatório com `infraPending` exigiria semear o Firestore à mão (o executor falso do e2e não emite `infraPending`), e isso não foi feito. Nenhum screenshot, nenhum envio ao board. Qualidade visual (Impeccable): não executada.

## Ambiente do e2e

`stack:up`: app 46711, API 34551, Auth 35435, Firestore 32787, Storage 33563 (mais 41151, 44677, 38819). `stack:down` liberou as oito portas. As execuções de `stack:run` usaram pilhas próprias, liberadas no fim.

## Lacunas herdadas

- Estado de erro do toggle na UI sem teste de componente: continua aberta (hook coberto).
- `kit/apply.mjs --update` com a regra nova: continua aberta.
- `aria-describedby`: **fechada** (teste novo).
- Aviso de kit 6 desatualizado: continua aberta; só tem teste de digest.

## Estado de dev alterado

Nenhum dado. Criado `node_modules` via install. Emuladores efêmeros.

## Nova rodada após o merge com a base

Depois de trazer `origin/main` para a branch: `pnpm check` sem erro (1525 arquivos); `pnpm turbo run typecheck test` com 26 tasks ok (app 207 arquivos, 1818 testes). A validação visual continua não executada, pelo mesmo motivo acima.
