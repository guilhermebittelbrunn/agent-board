# Revisão: board-e2e-flow

Revisão feita dentro de um `/cycle` autônomo, sem commit e sem troca de branch. Escopo: os arquivos da lista fechada do plano (seção 10.1). As mudanças em `specs/` que estão no mesmo working tree são da auditoria do backlog e ficaram fora desta revisão.

## Branch

- Atual: `guilhermebittelbrunn/chore-claude-run-cycle`. Não é protegida, mas o regex do padrão a reprova (o prefixo `guilhermebittelbrunn/` não é um projeto e o tipo vem colado ao título).
- Proposta para esta feature: `test/board-e2e-flow`. O regex aprova (`branch OK: test/board-e2e-flow`). O diff passa por `apps/api`, `apps/app` e `apps/e2e`, então o projeto fica omitido, e o tipo é `test` porque o assunto da entrega é a cobertura E2E.
- Nada foi criado nem renomeado: várias features da mesma rodada estão empilhadas neste working tree sem commit. A decisão fica para o usuário (ver "Decisões em aberto").

## Achados

| Severidade | Onde | Problema | Ação |
|------------|------|----------|------|
| 🟡 | `apps/e2e/tests/boardFlow.spec.ts:219-243` | O `releaseRetry` só funciona enquanto a nova tentativa ainda está `queued`. A primeira espera é de 30 s a partir da falha. Se as checagens do dono e do `viewer` entre a falha e o `due` passarem desses 30 s (CI lento, primeira compilação da página do card no contexto do viewer), a run já terá começado, o script sai com 1 ("has no queued run") e o `execFileSync` derruba o teste. Na medição do `/develop` o teste inteiro levou 19,1 s, então a folga existe, mas é a única espera da spec que não tem teto explícito. | Registrado em "Verificar no `/test`". Não mudei o comportamento do script. |
| 🟢 | `apps/e2e/tests/boardFlow.spec.ts:253` | `toHaveCount(0)` do card na coluna Análise passava na hora se a lista ainda não tivesse renderizado, o que tornava a checagem final do cenário de falha vazia. | Corrigido: antes dela o teste confere que o card está visível no board. |
| 🟢 | `apps/e2e/tests/boardFlow.spec.ts:159-188` | O plano pedia que a timeline mostrasse a resposta à pergunta. O teste confere que a região de perguntas some e que `/analyze` e `/observe` concluem, mas não procura a resposta na timeline. | Lacuna apontada para o `/test`. |
| 🟢 | `apps/app/.../boards/(components)/hasActiveRun.ts:24-27` | Lê `process.env.NEXT_PUBLIC_BOARD_REFETCH_MS` direto em vez de `env` de `@/env`. Foi decisão registrada no handoff (mesmo padrão de `packages/auth/emulator.ts`) e a declaração em `env.ts` continua. | Aceito, sem mudança. |

Nada bloqueante.

### Conforme

- O comando `due` (`apps/api/scripts/fake-executor.mjs:71-86`) herda a recusa de `refuseSeedReason`, atualiza `run.notBefore` e `card.activeRun.notBefore` com `Date` e recusa run que não está `queued`. Os mappers leem os dois campos com `instantOrNull` e `dateOrNull` (`run.mapper.ts:199`, `card.mapper.ts:323`), e `decide.ts:673-674` decide pelo `notBefore` da run.
- `resolveActiveRunRefetchMs` só aceita o valor quando `isEmulated()` é verdadeiro. Em produção `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` não existe, então o intervalo fica em 15 s mesmo com a variável preenchida. String vazia conta como ausência.
- A spec nova roda só no projeto `chromium`: o projeto `mobile` filtra por `/signIn\.spec\.ts$/` (`playwright.config.ts:22`), o que evita um segundo import do `sample-app` no mesmo banco.
- `retries: 0` na spec está justificado em comentário autocontido. Os comentários novos explicam porquê e não citam o fluxo.
- As rotas aquecidas no `global.setup.ts` existem (`boards/(pages)/[id]/members`, `cards`), e as colunas e os comandos usados no teste batem com o `board.yml` do `sample-app` (`github-sample-repositories.ts`), inclusive `/observe` em Aguardando PR.
- O teste do `viewer` não é vazio: para cada card, o dono vê "Ações de <título>" na mesma tela em que o `viewer` não vê.
- Sem chave de i18n nova, sem `error.code` novo, sem mudança de contrato.
- Corte de MVP da spec: os cinco itens estão cobertos. Os desvios do plano (ordem dos cenários, teto de 90 s por card, aquecimento da página de membros) estão registrados no handoff e não mudam o corte.

## Correções aplicadas

- `apps/e2e/tests/boardFlow.spec.ts:253`: nova linha `await expect(cardItem(page, title)).toBeVisible();` antes do `toHaveCount(0)` na coluna Análise.

## Raio de impacto

