# Revisão: runner-health-check

Revisão do diff `origin/main...HEAD` da branch `feat/runner-health-check` (contrato, SDK, API, app, runner, i18n e
docs), feita no modo board dentro de um ciclo. Li o código e rodei só os gates estáticos; nada foi executado no
produto.

## Branch

- Nome: `feat/runner-health-check`, dado pelo board (`branchPattern`). Reutilizada, sem renomear nem criar outra,
  como manda o modo board.
- Base: `origin/main`, já trazida para a branch no merge `b88277d3`, sem conflito.
- Regex do padrão de branch: passou (`branch OK: feat/runner-health-check`).

## Revisão: runner-health-check

### 🔴 Bloqueante

Nenhum. Não há achado que exija reimplementar.

### 🟡 Atenção

- `apps/app/.../boards/(components)/RunnerList.tsx:74` (antes, `loginDeadline`): com login interativo e
  `expiresAt: null`, o aviso `login_interactive` saía como "Login interativo do Claude, válido no máximo até . Para o
  runner...". O runner manda `expiresAt: null` sempre que o `loginExpiresAt` do `claude auth status --json` falta ou
  não é data (`apps/runner/src/health.ts:42`), e o próprio terminal do runner já trata esse caso à parte
  (`health.ts:151`). **Corrigido:** `issueMessage` usa uma copy sem data nesse caso
  (`credentials.runners.health.loginInteractiveUndated`).
- `apps/app/.../RunnerList.tsx:63` (antes): o app redefinia o conjunto `BLOCKING_ISSUES`, que é regra do domínio e já
  existia (privado) em `packages/kanban-contract/src/runner.ts:122` (regra de ouro 12). **Corrigido:** o contrato
  exporta `RUNNER_BLOCKING_HEALTH_ISSUES`, e o `runnerHealthBlocksWork` e a cor da linha na tela leem o mesmo
  conjunto.
- `docs/SETUP.md:612`: o texto dizia que entrar de novo com `claude auth login` libera o runner "em até 5 minutos".
  A rechecagem do runner bloqueado só roda dentro do poll (`health.ts:205`, `poll.ts:67`), e um runner sem trabalho
  faz poll a cada 2 minutos (`IDLE_POLL_MS`, `poll.ts:17`). O pior caso fica perto de 7 minutos. **Corrigido:** o
  parágrafo explica a conta e fala em até 7 minutos.

### 🟢 Sugestão / nit

- `apps/app/.../cycles/new/NewCycleClient.tsx:157` e `.../discoveries/BoardDiscoveriesClient.tsx:47` contam e escolhem
  runner por `online`, então um runner online sem login conta como disponível no cliente. A API decide com
  `isRunnerAvailable` e recusa com `error.code`, então não há execução errada, só copy que fala em "online". Ficou
  como está pela decisão D10 do plano (popover, contagem e próximo passo do card fora deste corte).
- O login é conferido pelo status local da CLI (risco R1 do plano): um token revogado no servidor continua
  aparecendo como válido, e a etapa falha como antes desta feature. Fora do corte da spec.

### ✅ OK

- Segredo fora do payload (regra 15): `loginOf` (`health.ts:51`) lê só `loggedIn`, `authMethod` e `loginExpiresAt`;
  a saída do `gh auth status` não é enviada, só o código de saída. `runnerHealthSchema` usa `z.object`, que descarta
  chave desconhecida antes de gravar. Strings cortadas em 100 caracteres no runner (`cut`, `health.ts:37`).
- Runner antigo: corpo `{}` vira `health: null` (`runnerClaimSchema`), `LEGACY_REPORT` tem `health: null`, e
  `runnerHealthBlocksWork(null)` devolve `false`. O runner antigo continua pegando etapa. Resumo malformado vira
  `null` por `.catch(undefined)`, sem recusar o poll.
