# Relatório de teste: turn-limit-resume

Branch `feat/turn-limit-resume` (não protegida, nomeada pelo board). Modo board dentro de um ciclo. Nenhum defeito
de código de produção encontrado. Quatro lacunas de teste foram fechadas com testes novos; o que depende do Claude
real com `--resume` continua sem medição.

## Cobertura: comandos rodados

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter api test` | 180 arquivos, 2475 testes passando (eram 2472; 3 novos) |
| `pnpm --filter runner test` | 29 arquivos, 434 testes passando (eram 431; 3 novos) |
| `pnpm --filter app test` | 213 arquivos, 1873 testes passando |
| `pnpm --filter @repo/kanban-contract test` | 39 arquivos, 800 testes passando |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes passando |
| `pnpm --filter api test apiErrorCodes` | 2 testes passando |
| `pnpm --filter {api,app,runner,@repo/kanban-contract,@repo/sdk} typecheck` | sem erro nos cinco |
| `pnpm check` | sem erro (1554 arquivos) |
| `pnpm stack:run pnpm --filter api test:emulator` | 19 arquivos, 208 testes passando, com `runFinishContinuation.emulator` (3) e `runSession.emulator` (6) |
| `pnpm test` (raiz, com JDK 21 no `PATH`) | 12 de 14 tarefas ok; `api#test:emulator` falhou por ambiente (ver abaixo) |

O `pnpm test` da raiz não fechou limpo. O `test:emulator` recusou subir porque já havia um emulador de Firestore
respondendo nas portas fixas sem o de Storage ("must be either both running or both stopped"), obra de um
`pnpm emulators` de outra sessão. Não mexi nesse processo. Rodei a mesma suíte na pilha própria
(`stack:run`), com portas livres, e ela passou inteira (208 testes). Os outros 12 alvos da raiz (todos os
`test` dos workspaces, sem Java) passaram. É causa de ambiente, não de código. Sem `--force`; nenhum cache
suspeito.

## Testes criados

| Arquivo | Teste | Cobre |
|---------|-------|-------|
| `apps/api/__tests__/orchestratorDecide.test.ts` | `planContinue` mantém o comando de PR da execução anterior e deixa `agent: null`; mantém o comando da execução anterior quando é o da etapa | Correção aplicada no review (`decide.ts:270`) |
| `apps/api/__tests__/orchestratorTick.test.ts` | continuação atrasada espera enquanto `runner:<id>` está ocupado, fecha `no_runner` quando só o dono (`u1:card`) está ocupado ou quando ninguém está | Predicado de `endRunsWithoutRunner` (`orchestrator.ts:946`) |
| `apps/runner/__tests__/runJob.test.ts` | `keepWorktrees: true` + continuação que termina bem: pasta fica, marca some, sem `worktreeKept`; continuação que bate o limite de novo: marca `run1` de volta e `worktreeKept: true` | Lacuna 1 do handoff |
| `apps/runner/__tests__/cli.test.ts` | `start` remove worktree e marca de 100 h e deixa os de 1 h | Lacuna 2 do handoff (`cli.ts:467`) |

Todos na faixa barata. O de `cli.test.ts` roda o `cli.ts` como processo filho contra um servidor HTTP local que
devolve 401 (padrão do bloco que já existia no arquivo), sem emulador. Nenhum teste da faixa cara foi criado: o
contrato com o Firestore real já é provado por `runFinishContinuation.emulator`, que passou.

## Decisões de custo por módulo tocado

- Rota `continue`, `continue-stage.ts`, `claim`, `finish`, mappers e contrato: já têm unit com mock
  (`boardCardContinueRoute`, `orchestratorContinue`, `runnerClaim*`, `runnerRoutes`, `run.test.ts`). Nada novo.
- Persistência de `lastRun.continuation`: faixa cara já existente (`runFinishContinuation.emulator`), que prova a
  condição `lastRun.id === run.id` contra o Firestore de verdade. Rodou e passou.
- App (`CardRunControls`, `useStageRunDialogs`, `cardRunReason`): `cardRunActions.test.tsx` e
  `useStageRunDialogsContinue.test.tsx` bastam para a lógica; a aparência foi medida na passada do navegador.

## Verificar no `/test`: veredito dos oito itens

