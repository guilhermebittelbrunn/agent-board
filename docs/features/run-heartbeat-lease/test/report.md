# Relatório de teste: run-heartbeat-lease

Teste feito dentro de um `/cycle` autônomo, em 2026-12-02, na branch `guilhermebittelbrunn/chore-claude-run-cycle`
(não protegida). Nada foi commitado. O working tree também carrega `board-e2e-flow` e a auditoria em `specs/`, que
ficaram fora; o índice não foi tocado.

Veredito: os 10 critérios passaram. Nenhum defeito de produção encontrado.

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter @repo/kanban-contract test` | 392 de 392, 25 arquivos |
| `pnpm --filter api test` | 1720 de 1720, 131 arquivos (inclui `apiErrorCodes` e os casos novos de `runnerClaim.test.ts`) |
| `pnpm --filter app test` | 1052 de 1052, 125 arquivos |
| `pnpm --filter @repo/internationalization test` | 33 de 33, 4 arquivos |
| `pnpm --filter runner test` | 117 de 117, 19 arquivos |
| `pnpm --filter api typecheck` | sem erro (depois do arquivo novo) |
| `npx biome check apps/api/__tests__/runnerLost.emulator.test.ts` | sem erro |
| `pnpm stack:run pnpm test` (raiz, JDK 21) | 14 de 14 tasks, 3 do cache, 2 min 20 s; `api:test:emulator` 173 de 173 em 11 arquivos |

Sem `--force`. O `api` caiu de 1721 (handoff) para 1720 porque o `/review` trocou dois casos por um em
`runnerClaim.test.ts`; todos rodam e passam. O `pnpm check` do repositório inteiro não foi remedido: só entrou um
arquivo de teste, checado isoladamente acima.

### Teste criado

`apps/api/__tests__/runnerLost.emulator.test.ts`, 4 casos contra o emulador do Firestore, chamando as rotas reais de
`heartbeat` e `finish` com um token de runner válido:

1. `lastHeartbeatAt` começa `null`, vira `Timestamp` no primeiro heartbeat, avança no segundo, e o repositório lê o
   mesmo instante em ISO.
2. Run pega sem nenhum heartbeat continua `running` num tick 10 minutos depois do claim.
3. Com `maxStageRetries: 0`: o tick no limite exato (último heartbeat + 180 s) mantém a run; um segundo depois, fecha
   com `failed`/`runner_lost` e o card fica `failed`. O heartbeat atrasado responde `{ active: false }` sem mexer em
   `lastHeartbeatAt` nem `turns`; o `finish` responde `{ recorded: true }`, grava `runnerFinishedAt`, libera o
   runner e não cria evento na linha do tempo.
4. Com `maxStageRetries: 2`: o `runner_lost` deixa uma run `retry` ativa e o evento começa com "Tentativa 2 de 3: o
   runner parou de responder na execução anterior."

O caso 3 pega a regressão: com a condição `run.endReason !== "runner_lost"` removida da rota `finish`, ele falha.
Voltei o arquivo de produção ao estado anterior e confirmei com `cmp`.

Correção do próprio teste: a primeira versão reprovou no Biome (números mágicos, função com cinco parâmetros e um
`expect` fora do `it`). Troquei os literais por constantes, a função por um objeto de parâmetros e o `expect` por um
`throw`. Nenhuma asserção mudou.

## Decisões de custo de teste

| Módulo | Decisão |
|--------|---------|
| `run.mapper.ts` / `runner.repository.ts` (`recordTurns`) | Faixa cara: a serialização de `lastHeartbeatAt` como `Timestamp` dentro da transação só aparece no documento real. O unitário do mapper parte de um `Timestamp` pronto e não prova o que o `transaction.update` grava. |
| `runner-claim.ts` (`findLost`) e `orchestrator.ts` (`tick`) | Faixa cara só para o encadeamento tick, `endRun`, nova tentativa e evento contra documentos reais. As bordas do filtro (fake, cloud, queued, encerrada, sem `runnerId`, prazo vencido) ficam nos unitários que já existiam. |
| rota `finish` | Faixa cara para a sequência heartbeat de run fechada seguida de `finish`, que o `review.md` deixou como lacuna. O unitário de rota já cobre cada parte isolada. |
| `retry-events.ts`, `cardRunReason.ts`, i18n, contrato | Nenhum teste novo: os unitários do `/develop` cobrem o texto e a lista de motivos retentáveis. |

## Verificar no `/test`

1. **Install lento não derruba a run.** Confirmado com runner real. O `environment.install` virou um `sleep 200`; o
   runner pegou a run às 01:47:41 e o install terminou às 01:51:03. Às 01:51:05 (3 min 23 s depois do claim, com o
   board lido a cada segundo, 186 leituras) a run estava `running`, `lastHeartbeatAt: null`. A sessão subiu às
   01:51:03 e o primeiro heartbeat chegou 30 s depois.
2. **Fechamento real depois de `kill -9`.** Confirmado. Na nova tentativa, o heartbeat chegou às 01:56:38 e o runner
   levou `kill -9` às 01:56:40. A leitura do board às 01:59:59 encontrou a run `finished`, `outcome: failed`,
   `endReason: runner_lost`, e o card `failed` (era a tentativa 2 de 2).
3. **`lastHeartbeatAt` como `Timestamp`.** Confirmado no teste de emulador e no documento da run real
   (`Timestamp(2026-12-02T04:52:04.488Z)` depois do segundo heartbeat, `turns: 0`).
4. **Copy no card `failed`.** Confirmado: "O runner parou de responder no meio da etapa. Confira se a máquina está
   ligada e rode de novo." no card do quadro (claro e escuro, desktop) e na página do card (escuro no desktop, claro e
   escuro a 390 px). O selo "Falhou", o aviso "Sua vez: Análise falhou. Veja o motivo e rode de novo quando estiver
   pronto." e o botão "Rodar de novo" aparecem junto. No escuro, o texto sai em cinza claro (`lab(66 …)`) sobre fundo
   quase preto e fica legível. A 390 px o parágrafo termina em x = 359 e a página não rola na horizontal.
5. **Evento "Tentativa 2 de N".** Confirmado: com `maxStageRetries: 1`, a linha do tempo mostrou "Tentativa 2 de 2: o
   runner parou de responder na execução anterior. O board dispara a etapa de novo em 30 s." e o card ficou `queued`
   até a nova run ser pega, 31 s depois.
6. **Runner que volta.** Confirmado. Suspendi o runner com `SIGSTOP` às 01:52:25 (último heartbeat às 01:52:04), e o
   board fechou a run às 01:55:37. Com `SIGCONT` às 01:55:47, o runner mandou o heartbeat, recebeu `active: false`,
   parou a sessão (`stopped`) e chamou o `finish` (200). `lastHeartbeatAt` ficou em 04:52:04 UTC,
   `runnerFinishedAt` foi gravado e a linha do tempo não ganhou nota de fim dessa run.
7. **Descoberta local com texto novo.** Confirmado só na tela: com um documento de descoberta `failed`/`runner_lost`
   criado por script no emulador, a página mostrou "A descoberta não terminou." e "O runner parou de responder no
   meio da descoberta. Confira se a máquina está ligada e comece de novo.", em claro e escuro. O fechamento de uma
   descoberta real pelo tick não foi medido; o caminho é o mesmo `endRun` do card.

## Evidências e2e

Montagem: pilha isolada do `stack:up`, conta criada pelo popup do emulador de Auth com GitHub
(`qa-run-heartbeat-lease@example.com`, login `qa-heartbeat`), board importado de `agent-board-demo/sample-app` pela
tela, card "Tema escuro" disparado para Análise pelo menu do card. O runner foi o CLI de verdade
(`apps/runner/src/cli.ts start`), com `--repo-base file://` apontando para um repositório bare local e
`--agent-command` apontando para um script que só dorme, no lugar do `claude`. Cadastrei o runner direto no
emulador, com o hash do token, e gravei por script o `environment.install` e o `maxStageRetries: 1` no documento do
board. Os prints em `test/e2e/` são descartados pelo `.gitignore` e só apoiam o texto acima:
`01-descoberta-dark.png`, `02-descoberta-light.png`, `03-board-light.png`, `04-board-dark.png`, `05-card-dark.png`,
`06-card-light-mobile.png`, `07-card-dark-mobile.png`.

