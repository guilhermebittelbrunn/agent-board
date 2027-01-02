# Plano: instalação do runner por sistema operacional, com correções para Linux e Windows

- Spec de origem: `specs/features/preciso-que-voce-melhore-a-2.md`, aprovada no board. O problema, o corte de MVP e as respostas de quem pediu (Windows só pelo WSL2; problemas comuns na tela de runners, por aba) não foram rediscutidos.
- Modo: board, dentro de um ciclo. Nenhuma pergunta foi feita; as decisões estão na seção 11.
- Escopo: `apps/runner`, `apps/app`, `packages/internationalization` e `docs/SETUP.md`. **Não há SDK, API, contrato, Firestore, guard, `error.code`, índice nem variável de ambiente nesta tarefa**, então as seções 2 (dados), 3 (SDK) e 4 (API e autorização) do guia são N/A.
- O que este plano afirma sobre o código saiu de leitura. O que foi medido está na seção 2. O que só se prova em máquina real está na seção 8.

Abreviações: `B/` é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`; `R/` é `apps/runner/`; `boards.ts` é `packages/internationalization/translations/apps/app/pages/common/boards.ts`.

## 1. Contexto e objetivo

`RunnerRegistrationPanel` (`B/(components)/RunnerRegistrationPanel.tsx:104`) mostra os mesmos seis passos para qualquer máquina. O comando de instalar (`apps/app/shared/lib/runnerCommands.ts:7`) supõe que o terminal já está dentro de um clone do agent-board, e nenhum texto diz como clonar. O clone supõe `git`, o `pnpm install` supõe Node 22.12 e pnpm (`package.json`, `engines` e `packageManager`), e o `install-bin` supõe uma pasta conhecida no `PATH`.

O que falha em cada sistema:

| Sistema | O que acontece hoje | Origem |
|---------|---------------------|--------|
| Linux | o instalador sai com código 1 quando `~/.local/bin`, `~/bin` e `$PNPM_HOME` não estão no `PATH` | `R/scripts/install-bin.mjs:27-39` e `:95-102` |
| Linux | `service install` grava a unit e só depois descobre que o systemd não responde | `R/src/service.ts:448-452` |
| Linux | o clone da etapa falha sem credencial do git, porque o runner roda com `GIT_TERMINAL_PROMPT=0` | `R/src/git.ts:82` |
| Windows | o PowerShell 5.1 recusa o `&&`; com PowerShell 7, o instalador grava a cópia e falha no link | `runnerCommands.ts:7`, `install-bin.mjs:107-108` |
| Todos | a tela não diz como resolver nenhum dos casos | `boards.ts:2656-2705` |

### Objetivo

Quem abre a tela vê só os comandos do seu sistema, na ordem em que precisa deles. O instalador e o serviço concluem ou explicam o que falta sem deixar arquivo para trás. Cada falha conhecida tem sintoma, causa e correção na própria tela.

### Fora do corte (da spec)

Runner nativo no Windows; instalador de uma linha, npm, Homebrew ou `.deb`; manter o WSL aberto pelo Agendador de Tarefas; mostrar no board o sistema do runner ou os avisos novos do `doctor`; diagnóstico automático.

### Impacto por camada

| Camada | O que muda |
|--------|------------|
| `apps/runner` | `install-bin.mjs`, `service.ts`, `cli.ts`; módulos novos `hostPlatform.ts` e `machineNotices.ts` |
| `apps/app` | detecção do sistema, abas, guia por sistema, problemas comuns, texto com código |
| `packages/internationalization` | bloco `credentials.register` e textos de `credentials.runners.health` |
| `docs/SETUP.md` | caminho de cada sistema |
| `packages/kanban-contract`, `packages/sdk`, `apps/api` | nada |

## 2. O que foi medido nesta análise

Medições em pastas temporárias, apagadas depois. A instalação real do runner desta máquina não foi tocada. O Linux foi um contêiner Ubuntu 24.04 (imagem do Playwright), com o worktree montado só para leitura.

| Medição | Resultado |
|---------|-----------|
| `install-bin` com `PATH=/usr/bin:/bin`, no macOS e no contêiner | código 1, mensagem "nenhuma pasta conhecida no PATH", nada gravado |
| `PATH` padrão de um usuário novo no Ubuntu | sem `~/.local/bin`. O `~/.profile` só acrescenta a pasta se ela existir no login |
| `systemctl --user show -p Version --value` sem systemd | código 1, `Failed to connect to bus: No medium found` |
| `git credential fill`, sem helper e com `GIT_TERMINAL_PROMPT=0` | código 128, `fatal: could not read Username for 'https://github.com': terminal prompts disabled` |
| o mesmo, com helper configurado | código 0, e a senha sai no stdout |
| o mesmo, com `SSH_ASKPASS` definido e sem `GIT_ASKPASS` | o programa de senha é chamado. Com `GIT_ASKPASS=""`, não é |
| o mesmo, com helper lento | o comando espera o helper. Precisa de limite de tempo |
| `node` com opção que ele não conhece | `node: bad option: --<opção>` |
| comando do runner ausente, no bash do Ubuntu | `agent-board-runner: command not found` |
| script do runner sem Node no `PATH` | `exec: node: not found` |
| `gh auth setup-git` sem login | código 1, pede `gh auth login` antes. A ordem dos dois comandos importa |
| pacotes do Ubuntu 24.04 | `gh` 2.45.0, `bubblewrap` 0.9.0, `socat` 1.8.0.0 |
| simular Windows | `node --import 'data:text/javascript,Object.defineProperty(process,"platform",{value:"win32"})' <script>` troca `process.platform` antes do script |

## 3. Comandos exatos por sistema

Consulta em 2027-01-01. "Oficial" quer dizer que o comando está na página citada.

### macOS

| Item | Comando | Confirmação |
|------|---------|-------------|
| git e gh | `brew install git gh` | não conferido na página oficial do `gh`; depende de ter Homebrew, e o texto diz isso |
| Node e pnpm | `touch ~/.zshrc && curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/master/install.sh \| bash`; em terminal novo, `nvm install 22 && npm install -g pnpm@10` | script do nvm citado pela Microsoft para o WSL; `touch ~/.zshrc` e pnpm via npm **não confirmados na página oficial** |
| Claude Code | `curl -fsSL https://claude.ai/install.sh \| bash`; depois `claude auth login` | oficial: [instalação](https://code.claude.com/docs/en/setup), [autenticação](https://code.claude.com/docs/en/authentication) |
| credencial do GitHub | `gh auth login --hostname github.com --git-protocol https --web && gh auth setup-git` | flags conferidas no `--help` do `gh` 2.60.1 |
| clone | `git clone https://github.com/guilhermebittelbrunn/agent-board.git && cd agent-board` | repositório público, conferido com `gh repo view` |
| instalar o runner | `pnpm install && pnpm --filter runner install-bin` | comando atual |

