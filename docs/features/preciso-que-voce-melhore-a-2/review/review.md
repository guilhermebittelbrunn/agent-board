# Revisão: instalação do runner por sistema operacional

Escopo: `git diff origin/main...HEAD`, 35 arquivos. A revisão leu o código, rodou os gates estáticos e consultou as páginas oficiais que a tela cita. Nada foi executado em Linux, Windows ou browser.

**Resultado: nenhum bloqueante.** Seis problemas foram corrigidos e um ponto de atenção ficou aberto.

Abreviações: `B/` é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`; `boards.ts` é `packages/internationalization/translations/apps/app/pages/common/boards.ts`.

## Branch

`feat/preciso-que-voce-melhore-a-2`, reutilizada. O board define o nome, e ele passa na regex do repositório. `origin/main` já está contida nela.

## Achados

| Sev. | Arquivo:linha | Problema | Ação |
|------|---------------|----------|------|
| 🟡 | `apps/app/shared/lib/runnerGuide.ts:71` | O instalador do Claude Code põe o `claude` em `~/.local/bin` e não altera o `PATH` ([página oficial](https://code.claude.com/docs/en/troubleshoot-install), 2027-01-02). Numa máquina nova, o `claude auth login` mostrado logo em seguida respondia "command not found". O problema "Claude Code ausente ou sem login" repetia a falha. | Corrigido |
| 🟡 | `docs/SETUP.md:633` | Havia comentário no fim da linha, `npm install -g pnpm@10 # num terminal novo`. O zsh interativo, padrão do macOS, não trata `#` como comentário, e o npm receberia `num`, `terminal` e `novo` como pacotes a instalar. | Corrigido |
| 🟡 | `boards.ts:2692`, `runnerGuide.ts:105` | O Ubuntu 22.04 traz o `gh` 2.4.0, que não tem `--git-protocol` no `gh auth login`. O comando da tela falha nessa versão. | Corrigido com aviso e link |
| 🟡 | `runnerGuide.ts:54` | O `gh` do apt no Ubuntu 24.04 é o 2.45.0. Os mantenedores recomendam o pacote deles, porque as versões 2.45 e 2.46 das distribuições usam APIs do GitHub já retiradas. O `--git-protocol` existe na 2.45.0, mas ninguém rodou o login com ela. | Aberto: ver decisão 2 |
| 🟢 | `boards.ts:2773` | A solução para Node antigo começava em `nvm install 22`, e quem tem Node do apt ou do Homebrew pode não ter o nvm. | Corrigido |
| 🟢 | `boards.ts:2842` | Em "Node do Windows dentro do WSL", o texto pedia o terminal novo depois dos dois comandos. O `nvm` só existe a partir do terminal novo, então o segundo comando falharia. | Corrigido |
| 🟢 | `apps/runner/src/machineNotices.ts:42` | `process.kill` do grupo sem `try`. Se o git terminasse no instante do limite de 5 s, a exceção derrubaria o `doctor`. | Corrigido, no padrão do `supervisor.ts` |
| 🟢 | `B/(components)/RunnerCommandLine.tsx:42` | O nome acessível do botão de copiar inclui o comando inteiro. No perfil do AppArmor, o leitor de tela lê as 10 linhas. | Não alterado: o componente é usado em outras telas |
| 🟢 | `B/(components)/RunnerProblems.tsx:22` | "Problemas comuns" é um parágrafo, e cada item do acordeão é `h3`, no mesmo nível do título do painel. | Não alterado |
| 🟢 | `apps/runner/src/hostPlatform.ts:9` | Um contêiner Docker sobre WSL2 tem "microsoft" no kernel e conta como WSL. A mensagem de systemd sugere `wsl.conf`, que ali não resolve. | Não alterado: caso raro, e só o texto muda |

## Correções aplicadas

- `apps/app/shared/lib/runnerGuide.ts`: o passo e o problema do Claude Code ganharam, entre instalar e entrar, a linha que põe `~/.local/bin` no `PATH`. O item de ferramentas do Linux e do Windows ganhou o link do GitHub CLI.
- `boards.ts`: textos do Claude Code, do Ubuntu 22.04 (abas Linux e Windows), do Node antigo e do Node do Windows no WSL.
- `docs/SETUP.md`: a mesma linha de `PATH` no macOS e no Linux, comentários em linha própria e o aviso sobre o Ubuntu 22.04.
- `apps/runner/src/machineNotices.ts`: a falha ao encerrar o grupo é tratada.

## Raio de impacto

- `ServiceDeps` ganhou `wsl` e `systemdBooted`. Só `cli.ts` e os testes criam esse objeto.
- `BoardSettingsClient`, `BoardRunnersSection` e `RunnerRegistrationPanel` exigem `initialSystem`. Cada um tem um chamador.
- `RUNNER_SETUP_COMMANDS` só ganhou `clone`; `start` e `update`, usados em outras telas, não mudaram.
- As chaves removidas do dicionário não têm referência: o `typecheck` do app passa. Os textos de saúde com crases só aparecem no `RunnerList.tsx`, que já usa `TextWithCode`.
- SDK, API e contrato não mudaram.

## Spec e handoff conferidos por leitura