| # | Item | Veredito |
|---|------|----------|
| 1 | Emulador: `finishRun` grava `continuation` só com `lastRun.id === run.id` e `turn_limit` | **Confirmado.** 3 testes de `runFinishContinuation.emulator` passam contra o emulador, JDK 21 em `/opt/homebrew/opt/openjdk@21`. |
| 2 | `--resume` real numa sessão cortada no meio de uma ferramenta | **🔒 Não verificável.** Exige o Claude Code real com assinatura; o `stub-agent` só prova que o runner passa `--resume`, roda na pasta certa e pula o `install`. |
| 3 | `--max-turns` da retomada conta só os turnos novos | **🔒 Não verificável**, mesmo motivo do item 2. |
| 4 | Sandbox ligado: `--resume` acha a sessão | **🔒 Não verificável.** O teste de sandbox do runner existe, mas não combina sandbox com sessão retomada real. |
| 5 | Recusas | **Confirmado em parte.** Na pilha própria: `CARD_CONTINUE_UNAVAILABLE` ("Esta etapa não tem sessão guardada para continuar. Rode de novo."), `CARD_CONTINUE_RUNNER_UNAVAILABLE` ("O runner que guardou a sessão está offline ou foi removido…") e `CARD_CONTINUE_NOT_OWNED` ("Só quem disparou a etapa pode continuar…"), cada um sem criar execução. `LIMIT_REACHED` e `EXPIRED` só por unit; a tela já desabilita o botão, então o clique não chega à API. |
| 6 | Espera pelo runner certo | **Confirmado em parte.** Na pilha própria a continuação foi criada presa a `runnerMine` e fechou como `no_runner` ao fim da tolerância, sem retry. O predicado `runner:<id>` agora tem teste. 🔒 O cenário com dois runners reais não foi medido. |
| 7 | Tela | **Confirmado**, com a ressalva da visão Lista, não percorrida. Ver "Evidências". |
| 8 | Limpeza | **Confirmado por teste**, não em máquina real: `cli.test.ts` novo prova a varredura inicial; `sweepKeptWorktrees` e `releaseBranchWorktrees` têm unit. 🔒 O relógio de 72 h real não foi medido. |

## Lacunas de teste herdadas

| Lacuna | Veredito |
|--------|----------|
| `runJob` com `keepWorktrees: true` e continuação | **Fechada** (dois testes novos em `runJob.test.ts`). |
| `cli.ts` chamando `sweepKeptWorktrees` ao iniciar | **Fechada** (teste novo em `cli.test.ts`). |
| `planContinue` com comando de PR | **Fechada** (`orchestratorDecide.test.ts`). |
| `endRunsWithoutRunner` com continuação | **Fechada** (`orchestratorTick.test.ts`). |

Os testes novos de `planContinue` e do predicado passam com o código atual; não rodei mutação para ver cada um
falhar sem a correção. O teste do `tick` distingue as três situações (só dono ocupado, runner ocupado, ninguém
ocupado), então um predicado trocado quebraria o segundo ou o primeiro trecho.

## Notas 🟢 do review

- Nota "O worktree ficou nesta máquina" sem `continuation` gravada: **continua aberta**, só texto.
- `sessionId` começando com `-` aceito pelo contrato e recusado no runner: **continua aberta**; o Claude gera
  UUID.
- Marca gravada depois de apagar `runs/<runId>`: **continua aberta**, janela estreita.
- `unmark` antes do `resumeWorktree`: **continua aberta**; pasta em outra branch ficaria sem marca.
- Continuação que bate o limite de novo guarda o worktree por 72 h: **comportamento confirmado pelo teste novo**
  e decidido na revisão (custo só de disco).
- `aria-describedby` no "Continuar" desabilitado: **continua aberta**. O motivo está na linha logo abaixo.

## Evidências e2e (pilha própria)

Pilha: `pnpm stack:up` com app em `65122`, API em `65123`, Auth emulator `65124`, Firestore `65125`, Storage
`65127`. Entrei pelo popup do emulador (conta `qa-turn-owner`, e-mail de QA no emulador), importei o repositório de
exemplo, sincronizei o backlog e rodei o card "Busca por texto nos cards" com o executor de teste até `failed`.
O executor de teste não produz `turn_limit` nem runner real, então ajustei o `lastRun` do card e os documentos
`run` e `runner` direto no Firestore do emulador (`endReason: turn_limit`, `continuation`, `runnerId`,
`sessionId`). Por isso o que foi medido é a tela e a API, não o runner nem o Claude.

O que vi, em palavras:

- **Quadro, tema escuro, desktop** (`test/e2e/01-board-dark-desktop.png`): cartão com selo "Falhou", texto "A
  sessão passou do limite de 200 turnos. Continuar retoma a sessão no runner mac-do-qa, de qa-turn-owner." e
  botões "Continuar" (preenchido, claro) e "Rodar de novo" (contorno).