### Linux

| Item | Comando | Confirmação |
|------|---------|-------------|
| git, curl, gh | `sudo apt-get update && sudo apt-get install -y git curl gh` | pacotes instalados no Ubuntu 24.04; em versões mais antigas, não conferido |
| Node e pnpm | o mesmo do macOS, sem o `touch` | script do nvm oficial em [Node no WSL](https://learn.microsoft.com/en-us/windows/dev-environment/javascript/nodejs-on-wsl); pnpm não confirmado |
| Claude Code, GitHub, clone, instalar | iguais aos do macOS | idem |
| sandbox | `sudo apt-get install -y bubblewrap socat` | oficial: [sandbox](https://code.claude.com/docs/en/sandboxing) |
| serviço antes do login | `sudo loginctl enable-linger "$USER"` | `loginctl enable-linger` já é o que o runner sugere (`R/src/service.ts:337-347`); a página do systemd não abriu |

Os comandos são para Ubuntu e Debian. A aba diz isso em uma frase e manda instalar os mesmos programas pelo gerenciador da distribuição nas outras.

### Windows

| Item | Terminal | Comando | Confirmação |
|------|----------|---------|-------------|
| instalar o WSL2 | PowerShell como administrador | `wsl --install`, e reiniciar o computador | oficial: [instalar o WSL](https://learn.microsoft.com/en-us/windows/wsl/install) |
| conferir a versão 2 | PowerShell | `wsl -l -v` | oficial, mesma página |
| abrir o Ubuntu na pasta pessoal | PowerShell | `wsl ~` | oficial: [comandos básicos](https://learn.microsoft.com/en-us/windows/wsl/basic-commands) |
| tudo dos pré-requisitos em diante | Ubuntu (WSL) | os comandos do Linux, com o sandbox dentro dos pré-requisitos | idem Linux |
| clone | Ubuntu (WSL) | `cd ~ && git clone https://github.com/guilhermebittelbrunn/agent-board.git && cd agent-board` | o `cd ~` evita clonar em `/mnt/c`, orientação da [página de sistemas de arquivos](https://learn.microsoft.com/en-us/windows/wsl/filesystems) |

O `/develop` não precisa confirmar de novo o que está como oficial. Os itens não confirmados vão com link para a página do programa, e o `/test` roda no contêiner os que cabem nele.

## 4. Runner

### 4.1 `install-bin.mjs`

- `binDir` passa a devolver `{ dir, onPath }`. Ordem: `--dir` (com `onPath: true`, para o comportamento dele não mudar), candidatos no `PATH` como hoje, e por fim `~/.local/bin` com `onPath: false`. Some a saída com código 1 (linhas 95-102).
- `link` já cria a pasta e já troca um link existente. Com arquivo comum no lugar, continua lançando `já existe e não é um link; apague antes` (`:81-93`). Nada disso muda.
- Com `onPath: false`, o resumo final ganha três linhas, e o código de saída é 0:

```text
~/.local/bin não está no PATH deste terminal. Ponha esta linha em ~/.bashrc e abra um terminal novo:

  export PATH="$HOME/.local/bin:$PATH"
```

| `basename($SHELL)` | Arquivo | Linha |
|--------------------|---------|-------|
| `zsh` | `~/.zshrc` | `export PATH="$HOME/.local/bin:$PATH"` |
| `bash` no Linux | `~/.bashrc` | a mesma |
| `bash` no macOS | `~/.bash_profile` | a mesma |
| `fish` | `~/.config/fish/config.fish` | `fish_add_path ~/.local/bin` |
| outro ou vazio | `~/.profile` | a mesma do `zsh` |

O instalador não escreve em nenhum desses arquivos. A sintaxe do `fish` não foi conferida na página oficial.

### 4.2 `hostPlatform.ts` (novo)

```ts
export function isWsl(
    platform: NodeJS.Platform,
    release: string,
    env: NodeJS.ProcessEnv
): boolean {
    return (
        platform === "linux" &&
        (/microsoft/i.test(release) || Boolean(env.WSL_DISTRO_NAME))
    );
}

export const NATIVE_WINDOWS_REFUSAL =
    "o runner não roda direto no Windows. Abra o Ubuntu do WSL2 (no PowerShell: wsl ~) e rode o comando lá dentro. Se você já está no WSL, o Node em uso é o do Windows: instale o Node dentro do Ubuntu. Passo a passo na aba Windows da Configuração do board.";
```

A função é pura. Quem chama passa `process.platform`, `os.release()` e `process.env`.

### 4.3 `service.ts`: systemd antes de qualquer escrita

`ServiceDeps` ganha `wsl: boolean` e `systemdBooted: boolean`. O segundo é `existsSync("/run/systemd/system")`, a pasta que só existe quando o systemd iniciou a máquina; é o teste da função `sd_booted` do próprio systemd, cuja página não abriu nesta sessão. Ele separa dois casos em que o `systemctl` falha com mensagem parecida: máquina sem systemd em execução (contêiner, WSL com ele desligado) e sessão sem acesso ao systemd do usuário (`su`, `sudo`). Em `installService`, só no Linux, a checagem entra depois de `serviceInputProblem` e antes da consulta de `holder` (`:420`), que já chama o `systemctl`:

```ts
const SYSTEMD_PROBE_TIMEOUT_MS = 5000;

export async function userSystemdProblem(
    deps: Pick<ServiceDeps, "exec" | "wsl" | "systemdBooted">
): Promise<"no_systemd" | "wsl_disabled" | "no_user_bus" | null> {
    if (!deps.systemdBooted) {
        return deps.wsl ? "wsl_disabled" : "no_systemd";
    }
    const shown = await deps.exec(
        SYSTEMCTL,
        ["--user", "show", "-p", "Version", "--value"],
        SYSTEMD_PROBE_TIMEOUT_MS
    );
    return shown.code === 0 ? null : "no_user_bus";
}
```

| Causa | Mensagem |
|-------|----------|
| `no_systemd` | `o systemd não está rodando nesta máquina, então o serviço não foi instalado. Deixe agent-board-runner start aberto num terminal.` |
| `no_user_bus` | `o systemd do seu usuário não respondeu (<stderr>), então o serviço não foi instalado. Isso acontece em sessão aberta com su ou sudo: entre direto com o seu usuário e rode de novo.` |
| `wsl_disabled` | `o systemd está desligado neste WSL, então o serviço não foi instalado. Ponha systemd=true na seção [boot] de /etc/wsl.conf, rode wsl --shutdown no PowerShell e abra o Ubuntu de novo.` |

`uninstall` e `status` não mudam. `show` foi escolhido no lugar de `is-system-running` porque este devolve código diferente de zero em sistema degradado, que ainda roda serviços.

### 4.4 `machineNotices.ts` (novo): avisos do `doctor`

Os avisos ficam fora de `RunnerHealth`, que é contrato e vai no `claim`. `doctor()` (`R/src/cli.ts:564-578`) imprime as linhas de `describeHealth`, depois os avisos, e devolve `blocked ? 1 : 0` como hoje.

| Checagem | Onde vale | Linha quando há problema |
|----------|-----------|--------------------------|
| credencial do git | todos, se o `git` existe | `aviso: git sem credencial para https://github.com; rode gh auth login e gh auth setup-git` |
| a mesma, no limite de tempo | todos | `aviso: não deu para conferir a credencial do git em 5 s` |
| ferramentas do sandbox | macOS e Linux | `aviso: sandbox indisponível. <reason de sandboxSupport>` |
| systemd do usuário | Linux | `aviso: ` e a mensagem da tabela 4.3, sem o trecho "então o serviço não foi instalado" |
| Node do Windows | WSL | `aviso: <programa> em uso é o do Windows (<caminho>); instale o Node dentro do Ubuntu` |

Sem problema, a linha correspondente diz `git: credencial para https://github.com encontrada`, e as outras três não imprimem nada.

**Credencial sem vazar o segredo.** `git credential fill` escreve a senha no stdout. O runner não pode recebê-la nem por engano:

```ts
spawn("git", ["credential", "fill"], {
    stdio: ["pipe", "ignore", "ignore"],
    timeout: GIT_CREDENTIAL_TIMEOUT_MS,
    env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: "0",
        GIT_ASKPASS: "",
        GCM_INTERACTIVE: "never",
    },
});
```

O stdin recebe `protocol=https\nhost=github.com\n\n` e fecha. Só o código de saída é lido: 0 é credencial encontrada, sinal é limite de tempo, o resto é ausência. É preciso tratar `error` no processo (git ausente) e `EPIPE` no stdin. Não use `execQuietly`, que guarda o stdout.

Limites que o texto não deve esconder: a checagem diz que existe uma credencial, não que ela vale; e quem redireciona HTTPS para SSH com `insteadOf` recebe um aviso sem ter problema. Por isso é aviso. No macOS, o helper do Keychain é o mesmo que o clone usa, e uma janela de permissão que ninguém responde cai no limite de tempo.

**Node do Windows no WSL.** `findOnPath` (`R/src/sandbox.ts:42`) resolve `node`, `npm` e `pnpm`. Caminho que começa com `/mnt/<letra>/` gera o aviso. Se o próprio `node` for o do Windows, `process.platform` é `win32` e vale a recusa da 4.5.

A última linha do `doctor` cita a tela "Minhas credenciais", que virou a Configuração do board. Como o texto está na função alterada, ele passa a citar a tela certa. `USAGE` (`cli.ts:157`) acrescenta "credencial do GitHub, sandbox e systemd".

### 4.5 Recusa no Windows nativo

- `main(argv, platform = process.platform)` (`cli.ts:721`): depois dos ramos `error` e `version`, `if (platform === "win32")` escreve `NATIVE_WINDOWS_REFUSAL` no stderr e devolve 1. Isso vem antes de qualquer leitura de credencial e vale para `register`, `start`, `service`, `doctor` e `list`.
- `install-bin.mjs`: a mesma checagem é a primeira instrução do script, antes de calcular pasta. O arquivo é `.mjs` e roda sem `--experimental-strip-types`, então não importa o `.ts`. A frase fica duplicada, e um teste compara as duas. É o arranjo que `health.ts:123` já usa.
- `listCredentials` migra e apaga o `config.json` antigo (`R/src/credentials.ts:67-80`). Por isso `list` também precisa parar antes.

## 5. Front-end

Tela: Configuração do board, seção de runners · o passo a passo de ligar uma máquina · estados: sem runner, com runner (instalação recolhida), sem código, código válido, código vencido, runner registrado, sem permissão de gerar.

Componentes reutilizados: `Tabs`, `Accordion`, `Collapsible` e `Button` do `@repo/design-system`, e `RunnerCommandLine`. Não há token, fonte, cor ou animação nova; abas e acordeão ficam com o movimento que o design system já tem.

### 5.1 Detecção do sistema

`apps/app/shared/lib/machineSystem.ts`:

```ts
export const MACHINE_SYSTEMS = ["macos", "linux", "windows"] as const;
export type MachineSystem = (typeof MACHINE_SYSTEMS)[number];

const MOBILE = /Android|iPhone|iPad|iPod|Mobile/;

export function machineSystemOf(userAgent: string): MachineSystem {
    if (MOBILE.test(userAgent)) {
        return "macos";
    }
    if (userAgent.includes("Windows NT")) {
        return "windows";
    }
    return userAgent.includes("Linux") ? "linux" : "macos";
}
```

O celular vem primeiro porque o user agent do Android contém "Linux". O iPad que se apresenta como Macintosh cai em macOS de qualquer jeito. Um Android em modo "site para computador" se apresenta como Linux e abre essa aba; não há como distinguir.

A leitura acontece no servidor, como em `apps/app/lib/server/shortcutPlatform.ts`: `resolveMachineSystem()` lê `headers()`, a `page.tsx` da Configuração chama e passa `initialSystem` por `BoardSettingsClient` → `BoardRunnersSection` → `RunnerRegistrationPanel`. Servidor e cliente renderizam a mesma aba, sem erro de hidratação.

### 5.2 Onde fica cada estado

| Estado | Dono | Efeito |
|--------|------|--------|
| código, prazo, vencimento | `BoardRunnersSection.tsx:39-45`, como hoje | trocar de aba não mexe no código |
| aba aberta | painel, `useState(initialSystem)` | não vai para a URL nem para o navegador |
| bloco "primeira vez" aberto | painel, acima das abas, com `Collapsible` controlado | quem abriu continua vendo aberto ao trocar de aba |
| problema aberto | `Accordion` dentro da aba | fecha ao trocar de aba |

O Radix só monta o conteúdo da aba ativa, então há um único botão "Gerar código" e uma única região de status na página.

### 5.3 Estrutura do painel

```text
RunnerRegistrationPanel      título, intro, Tabs, estado da aba e do recolhido
└─ TabsContent (uma por sistema)
   └─ RunnerSystemGuide      passos do sistema
      ├─ primeiros passos    [WSL2, só Windows] · antes de começar · instalar
      ├─ <ol start={n + 1}>  registrar · deixar buscando · serviço · paralelo
      ├─ atualizar o runner
      └─ RunnerProblems      acordeão dos problemas comuns
```

- A numeração sai do tamanho da lista de primeiros passos (2 no macOS e no Linux, 3 no Windows), no lugar de `FIRST_STEPS_COUNT = 2`.
- Com runner registrado, o passo do WSL2 fica no mesmo bloco recolhido dos pré-requisitos.
- Cada pré-requisito é um item com uma frase e, quando há, um ou mais blocos de comando.
- No Linux, o passo do serviço tem um segundo bloco, com o linger. No Windows, o passo avisa que o serviço só roda enquanto o WSL estiver aberto.
- Na aba Windows, todo bloco leva acima o nome do terminal, "PowerShell" ou "Ubuntu (WSL)", em texto. As outras abas não mostram esse rótulo.

### 5.4 Dados por sistema

`runnerCommands.ts` mantém as chaves de `RUNNER_SETUP_COMMANDS`, porque `CardNextStep.tsx:138` e `RunnersStatus.tsx:351,357` usam `start` e `update`. Entra a constante do repositório e um arquivo ao lado, `apps/app/shared/lib/runnerGuide.ts`:

```ts
export type MachineTerminal = "powershell" | "wsl";
export type GuideCommand = { command: string; terminal?: MachineTerminal };
export type RunnerProblem = {
    id: RunnerProblemId;
    commands: GuideCommand[];
    link?: string;
};
export const RUNNER_GUIDES: Record<MachineSystem, RunnerGuide>;
```

`RunnerGuide` tem `wsl`, `prerequisites`, `clone`, `service` e `problems`. Comandos e links ficam aqui; título, sintoma, causa e explicação ficam no dicionário, com chave pelo `id`. Um item sem texto não compila.

A URL do clone é uma constante só, `AGENT_BOARD_REPO_URL`. Não há outra no repositório para reaproveitar, e uma variável de ambiente pediria configuração para um valor que não muda por ambiente.

### 5.5 Problemas comuns

O gatilho do acordeão mostra o título e, abaixo, o sintoma em fonte de código. O conteúdo tem a causa em uma frase, o comando com botão de copiar e o link oficial, quando existe. O link abre em aba nova, com `rel="noopener noreferrer"`. Os itens do sistema vêm antes dos comuns.

**Todos os sistemas** (no Windows, no terminal do Ubuntu):

| Problema | Sintoma literal | Causa | Correção |
|----------|-----------------|-------|----------|
| comando não encontrado | `command not found: agent-board-runner` (zsh) ou `agent-board-runner: command not found` (bash, medido) | a pasta do comando não está no `PATH` deste terminal | macOS: `echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc && source ~/.zshrc`; Linux e WSL: a mesma com `~/.bashrc` |
| git sem credencial | `could not read Username for 'https://github.com': terminal prompts disabled` (medido; o card mostra com o prefixo de `R/src/run-job.ts:232-240`) | o runner clona por HTTPS e não tem a quem pedir a senha; chave SSH não serve | `gh auth login --hostname github.com --git-protocol https --web && gh auth setup-git` |
| Claude Code ausente ou sem login | `Claude Code: não encontrado no PATH` (`R/src/health.ts:179`) ou `login: sem login válido` (`:144`) | o runner abre o `claude` desta máquina com o seu login | o comando de instalar e `claude auth login`; [link](https://code.claude.com/docs/en/troubleshoot-install) |
| Node antigo | `node: bad option: --experimental-strip-types` (formato medido com outra opção) | o runner precisa do Node 22.12 | `nvm install 22 && nvm alias default 22` |
| código vencido | `registro recusado: RUNNER_CODE_INVALID` (`R/src/cli.ts:376`) | o código vale 10 minutos e serve uma vez | sem comando: manda usar "Gerar código" no passo de registrar |
| runner aberto num terminal | `está rodando num terminal (pid …); pare o start desse runner` (`R/src/service.ts:430`) | o serviço e o terminal disputariam o mesmo runner | pare com Ctrl+C e rode `agent-board-runner service install` |
| serviço parado depois de trocar o Node | `o Node gravado no serviço (…) não existe mais` (`R/src/service.ts:532`) | o serviço guarda o caminho do Node que o instalou | `agent-board-runner service install` |

**Linux:**

| Problema | Sintoma literal | Causa | Correção |
|----------|-----------------|-------|----------|
| systemd do usuário indisponível | `o systemd do seu usuário não respondeu` ou `o systemd não está rodando nesta máquina` (mensagens novas) | sessão aberta com `su` ou `sudo`, ou distribuição sem systemd | `agent-board-runner start`, que não depende do systemd; o texto manda entrar direto com o usuário para instalar o serviço |
| serviço que para ao sair da sessão | o runner fica offline no board quando você sai da máquina | o systemd encerra os serviços do usuário no fim da sessão | `sudo loginctl enable-linger "$USER"` |
| `bubblewrap` ou `socat` ausentes | `Falta bwrap e socat no PATH` (`R/src/sandbox.ts:91`) | o sandbox da sessão usa esses programas | `sudo apt-get install -y bubblewrap socat` |
| AppArmor do Ubuntu | `Ubuntu's AppArmor restriction on user namespaces stops bubblewrap here` | o Ubuntu 24.04 impede o `bubblewrap` de criar o isolamento | os dois comandos abaixo; [link](https://code.claude.com/docs/en/sandbox-troubleshooting) |

```bash
sudo tee /etc/apparmor.d/bwrap > /dev/null <<'EOF'
abi <abi/4.0>,
include <tunables/global>

profile bwrap /usr/bin/bwrap flags=(unconfined) {
  userns,
  include if exists <local/bwrap>
}
EOF
sudo systemctl reload apparmor
```

Esse bloco vem da página oficial do Claude Code e usa `multiline` do `RunnerCommandLine`. Ele libera só o `bwrap`; o texto não sugere desligar a restrição do sistema inteiro.

**Windows**, nesta ordem:

| Problema | Terminal | Sintoma literal | Causa | Correção |
|----------|----------|-----------------|-------|----------|
| comando fora do WSL | PowerShell | `The token '&&' is not a valid statement separator` ou `o runner não roda direto no Windows` | o comando foi colado no PowerShell, e o runner só roda dentro do WSL2 | `wsl ~`, e colar lá o comando; sem WSL, o primeiro passo |
| WSL 1 | PowerShell | `wsl -l -v` mostra 1 na coluna VERSION | o sandbox e o systemd precisam do WSL 2 | `wsl --set-version Ubuntu 2` |
| systemd desligado | Ubuntu e PowerShell | `o systemd está desligado neste WSL` (mensagem nova) | o serviço depende do systemd, que o WSL liga por configuração | `sudo nano /etc/wsl.conf`, com `[boot]` e `systemd=true`; no PowerShell, `wsl --shutdown`; [link](https://learn.microsoft.com/en-us/windows/wsl/systemd) |
| Node do Windows no WSL | Ubuntu | `exec: node: not found` ou `which node` devolve um caminho em `/mnt/c` | o Ubuntu enxerga os programas do Windows | os comandos do nvm |
| clone em `/mnt/c` | Ubuntu | o `pnpm install` leva muito mais tempo | o WSL lê o disco do Windows por uma camada lenta | o clone em `~` e a instalação de novo |
| runner offline | PowerShell | o board mostra "Sem contato desde" | o serviço não mantém o WSL aberto | `wsl ~`, com a janela aberta |

Num Windows em português, a mensagem do PowerShell sai traduzida, e o texto traduzido não foi confirmado. O item mostra a frase em inglês e diz que o erro aponta para o `&&`. A frase que quem pediu viu no Windows não foi registrada; se aparecer num comentário do card, entra aqui.

### 5.6 Código no meio do texto (A41)

Não há componente para isso. `SpecMarkdown.tsx:130-135` formata código, mas dentro de um interpretador de markdown inteiro. Entra `apps/app/shared/components/ui/TextWithCode.tsx`: separa a frase nas crases e devolve `<code translate="no">` com as classes do `SpecMarkdown` mais `break-words`. Nada de HTML vindo do texto.

Aplicado em: textos do passo a passo, problemas comuns e as mensagens de saúde do `RunnerList.tsx`. Os comandos desses textos ganham crases no dicionário.

O A41 cita textos desta tela. Crases que aparecem cruas em outras telas (`boards.ts:696` e `:1371`) ficam de fora.

### 5.7 Largura a 390 px (A39)

Causa provável, por leitura: o gatilho do recolhido chama `buttonVariants({ variant, className })` (`RunnerRegistrationPanel.tsx:161`). O `cva` só concatena, então `whitespace-nowrap` da base fica ao lado de `whitespace-normal`, e quem vence é a ordem do CSS. O texto "Primeira vez nesta máquina? Pré-requisitos e instalação" não quebra linha. Isso explica o estouro só com runner registrado.

Correção: `cn(buttonVariants({ variant: "ghost" }), "…")`, que passa pelo `tailwind-merge`. O que mais pode estourar e recebe `min-w-0` e quebra: o sintoma no gatilho do acordeão, os `<code>` longos e a fila de abas. O `RunnerCommandLine` já contém comandos longos.

## 6. i18n

Só pt-br. Em `credentials.register`:

| Chave | O que acontece |
|-------|----------------|
| `title`, `titleAnother`, `intro`, `firstTime`, `registerStep`, `startStep`, `parallel`, `update`, `generate`, `copy*` e afins | ficam; comandos no texto ganham crases |
| `prerequisites.node`, `.claude`, `.git`, `install.why`, `service.why` | saem daqui e viram texto por sistema |
| `systems.label`, `systems.tabs.{macos,linux,windows}` | novas: nome acessível e rótulo das abas |
| `terminals.{powershell,wsl}` | novas: "PowerShell", "Ubuntu (WSL)" |
| `guides.{macos,linux,windows}` | novas: `wsl` (só Windows), `prerequisites.*`, `install.*`, `service.*` |
| `problems.title`, `.cause`, `.fix`, `.officialPage`, `.opensInNewTab` | novas: rótulos da seção |
| `problems.items.<id>.{title,symptom,cause}` | novas: os 17 problemas |

Nenhum texto de `guides.linux` cita macOS ou Windows, e assim por diante. O que é comum aos três não cita sistema nenhum. Em `credentials.runners.health`, só entram crases (`boards.ts:2637-2652`). Não há código novo em `apiErrors`.

## 7. Testes

### Quebram e precisam mudar

| Arquivo | Motivo |
|---------|--------|
| `apps/app/__tests__/runnerRegistrationPanel.test.tsx` | prop nova; pré-requisitos e `why` do serviço mudam de chave; texto com `<code>` não casa com `getByText` da frase inteira |
| `apps/app/__tests__/runnerList.test.tsx:181-226` | mensagens de saúde com comando agora têm `<code>` |
| `apps/app/__tests__/boardSettingsClient.test.tsx` | `BoardSettingsClient` passa a receber `initialSystem` |
| `R/__tests__/service.test.ts:454` e `:503` | a lista de chamadas ganha a checagem do systemd; `fakeDeps` ganha `wsl` e `systemdBooted` |

`runnerCommandLine.test.tsx`, `cardNextStep.test.tsx`, `runnersStatus.test.tsx` e `shortcutPlatform.test.ts` não devem mudar. Se mudarem, o raio de impacto saiu do previsto.

### Novos

| Arquivo | Prova |
|---------|-------|
| `R/__tests__/installBin.test.ts` | com `HOME` temporário e `PATH` sem pasta conhecida: código 0, link em `~/.local/bin`, linha certa para zsh, bash e fish, nenhum arquivo de shell criado; arquivo comum no lugar do link continua recusado; pasta já no `PATH` não imprime a linha; com `win32` simulado, código 1, mensagem com WSL2 e `HOME` vazio |
| `R/__tests__/hostPlatform.test.ts` | `isWsl` por `release`, por variável e falso no macOS; frase de recusa igual à do `install-bin.mjs` |
| `R/__tests__/service.test.ts` | sem systemd em execução, sem bus do usuário, WSL com systemd desligado e WSL com systemd ligado mas sem bus: cada um com sua mensagem, e `writeFile` e `mkdir` nunca chamados |
| `R/__tests__/machineNotices.test.ts` | cada aviso isolado; macOS saudável sem aviso; credencial checada com um `git` falso que imprime uma senha de mentira, que não aparece na saída; helper que não responde termina no limite |
| `R/__tests__/cli.test.ts` | `main` com `win32` devolve 1 para `register`, `start`, `service install`, `list` e `doctor`, com `--home` apontando para pasta que continua inexistente; `version` continua respondendo; avisos não mudam o código do `doctor` |
| `apps/app/__tests__/machineSystem.test.ts` | user agents de Windows, Linux, macOS, Android, iPhone, iPad como Macintosh e vazio |
| `apps/app/__tests__/runnerGuide.test.ts` | os problemas da tabela em cada sistema e a ordem; no Windows o primeiro é "fora do WSL" e todo comando tem terminal; só o passo do WSL2 e as correções marcadas usam PowerShell |
| `apps/app/__tests__/runnerRegistrationPanel.test.tsx` | aba inicial; trocar de aba mantém código, prazo e bloco aberto; cada aba só mostra o seu; um único "Gerar código"; numeração 3 e 4; rótulo de terminal só no Windows |
| `apps/app/__tests__/textWithCode.test.tsx` | uma e várias crases, crase sem par e texto sem crase |

Todos são unitários ou com processo filho local. Nenhum exige emulador nem app de pé. Os testes não podem conter token ou código de registro real.

## 8. O que o `/test` vai percorrer

### Verificar no `/test`

1. Largura do documento a 390 px na Configuração do board, com e sem runner, nas três abas e com todos os problemas abertos. Meça antes da correção também, para confirmar a causa da 5.7.
2. Aba inicial com user agent de Windows, Linux, macOS e Android, sem aviso de hidratação no console.
3. Gerar código, trocar entre as três abas e voltar: mesmo código, mesmo prazo. Repetir com o código vencido.
4. Tema claro e escuro a 1280 e 390 px, nas três abas: contraste do `<code>`, do sintoma e do rótulo do terminal.
5. Teclado: setas nas abas, Enter no acordeão, foco visível, leitura do nome da lista de abas.
6. Num contêiner Ubuntu, com usuário comum: `install-bin` sem `~/.local/bin` no `PATH`, aplicar a linha impressa, abrir `bash` novo e rodar `agent-board-runner version`.
7. No mesmo contêiner: `service install` com um runner registrado de mentira explica a falta do systemd e não deixa arquivo em `~/.config/systemd/user`.
8. `doctor` neste Mac: saída com os avisos, nenhum segredo, mesmo código de saída de antes.
9. Os comandos de pré-requisito do Linux num Ubuntu limpo, menos os que pedem login.

O QA não pode usar a pasta real `~/.agent-board-runner` desta máquina. Ela roda a própria sessão. Use `--home` e `HOME` temporários.

### Não verificável aqui

Estes itens saem do `/test` como não verificados, com o motivo:

- systemd de usuário respondendo de verdade, linger e serviço depois de reiniciar: pedem VM ou máquina Linux;
- AppArmor bloqueando o `bubblewrap`: depende do kernel do Ubuntu, e o do contêiner é outro;
- qualquer passo no Windows e no WSL2, inclusive se o serviço volta ao reabrir o WSL;
- o texto do erro do PowerShell num Windows em português.

### Como produzir os estados

| Estado | Como |
|--------|------|
| sem runner | conta nova no emulador, ou revogar os existentes |
| com runner | registrar pelo próprio código da tela, com `--home` temporário |
| código vencido | esperar os 10 minutos, ou adiantar o relógio do navegador |
| outro sistema | trocar o user agent antes de carregar a página; a leitura é no servidor |
| Windows no runner | `node --import` da seção 2 |
| WSL no runner | `WSL_DISTRO_NAME=Ubuntu` no contêiner |

## 9. Critérios de aceite

- [ ] **Aba inicial segue o sistema de quem abre**
  Um user agent de Windows, Linux ou macOS abre a aba correspondente já no HTML do servidor, sem piscar nem gerar aviso de hidratação. Android, iPhone, iPad e user agent vazio abrem macOS.

- [ ] **Cada aba fala só do próprio sistema**
  Pré-requisitos, comandos, observações e problemas são os daquele sistema, e nenhum texto explica outro. Os passos comuns aos três não citam sistema.

- [ ] **A instalação começa pelo clone**
  O primeiro comando do passo de instalar clona o agent-board e entra na pasta, e o segundo instala o runner. Os pré-requisitos, que vêm antes, trazem os comandos de Node, pnpm, Claude Code e credencial do GitHub.

- [ ] **Trocar de aba preserva o código de registro**
  Com um código gerado, passar pelas três abas mantém o mesmo código, o mesmo prazo e o mesmo estado de vencido. Nenhuma troca de aba chama a API, e cliques repetidos nas abas não geram código novo.

- [ ] **Linux cobre sandbox e serviço antes do login**
  A aba mostra o comando que instala `bubblewrap` e `socat` e, no passo do serviço, o comando de linger. Ela diz que os comandos são para Ubuntu e Debian.

- [ ] **Windows começa pelo WSL2 e diz o terminal**
  O primeiro passo instala o WSL2, confere que a versão é a 2 e abre o Ubuntu, tudo no PowerShell. Os passos seguintes rodam no Ubuntu, e cada bloco de comando, inclusive nos problemas comuns, mostra o nome do terminal. A aba avisa que o serviço só roda enquanto o WSL estiver aberto.

- [ ] **Com runner registrado, a instalação fica recolhida**
  Pré-requisitos e instalação aparecem fechados e a numeração dos passos seguintes continua certa: 3 no macOS e no Linux, 4 no Windows. Quem abre o bloco e troca de aba continua com ele aberto.

- [ ] **O instalador conclui sem pasta no `PATH`**
  Sem `~/.local/bin`, `~/bin` ou `$PNPM_HOME` no `PATH`, o comando vai para `~/.local/bin`, o código de saída é 0 e a saída traz a linha e o arquivo do shell em uso. Nenhum arquivo de shell é alterado. Depois de aplicar a linha, `agent-board-runner version` responde num terminal novo.

- [ ] **O instalador preserva o que já fazia**
  Com uma pasta conhecida no `PATH`, a saída é a mesma de antes. `--dir` continua valendo, um link antigo é trocado e um arquivo comum com o nome do comando continua sendo recusado, sem ser apagado.

- [ ] **`service install` confere o systemd antes de gravar**
  Sem systemd em execução, sem bus do usuário ou com systemd desligado no WSL, o comando termina com código 1 e uma mensagem própria de cada caso. Não sobra unit nem pasta criada por ele.

- [ ] **`doctor` avisa sem mudar o resultado**
  Falta de credencial do git, de ferramentas do sandbox, de systemd do usuário e Node do Windows no WSL aparecem como aviso. O código de saída continua dependendo só de Claude Code e login. Num Mac pronto, só aparece a linha de credencial encontrada.

- [ ] **A checagem de credencial não expõe nem trava**
  A senha devolvida pelo git não passa pela saída, por log nem pela memória do runner. Não há pergunta no terminal nem janela de senha aberta pelo git, e um helper que não responde é encerrado em 5 segundos com um aviso próprio.

- [ ] **Windows nativo recusa sem deixar rastro**
  `install-bin`, `register`, `start`, `service`, `list` e `doctor` terminam com código 1 e a mensagem que manda usar o WSL2. Nenhum arquivo ou pasta é criado, lido ou convertido. `version` continua respondendo.

- [ ] **Problemas comuns completos e na aba certa**
  Os 7 problemas comuns aparecem nas três abas, os 4 do Linux só no Linux e os 6 do Windows só no Windows, com "fora do WSL" em primeiro. Cada um tem sintoma, causa e comando com botão de copiar. A exceção é o código vencido, que manda usar "Gerar código".

- [ ] **Comandos no meio do texto têm formatação de código**
  No passo a passo, nos problemas comuns e nas mensagens de saúde da lista de runners, nenhum comando aparece como texto corrido e nenhuma crase aparece crua. O tradutor do navegador não altera os comandos.

- [ ] **Sem rolagem horizontal a 390 px**
  A largura do documento fica em 390 px com e sem runner, nas três abas, com o bloco de instalação e todos os problemas abertos. Comandos longos rolam ou quebram dentro do próprio bloco.

- [ ] **Documentação por sistema**
  O `docs/SETUP.md` descreve macOS, Linux e Windows pelo WSL2 e diz que o Windows nativo não é suportado. Os comandos são os mesmos da tela.

## 10. Blueprint

### Arquivos

```text
apps/runner/
  scripts/install-bin.mjs                 muda
  src/hostPlatform.ts                     novo
  src/machineNotices.ts                   novo
  src/service.ts                          muda
  src/cli.ts                              muda (main, doctor, USAGE, systemServiceDeps)
  __tests__/…                             seção 7
packages/internationalization/translations/apps/app/pages/common/boards.ts   muda
apps/app/
  shared/lib/machineSystem.ts             novo
  shared/lib/runnerGuide.ts               novo
  shared/lib/runnerCommands.ts            muda (URL e comando do clone)
  lib/server/machineSystem.ts             novo
  shared/components/ui/TextWithCode.tsx   novo
  B/(components)/RunnerRegistrationPanel.tsx   muda
  B/(components)/RunnerSystemGuide.tsx    novo
  B/(components)/RunnerProblems.tsx       novo
  B/(components)/RunnerList.tsx           muda (texto com código)
  B/(components)/BoardRunnersSection.tsx  muda (prop)
  B/(pages)/[id]/settings/page.tsx        muda (lê o sistema)
  B/(pages)/[id]/settings/BoardSettingsClient.tsx   muda (prop)
docs/SETUP.md                             muda (:622-700)
```

No `SETUP.md`, mudam a instalação por sistema, a linha do `doctor`, o serviço (checagem do systemd e WSL) e as citações a "Minhas credenciais" nesse trecho. `docs/PRE-PRODUCTION.md`, `docs/board/SCREENS.md` e o `AUDIT.md` não mudam aqui; fechar A39 e A41 no `AUDIT.md` é da auditoria de specs, depois do `/test`.

### Ordem de implementação

1. Runner: `hostPlatform.ts` e a recusa no Windows.
2. Runner: fallback do instalador.
3. Runner: systemd antes de gravar.
4. Runner: avisos do `doctor`, que usam os passos 1 e 3.
5. App: `TextWithCode` e as mensagens de saúde, com as crases no dicionário.
6. App: detecção do sistema, dados do guia, abas e problemas, com os textos novos.
7. `SETUP.md`, copiando os comandos já fechados em `runnerGuide.ts`.

### Commits sugeridos

| # | Commit |
|---|--------|
| 1 | `feat(runner): refuse native Windows before touching any file` |
| 2 | `fix(runner): install into ~/.local/bin when no known folder is on PATH` |
| 3 | `fix(runner): check the user systemd before writing the unit` |
| 4 | `feat(runner): warn about git credential, sandbox and systemd in doctor` |
| 5 | `feat(internationalization): add runner setup texts per system` |
| 6 | `feat(app): format inline commands in runner texts` |
| 7 | `feat(app): detect the viewer's system on the server` |
| 8 | `feat(app): split the runner setup into system tabs with common problems` |
| 9 | `docs: describe the runner setup per system` |
| 10 | `docs(features): preciso-que-voce-melhore-a-2` |

O dicionário é tipado e o app depende dele. O commit 5 acrescenta as chaves novas e mantém as antigas; a remoção das antigas vai num commit do pacote depois do 8, para cada ponto do histórico compilar. As crases do commit 5 só ficam formatadas a partir do 6.

### Env e infra

Nenhuma variável, índice, regra, bucket ou permissão. Cada máquina precisa de `git pull` e `install-bin` para receber as correções do runner, e nada obriga a atualizar. O passo de atualização já está na tela.

### Riscos e raio de impacto

| Risco | Contenção |
|-------|-----------|
| a checagem do systemd recusar uma máquina em que o serviço funcionava | `show` só falha quando o gerenciador não responde, e nesse caso o `daemon-reload` de hoje também falharia. Não medido em systemd real |
| a mensagem de recusa divergir entre `.ts` e `.mjs` | teste de igualdade |
| `git credential fill` abrir janela do Keychain | limite de 5 s; é o mesmo acesso que o clone já faz |
| outro consumidor de `RUNNER_SETUP_COMMANDS` quebrar | as chaves e os valores atuais não mudam |
| tela ficar longa | problemas fechados por padrão, instalação recolhida com runner |
| comandos de terceiros mudarem | link oficial onde existe; comandos num arquivo só |
| dois cards mexendo no mesmo painel | a spec já declara os três arquivos em `contends_on` |

## 11. Decisões tomadas sem você

`.claude/cycle-policy.md` cobre o respeito ao corte e as mudanças mínimas, e foi aplicado como limite. Nenhuma linha dele decide os pontos abaixo além das marcadas `policy`.

| # | Decisão | Alternativa descartada | Regra | Tipo |
|---|---------|------------------------|-------|------|
| 1 | Detectar o sistema no servidor e passar por prop | ler `navigator` no cliente, que troca a aba depois de carregar | `repo_pattern` | técnica |
| 2 | A aba escolhida não fica salva nem vai para a URL | guardar em `localStorage` ou `?system=` | `least_impact` | produto |
| 3 | Comandos de Linux para Ubuntu e Debian, com uma frase para as outras | uma variante por distribuição | `least_impact` | produto |
| 4 | Node pelo nvm e pnpm por `npm install -g pnpm@10` | `brew install node` e Corepack; o nvm serve aos três e não pede `sudo` | `least_impact` | produto |
| 5 | Ligar o GitHub pelo `gh`, que o `doctor` já confere | token pessoal ou Git Credential Manager | `repo_pattern` | produto |
| 6 | URL do clone como constante única no app | variável de ambiente | `least_impact` | técnica |
| 7 | `gh` e `git` por Homebrew no macOS | baixar instaladores de cada site | `least_impact` | produto |
| 8 | Sintoma visível com o item fechado | só o título, o que obriga a abrir um por um para achar a mensagem | `spec` | produto |
| 9 | Problemas do sistema antes dos comuns | ordem da tabela da spec; ela exige só o primeiro do Windows | `spec` | produto |
| 10 | "Código vencido" sem comando para copiar, apontando para "Gerar código" | inventar um comando; não há um que gere código | `least_impact` | produto |
| 11 | Recusa no Windows também em `list` | deixar `list` rodar; ele lê e converte o estado antigo | `least_impact` | produto |
| 12 | `doctor` no Windows sai com código 1 | código 0 com aviso; nada funciona ali | `repo_pattern` | técnica |
| 13 | Frase de recusa duplicada com teste de igualdade | converter o instalador para TypeScript | `repo_pattern` | técnica |
| 14 | Avisos do `doctor` fora de `RunnerHealth` | ampliar o contrato, o que a spec deixa fora | `spec` | técnica |
| 15 | Checar o systemd por `/run/systemd/system` e `systemctl --user show` | `is-system-running`, que falha em sistema degradado; só o `systemctl`, que não diferencia máquina sem systemd de sessão aberta com `su` | `least_impact` | técnica |
| 16 | Conferir a credencial só pelo código de saída | `git ls-remote`, que testa a validade mas usa rede e precisa de um repositório privado | `least_impact` | técnica |
| 17 | `TextWithCode` com crases no dicionário | partir cada frase em várias chaves, ou usar o interpretador de markdown | `least_impact` | técnica |
| 18 | Formatar também as mensagens de saúde da lista de runners | só o passo a passo; a lista está na mesma tela | `spec` | produto |
| 19 | Corrigir o A39 no gatilho do painel | mudar `buttonVariants` para todo o app, com efeito em outras telas | `policy` | técnica |
| 20 | Trocar "Minhas credenciais" por Configuração do board no `doctor` e no trecho alterado do `SETUP.md` | deixar o nome antigo ao lado de textos novos | `least_impact` | produto |
| 21 | No AppArmor, liberar só o `bwrap` | desligar a restrição do sistema inteiro | `spec` | técnica |

## 12. Perguntas em aberto

Nenhuma.

Duas notas sobre a spec, sem mudar o corte:

- A lista de problemas pede "comando que resolve" em todos. "Código vencido" é a exceção (decisão 10).
- O clone precisa do git, então a instalação começa pelo clone, mas os pré-requisitos vêm antes dela.

## 13. Referências não lidas

| Referência | Situação | Efeito |
|------------|----------|--------|
| README do nvm | acesso negado nesta sessão | `touch ~/.zshrc` no macOS não confirmado; o script veio da página da Microsoft |
| página de instalação do pnpm | acesso negado | `npm install -g pnpm@10` não confirmado lá |
| páginas de instalação e de credencial do GitHub CLI | acesso negado | flags conferidas no `--help` local; pacote testado no Ubuntu 24.04 |
| manuais do `loginctl` e do `sd_booted` | acesso negado | o linger segue o que o runner já sugere; `/run/systemd/system` não foi confirmado na página |
| mensagem de erro vista no Windows | não registrada no card | o primeiro problema da aba Windows usa a frase documentada |
