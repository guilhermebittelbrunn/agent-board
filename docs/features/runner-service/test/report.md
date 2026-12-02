# Relatório de QA: runner-service

Teste feito dentro de um `/cycle`, sem ninguém para responder. Branch atual: `guilhermebittelbrunn/chore-claude-run-cycle`
(não protegida; o nome proposto pela revisão é `feat/runner-service`). Nada foi commitado e o índice não mudou: os
quatro renames de `specs/` que já estavam preparados continuam lá, de outra etapa.

Veredito: **todos os critérios cobertos passaram**. Nenhum defeito de produção. Fica em aberto só o que exige Linux ou
reinício real da máquina.

## Cobertura

### Testes criados

| Arquivo | Testes | O que prova |
|---------|--------|-------------|
| `apps/runner/__tests__/service.test.ts` | 8 (6 casos de `it.each`, cada um em darwin e linux, mais 2) | `serviceInputProblem`: id com `/`, id vazio, `\n` no nome, na pasta e no Node, e `\u0007` no `PATH` são recusados por `install` sem escrever arquivo, criar pasta nem chamar `exec`; `uninstall` e `status` recusam id com `/` sem apagar o plist; valores normais (com `&`, `<`, espaço, `%`) passam. |
| `apps/runner/__tests__/service.test.ts` | 1 | `uninstallService` no macOS com `launchctl print` sempre respondendo: 130 consultas, plist apagado e a linha "o launchd não encerrou o runner em 65 s; confira com agent-board-runner service status". |
| `apps/runner/__tests__/cli.test.ts` | 4 (processo) | `service uninstall --runner` de runner sem credencial, com `HOME` temporário e `launchctl`/`systemctl` falsos no `PATH`: remove o arquivo pelo id curto quando a máquina não tem runner (`none`) e quando tem outro (`not_found`); não remove quando um runner registrado tem o mesmo id curto do id digitado; recusa `../f9e8d7` sem chamar o gerenciador. O primeiro confere no log do `launchctl` falso o `bootout gui/<uid>/agent-board-runner.f9e8d7`. |
| `apps/api/__tests__/boardNotifications.test.ts` | 2 | `notifyStageResult` com `runRepository.findById` rejeitando, e com `runnerRepository.listByUser` rejeitando: nenhum `runner_offline`, e os dois `stage_failed` saem. |

Ajuste de teste meu, não de produção: o Biome recusou o número mágico 130 e o `async` sem `await`. O número virou a
constante `LAUNCHD_POLLS_IN_65_S` e os testes síncronos perderam o `async`.