- Escolha de executor e ciclo: `isRunnerAvailable` (`runner-claim.ts:21`) entra em `hasOnlineRunner`,
  `executorsForRuns` e `onlineRunnerCount`. `hasOutdatedRunner` é calculado sobre a lista já filtrada, então runner sem
  login não vira `runner_outdated`. `isRunnerOnline` segue sendo o selo Online/Offline do DTO.
- Claim: `claimNext` recusa runner bloqueado depois do `isBusy` e antes de ler a fila de runs, e grava o contato e o
  `reportPatch` (`runner.repository.ts:353`).
- Escrita só quando muda: `sameHealth` compara por `JSON.stringify`. Os dois lados saem do mesmo schema; conferi
  com zod 4.6.7 que dois objetos com chaves em ordem diferente saem do `parse` com a mesma serialização.
- Parsing defensivo: JSON ilegível, `loggedIn` ausente ou não booleano viram `unknown` (não bloqueia); data inválida
  vira `null`; `authMethod` desconhecido vira `other`. `execQuietly` nunca rejeita e tem timeout de 15 s, então o
  poll não quebra por causa da checagem.
- i18n: nenhuma string solta no JSX; selos e avisos vêm de `credentials.runners.health`. As mensagens do terminal e
  do `doctor` são do CLI, em português, como as demais do runner.
- `error.code`: nenhum código novo; só o texto de `RUN_EXECUTOR_UNAVAILABLE` mudou.
- Comentários: nenhum cita artefato do fluxo.
- Corte de MVP da spec `runner-health-check`: os cinco itens estão no código (doctor, checagem periódica no poll,
  selo e aviso na tela de credenciais, runner sem login fora da escolha de executor, `setup-token` no `SETUP.md`). Sem
  divergência.

### 👁 Verificar no `/test`

1. Tela "Minhas credenciais" em claro, escuro e 390 px: selos "Pronto"/"Não pronto", linhas em `text-destructive` e
   `text-warning`, quebra de linha. Repro: estados da seção 9 do plano (`start` com o login normal, com
   `CLAUDE_CODE_OAUTH_TOKEN=<qualquer>`, com `CLAUDE_CONFIG_DIR=$(mktemp -d)`).
2. O `claim` real grava `health` no documento `runner/<id>` uma vez e não grava de novo com a saúde igual. Só há
   teste com `db` falso. Repro: `pnpm emulators`, `pnpm seed`, `pnpm dev`, `pnpm --filter runner cli start` e olhar
   `updatedAt` do documento em dois polls seguidos.
3. Recuperação sem reiniciar: `start` com `CLAUDE_CONFIG_DIR=$(mktemp -d)`, depois login válido na mesma pasta. O
   runner deve voltar a pegar etapa em até 7 minutos (não 5). Cronometrar.
4. Disparo com o único runner bloqueado: arrastar card para etapa local responde `503 RUN_EXECUTOR_UNAVAILABLE` com o
   texto novo. Run já na fila termina com `no_runner`. Só há teste com repositório mockado.
5. Runner antigo: `POST /runner/claim` com `{}` continua entregando etapa, e a tela mostra o texto de versão que não
   informa saúde.
6. `start --agent-command "node …/stub-agent.mjs"` não roda `claude auth status` e o runner aparece como "Pronto".
7. `doctor`: código de saída 0 com só avisos e 1 sem login; nenhuma linha traz e-mail ou organização.
8. Serviço launchd lendo o token do `env` de `~/.claude/settings.json` depois de reboot: fica 🔒 se não houver como
   reproduzir localmente.

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `packages/kanban-contract/src/runner.ts` | `BLOCKING_ISSUES` privado virou o export `RUNNER_BLOCKING_HEALTH_ISSUES`; `runnerHealthBlocksWork` usa o export |
| `apps/app/.../boards/(components)/RunnerList.tsx` | Remove o conjunto duplicado e importa o do contrato; `loginDeadline` virou `issueMessage`, que usa a copy sem data quando o login interativo não tem `expiresAt` |
| `packages/internationalization/translations/apps/app/pages/common/boards.ts` | Nova chave `credentials.runners.health.loginInteractiveUndated` |
| `docs/SETUP.md` | Tempo de liberação depois de entrar de novo: até 7 minutos, com a conta |

