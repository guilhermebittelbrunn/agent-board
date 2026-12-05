# Relatório de teste — usage-limit-pause

Sem defeito bloqueante. Um defeito de texto fica para decisão (selo sem data quando o reset passa de 24 h). Os critérios e o roteiro manual estão em `criterios-aceite.md`.

## Itens "Verificar no /test"

| # | Item | Veredito |
|---|------|----------|
| 1 | Formato real da mensagem de limite do `claude -p` | 🔒 Nenhum limite real nos 108 logs de `~/.agent-board-runner/logs`. As fixtures continuam sintéticas. O `stub-agent` com `STUB_USAGE_LIMIT` está provado em `runJob.test.ts`. |
| 2 | Parser lê "will reset at" | Confirmado, com teste novo. |
| 3 | Selo e frase longa em claro, escuro e 390 px | Confirmado na tela. Tem o defeito do reset distante (abaixo). |
| 4 | "Rodar agora" na API real | Confirmado. O duplo clique gerou um único `POST …/run-now` com 200, o selo sumiu e o card foi para "Rodando". O estado "Esperando runner" não apareceu porque o executor de teste pega a run na hora. |
| 5 | 403 `CARD_RUN_NOT_OWNED` na tela | Só unitário (`orchestratorRunNow`, `cardRunsRoutes`). Não percorri com um segundo membro. |
| 6 | "Cancelar espera" | Confirmado. Abre "Parar Análise?" e deixa o card como "Parado". |
| 7 | Chave com ponto em `startNow` | Confirmado no emulador: depois do run-now o selo sumiu, então `activeRun.notBefore` foi limpo. |
| 8 | Ponta a ponta com runner e API | 🔒 Não executado. Coberto por `runJob`, `runnerClaimTransaction` e `agentToolsRoutes`. |
| 9 | Runs de outra pessoa não adiadas | Só com Firestore fake. |
| 10 | Falha final | Confirmado na tela: card `failed` com `endReason: "usage_limited"`, texto novo e botão "Rodar de novo". |

## Testes

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 1132 passam |
| `pnpm --filter api test` | 1794 passam |
| `pnpm --filter runner test` | 254 passam |
| `pnpm --filter @repo/internationalization test` | 33 passam |
| `pnpm --filter api test apiErrorCodes` | 2 passam |
| typecheck app, api, runner | 3 de 3 limpos |
| `pnpm check` | limpo (1180 arquivos) |
| `pnpm test` na raiz | exit 0, 14 tarefas, com `api:test:emulator` (175 passam) |

O `java` da máquina é o 17. Exportei `JAVA_HOME=/opt/homebrew/opt/openjdk@21` antes do `stack:up` e do `pnpm test`. Não usei `--force`; o cache do turbo valeu.

### Testes criados

Todos no nível mais barato (mock):

- `apps/runner/__tests__/usageLimit.test.ts`: caso "will reset at".
- `apps/app/__tests__/useStageRunDialogsRunNow.test.tsx` (novo, 3 testes): `run_now` chama a mutation, anuncia no sucesso e ignora o clique com `isPending`.
- `apps/api/__tests__/orchestratorRunNow.test.ts`: a recusa por `CARD_RUN_NOT_WAITING` já soltou a trava e não chamou `pumpBoard`.

Não criei teste de emulador: o objeto do teste não é a infra, e a leitura do documento real saiu da passada no browser.

## Lacunas herdadas do review

- **Fechadas:** `startNow` com chave de ponto; "Rodar agora" com `isPending`; "will reset at" no parser; `CARD_RUN_NOT_WAITING` depois de soltar a trava.
- **Abertas:** índice do `claimNext` com a trava (a consulta não mudou, mas o emulador não exercita a trava); formato real da mensagem do CLI; ponta a ponta com runner; 403 na tela.

## Defeito para decisão

`CardTurnBadge.tsx:79`: com reset a 96 h o selo diz só "volta às 15:21", e o detalhe diz "6 de dez. de 2026, 15:21". Confirmado na tela. Não corrigi porque muda texto visível. A recomendação do review é mostrar data e hora quando passar de 24 h.

## Validação no browser

- Pilha do `pnpm stack:up` nas portas 65001 a 65008 (app 65001, API 65002, Auth 65003, Firestore 65004, Storage 65006). O `pnpm stack:down` saiu com 0 e liberou as 8 portas; conferi depois que nenhuma ficou em escuta.
- Claro, escuro e 390 px: selo âmbar legível, "Rodar agora" e "Cancelar espera" lado a lado, sem corte.
- O login por senha do seed não tem perfil do GitHub e dá 403 em `/boards/repositories`. Entrei com uma conta criada só no emulador, pelo popup do GitHub do emulador, abrindo o browser pelo Playwright e conectando o `agent-browser` por CDP.
- O estado de espera foi semeado por escrita direta no emulador. Zerei `retries`, porque o retry de fixture somava 1 e a tela mostrava "Tentativa 2 de 3".
- `agent-board-upload` respondeu `503 STORAGE_NOT_CONFIGURED`: nenhum print subiu ao card. Os prints estão em `test/e2e/` (gitignorado), sem dado de pessoa real.
- O Next dev recriou `apps/api/AGENTS.md` e `apps/app/AGENTS.md`; os dois foram apagados e não entram no commit.

## Cross-check

- Papéis no board: o 403 de quem não é dono da run só foi provado em unitário.
- Claro, escuro e mobile: percorridos.
- Follow-ups: formato real do limite do CLI assim que aparecer um log; selo com data além de 24 h.
