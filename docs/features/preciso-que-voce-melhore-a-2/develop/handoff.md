# Handoff: instalação do runner por sistema operacional

Abreviações: `B/` é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`; `R/` é `apps/runner/`; `boards.ts` é `packages/internationalization/translations/apps/app/pages/common/boards.ts`.

Não há mudança em SDK, API, contrato, guard, Firestore nem variável de ambiente, e nenhum `error.code` novo, então `apiErrors` ficou como estava.

## Blueprint e arquivos

| Item do plano | Arquivos |
|---------------|----------|
| 4.1 fallback do instalador em `~/.local/bin` | `R/scripts/install-bin.mjs` |
| 4.2 `isWsl` e frase de recusa | `R/src/hostPlatform.ts` (novo) |
| 4.3 systemd conferido antes de gravar | `R/src/service.ts` (`userSystemdProblem`, `ServiceDeps.wsl` e `.systemdBooted`) |
| 4.4 avisos do `doctor` | `R/src/machineNotices.ts` (novo), `R/src/cli.ts` |
| 4.5 recusa no Windows nativo | `R/src/cli.ts` (`main(argv, platform)`), `R/scripts/install-bin.mjs` |
| 5.1 sistema lido no servidor | `apps/app/shared/lib/machineSystem.ts`, `apps/app/lib/server/machineSystem.ts`, `B/(pages)/[id]/settings/page.tsx` e `BoardSettingsClient.tsx`, `B/(components)/BoardRunnersSection.tsx` |
| 5.2 a 5.4 abas, guia e dados | `B/(components)/RunnerRegistrationPanel.tsx`, `RunnerSystemGuide.tsx` (novo), `GuideCommands.tsx` (novo), `apps/app/shared/lib/runnerGuide.ts` (novo), `runnerCommands.ts` (`clone`) |
| 5.5 problemas comuns | `B/(components)/RunnerProblems.tsx` (novo) |
| 5.6 código no meio do texto | `apps/app/shared/components/ui/TextWithCode.tsx` (novo), `B/(components)/RunnerList.tsx` |
| 5.7 largura a 390 px | `RunnerSystemGuide.tsx` (gatilho do recolhido passa por `cn`) |
| 6 i18n | `boards.ts`, bloco `credentials` |
| Documentação | `docs/SETUP.md` |

## Arquivos por unidade de mudança (para os commits)

1. `feat(runner): refuse native Windows before touching any file`: `R/src/hostPlatform.ts`, `R/__tests__/hostPlatform.test.ts`, a recusa em `R/src/cli.ts` (`main`) e em `install-bin.mjs`, os blocos `main on native Windows` de `R/__tests__/cli.test.ts` e o caso `win32` de `installBin.test.ts`.
2. `fix(runner): install into ~/.local/bin when no known folder is on PATH`: `install-bin.mjs`, `R/__tests__/installBin.test.ts`.
3. `fix(runner): check the user systemd before writing the unit`: `R/src/service.ts`, `R/__tests__/service.test.ts`, `systemdDeps` em `cli.ts`.
4. `feat(runner): warn about git credential, sandbox and systemd in doctor`: `R/src/machineNotices.ts`, `R/__tests__/machineNotices.test.ts`, `doctor` e `USAGE` em `cli.ts`, o bloco `doctor on a machine with warnings` de `cli.test.ts`.
5. `feat(internationalization): add runner setup texts per system`: `boards.ts`.
6. `feat(app): format inline commands in runner texts`: `TextWithCode.tsx`, `RunnerList.tsx`, `__tests__/textWithCode.test.tsx`, `__tests__/runnerList.test.tsx`.
7. `feat(app): detect the viewer's system on the server`: os dois `machineSystem.ts` e `__tests__/machineSystem.test.ts`.
8. `feat(app): split the runner setup into system tabs with common problems`: `runnerGuide.ts`, `runnerCommands.ts`, `RunnerRegistrationPanel.tsx`, `RunnerSystemGuide.tsx`, `GuideCommands.tsx`, `RunnerProblems.tsx`, `BoardRunnersSection.tsx`, `BoardSettingsClient.tsx`, `page.tsx`, `runnerGuide.test.ts`, `runnerRegistrationPanel.test.tsx`, `boardSettingsClient.test.tsx`.
9. `docs: describe the runner setup per system`: `docs/SETUP.md`.

Os commits 1 a 4 dividem `cli.ts`, `install-bin.mjs` e `cli.test.ts`. Sem `git add -p`, o caminho é um commit só de `apps/runner`, o que a política do ciclo aceita com o motivo na mensagem.

O plano previa manter as chaves antigas no commit 5 para cada ponto do histórico compilar. Removi as antigas direto, e `service.why` virou objeto por sistema. O commit do dicionário sozinho não passa no `typecheck` do app; ele volta a passar no commit 8.

## Telas

Configuração do board, seção de runners. Reaproveitei `Tabs`, `Accordion`, `Collapsible`, `Button` e `RunnerCommandLine`, sem token, cor, fonte ou animação nova. Os estados sem runner, com runner, sem código, com código, vencido e registrado continuam os de antes, agora dentro de cada aba. O rótulo do terminal é texto comum, sem caixa alta, e os problemas usam divisórias do acordeão, sem card dentro do card.

## Desvios