## Raio de impacto

- `@repo/kanban-contract`: `runnerClaimSchema` ganhou `health` opcional; saída tem `health: RunnerHealth | null`.
  Consumidores: `parseRunnerClaim` e a rota `runner/claim` (API), `claimRequest` (runner, só o tipo). Export novo
  `RUNNER_BLOCKING_HEALTH_ISSUES`, usado pelo app. Nenhum consumidor quebra: a API, o app e o runner passam no
  typecheck.
- `@repo/sdk`: `RunnerDTO.health` é obrigatório no tipo. Único produtor: `toRunnerDTO`. Consumidores no app:
  `RunnerList`, `RunnersStatus`, `runnerAvailability`, `NewCycleClient`, `BoardDiscoveriesClient` (os quatro últimos não
  leem o campo). Fixtures de teste já atualizados no develop.
- API: `isRunnerAvailable` muda o que `resolveExecutorFor`, `executorsForRuns` e o ciclo enxergam como runner
  disponível.

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| `RunnerList` com login interativo sem `expiresAt` (caminho novo desta revisão) | Aberta, nova |
| `cli.ts`: `start` com o monitor ligado (só `parseArgs` tem teste) | Continua aberta |
| `doctor` sem teste de saída e código de saída | Continua aberta (item 7 da lista acima cobre por medição) |
| Gravação de `health` contra o emulador do Firestore | Fora de escopo para teste automatizado: o `db` falso já prova a regra de escrita, e a infra não mudou. Medição manual no item 2 |

## Decisões tomadas sem você

| Decisão | Regra | Produto? |
|---------|-------|----------|
| Branch do board reutilizada, sem renomear | policy (modo board) | não |
| Exportar o conjunto de problemas que bloqueiam pelo contrato em vez de redefinir no app | repo_pattern (regra de ouro 12) | não |
| Copy nova para login interativo sem data, no tom da copy com data | least_impact | sim (texto visível) |
| Corrigir no `SETUP.md` o tempo de liberação para até 7 minutos | policy (§4, afirmação de doc se mede e corrige) | não |
| Não mexer em `NewCycleClient`/`BoardDiscoveriesClient`/`RunnersStatus` | spec (D10 do plano) | sim (escopo) |

## Gates

- `pnpm --filter <ws> typecheck`: `@repo/kanban-contract`, `@repo/internationalization`, `app`, `api` e `runner` sem
  erro. `@repo/sdk` não foi tocado nesta revisão; vale o número do handoff (sem erro).
- `pnpm check`: 1174 arquivos, nenhum erro.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes, todos passando.

## Plano de commits

Commits novos sobre a branch, nesta ordem:

1. `refactor(kanban-contract): export the runner health issues that block work`:
   `packages/kanban-contract/src/runner.ts`
2. `fix(app): show the interactive login warning without a date`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerList.tsx`
3. `fix(internationalization): add undated interactive login warning`:
   `packages/internationalization/translations/apps/app/pages/common/boards.ts`
4. `docs: correct how long a runner takes to recover after login`: `docs/SETUP.md`
5. `docs(features): runner-health-check review`: `docs/features/runner-health-check/review/review.md`,
   `docs/features/runner-health-check/STATE.md`

O commit 2 só compila junto com o 3 (a chave nova de i18n), como já acontece nos commits do develop pela ordem app
antes de internationalization.

## Commits realizados

- `49bbdaa` refactor(kanban-contract): export the runner health issues that block work
- `ef516ab` fix(app): show the interactive login warning without a date
- `db6abde` fix(internationalization): add undated interactive login warning
- `0278862` docs: correct how long a runner takes to recover after login
- `docs(features): runner-health-check review` com este arquivo e o `STATE.md`

Antes da revisão, a branch recebeu `origin/main` por merge (`b88277d`), sem conflito. Os commits foram enviados ao
remoto (`origin/feat/runner-health-check`) no fim da etapa, pelo próprio disparo do board.