- **Quadro, tema claro, desktop** (`02-...`): mesmos elementos, "Continuar" preenchido escuro.
- **390 px, claro** (`03-...`): botões lado a lado dentro do cartão, sem quebra de linha nem corte; texto da
  razão em três linhas.
- **Clique com a sessão sem runner** (`04-...`): toast "Esta etapa não tem sessão guardada para continuar. Rode
  de novo. (Código do erro: …)". Em outro estado, "O runner que guardou a sessão está offline ou foi removido.
  Inicie o runner ou rode de novo." e "Só quem disparou a etapa pode continuar, porque a sessão roda no runner e
  na assinatura dessa pessoa.". O card permaneceu `failed` nos três.
- **Caminho feliz da API:** com runner online e do mesmo usuário, o clique deu o toast "Busca por texto nos cards
  vai continuar de onde parou.", o card passou a "Esperando runner" com "Parar", e o `run` novo ficou com
  `trigger: continue`, `executor: local`, `runnerId: runnerMine`, sessão e worktree copiados e `number: 1`.
  Sem runner real para pegá-lo, fechou como `no_runner` e o card voltou a `failed`, sem retry.
- **Desabilitado por limite** (`06-...`, claro, desktop): botão `disabled`, texto "Esta etapa já continuou uma
  vez. Rode de novo para começar do zero."
- **Desabilitado por prazo** (`07-...`, escuro, 390 px): botão `disabled`, texto "O runner descarta a sessão
  guardada depois de 72 h. Rode de novo para começar do zero."
- **Detalhe do card, 390 px escuro** (`08-...`) e **desktop claro** (`09-...`): botões no cabeçalho, razão
  abaixo, e na atividade a linha "qa-turn-owner continuou a etapa".

Não vi: a visão Lista do quadro, o leitor sem papel de disparo, o duplo clique real e nenhuma execução real do
runner com `--resume`. Os prints são gitignored; os sete principais foram enviados ao card com
`agent-board-upload`. Nenhum print tem nome ou e-mail de pessoa real (conta de QA do emulador, avatar "QA").

## Qualidade visual (Impeccable)

Passada manual de `critique` e `audit` nas telas tocadas, sem rodar o `impeccable detect` nem o `sloplint`.
Notas de 0 a 4: acessibilidade 3, tema 4, responsivo 4, estados 4, consistência 4.

Achados médios e baixos, nenhum alto:

- **Baixo, quadro, tema claro:** "Continuar" desabilitado fica com fundo cinza médio e texto branco, contraste
  visivelmente fraco ao lado do "Rodar de novo". Controle desabilitado é isento de contraste mínimo, mas a razão
  vem em texto cinza logo abaixo e o conjunto se lê bem. Provável origem: variante `disabled` do `Button` do
  design system, aplicada em `CardRunControls.tsx`.
- **Baixo, quadro e detalhe:** o botão desabilitado não aponta para o motivo (`aria-describedby`), como a
  revisão já anotou (`CardRunControls.tsx:171`). Leitor de tela só chega ao motivo lendo o parágrafo seguinte.
- **Baixo, 390 px:** o toast de erro fica por cima do botão de ferramentas de desenvolvimento do Next.js.
  Só existe em dev.

## Ambiente do e2e

Portas da pilha: 65122 (app), 65123 (API), 65124 (Auth), 65125 (Firestore), 65126, 65127 (Storage), 65128,
65129. `pnpm stack:down` imprimiu "pilha derrubada; portas 65122 … 65129 liberadas" e nenhuma delas seguiu
escutando. Usei JDK 21 do Homebrew (`JAVA_HOME=/opt/homebrew/opt/openjdk@21`). Não toquei no emulador parcial das
portas fixas que atrapalhou o `pnpm test`.

## Estado de dev alterado

Só o emulador, que morreu com a pilha: contas `qa-turn-limit@example.com` e `qa-turn-owner@example.com`, um
board de exemplo e os documentos ajustados à mão. Nenhum projeto Firebase real foi tocado, então nada entra em
`docs/PRE-PRODUCTION.md`. O login foi pelo popup do emulador, sem senha. Arquivos auxiliares temporários do `apps/api` foram apagados.

## O que falta testar

- `--resume` com o Claude real numa sessão cortada no meio de uma ferramenta, o `--max-turns` da retomada e o
  sandbox ligado (itens 2, 3 e 4). Roteiro manual no `criterios-aceite.md`.
- Dois runners da mesma pessoa, com o certo ocupado e o livre à espera.
- Prazo de 72 h com relógio real e visão Lista do quadro.
- Deploy: a API sobe antes do runner novo (nota do `STATE.md`).