- `hasActiveRun.ts`: `activeRunRefetchInterval` é usado por `useListBoardCards` e `useFindBoardCardBySlug`. Fora do emulador o valor continua 15 000 e `ACTIVE_RUN_REFETCH_MS` continua exportado.
- `githubSignIn.spec.ts` passou a importar `signInThroughEmulatorPopup` de `support/githubSignIn.ts`, sem mudança de comportamento.
- `buildStackEnv` só acrescenta a variável no env do `app`. O `stackEnv.test.ts` cobre os dois lados.
- `fake-executor.mjs`: os comandos `script` e `expire` mantêm o comportamento. O `expire` virou `else if` explícito.

## Verificar no `/test`

1. **Folga do `due` no cenário de falha.** Rodar `pnpm stack:run pnpm --filter e2e e2e boardFlow --project chromium` algumas vezes e anotar o tempo entre o selo "Nova tentativa em … s" aparecer e o `releaseRetry`. Se passar de uns 20 s em algum lugar, a spec precisa de outra estratégia.
2. **Critério 2.** Quebrar localmente a transição de Revisando para Testando em `resolveTransition`, rodar a spec, ver falhar e reverter.
3. **Critério 4, modo degradado.** `pnpm --filter app build` sem `NEXT_PUBLIC_BOARD_REFETCH_MS` passa. O unitário cobre a função, mas o build não foi rodado por ninguém.
4. **Suíte inteira e tempo.** `pnpm stack:run pnpm e2e` com 25/25 e o tempo da spec `boardFlow` dentro de 4 min. O handoff mediu 84,5 s e 160 s de suíte numa rodada local; o tempo do job no CI não foi medido.
5. **Estabilidade.** O handoff registra só duas passadas seguidas verdes depois de duas falhas por defeito no próprio teste. Repetir a spec pelo menos três vezes.

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| O comando `due` não tem teste próprio; só o cenário de falha o exercita | Continua aberta, conforme o plano. |
| Nenhum teste de build prova que a env não age em produção; quem prova é o unitário com `emulated = false` | Continua aberta. O item 3 de "Verificar no `/test`" cobre o build. |
| A resposta à pergunta não é conferida na timeline | Aberta, apontada nesta revisão. |
| A checagem final do cenário de falha podia passar sem o board ter carregado | Fechada aqui. |

## Decisões em aberto

1. **Branch da feature.** Recomendação: criar `test/board-e2e-flow` a partir de `main` e levar para ela só os arquivos do plano de commits abaixo. A branch atual reprova no regex e carrega outras features da rodada.
2. **Folga do `due`.** Recomendação: manter como está e decidir depois da medição do `/test`. Se a folga for curta, a saída mais barata é rodar o `releaseRetry` antes da passagem do `viewer` pela página do card, perdendo a checagem dos controles com run viva, ou mover essa checagem para a pergunta, em que o card também fica parado.

## Gates

| Gate | Comando | Resultado |
|------|---------|-----------|
| Lint | `pnpm check` | 1151 arquivos, sem erro |
| Typecheck | `pnpm turbo run typecheck --filter=app --filter=e2e --filter=api` | 3/3 (cache); `e2e` refeito sem cache depois da correção, verde |
| Cobertura do `apiErrors` | `pnpm --filter api test apiErrorCodes` | 2/2 |

A suíte de testes não foi rodada aqui. Isso é do `/test`.

## Plano de commits

Ordem por dependência: `apps/api`, `apps/app`, `apps/e2e`, documentação, artefatos.

1. `chore(api): let the fake executor script release a scheduled retry`
   - `apps/api/scripts/fake-executor.mjs`
2. `feat(app): poll the board faster on the emulator when asked`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/hasActiveRun.ts`
   - `apps/app/env.ts`
   - `apps/app/.env.example`
   - `apps/app/__tests__/hasActiveRun.test.ts`
3. `refactor(e2e): share the emulator GitHub sign-in`
   - `apps/e2e/support/githubSignIn.ts`
   - `apps/e2e/tests/githubSignIn.spec.ts`
4. `test(e2e): poll the board every second in the e2e stack`
   - `apps/e2e/support/stackEnv.ts`
   - `apps/e2e/__tests__/stackEnv.test.ts`
5. `test(e2e): cover the board stage flow with the fake executor`
   - `apps/e2e/support/fakeExecutor.ts`
   - `apps/e2e/support/board.ts`
   - `apps/e2e/tests/global.setup.ts`
   - `apps/e2e/tests/boardFlow.spec.ts`
6. `docs: note the board poll interval of the e2e stack`
   - `docs/SETUP.md`
7. `docs(features): board-e2e-flow`
   - `docs/features/board-e2e-flow/`

A pasta `docs/features/board-e2e-flow/` foi varrida: sem senha, token ou e-mail real. Os e-mails citados são fictícios, em `example.com`.

Título de PR sugerido: `test: cover the board stage flow end to end`.

### Commits realizados

(preenchido pelo orquestrador depois de commitar)
