# Handoff do develop: board-e2e-flow

Implementação do plano em `analyze/plan.md`, dentro de um `/cycle` autônomo. Nada foi commitado e nenhuma branch foi criada.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---------------|----------|
| Comando `due` no script do executor falso | `apps/api/scripts/fake-executor.mjs` |
| Polling por env só no emulador | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/hasActiveRun.ts`, `apps/app/env.ts`, `apps/app/.env.example` |
| Teste unitário do intervalo | `apps/app/__tests__/hasActiveRun.test.ts` |
| Env do app no E2E | `apps/e2e/support/stackEnv.ts`, `apps/e2e/__tests__/stackEnv.test.ts` |
| Login pelo popup do GitHub extraído | `apps/e2e/support/githubSignIn.ts` (novo), `apps/e2e/tests/githubSignIn.spec.ts` |
| Helpers do executor falso | `apps/e2e/support/fakeExecutor.ts` (novo) |
| Helpers do board | `apps/e2e/support/board.ts` (novo) |
| Aquecimento de rotas | `apps/e2e/tests/global.setup.ts` |
| Spec E2E | `apps/e2e/tests/boardFlow.spec.ts` (novo) |
| Linha no SETUP | `docs/SETUP.md` (seção "Por que a suíte ignora o seu `.env`") |

Nenhum arquivo fora da lista fechada do plano foi tocado. Os arquivos reservados para as outras specs da rodada (`orchestrator.ts`, `run.ts`, `runner.ts`, heartbeat, webhook, runner CLI/sessão, `ci.yml`) ficaram intactos.

## Contrato

Sem mudança em SDK, DTO, rota, guard, schema ou `@repo/kanban-contract`. `hasActiveRun.ts` passou a importar `isEmulated` de `@repo/auth/emulator`; `activeRunRefetchInterval` (usado por `useListBoardCards` e `useFindBoardCardBySlug`) devolve o intervalo resolvido no lugar de `ACTIVE_RUN_REFETCH_MS`. `ACTIVE_RUN_REFETCH_MS` continua exportado com 15 000.

## Códigos de erro novos

Nenhum, então `apiErrors` não mudou.

## Desvios do plano

1. **A checagem do `viewer` na página do card era vazia, e foi corrigida.** O plano mandava o `viewer` abrir um card parado em Aguardando PR e conferir que não havia "Rodar de novo" nem "Parar". Só que, nesse estado (idle, última run com sucesso), `cardRunActions` (`kanban-contract/src/run.ts:309`) também não dá esses botões ao dono. O teste passaria mesmo com a autorização quebrada. Mudanças:
   - Novo teste 4, "a viewer sees the board without the move menu": o dono convida, o `viewer` entra e abre o board. Para cada um dos três cards, o teste confere que o dono vê "Ações de <título>" e que o `viewer` não vê.
   - Teste 5 (falha e nova tentativa): enquanto `dark-theme` espera a nova tentativa (run viva), o teste confere que o dono vê "Parar: Tema escuro" no board. Em seguida, o `viewer` abre a página desse card, vê o selo "Nova tentativa em … s" e não tem "Parar" nem "Rodar de novo". Só depois disso roda o `due`.
   - Por isso a ordem dos cenários ficou import → caminho feliz → pergunta → viewer → falha. No plano, o viewer vinha por último.
2. **Teto de espera por card: 90 s em vez de 60 s** (`WALK_TIMEOUT`), e timeout de 180 s por teste (`describe.configure`). Na medição, o caminho feliz levou de 20,7 s a 24,2 s, então a folga cobre um runner de CI mais lento sem esconder um travamento.
3. **Aquecimento também da página de membros** (`/boards/e2e-warm-up/members`), além das duas rotas do plano. O teste do viewer passa por ela.
4. **Na pergunta, o teste espera "/observe concluída" na timeline em vez de olhar a coluna.** O efeito é o mesmo (o card chegou a Aguardando PR e terminou a etapa), sem trocar de página.
5. O cenário de falha termina quando o card sai de Análise, como o plano previa. Ele não espera Aguardando PR.

## Decisões tomadas sem perguntar

- `hasActiveRun.ts` lê `process.env.NEXT_PUBLIC_BOARD_REFETCH_MS` direto, como `packages/auth/emulator.ts` faz. A declaração em `env.ts` ficou para o build validar o formato. A alternativa era importar `env` de `@/env`; o plano deixava a escolha para cá, e a leitura direta não puxa o `createEnv` para os testes que importam o módulo.
- O teste unitário cobre também `"1500.5"` (número não inteiro → 15 s), além dos casos do plano.
- Os textos do executor falso ("Qual caminho a etapa deve seguir?", "Seguir o plano", "Executor de teste: <comando> concluída/falhou") são constantes da spec. Eles vêm da API (`fake-executor.ts`), não do dicionário.

## Pendências e bloqueios

Nenhum bloqueio. A cópia "Nova tentativa de Análise em … s. Um runner seu pega a etapa…" fala de runner mesmo com o executor falso. O plano já deixava isso fora do corte, e o teste usa um padrão ancorado (`^Nova tentativa em .+ s$`) para pegar só o selo.

## Validação

| Gate | Comando | Resultado |
|------|---------|-----------|
| Lint | `pnpm check` | 1151 arquivos, sem erro |
| Typecheck + testes | `pnpm turbo run typecheck test --filter=app --filter=e2e --filter=api` | 15/15 tasks; app 1051 testes (125 arquivos), api 1711 (131), e2e 40 (4) |
| Teste do intervalo | `pnpm --filter app exec vitest run __tests__/hasActiveRun.test.ts` | 12 passaram |
| Spec nova sozinha | `pnpm stack:run pnpm --filter e2e e2e boardFlow --project chromium` (JDK 21 de `/opt/homebrew/opt/openjdk@21`) | 7/7 (setup + 5 testes), 2,1 min |
| Suíte E2E inteira | `pnpm stack:run pnpm e2e` | 25/25 passaram, 160 s de relógio, nenhum `flaky` |
| Recusa do `due` fora do emulador | `env -u FIRESTORE_EMULATOR_HOST -u FIREBASE_AUTH_EMULATOR_HOST node scripts/fake-executor.mjs due b s` | mensagem de `refuseSeedReason`, saída 1 |

Tempo dos testes da `boardFlow` na rodada da suíte inteira: 5,1 + 20,7 + 30,0 + 9,6 + 19,1 = 84,5 s, dentro do teto de 4 min do critério 3.

As duas primeiras rodadas da spec falharam por defeito no próprio teste, ambos corrigidos: o `has` do `cardItem` partia do escopo e não da página, e o padrão do selo de nova tentativa casava também com o parágrafo do próximo passo. A suíte rodou na pilha isolada porque as portas 8080, 9199, 4400 e 4500 estavam ocupadas por outro checkout. Os processos e portas que a pilha subiu foram liberados (`lsof` vazio nas portas 51145/51146 depois da rodada). Os `apps/*/AGENTS.md` gerados pelo `next dev` foram apagados.

## A verificar no `/test`

- Critério 2: quebrar de propósito a transição de Revisando para Testando em `resolveTransition`, rodar `pnpm --filter e2e e2e boardFlow` e ver falhar. Não medido aqui.
- Critério 4, modo degradado: `pnpm --filter app build` sem `NEXT_PUBLIC_BOARD_REFETCH_MS`. O teste unitário cobre a função, mas o build não foi rodado.
- Tempo do job `e2e` no CI (teto de 8 min). Só medi local: 160 s para a suíte inteira.
- Estabilidade: rodei a spec três vezes. A última passou duas vezes seguidas (sozinha e na suíte inteira). Repetir algumas vezes no `/test` dá um número melhor.

## Lacunas de teste conhecidas

- O comando `due` não tem teste próprio. Quem o exercita é o cenário de falha da spec E2E, como o plano previa.
- O teste que confere que `NEXT_PUBLIC_BOARD_REFETCH_MS` não chega ao bundle de produção é o unitário de `resolveActiveRunRefetchMs` com `emulated = false`. Não há teste de build.