### Comandos e resultados

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter runner exec vitest run __tests__/service.test.ts` | 40 passam |
| `pnpm --filter runner exec vitest run __tests__/cli.test.ts` | 21 passam |
| `pnpm --filter api exec vitest run __tests__/boardNotifications.test.ts apiErrorCodes` | 36 passam (inclui o `apiErrors`; nenhum `error.code` novo) |
| `pnpm stack:run pnpm test` (JDK 21, pilha própria em portas livres, sem `--force`) | 14/14 tarefas, 10 do cache. api 1751, api:emulator 175, app 1057, runner 220, internationalization 33, sdk 16, kanban-contract 392, auth 211, design-system 164, security 65, shared 51, analytics 41, next-config 34, e2e 40. Nenhuma falha. |
| `pnpm turbo run typecheck --filter=runner --filter=api --filter=app --filter=@repo/sdk --filter=@repo/internationalization` | 5/5 |
| `pnpm exec biome check` nos arquivos de teste alterados | sem erro |

Antes desta etapa, runner tinha 207 testes e api 1749; a diferença (13 e 2) é o que foi criado aqui. `pnpm check` do
repositório inteiro não foi remedido: só arquivos de teste mudaram, e o `/review` mediu 1162 arquivos sem erro.

## Decisões de custo de teste

- `service.ts`: tudo na faixa barata, com `ServiceDeps` falso. O comportamento real do launchd foi medido à mão (abaixo),
  não num teste versionado, porque instalar serviço na máquina de CI está fora de questão.
- `cli.ts` (atalho do runner revogado): teste de processo, o mesmo padrão já usado no arquivo. O caminho vive em
  `service()`, que monta `systemServiceDeps` com `os.homedir()` e `execFile` reais, e um unitário não alcança. O teste
  isola com `HOME` temporário e `launchctl`/`systemctl` falsos no `PATH`, então não toca o launchd e roda igual no
  Linux do CI.
- `board-notifications.ts`: unitário com `vi.mock` dos repositórios. Nenhum comportamento de infra novo; o dedupe por
  `create()` já tem cobertura no repositório de notificações.
- `apps/app` (`notifications.ts`, `runnerCommands.ts`, `RunnerRegistrationPanel.tsx`, `AccountNotificationsForm.tsx`):
  os testes de componente e de copy que o `/develop` criou já cobriam texto, ordem e default. Nada novo; a passada de
  browser cobriu layout e tema.
- Nenhum teste da faixa cara foi criado.

## Verificar no `/test` (lista do `review.md`)

| # | Item | Veredito |
|---|------|----------|
| 1 | O `bootout` bloqueia? | **Derrubado**: não bloqueia. Com um `launchctl` instrumentado no `PATH` do CLI, o `bootout` voltou em 41 ms com código 0, e o `uninstall` precisou de 4 consultas `print` (3 com código 0, a última com 113) até o launchd soltar o job, cerca de 2,8 s no total. A espera do desvio 2 é necessária; sem ela o `bootstrap` seguinte pegaria o job ainda carregado. |
| 2 | Reinstalar com o serviço rodando | **Confirmado**. Segundo `service install` com o job no pid 7114: saída "serviço já existia; reiniciado com esta versão", código 0, 0,71 s. `launchctl print` passou a mostrar pid 7834, e o log mostra o runner antigo encerrando com a mensagem de `SIGTERM` e o novo subindo no mesmo segundo. |
| 3 | `uninstall` com etapa em andamento | **Confirmado**. Etapa `/analyze` rodando pelo serviço com o agente de teste travado (`STUB_HANG=1`). No `service uninstall`, o runner registrou "encerrando" às 03:50:29 e "/analyze search-cards: interrupted · 3 turnos · 34 s" às 03:50:30. O card mostrou "/analyze — falhou no runner qa-svc (id ZdctHE)" com "Interrompida no runner (Ctrl+C)." e agendou a tentativa 2. `pgrep` sem processo do agente nem do runner. O `ExitTimeOut` de 60 s não foi alcançado (cerca de 1 s). |
| 4 | `uninstall --runner <curto>` de runner revogado | **Confirmado** com launchd real. Serviço reinstalado e runner revogado na tela às 04:01:51; às 04:02:04 o runner registrou "runner revogado no board; a credencial dele saiu desta máquina" e o launchd ficou em `spawn scheduled`. `service uninstall --runner ZdctHE` com a pasta de credenciais vazia: código 0, job descarregado e plist apagado. Também coberto pelos 4 testes de processo novos. |
| 5 | Login do `claude` dentro do LaunchAgent | **Confirmado** com uma chamada mínima: um LaunchAgent de QA rodou `claude -p "Responda só: ok" --model haiku --max-turns 1` no domínio `gui/<uid>`, respondeu `ok` e saiu com 0, sem pedir login. A CLI avisou que o login atual expira entre 8 e 11 de dezembro e recomendou `claude setup-token` para tarefas sem ninguém olhando (ver follow-ups). |
| 6 | Notificação no emulador | **Confirmado** o caminho principal. A tentativa 2 terminou com `no_runner` às 03:55 e o sino mostrou "Notificações (não lidas: 1)" com "Runner fora do ar", ícone de alerta (triângulo âmbar, diferente do "i" de "PR aberta"), o texto "Busca por texto nos cards esperou um runner em Análise e nenhum seu estava online, no board sample-app. Suba qa-svc com agent-board-runner start, ou deixe ele como serviço com agent-board-runner service install." e link para `/pt-br/boards/agent-board-demo--sample-app/cards/search-cards`, que abriu o card. Dedupe na mesma janela, outro membro e preferência desligada ficaram só no unitário: reproduzir um segundo `no_runner` exigiria o runner aparecer online sem pegar a run, e a pilha de teste manda a run para o executor falso da nuvem quando nenhum runner está online. |
| 7 | Painel de credenciais | **Confirmado**. Ordem: "Deixar buscando trabalho" (4), "Deixar rodando sozinho (opcional)" (5), "Mais de uma etapa ao mesmo tempo" (6). Comando `agent-board-runner service install` com o botão "Copiar o comando: agent-board-runner service install". Em 390 px o bloco do comando rola dentro de si (`overflow-x: auto`, 265 px de conteúdo em 250 px) e o passo não estoura a página, nos dois temas. |
| 8 | Reinício da máquina e systemd com linger | **🔒 não verificável**: não há Linux disponível, e reiniciar a máquina do usuário está fora de questão. |

## Lacunas de teste herdadas

| Lacuna | Veredito |
|--------|----------|
| `systemServiceDeps` e `execQuietly` sem teste | **Fechada em parte**: os testes de processo do `uninstall` passam por eles com `execFile` real contra binários falsos. O `install` real continua sem teste automatizado; foi medido à mão. |
| `uninstall` de runner revogado sem teste | **Fechada**: 4 testes de processo e a medição com launchd real. |
| `win32` coberto só por `servicePlatform` | **Continua aberta**; baixo risco. Os testes novos do CLI são pulados no Windows. |
| `serviceInputProblem` | **Fechada**: 9 testes. |
| `uninstall` no macOS sem o launchd soltar em 65 s | **Fechada**: 1 teste. |
| `stage_failed` quando `findById` falha | **Fechada**: 2 testes (`findById` e `listByUser`). |

## Evidências e2e

Pilha própria do `pnpm stack:up`: app em `http://localhost:52261`, API em `http://localhost:52262`, Auth em
`127.0.0.1:52263`, Firestore em `127.0.0.1:52264`, Storage em `127.0.0.1:52266` (oito portas reservadas, de 52261 a
52268). `pnpm stack:down` respondeu "pilha derrubada; portas 52261, 52262, 52263, 52264, 52265, 52266, 52267, 52268
liberadas", e `lsof` confirmou as portas livres.