- **Instalador.** O fallback só entra quando nenhuma pasta conhecida está no `PATH`. `--dir` e a ordem das pastas continuam iguais, e quem já tem o comando instalado recebe a cópia nova. A linha varia entre zsh, bash, fish e `~/.profile`.
- **Windows nativo.** No `install-bin.mjs`, a recusa vem antes de qualquer escrita. No `main`, vem antes de ler credencial e alcança `register`, `start`, `service`, `list` e `doctor`. `version` e erro de uso continuam respondendo.
- **systemd.** A checagem vem antes de `mkdir` e `writeFile`, só no Linux e só no `install`. O caminho do macOS, `uninstall` e `status` não mudaram.
- **`doctor`.** Os avisos não entram no cálculo do código de saída.
- **Credencial do git.** O stdout do `git credential fill` é descartado pelo sistema (`ignore`), então o token não chega ao processo do runner. `GIT_TERMINAL_PROMPT=0`, `GIT_ASKPASS` vazio e o grupo de processos próprio impedem pergunta no terminal. O limite é de 5 s.
- **Abas.** O sistema é lido no servidor e vai por prop, então servidor e cliente partem da mesma aba. Código e prazo ficam em `BoardRunnersSection`, fora das abas.
- **Problemas comuns.** São 17, na aba e na ordem da spec. O perfil do AppArmor e a mensagem de erro são iguais aos da página oficial.
- **Links.** Responderam 200: Homebrew, GitHub CLI, nvm e as duas páginas do WSL. As do Claude Code foram lidas.

O que foi implementado corresponde ao corte da spec.

**Segurança** (`security-audit`, modo guidance): sem achado. A fronteira revisada foi a credencial do GitHub da pessoa. Os comandos da tela são constantes, e o único valor variável é o código de registro, como antes.

**Motion** (`review-animations`): aprovado. O diff não cria animação; acordeão e recolhido usam as do design system, entre 150 e 200 ms.

**Interface** (`web-design-guidelines`): os dois pontos estão na tabela. A skill também pede a aba na URL, o que o plano descartou na decisão 2.

## Verificar no `/test`

Nada desta lista conta como aprovado.

1. **Instalação num Ubuntu 24.04 limpo**, com usuário comum: siga a aba Linux na ordem, menos os logins. Depois da linha de `PATH`, `claude --version` tem de responder no mesmo terminal. O `nvm install` roda num terminal novo.
2. **Fallback do instalador**, no mesmo contêiner, sem `~/.local/bin` no `PATH`: `install-bin` sai com 0. Aplique a linha impressa, abra outro `bash` e rode `agent-board-runner version`.
3. **Sem systemd**, com um runner de mentira e a cópia instalada: `service install` sai com 1, explica o motivo e não cria `~/.config/systemd/user`.
4. **`doctor` pela cópia instalada**, com `HOME` temporário: compare o código de saída com o da `main`, confirme que nenhuma credencial aparece e que um helper lento termina em cerca de 5 s.
5. **`gh` 2.45.0 do Ubuntu 24.04**: `gh auth login --help` lista `--git-protocol`, e `gh auth setup-git` sem login falha pedindo o login.
6. **Largura a 390 px**: compare `document.documentElement.scrollWidth` com `innerWidth`, com e sem runner, nas três abas, com a instalação e todos os problemas abertos. A causa do A39 saiu de leitura.
7. **Aba inicial** com user agent de Windows, Linux, macOS e Android, sem aviso de hidratação no console.
8. **Troca de aba** com código válido, vencido e registrado: mesmo código, mesmo prazo e nenhuma chamada nova à API.
9. **Tema claro e escuro**, a 1280 e 390 px: contraste do `<code>`, do sintoma e do rótulo do terminal.
10. **Teclado**: setas nas abas, Enter no acordeão, foco visível nos links e nos botões de copiar dentro do conteúdo aberto, que tem `overflow-hidden`.

Sem como medir nesta máquina: systemd de usuário respondendo, linger, AppArmor e tudo que roda em Windows ou WSL2.

## Lacunas de teste

| Lacuna | Situação |
|--------|----------|
| `isWsl` e `/run/systemd/system` ligados em `cli.ts:596` sem teste próprio (do handoff) | continua aberta; as funções têm teste, a ligação não |
| Nenhum teste exige a linha de `PATH` entre instalar o Claude Code e entrar | aberta; cabe em `runnerGuide.test.ts` |
| Falha ao encerrar o grupo no limite de tempo (`machineNotices.ts:42`) | aberta; valor baixo, porque depende de uma corrida |

## Decisões tomadas

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| 1 | Pôr a linha de `PATH` no passo do Claude Code, em vez de chamar `~/.local/bin/claude`. O runner também precisa achar o `claude` no `PATH`. | `spec` | não |
| 2 | Manter o `gh` do apt, com link oficial e aviso para o Ubuntu 22.04. A alternativa é o repositório da GitHub CLI, um bloco de 10 linhas no primeiro passo. | `least_impact` | sim |
| 3 | Textos novos para Node antigo e Node do Windows no WSL | `least_impact` | sim |

## Gates

| Gate | Resultado |
|------|-----------|
| `pnpm --filter runner typecheck` | sem erro |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm check` | 1916 arquivos, sem erro |
| `runnerGuide.test.ts` e `runnerRegistrationPanel.test.tsx` | 14 de 14 |
| `machineNotices.test.ts` | 9 de 9 |
| Cobertura do `apiErrors` | não se aplica: nenhum `error.code` mudou |

Os gates rodaram depois das correções. Em seguida, `pnpm turbo run lint typecheck test` passou nas 27 tarefas, 14 delas vindas do cache: 615 testes no runner e 2499 no app.

Os artefatos da feature e a spec não têm senha, token nem e-mail.

## Commits realizados

- `5fa63f54` fix(runner): keep doctor alive when the git helper is already gone
- `50cbdec9` fix(internationalization): correct the runner setup texts for old tools
- `7b38aaeb` fix(app): add ~/.local/bin to PATH before the Claude Code login
- `9cef060d` docs: fix the runner setup commands for macOS and Ubuntu 22.04

Este arquivo e o `STATE.md` entram no commit seguinte, `docs(features): preciso-que-voce-melhore-a-2`. Os cinco vão para o remoto no mesmo push.
