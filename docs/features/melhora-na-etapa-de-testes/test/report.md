# Relatório de teste — melhora-na-etapa-de-testes

Resultado: aprovado, sem defeito de código de produção. Dos 17 critérios em `criterios-aceite.md`, 15 passaram e 2 ficaram parciais (🔒). Nenhum reprovou.

## Itens de "Verificar no /test" (review.md)

| # | Item | Veredito |
|---|------|----------|
| 1 | Nova tentativa com executor `fake` | Confirmado. A falha repete com selo "Tentativa 2 de 2" e `run.trigger = "retry"`; a segunda falha deixa o card em `failed` com `retries = 1`. `timeout` não repete (3 execuções no total). |
| 2 | Revisão do board e `activeRuns` na nova tentativa | Confirmado. `activeRunCount` vale 1 durante a repetição e 0 no fim (teste de emulador novo). |
| 3 | Três correções do orquestrador | Confirmado por 4 casos novos em `orchestratorDecide.test.ts`. |
| 4 | `stack:up` real | Confirmado. API e app respondem, CORS aceita a origem do app, o login do seed funciona. |
| 5 | `stack:down` | Confirmado. Cerca de 2 s, 8 portas fechadas, nenhum processo do worktree sobrou. |
| 6 | `pnpm dev` da pessoa em 3000/3002 | Confirmado entre diretórios diferentes: a pilha subiu em outras portas sem tocar nos servidores ocupados. No mesmo diretório o Next 16 recusa um segundo `next dev`. |
| 7 | Duas pilhas simultâneas | Confirmado. Portas disjuntas (62948–62955 e 64441–64448); `stack:down` de uma não afetou a outra. Memória aproximada: 0,8 GB e 1,7 GB. |
| 8 | Porta tomada e faixa ocupada | Confirmado com ressalva. Com quatro portas ocupadas após a reserva, a tentativa 1 falhou e a 2 subiu em portas novas. Faixa ocupada ou com menos de 8 portas sai com código 1 e cita `TEST_STACK_PORT_RANGE`. A saída 1 depois das 3 tentativas de boot não foi provocada (🔒). |
| 9 | `stack:run pnpm test` e `pnpm e2e` com portas fixas ocupadas | Confirmado. Com 3000, 3002 e 8080 presas por outros processos, `emulators:exec --config` rodou os 151 testes de emulador. |
| 10 | Selo "Tentativa N de M" e motivo de limite de turnos | Confirmado em dark e light desktop e em light e dark 390 px. O motivo "A sessão passou do limite de 200 turnos." apareceu em dark 390 px. |

## Testes

- `pnpm --filter app test`: 826 passam.
- `pnpm --filter api test`: 1332 antes, 1336 com os 4 casos novos.
- `pnpm --filter @repo/internationalization test`: 33 passam.
- `pnpm --filter api test apiErrorCodes`: 2 passam.
- `typecheck` de app, api, runner, e2e, kanban-contract, sdk e internationalization: sem erro.
- `pnpm stack:run pnpm test`: 14/14 tarefas, 151 testes de emulador, saída 0 (depois dos ajustes abaixo; a primeira rodada falhou em 2 testes de e2e e 1 de emulador).
- `pnpm stack:run pnpm e2e`: 20/20.
- `pnpm test` na raiz, com portas fixas: não fechou verde. O runner reaproveitou emuladores de outra sessão, que caíram no meio, e 3 testes de storage deram `ECONNREFUSED 127.0.0.1:9199`. É interferência do ambiente. O mesmo conjunto passa dentro do `stack:run`, que isola as portas.

## Testes criados ou corrigidos

- `apps/api/__tests__/orchestratorDecide.test.ts`: 4 casos novos, só função pura (nível mais barato).
- `apps/api/__tests__/orchestratorRuns.emulator.test.ts`: 1 caso novo de emulador (contador e revisão na mesma transação, que mock não prova). O caso "closes a cycle on the first failure with onFailure stop" estava desatualizado, porque a primeira falha agora repete; o roteiro passou a `failed, failed`.
- `apps/e2e/__tests__/stackEnv.test.ts`: dois testes liam as portas de `firebase.json` sem isolar o ambiente e quebravam dentro do `stack:run`, que exporta `TEST_STACK_FIREBASE_CONFIG`. Corrigido com `vi.stubEnv` e `vi.resetModules`.

## Lacunas herdadas

- `applyCompletion` com nova tentativa: fechada.
- As três correções do orquestrador sem teste: fechada.
- `runnerExit: "turn_limit"` até o card `Falhou`: fechada no lado da API (`complete_stage` HTTP com token de execução). O runner real enviando o campo segue só em unit.
- `stack.ts` sem teste automatizado: aberta, medido à mão.
- Ctrl+C no `stack:run`, `stack:up` com PIDs mortos e saída 1 após 3 tentativas de boot: abertas (🔒).
- `maxStageRetries: 0`: coberto só por unit.

## Ambiente e portas

- Pilha principal: app 62948, API 62949, auth 62950, firestore 62951/62952, storage 62953, hub 62954, logging 62955.
- Segunda pilha (worktree temporário, já removido): 64441–64448.
- Repetições de teste: 41100–41111, 41200–41231 e 49909–49916.
- Todos os `stack:down` saíram com 0 e o `lsof` confirmou as portas fechadas, sem travas nem processos do worktree. Uma checagem final de `pnpm stack:down` não encontrou pilha.
- Processos de outras sessões (portas 3000, 3002, 8080) não foram tocados. O servidor dummy aberto para o teste foi encerrado por PID.
- Validação visual feita com `agent-browser` nas URLs da pilha própria. Os prints ficam em `test/e2e/` e são descartados pelo `.gitignore`; a evidência que vale é o texto acima.
- Estado de dev alterado: só o emulador efêmero, que morreu com o `stack:down`. Nada em projeto real.

## Follow-ups

- 🟡 `analista-qa.md` e `.claude/commands/test.md` não avisam que `stack:run pnpm e2e` exige `stack:down` antes quando o mesmo worktree já tem pilha de pé (o Next recusa dois `next dev` no mesmo diretório).
- 🟡 Um processo preso só a `127.0.0.1:<porta>` depois da reserva não derruba o boot: o Next escuta em `*` e convive com ele. Janela de poucos segundos, risco baixo.
- 🟢 `next dev` gera `apps/api/AGENTS.md` e `apps/app/AGENTS.md` não rastreados; vale ignorá-los no `.gitignore`.
- 🟢 O clique em "Entrar" pelo `agent-browser` não enviou o formulário; `requestSubmit` e o Playwright entram normalmente. Limite da ferramenta.
- Pendência já registrada no `STATE.md`: o runner não derruba a pilha de um worktree que removeu sem `stack:down`.