Login pelo GitHub do emulador com a conta `qa-runner-service@example.com`, que só existe no emulador. O popup do Auth
Emulator não devolve o login ao app quando aberto pelo `agent-browser`; contornei com um script Playwright no
scratchpad que fez o login e salvou os cookies, carregados depois na sessão `qa-runner-svc` do `agent-browser`. Board
criado a partir de `agent-board-demo/sample-app`.

- Painel, tema escuro, 1280 px: runner "qa-svc id ZdctHE Online", "Sem etapa em andamento". O cabeçalho mostrou
  "Runners: 1 online, 0 em uso" depois do `service install`.
- Painel, claro e escuro, 390 px: passo 5 legível, comando truncado com rolagem interna, botão de copiar visível.
- O comando de registro gerado pela tela apontou para `--api http://localhost:52262`, a API isolada.
- Conta > Notificações, tema escuro: "Etapa falhou", "Runner fora do ar" (ligado) e "Agente com perguntas", nessa
  ordem; descrição "Uma etapa que você disparou ficou sem runner para rodar.".
- Sino, escuro em desktop e claro a 390 px: descrito no item 6. No mobile, `scrollWidth` igual a 390.

Prints em `docs/features/runner-service/test/e2e/` (de `01-painel-dark-desktop.png` a
`09-sino-runner-offline-light-mobile.png`). O `.gitignore` descarta a pasta, então o texto acima é a evidência.

### Isolamento do launchd

O serviço de QA rodou com `HOME` temporário (o plist foi para `<scratchpad>/svc/home/Library/LaunchAgents`), pasta do
runner temporária, cópia instalada com `install-bin --home <tmp> --dir <tmp>/bin` e label `agent-board-runner.ZdctHE`,
apontando para a API isolada. Para o item 3, editei o plist instalado para acrescentar
`--repo-base file://<tmp>/repos --agent-command "<node> stub-agent.mjs"` e `STUB_HANG=1`, para não chamar o `claude`.
Antes de começar, `launchctl list` e `~/Library/LaunchAgents` não tinham nenhum job `agent-board-runner`;
`~/.agent-board-runner` não foi tocado.

Limpeza conferida no fim: `launchctl list | grep -E "ZdctHE|qa-claude|agent-board-runner"` vazio (saída 1),
`ls ~/Library/LaunchAgents | grep -E "agent-board|qa-claude"` vazio, `pgrep` sem processo do runner nem do agente de
teste, e a pasta temporária apagada.

## Achados fora do escopo (follow-ups)

- 🟢 Pré-existente: com um runner já registrado, a página de credenciais rola na horizontal a 390 px (`scrollWidth`
  439). A causa é o botão "Primeira vez nesta máquina? Pré-requisitos e instalação", que não quebra linha. O passo novo
  não contribui. Sem runner registrado, a página não estoura.
- 🟢 O card diz "Interrompida no runner (Ctrl+C)." também quando quem parou foi o launchd, com `SIGTERM`. A copy podia
  dizer só "Interrompida no runner".
- 🟢 Nos textos do passo 5 e de "Atualizar o runner", `--runner <id>`, `loginctl enable-linger` e
  `agent-board-runner service install` aparecem como texto comum, sem formatação de código.
- 🟡 O login do Claude Code expira em poucos dias e a CLI recomenda `claude setup-token` para tarefas sem ninguém
  olhando. Um runner como serviço é esse caso; vale uma linha na documentação do serviço.
- Na pilha de teste, quando nenhum runner está online, a nova tentativa vai para o executor falso da nuvem e leva o card
  até "Aguardando PR". É o comportamento configurado da pilha, sem relação com esta feature.

## Estado de dev alterado

Nada em projeto Firebase real. Tudo ficou nos emuladores da pilha própria, apagados no `stack:down`: as contas seed,
`qa-runner-service@example.com`, o board `agent-board-demo--sample-app`, o runner `qa-svc` (revogado) e as
notificações. Nenhuma conta nova para o `docs/PRE-PRODUCTION.md`. Os `apps/api/AGENTS.md` e `apps/app/AGENTS.md` que o
`next dev` gera foram apagados.