- `userSystemdProblem` devolve `{ what, fix }` ou `null`, no lugar de um código de causa. `installService` e `doctor` montam a frase a partir das duas partes.
- `checkGitCredential` usa temporizador próprio e mata o grupo de processos (`detached` e `SIGKILL`). O `timeout` do `spawn` encerraria só o git e deixaria o helper vivo. O `cwd` é a pasta pessoal, para o git config do repositório em que o `doctor` rodou não contar.
- Dicionário sem `guides.<sistema>`: ficou `wsl`, `prerequisites.items` e `service.why.{macos,linux,windows}`. Os textos de Node, Claude Code e GitHub são iguais nos três sistemas, e `install.why` também, então cada um existe uma vez.
- No sintoma, só o trecho literal vai entre crases. Sintomas descritivos ("O runner fica offline...") aparecem em fonte normal.
- Componente a mais, `GuideCommands.tsx`, com o bloco de comando, o rótulo do terminal e o link oficial.
- O estado do bloco "primeira vez" fica no painel, como previsto, mas o `Collapsible` é desenhado dentro de cada aba.
- No `SETUP.md`, troquei também a citação a "Minhas credenciais" no roteiro do modo de teste, logo acima do trecho previsto. A linha sobre `CREDENTIALS_ENCRYPTION_KEY` ficou como estava.

## Decisões tomadas sem perguntar

| Decisão | Regra | Tipo |
|---------|-------|------|
| Crases só no trecho literal do sintoma | menor impacto | produto |
| Frase extra de "Solução" onde há passo manual (Ctrl+C, editar `wsl.conf`, sessão com `su`) | menor impacto | produto |
| Textos visíveis novos: "Sistema da máquina", "Página oficial", "(abre em nova aba)", passo "Instalar o WSL2" | padrão do repo | produto |
| Links oficiais também para Homebrew (`brew.sh`), GitHub CLI (`cli.github.com`) e nvm (repositório no GitHub); nenhum foi aberto nesta sessão | spec | produto |
| Um texto só para `install.why` e para Node, Claude Code e GitHub | menor impacto | técnica |
| Chaves antigas do dicionário removidas sem etapa intermediária | menor impacto | técnica |
| Grupo de processos e `cwd` na checagem de credencial | menor impacto | técnica |

## Validação

| O que | Instrumento | Resultado |
|-------|-------------|-----------|
| lint, typecheck e testes de todos os workspaces | `pnpm turbo run lint typecheck test` | 27 de 27 tasks, sem cache |
| Biome | `pnpm check` | 1916 arquivos, sem erro |
| runner | incluso no gate | 38 arquivos, 615 testes |
| app | incluso no gate | 267 arquivos, 2499 testes |
| `doctor` neste Mac, rodando do checkout | `pnpm --filter runner cli doctor` | única linha nova: `git: credencial para https://github.com encontrada` |

Comportamentos cobertos por teste, com o arquivo:

- instalador sem pasta no `PATH` sai com 0, liga em `~/.local/bin`, imprime a linha de zsh, bash, fish ou `~/.profile` e não cria arquivo de shell; arquivo comum no lugar do link é preservado; `win32` simulado sai com 1 e não grava nada (`installBin.test.ts`);
- `register`, `start`, `service`, `list` e `doctor` recusam `win32` sem criar a pasta; `version` responde; o `doctor` com aviso de credencial sai com 0 (`cli.test.ts`);
- as quatro situações de systemd não chamam `writeFile` nem `mkdir` (`service.test.ts`);
- a checagem de credencial lê só o código de saída, manda `GIT_ASKPASS` vazio e encerra também o helper que não responde (`machineNotices.test.ts`, com `git` falso);
- aba inicial, troca de aba sem perder código nem chamar `onGenerate`, numeração 3 e 4, rótulo de terminal só no Windows (`runnerRegistrationPanel.test.tsx`);
- os 17 problemas por aba, na ordem, todos com comando menos o código vencido (`runnerGuide.test.ts`).

Não subi o app nem abri browser.

## A verificar no `/test`

1. Largura do documento a 390 px, com e sem runner, nas três abas, com o bloco de instalação e todos os problemas abertos. A causa do A39 (`whitespace-nowrap` no gatilho) saiu de leitura e não foi medida antes nem depois.
2. Aba inicial com user agent de Windows, Linux, macOS e Android, sem aviso de hidratação no console.
3. Código gerado, vencido e registrado passando pelas três abas.
4. Tema claro e escuro a 1280 e 390 px: contraste do `<code>`, do sintoma dentro do gatilho (que sublinha no hover) e do rótulo do terminal.
5. Teclado: setas nas abas, Enter no acordeão, foco visível.
6. Contêiner Ubuntu, usuário comum: `install-bin` sem `~/.local/bin` no `PATH`, aplicar a linha, `bash` novo, `agent-board-runner version`.
7. No mesmo contêiner, `service install` com runner de mentira: mensagem de systemd ausente e nada em `~/.config/systemd/user`.
8. `doctor` pela cópia instalada: mesmo código de saída de antes e nenhum segredo na saída.
9. Comandos de pré-requisito do Linux num Ubuntu limpo, menos os que pedem login.

Use `--home` e `HOME` temporários. A pasta real `~/.agent-board-runner` desta máquina roda a própria sessão.

Não dá para verificar aqui: systemd de usuário respondendo, linger, AppArmor, qualquer passo em Windows ou WSL2 e o texto do erro do PowerShell em português.

## Pendências e bloqueios

Nenhum bloqueio, e nada de infraestrutura. Cada máquina com runner precisa de `git pull` e `install-bin` para receber as correções.

Lacuna de teste: `isWsl` e `existsSync("/run/systemd/system")` são ligados em `cli.ts` sem teste próprio.

Fora de escopo: crases aparecem cruas em outras telas (`boards.ts:696` e `:1371`).