Observação de método: o quadro aberto no browser parou de consultar a API uns 10 s depois de o runner ser suspenso,
e o fechamento só aconteceu quando recarreguei a página. É o comportamento documentado (o tick roda na leitura) e não
defeito desta feature, mas a run pode ficar `running` além dos 3 minutos enquanto ninguém olha o board.

## Ambiente do e2e

- `stack:up`: app 58409, API 58410, Auth 58411, Firestore 58412, Storage 58414 (portas 58409 a 58416 reservadas).
  O `stack:down` respondeu "pilha derrubada; portas 58409, 58410, 58411, 58412, 58413, 58414, 58415, 58416
  liberadas", com saída 0, e o `lsof` confirmou as oito livres.
- `pnpm stack:run pnpm test` reservou e liberou a própria pilha, com saída 0.
- O browser rodou numa sessão própria do `agent-browser` (`qahb`): a sessão `default` estava em uso por outro
  processo e trocou de aba no meio do caminho. Fechei a sessão no fim.
- Processos que subi e derrubei por PID: o runner (20191, morto com `kill -9` como parte do teste) e o agente falso
  que ficou órfão (56993). Nenhum `pkill`.
- Removi no fim `apps/api/AGENTS.md` e `apps/app/AGENTS.md`, gerados pelo Next, e o harness temporário (repositório
  bare, home do runner, scripts e agente falso) no scratchpad da sessão.

## Lacunas

| Lacuna | Veredito |
|--------|----------|
| Serialização do `Timestamp` de `lastHeartbeatAt` contra o emulador (handoff e review) | Fechada: caso 1 do teste novo. |
| Heartbeat de run fechada seguido de `finish`, em sequência (handoff e review) | Fechada: caso 3 do teste novo e runner real. |
| Fallback para `updatedAt` em run antiga | Fora de escopo: o `/review` removeu o comportamento. |
| Run viva no deploy (sem `lastHeartbeatAt`) não fecha | Fechada pelo caso 2: sem `lastHeartbeatAt`, a run não entra no filtro. |
| Fechamento real de uma descoberta pelo tick | Aberta. Só o texto na tela foi medido. |
| Runner que morre antes do primeiro heartbeat espera o prazo da etapa (45 min) | Aberta por decisão do `/review`; vai para o backlog com "runner confere a run ao acordar". |
| Push da sessão antiga depois do `runner_lost` | Aberta, risco aceito no `/review`. Neste teste o runner parou a sessão no primeiro heartbeat depois de acordar, sem push. |

## Estado de dev alterado

Nenhum projeto Firebase real foi usado. A conta `qa-run-heartbeat-lease@example.com`, o runner `qa-runner`, o board e
a descoberta existiram só nos emuladores da pilha isolada, já derrubados. Nada entra no `docs/PRE-PRODUCTION.md`.
Nenhuma senha foi usada: o login foi pelo popup do emulador.
