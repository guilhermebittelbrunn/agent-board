# Plano: runner como serviço da máquina e aviso de runner fora do ar

Spec de origem: [`spec.md`](../spec.md) (approved, esforço P, fase 3). Plano feito dentro de um `/cycle`
sem ninguém para responder: as decisões seguem `.claude/cycle-policy.md`, depois a spec, o padrão do repo e o menor
raio de impacto. Cada uma está em "Perguntas em aberto", com a alternativa descartada.

## Etapa 1: análise

### 1. Contexto

Hoje o runner é um processo num terminal aberto. Se a máquina reinicia ou o terminal fecha, as etapas disparadas
terminam com `no_runner` depois de 4 minutos (`RUNNER_CLAIM_GRACE_MS`, usado em
`apps/api/(shared)/lib/runner/runner-claim.ts:57-67`), e nada avisa quem disparou: a notificação `stage_failed`
não diz o motivo (`apps/api/(shared)/lib/board-notifications.ts:166-184`).

A entrega tem três partes, que são o corte de MVP da spec:

1. `agent-board-runner service install|uninstall|status` para um runner já registrado. No macOS grava um LaunchAgent
   do usuário; no Linux, uma unit `systemd --user`. Os dois com reinício automático e log na pasta do runner.
2. A seção de registro de runner em "Minhas credenciais" mostra o comando `agent-board-runner service install`.
3. Notificação nova, `runner_offline`, para quem disparou, quando uma etapa de card termina com `no_runner`. Ela leva
   o nome do runner esperado e o comando para subir de novo, deduplicada por board e janela de tempo.

Mais um conserto que o corte exige (achado A36 de `specs/reference/AUDIT.md:532-538`): o runner passa a tratar
`SIGTERM` como o primeiro Ctrl+C. A justificativa está na seção 1.2.

**Fora do escopo** (da spec, mantido): Windows; `doctor`; rotação dos `.jsonl`, do log do serviço e de `repos/`;
atualização automática. **Fora também, por decisão deste plano:** aviso de `no_runner` em run de descoberta (a
notificação `discovery_finished` continua como está); repassar flags do `start` (`--dangerously-skip-permissions`,
`--poll-interval`) para o serviço; um agendador que feche a run `no_runner` sem ninguém olhando o board (seção 1.3).

**Apps impactados:** `apps/runner`, `packages/sdk` (tipo), `apps/api`, `apps/app`, `packages/internationalization`.
`packages/kanban-contract` não muda. Sem env nova.

**Papel no board:** a notificação vai só para quem disparou a run, e só se essa pessoa ainda for membro ativo com
acesso ao repositório (o filtro `reachesBoard` de `board-notifications.ts:41-45` continua valendo). A tela de
credenciais é da pessoa e já existe; nada muda em guard.

#### 1.1 O que já existe e serve

| Peça | Onde | Uso neste plano |
|------|------|-----------------|
| Lock de pid por runner | `apps/runner/src/lock.ts:66-86`, `runnerHolder` em `:24-39` | `install` recusa um runner que já roda num terminal; `status` mostra o pid. Um reinício pelo gerenciador não duplica processo. |
| Limpeza de sobras na partida | `apps/runner/src/leftovers.ts:126-154` | Se o gerenciador matar o runner com `SIGKILL`, o próximo `start` mata o grupo do agente órfão e reporta a run. |
| Escolha de credencial | `apps/runner/src/credentials.ts:105-133` (`pickCredential`) | `--runner <id\|nome>` reaproveita a busca por id, prefixo ou nome. |
| Cópia instalada do runner | `apps/runner/scripts/install-bin.mjs:55-79`, `runnerVersion` em `cli.ts:221-230` | O serviço aponta para `<home>/app/src/cli.ts`, que não muda com troca de branch. A presença de `VERSION` distingue cópia instalada de checkout. |
| Abort gracioso | `cli.ts:342-357` + `supervisor.ts:83-97` (`stop` manda `SIGTERM` ao grupo e `SIGKILL` 10 s depois) | O mesmo caminho atende o `SIGTERM` do gerenciador. |
| `lastRun.endReason` gravado no fim de toda run de card | `apps/api/(shared)/repositories/run.repository.ts:571`, tipo em `packages/kanban-contract/src/run.ts:122-132` | Detecta `no_runner` em `notifyStageResult` sem mexer em `orchestrator.ts`. |
| Dedupe de notificação | `apps/api/(shared)/lib/notifications.ts:34-37` (id = `type_dedupeKey_userId`, `create` falha se existe) | A janela de tempo entra no `dedupeKey`. |
| Copy por tipo + nível + link | `apps/app/shared/lib/notifications.ts:24-35`, `:47-66`; dicionário em `translations/apps/app/shared/notifications.ts` | Tipo novo ganha nível `warning` e link para o card (cai no ramo de `cardSlug`). |
| Preferência por tipo | `packages/sdk/src/types/notification/notification.ts:82-110`, schema da API em `apps/api/(shared)/validation/account.schema.ts:15`, form em `AccountNotificationsForm.tsx:28-39` | Derivados de `NOTIFICATION_TYPES`; basta o tipo novo, o default e a ordem no form. |
| Comandos da tela de credenciais | `apps/app/shared/lib/runnerCommands.ts:6-11`, painel em `boards/(components)/RunnerRegistrationPanel.tsx` | Comando novo e um passo novo no painel. |

#### 1.2 `SIGTERM` (A36): entra no corte

O runner registra só `SIGINT` (`apps/runner/src/cli.ts:343-357`) e o agente roda em grupo de processos próprio
(`detached: true`, `apps/runner/src/supervisor.ts:70`). Sem handler, o Node encerra na hora com `SIGTERM`: nenhum
`exit` roda, a etapa não é reportada e o `claude` segue vivo com o token da run.

O corte desta spec torna isso caminho normal, não acidente:

- `service uninstall` para o serviço. No macOS é `launchctl bootout`, que manda `SIGTERM`; no Linux,
  `systemctl --user disable --now`, idem.
- `service install` sobre um serviço já instalado (o caminho de atualização) reinicia o processo pelo mesmo sinal.
- No macOS, o launchd só mata o grupo de processos do próprio job; o `claude` está noutro grupo e fica órfão. Com
  `bootout` não há reinício, então nem a limpeza de sobras do próximo `start` acontece.

Pela política ("defeito encontrado no caminho, corrija"), o conserto entra: `SIGTERM` usa o mesmo handler do
`SIGINT` (`createInterruptHandler`, `apps/runner/src/interrupt.ts:17-31`). O primeiro sinal aborta o polling e a etapa
em andamento é reportada como interrompida; um segundo sinal, depois de 1 s, chama `killAgentsNow()` e sai. A unit
do systemd usa `KillMode=mixed`, para o `SIGTERM` ir só ao runner e o `SIGKILL` final pegar o cgroup inteiro.
O plist e a unit dão 60 s de prazo de parada (`ExitTimeOut` e `TimeoutStopSec`), acima dos 10 s de
`DEFAULT_KILL_GRACE_MS` mais o `finish`.

#### 1.3 Limite que o plano não resolve: a run `no_runner` só fecha numa leitura do board

`findUnclaimed` só roda no `tick` (`orchestrator.ts:665-690`), e o `tick` só roda no começo de uma leitura do board
ou no `finish` de um runner (`apps/api/(shared)/lib/orchestrator/tick-safely.ts`, chamado pelas rotas de cards,
ciclos, descobertas e `runner/runs/[runId]/finish`). O board só relê enquanto a aba está visível
(`useListBoardCards.tsx:48-49`, `refetchIntervalInBackground: false`).

Consequência para o sinal de pronto "a notificação chega em até 5 minutos": vale quando alguém tem o board aberto
(o caso de quem acabou de disparar e ainda está na tela) ou quando outro runner da mesma pessoa termina algo no
board. Numa madrugada sem ninguém olhando, a run fica `running` até a próxima leitura, e a notificação nasce nesse
momento. A pendência já existe em `docs/PRE-PRODUCTION.md`, seção "Tempo limite de etapa sem ninguém olhando o
board", que diz: "Continua dependendo para um `run` que nenhum runner pegou". Este plano não cria agendador (seria
infra paga ou rota nova com segredo) e não reescreve essa entrada. O serviço resolve a causa (runner que não volta
depois de reiniciar); o aviso cobre o caso em que alguém está olhando ou volta ao board.

#### 1.4 Ambiente do serviço

Um LaunchAgent ou uma unit de usuário não herda o shell interativo: o `PATH` padrão do launchd é
`/usr/bin:/bin:/usr/sbin:/sbin`, e com isso nem `node` (o `bin/agent-board-runner` faz `exec node`) nem `claude` são
achados. Decisão, no modelo do `svc.sh` do runner do GitHub Actions, que grava o `PATH` do momento da instalação:

- `ProgramArguments`/`ExecStart` usam o caminho absoluto do Node que rodou o `install` (`process.execPath`) e chamam
  `cli.ts` direto, com as mesmas flags de `bin/agent-board-runner`.
- `PATH` do serviço = `process.env.PATH` do terminal que rodou o `install`. Assim `claude` e `git` resolvem como no
  terminal da pessoa.
- `HOME` é posto pelo próprio launchd e pelo systemd de usuário. `--home <home>` vai explícito nos argumentos.
- Login do `claude`: no macOS fica no Keychain, acessível a um LaunchAgent no domínio `gui/<uid>`; no Linux, em
  `~/.claude/`. Não dá para provar por teste automatizado; vira verificação manual (seção 8).
- Trocar a versão do Node (nvm) quebra o serviço até rodar `service install` de novo. O `status` imprime o caminho
  do Node gravado e avisa se ele não existe mais.

Pré-requisito manual no Linux: sem `loginctl enable-linger <usuário>`, a unit de usuário só sobe depois do login.
O `install` e o `status` leem `loginctl show-user <usuário> -p Linger` e, com `Linger=no`, imprimem o comando.
No macOS, LaunchAgent sobe no login do usuário; com FileVault, uma reinicialização espera o login de qualquer forma.

### 2. Dados (Firestore)

Nenhuma coleção ou campo novo. Leituras novas, só quando uma run de card termina com `no_runner`:

- `runRepository.findById(runId)` (herdado de `BaseRepository`, `base.repository.ts:144`) para `triggeredBy`;
- `runnerRepository.listByUser(userId)` (`runner.repository.ts:149-158`) para o nome do runner visto por último.

São duas leituras a mais por run `no_runner`, que já é um evento raro. Sem índice novo (`listByUser` já roda em
`executor-choice.ts:19`). A notificação usa a coleção existente com o dedupe por id.

### 3. Contrato `@repo/sdk`

Em `packages/sdk/src/types/notification/notification.ts`:

- `"runner_offline"` em `NOTIFICATION_TYPES`, logo depois de `"stage_failed"`;
- `NotificationParamsByType.runner_offline: CardParams & { runnerName: string | null }`;
- `DEFAULT_NOTIFICATION_PREFERENCES.runner_offline: true` (mesmo default de `stage_failed`).

Quem quebra: só consumidores que exigem `Record<NotificationType, …>` completo, todos listados nos pseudo-diffs:
`LEVELS` (`apps/app/shared/lib/notifications.ts:24`), dicionário `types` das notificações e das preferências.
`notificationCopy.test.ts:40-47` confere que todo tipo tem copy e vai falhar até o i18n entrar, o que é o esperado.
Preferências gravadas antes sem a chave leem o default (`resolveNotificationPreferences`, `:103-117`).

### 4. API

Nenhuma rota nova, nenhum `error.code` novo. Mudança só em `apps/api/(shared)/lib/board-notifications.ts`:

- `BoardNotificationDraft` ganha `recipientIds?: readonly string[]`. Em `emitBoardNotifications` (`:124`), o filtro
  passa a exigir também `draft.recipientIds?.includes(profile.id) ?? true`. A audiência (membro ativo com acesso)
  continua sendo calculada antes, então quem saiu do board não recebe.
- Função nova `runnerOfflineDraft` + constante `RUNNER_OFFLINE_NOTICE_WINDOW_MS = 6 h`.
- `notifyStageResult` (`:238-264`) ganha `now?: Date` opcional e, depois de ler o card, junta o draft de
  `runner_offline` aos de `stageResultDrafts` quando `card.lastRun?.id === runId` e
  `card.lastRun.endReason === "no_runner"`.

`orchestrator.ts` não muda: os dois pontos que fecham uma run com `no_runner` (`pumpBoard`, `orchestrator.ts:504-516`,
e `endRunsWithoutRunner`, `:654-678`) passam por `endRun` → `completeRun` → `notifyStageResult` (`:187-193`).
`stage_failed` (para todos os membros) continua saindo como hoje quando a etapa não tem nova tentativa;
`runner_offline` sai também quando há (`no_runner` é retentável, `kanban-contract/src/run.ts:54-60`), contido pela
janela de dedupe.

### 5. Front (`apps/app`)

- `apps/app/shared/lib/notifications.ts`: `LEVELS.runner_offline = "warning"`; em `displayParams`, `runnerName`
  ausente vira `copy.unknownRunner`. O link já cai no card pelo `cardSlug`.
- `AccountNotificationsForm.tsx:28-39`: `"runner_offline"` logo depois de `"stage_failed"` em `TYPE_ORDER`.
- `apps/app/shared/lib/runnerCommands.ts`: `RUNNER_SETUP_COMMANDS.service = "agent-board-runner service install"`.
- `RunnerRegistrationPanel.tsx`: um `SetupStep` novo entre `startStep` e `parallel`, com `RunnerCommandLine` do
  comando novo. Nenhum estado, hook ou query novo; o componente já é client.

### 6. i18n (pt-br)

Árvore no blueprint (seção 10.5). Três arquivos: notificações (`shared/notifications.ts`), preferências da conta
(`pages/common/account.ts`) e o painel de registro (`pages/common/boards.ts`, bloco `credentials.register`).
`boards.ts` já tem edições não commitadas de outra feature nas linhas ~250 e ~650; a deste plano é só a inserção do
bloco `service` perto da linha 1222. Sem `apiErrors` novo.

### 7. Autorização e segurança

- Destinatário vem do `triggeredBy` gravado pelo servidor na run, nunca de entrada do cliente.
- A notificação leva o nome do runner, nunca id completo nem token.
- O plist e a unit não levam token: o `start` lê a credencial de `<home>/runners/<id>.json` (0600), como hoje. O
  `PATH` gravado é o do usuário; nada sensível. O arquivo de log fica em `<home>/logs/` (pasta 0700,
  `config.ts:34-36`).
- O plist vai para `~/Library/LaunchAgents/` (0644, exigência do launchd) e a unit para
  `${XDG_CONFIG_HOME:-~/.config}/systemd/user/`. Sem `sudo` em nenhum dos dois.
- `SIGTERM` gracioso impede o `claude` órfão com token válido descrito no A36.

### 8. Testes

| Nível | Arquivo | Prova |
|-------|---------|-------|
| Unit puro | `apps/runner/__tests__/service.test.ts` (novo) | `launchAgentPlist` e `systemdUserUnit` geram label, argumentos, `PATH`, log, `KeepAlive`/`Restart=always`, `KillMode=mixed`, prazos de 60 s; escapam `&`, `<` no XML e `%` e espaços no `ExecStart`. Nomes `agent-board-runner.<curto>` e `agent-board-runner-<curto>.service`. |
| Unit com `exec` e `fs` injetados | mesmo arquivo | `installService` no darwin escreve o plist e chama `bootout` (falha tolerada) e `bootstrap gui/<uid>`; no linux, `daemon-reload`, `enable` e `restart`; `uninstall` chama `bootout`/`disable --now` e apaga o arquivo; `status` reporta "não instalado", "instalado e carregado", Node ausente e `Linger=no`. Recusas: `win32`, rodando do checkout, runner rodando em terminal, mais de um runner sem `--runner`, `--runner` inexistente. |
| Unit | `apps/runner/__tests__/cli.test.ts` | `parseArgs(["service","install","--runner","abc"])`, subcomando ausente ou desconhecido vira erro de uso. |
| Processo (já é o padrão do arquivo) | `apps/runner/__tests__/cli.test.ts` | `start` contra um servidor HTTP local que responde `{ job: null }`; `SIGTERM` no filho; sai com 0 e imprime "encerrando". Prova o handler real, que um unit do `createInterruptHandler` não prova. Sem emulador. |
| Unit com `vi.mock` | `apps/api/__tests__/boardNotifications.test.ts` | Card com `lastRun.endReason = "no_runner"` gera `runner_offline` só para `triggeredBy`, com `runnerName` do runner de `lastSeenAt` mais recente (ou `null` sem runner); `dedupeKey` igual dentro da janela e diferente na seguinte; outros `endReason` não leem run nem runner; quem disparou e saiu do board não recebe; preferência desligada não recebe. Mock de `run.repository` passa a ter `findById` e entra mock de `runner.repository`. |
| Unit | `apps/app/__tests__/notificationCopy.test.ts` | Copy, nível `warning`, link para o card, `runnerName` nulo cai no texto genérico. |
| Componente | `apps/app/__tests__/runnerRegistrationPanel.test.tsx` | O passo mostra `agent-board-runner service install`. |
| Componente | `apps/app/__tests__/accountNotificationsForm.test.tsx` | Ajustar contagem/ordem se o teste fixar a lista. |

Nenhum teste exige emulador nem instala serviço de verdade na máquina de CI.

### 8.1 O que o `/test` vai percorrer

- **Credenciais**: abrir "Minhas credenciais" de um board seedado, desktop e mobile (390 px), claro e escuro. O passo
  novo aparece entre "Deixar buscando trabalho" e "Mais de uma etapa", com o comando copiável e sem rolagem
  horizontal no mobile. Com runner registrado, o passo fica fora do bloco recolhido de primeira vez.
- **Notificação**: no emulador, disparar uma etapa sem runner rodando, manter o board aberto e esperar 4 minutos
  (ou usar a fixture que envelhece `startedAt`, se houver). O card termina "Falhou", o sino mostra "Runner fora do
  ar" com o nome do runner, nível de alerta, e o clique leva ao card. Disparar de novo na mesma janela não cria
  segunda notificação para essa pessoa. Em "Conta > Notificações", o switch novo aparece logo depois de "Etapa
  falhou" e desligado impede a notificação.
- **CLI, sem browser**: `service install` numa máquina macOS de dev com runner registrado no emulador,
  `launchctl print gui/$(id -u)/agent-board-runner.<curto>` mostra o job rodando, o board mostra o runner online,
  `service status` mostra pid e log, `service uninstall` tira o job e o runner reporta a etapa em andamento como
  interrompida (sem processo `claude` sobrando em `ps`).
- 🔒 **Não verificável sem a máquina real**: reiniciar o computador e ver o runner online sem abrir terminal;
  systemd de usuário com linger (sem Linux disponível). Ficam como "não verificado", não reprovam.

## Etapa 2: blueprint

### 10.1 Runner: `apps/runner/src/service.ts` (novo)

```ts
export type ServicePlatform = "darwin" | "linux";

export type ServiceSpec = {
    platform: ServicePlatform;
    runnerId: string;
    runnerName: string;
    home: string;
    nodePath: string;          // process.execPath no install
    cliPath: string;           // <home>/app/src/cli.ts da cópia instalada
    pathEnv: string;           // process.env.PATH no install
    logFile: string;           // <home>/logs/service-<curto>.log
};

export const SERVICE_STOP_TIMEOUT_S = 60;
export const SERVICE_RESTART_DELAY_S = 60;
const NODE_FLAGS = ["--experimental-strip-types", "--disable-warning=ExperimentalWarning"];

export const serviceLabel = (runnerId: string) => `agent-board-runner.${shortRunnerId(runnerId)}`;
export const systemdUnitName = (runnerId: string) => `agent-board-runner-${shortRunnerId(runnerId)}.service`;

export function serviceProgram(spec: ServiceSpec): string[] {
    return [spec.nodePath, ...NODE_FLAGS, spec.cliPath, "start", "--runner", spec.runnerId, "--home", spec.home];
}

export function launchAgentPlist(spec: ServiceSpec): string;   // texto do plist, valores com escape XML
export function systemdUserUnit(spec: ServiceSpec): string;    // texto da unit, ExecStart com aspas e %% escapado
export function serviceFile(spec, env, homedir): string;       // ~/Library/LaunchAgents/<label>.plist | <xdg>/systemd/user/<unit>

export type ServiceDeps = {
    exec: (file: string, args: string[]) => Promise<{ code: number; stdout: string; stderr: string }>;
    writeFile, rm, exists, mkdir;   // node:fs/promises injetáveis
    uid: number;
    user: string;
};

export async function installService(spec: ServiceSpec, deps: ServiceDeps): Promise<ServiceReport>;
export async function uninstallService(spec: Pick<ServiceSpec, "platform" | "runnerId">, deps): Promise<ServiceReport>;
export async function serviceStatus(spec, deps): Promise<ServiceReport>;
```

Plist gerado (macOS):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key><string>agent-board-runner.a1b2c3</string>
    <key>ProgramArguments</key>
    <array>
        <string>/Users/x/.nvm/versions/node/v22.12.0/bin/node</string>
        <string>--experimental-strip-types</string>
        <string>--disable-warning=ExperimentalWarning</string>
        <string>/Users/x/.agent-board-runner/app/src/cli.ts</string>
        <string>start</string>
        <string>--runner</string><string>a1b2c3…</string>
        <string>--home</string><string>/Users/x/.agent-board-runner</string>
    </array>
    <key>WorkingDirectory</key><string>/Users/x/.agent-board-runner</string>
    <key>EnvironmentVariables</key>
    <dict><key>PATH</key><string>…PATH do install…</string></dict>
    <key>RunAtLoad</key><true/>
    <key>KeepAlive</key><true/>
    <key>ThrottleInterval</key><integer>60</integer>
    <key>ExitTimeOut</key><integer>60</integer>
    <key>StandardOutPath</key><string>/Users/x/.agent-board-runner/logs/service-a1b2c3.log</string>
    <key>StandardErrorPath</key><string>/Users/x/.agent-board-runner/logs/service-a1b2c3.log</string>
</dict>
</plist>
```

Unit gerada (Linux):

```ini
[Unit]
Description=agent-board runner macbook (a1b2c3)

[Service]
Type=simple
WorkingDirectory=/home/x/.agent-board-runner
Environment="PATH=…PATH do install…"
ExecStart="/home/x/.nvm/…/node" --experimental-strip-types --disable-warning=ExperimentalWarning "/home/x/.agent-board-runner/app/src/cli.ts" start --runner a1b2c3… --home "/home/x/.agent-board-runner"
Restart=always
RestartSec=60
KillMode=mixed
TimeoutStopSec=60
StandardOutput=append:/home/x/.agent-board-runner/logs/service-a1b2c3.log
StandardError=append:/home/x/.agent-board-runner/logs/service-a1b2c3.log

[Install]
WantedBy=default.target
```

Comandos do sistema, por operação:

| Operação | macOS | Linux |
|----------|-------|-------|
| install | grava plist; `launchctl bootout gui/<uid>/<label>` (falha ignorada); `launchctl bootstrap gui/<uid> <plist>` | grava unit; `systemctl --user daemon-reload`; `systemctl --user enable <unit>`; `systemctl --user restart <unit>`; lê `loginctl show-user <user> -p Linger` |
| uninstall | `launchctl bootout gui/<uid>/<label>` (falha ignorada); apaga plist | `systemctl --user disable --now <unit>` (falha ignorada); apaga unit; `daemon-reload` |
| status | arquivo existe?; `launchctl print gui/<uid>/<label>` código 0 = carregado | arquivo existe?; `systemctl --user is-active <unit>`; linger |

Em todos: `runnerHolder(home, runnerId)` dá o pid, e o caminho do log é impresso.

`KeepAlive=true` com `ThrottleInterval=60` e `Restart=always` com `RestartSec=60`: um token recusado faz o runner sair
com 1 e voltar no máximo uma vez por minuto, abaixo do polling ocioso de 2 minutos (`poll.ts:12-14`). Um runner
revogado tem a credencial apagada no primeiro `start` (`cli.ts:372-378`), e os seguintes saem sem rede.

### 10.2 Runner: `apps/runner/src/cli.ts`

```diff
 export type ParsedArgs =
     | StartOptions
     | RegisterOptions
     | ListOptions
+    | ServiceOptions
     | { command: "version" }
     | { command: "error"; message: string };

+export type ServiceOptions = {
+    command: "service";
+    action: "install" | "uninstall" | "status";
+    home: string;
+    /** Id, prefixo ou nome; obrigatório quando a máquina tem mais de um runner (exceto em status). */
+    runner: string | null;
+};

 export const USAGE = [
     ...
     "  agent-board-runner list [--home <dir>]",
+    "  agent-board-runner service install|uninstall|status [--runner <id|nome>] [--home <dir>]",
     "  agent-board-runner version",
     "",
     "Cada register adiciona um runner nesta máquina; cada start, num terminal novo, roda o próximo livre.",
+    "service install deixa um runner rodando como serviço do sistema (launchd no macOS, systemd no Linux).",
 ].join("\n");

 // parseArgs
+    if (command === "service") {
+        const [action] = positional;
+        if (action !== "install" && action !== "uninstall" && action !== "status") {
+            return error("use service install, service uninstall ou service status");
+        }
+        return { command: "service", action, home, runner: flags.text("--runner") ?? null };
+    }

 // start()
-    process.on(
-        "SIGINT",
-        createInterruptHandler({ ... })
-    );
+    const onInterrupt = createInterruptHandler({ ... mesmo corpo ... });
+    process.on("SIGINT", onInterrupt);
+    // launchd e systemd param o serviço com SIGTERM; sem isto o agente, em outro grupo de processos, sobrevive com o token da run.
+    process.on("SIGTERM", onInterrupt);

+async function service(options: ServiceOptions): Promise<number> {
+    // 1. plataforma: darwin | linux; outra → "service só existe no macOS e no Linux", 1
+    // 2. install/uninstall: credencial por pickServiceCredential (um runner → ele; vários sem --runner → recusa
+    //    "informe --runner <id|nome>"; reaproveita pickCredential com wanted)
+    // 3. install: recusa se rodando do checkout (sem VERSION ao lado de src/):
+    //    "instale o comando com pnpm --filter runner install-bin e rode agent-board-runner service install"
+    // 4. install: recusa se runnerHolder != null: "pare o start desse runner no terminal antes"
+    // 5. chama installService/uninstallService/serviceStatus com deps reais (execFile, fs/promises)
+    // 6. imprime o relatório com say(); status sem --runner lista todos os runners da pasta
+}

 // main()
+    if (parsed.command === "service") {
+        return service(parsed);
+    }
```

Mensagens de saída do CLI (pt-br, no estilo das existentes; o CLI não usa o dicionário do app, como hoje):

- install ok: `serviço agent-board-runner.a1b2c3 instalado para macbook (id a1b2c3); log em <arquivo>. Ele sobe sozinho no login e volta se cair.`
- Linux sem linger: `para o serviço subir sem login, rode uma vez: loginctl enable-linger <usuário>`
- reinstalação: `serviço já existia; reiniciado com esta versão`
- uninstall ok: `serviço agent-board-runner.a1b2c3 removido; uma etapa em andamento foi reportada como interrompida`
- status: `macbook (id a1b2c3) · serviço instalado · carregado · rodando (pid 123) · log <arquivo>` ou `· sem serviço`
- Node ausente: `o Node gravado no serviço (<caminho>) não existe mais; rode agent-board-runner service install de novo`

O `status` extrai o Node do arquivo gravado com uma leitura simples (primeira `<string>` de `ProgramArguments` ou
primeiro token de `ExecStart`), coberta por teste.

### 10.3 SDK

```diff
 export const NOTIFICATION_TYPES = [
     "stage_failed",
+    "runner_offline",
     "stage_finished",
 ...
 export type NotificationParamsByType = {
     stage_failed: CardParams;
+    /** `runnerName`: o runner de quem disparou visto por último; `null` quando a pessoa não tem runner. */
+    runner_offline: CardParams & { runnerName: string | null };
 ...
 export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
     stage_failed: true,
+    runner_offline: true,
```

### 10.4 API: `apps/api/(shared)/lib/board-notifications.ts`

```diff
+import type { RunnerRecord } from "@/(shared)/mappers/runner.mapper";
+import { runRepository } from "@/(shared)/repositories/run.repository";
+import { runnerRepository } from "@/(shared)/repositories/runner.repository";

 export type BoardNotificationDraft = {
     type: NotificationType;
     dedupeKey: string;
     card?: NotifiedCard;
     params?: Record<string, NotificationParamValue>;
+    /** Só estes membros, quando presente; a audiência do board e as preferências continuam valendo. */
+    recipientIds?: readonly string[];
 };

-            .filter((profile) => preferences.get(profile.id)?.[draft.type])
+            .filter(
+                (profile) =>
+                    (draft.recipientIds?.includes(profile.id) ?? true) &&
+                    preferences.get(profile.id)?.[draft.type]
+            )

+/** Uma etapa sem runner por janela, por board e pessoa: um ciclo parado de madrugada não vira uma notificação por etapa. */
+export const RUNNER_OFFLINE_NOTICE_WINDOW_MS = 6 * 60 * 60 * 1000;
+
+export const runnerOfflineDedupeKey = (boardId: string, now: Date): string =>
+    `${boardId}_${Math.floor(now.getTime() / RUNNER_OFFLINE_NOTICE_WINDOW_MS)}`;
+
+const lastSeenRunner = (runners: RunnerRecord[]): RunnerRecord | null =>
+    runners.reduce<RunnerRecord | null>(
+        (latest, runner) => (latest === null || runner.lastSeenAt > latest.lastSeenAt ? runner : latest),
+        null
+    );
+
+async function runnerOfflineDraft(input: {
+    board: Pick<BoardDTO, "id">;
+    card: NotifiedCard & Pick<CardRecord, "lastRun">;
+    runId: string;
+    now: Date;
+}): Promise<BoardNotificationDraft | null> {
+    const { lastRun } = input.card;
+    if (lastRun?.id !== input.runId || lastRun.endReason !== "no_runner") {
+        return null;
+    }
+    const run = await runRepository.findById(input.runId);
+    if (run === null) {
+        return null;
+    }
+    const runner = lastSeenRunner(await runnerRepository.listByUser(run.triggeredBy.userId));
+    return {
+        type: "runner_offline",
+        dedupeKey: runnerOfflineDedupeKey(input.board.id, input.now),
+        card: { ...input.card, stageKey: lastRun.stageKey },
+        recipientIds: [run.triggeredBy.userId],
+        params: { runnerName: runner?.name ?? null },
+    };
+}

 export function notifyStageResult(input: {
     ...
+    now?: Date;
 }): Promise<void> {
     return quietly("stage_finished", async () => {
+        const now = input.now ?? new Date();
         const card = await cardRepository.findById(input.result.cardId);
         if (card === null) {
             return;
         }
-        await emitBoardNotifications(input.board, stageResultDrafts({ ... }));
+        const offline = await runnerOfflineDraft({ board: input.board, card, runId: input.runId, now });
+        await emitBoardNotifications(
+            input.board,
+            [...stageResultDrafts({ ... }), ...(offline ? [offline] : [])],
+            now
+        );
     });
 }
```

Exemplo do documento gravado (formato existente da coleção de notificações):

```json
{
  "userId": "u_trigger",
  "type": "runner_offline",
  "params": {
    "cardSlug": "login", "cardTitle": "Login pelo GitHub", "stageKey": "develop",
    "stageTitle": "Desenvolvimento", "runnerName": "macbook",
    "boardId": "b1", "boardName": "agent-board"
  },
  "readAt": null
}
```

Id do documento: `runner_offline_b1_<janela>_u_trigger`.

### 10.5 App e i18n

`apps/app/shared/lib/notifications.ts`:

```diff
 const LEVELS: Record<NotificationType, NotificationLevel> = {
     stage_failed: "error",
+    runner_offline: "warning",
 ...
     return {
         ...params,
         stageTitle: textParam(params, "stageTitle") ?? copy.unknownStage,
         toStageTitle: textParam(params, "toStageTitle") ?? laneTitle,
+        runnerName: textParam(params, "runnerName") ?? copy.unknownRunner,
     };
```

`apps/app/shared/lib/runnerCommands.ts`:

```diff
     start: "agent-board-runner start",
+    service: "agent-board-runner service install",
     list: "agent-board-runner list",
```

`RunnerRegistrationPanel.tsx`, depois do `SetupStep` de `startStep`:

```tsx
<SetupStep title={registerCopy.service.title} why={registerCopy.service.why}>
    <RunnerCommandLine boardsDictionary={boardsDictionary} command={RUNNER_SETUP_COMMANDS.service} />
</SetupStep>
```

`AccountNotificationsForm.tsx`: `"runner_offline"` depois de `"stage_failed"` em `TYPE_ORDER`.

Chaves novas (pt-br):

```ts
// translations/apps/app/shared/notifications.ts → types
runner_offline: {
    title: "Runner fora do ar",
    body: "{cardTitle} esperou um runner em {stageTitle} e nenhum seu estava online, no board {boardName}. Suba {runnerName} com agent-board-runner start, ou deixe ele como serviço com agent-board-runner service install.",
},
// mesmo arquivo, ao lado de unknownStage
unknownRunner: "o seu runner",

// translations/apps/app/pages/common/account.ts → notifications.types
runner_offline: {
    label: "Runner fora do ar",
    description: "Uma etapa que você disparou ficou sem runner para rodar.",
},

// translations/apps/app/pages/common/boards.ts → credentials.register (entre startStep e parallel)
service: {
    title: "Deixar rodando sozinho (opcional)",
    why: "Instala o runner como serviço do sistema: launchd no macOS, systemd no Linux. Ele sobe sozinho quando você entra na máquina e volta se cair, sem terminal aberto. Com mais de um runner, rode uma vez para cada um com --runner <id>. No Linux, para subir antes do login, rode também loginctl enable-linger.",
},
```

`update.why` em `boards.ts` ganha a frase "Runner instalado como serviço: rode agent-board-runner service install de
novo para ele pegar a versão nova." (edição na mesma região, linha ~1226).

### 10.6 Documentação

`docs/SETUP.md`, seção do runner (linhas ~583-595): no bloco de comandos, a linha
`agent-board-runner service install   # deixa este runner como serviço (launchd/systemd)` e um parágrafo depois do
bloco com `status`/`uninstall`, o arquivo de log, o `PATH` gravado no install, o `loginctl enable-linger` no Linux e
a nota de que um Node trocado pede `service install` de novo. O arquivo já tem edições não commitadas de outras
features nas linhas ~271 e ~340; esta mexe só na seção do runner. `docs/PRE-PRODUCTION.md` e `docs/board/*.md` não
mudam.

### 10.7 Lista fechada de arquivos

| Arquivo | Novo/alterado | Já editado por outra feature no working tree? |
|---------|---------------|-----------------------------------------------|
| `packages/sdk/src/types/notification/notification.ts` | alterado | não |
| `apps/api/(shared)/lib/board-notifications.ts` | alterado | não |
| `apps/api/__tests__/boardNotifications.test.ts` | alterado | não |
| `apps/runner/src/service.ts` | novo | não |
| `apps/runner/src/cli.ts` | alterado | não |
| `apps/runner/__tests__/service.test.ts` | novo | não |
| `apps/runner/__tests__/cli.test.ts` | alterado | não |
| `apps/app/shared/lib/notifications.ts` | alterado | não |
| `apps/app/shared/lib/runnerCommands.ts` | alterado | não |
| `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerRegistrationPanel.tsx` | alterado | não |
| `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountNotificationsForm.tsx` | alterado | não |
| `apps/app/__tests__/notificationCopy.test.ts` | alterado | não |
| `apps/app/__tests__/runnerRegistrationPanel.test.tsx` | alterado | não |
| `apps/app/__tests__/accountNotificationsForm.test.tsx` | alterado se fixar a lista | não |
| `packages/internationalization/translations/apps/app/shared/notifications.ts` | alterado | não |
| `packages/internationalization/translations/apps/app/pages/common/account.ts` | alterado | não |
| `packages/internationalization/translations/apps/app/pages/common/boards.ts` | alterado, só `credentials.register` | **sim** (linhas ~250 e ~650; esta feature fica perto de ~1218-1230) |
| `docs/SETUP.md` | alterado, só a seção do runner | **sim** (linhas ~271 e ~340) |

Fora da lista, de propósito: `orchestrator.ts`, `runner-claim.ts`, `runner.repository.ts`, `run.repository.ts`
(só leitura de métodos existentes), `session.ts`, `run-job.ts`, `job.ts`, `supervisor.ts`, `kanban-contract`.

### 10.8 Ordem de implementação e de commit

1. `feat(sdk): add the runner offline notification type`
2. `feat(api): notify whoever triggered a stage that ended without a runner` (+ teste)
3. `fix(runner): stop gracefully on SIGTERM` (+ teste de processo)
4. `feat(runner): install the runner as a launchd or systemd user service` (`service.ts`, `cli.ts`, testes)
5. `feat(app): show the runner offline notice and the service command` (notifications, form, painel, testes)
6. `feat(internationalization): copy for the runner service and offline notice`
7. `docs: runner service setup` (`docs/SETUP.md`)
8. `docs(features): runner-service`

Os commits 6 e 7 tocam arquivos com mudanças de outras features: o `/review` precisa de `git add -p` neles, ou
commitar depois das outras features. Os commits 1, 5 e 6 dependem um do outro para o `typecheck` e o
`notificationCopy.test.ts` passarem; entre eles a suíte do app fica vermelha, o que o plano aceita pela ordem
canônica SDK → API → app → i18n.

### 10.9 Env e pré-requisitos manuais

Nenhuma env nova, nenhuma infra de produção. Pré-requisitos por máquina, que a pessoa faz uma vez:

- Rodar `pnpm --filter runner install-bin` depois do merge (a cópia instalada não tem `service`).
- No Linux: `loginctl enable-linger <usuário>` para o serviço subir sem login.
- Depois de trocar de Node ou reinstalar o runner: `agent-board-runner service install` de novo.
- Teste de reinicialização real da máquina (sinal de pronto 1): manual, fica como "não verificado" no `/test`.

A pendência de agendador para fechar `no_runner` sem ninguém olhando o board já está em `docs/PRE-PRODUCTION.md`
("Tempo limite de etapa sem ninguém olhando o board") e não ganha entrada nova.

## Perguntas em aberto

Todas foram decididas sem perguntar, pela escada do `/cycle`.

1. **Quem recebe `runner_offline`?** Opções: (a) só quem disparou; (b) quem disparou, e todos os membros quando a
   etapa veio de ciclo agendado (recomendação da spec); (c) todos os membros. **Adotada: (a).** A premissa de (b) não
   existe no código: ciclo não tem agendamento, é iniciado por uma pessoa (`startedBy`, `orchestrator/cycle.ts:132`),
   e as runs dele saem com `triggeredBy` dessa pessoa (`run.repository.ts:552`). Além disso, só o runner de quem
   disparou pega a run (`runner-claim.ts:44`), então avisar outro membro não dá a ele nada para fazer. Revisitar
   quando a `cycle-schedule` existir.
2. **Janela de dedupe.** Opções: 1 h, 6 h, 24 h. **Adotada: 6 h**, em balde fixo (`floor(now / 6 h)`). Uma noite
   gera uma ou duas notificações por board em vez de uma por etapa. Duas notificações podem sair com minutos de
   diferença na virada do balde; aceito por ser o caminho de dedupe que já existe (id do documento) e sem leitura
   extra.
3. **`stage_failed` continua junto?** Opções: manter as duas; trocar `stage_failed` por `runner_offline` quando o motivo
   é `no_runner`. **Adotada: manter**, menor raio. `stage_failed` vai para todos os membros e não diz o motivo; trocar
   tiraria o aviso dos outros membros.
4. **`SIGTERM` (A36) entra?** **Sim**, seção 1.2: `service uninstall` e a reinstalação mandam `SIGTERM` pelo
   próprio corte, e no macOS o `claude` ficaria órfão com token válido. Política: defeito no caminho, corrija.
   Descartado: deixar para outra tarefa, porque o comando novo produziria o defeito em toda desinstalação.
5. **Como o serviço acha Node, `claude` e `git`.** Opções: (a) gravar `process.execPath` e o `PATH` do install, como o
   `svc.sh` do GitHub Actions; (b) rodar via shell de login (`/bin/zsh -lc`); (c) pedir caminhos por flag.
   **Adotada: (a).** (b) depende do shell e dos dotfiles da pessoa e falha calado; (c) é mais trabalho para quem
   instala.
6. **Escopo do aviso: descobertas.** Uma descoberta também termina `no_runner` (`completeDiscoveryRun`, `orchestrator.ts:211-240`), mas a spec
   fala de etapa e `discovery_finished` já avisa o fim. **Adotada: só runs de card.**
7. **Runner já rodando num terminal no `install`.** Opções: recusar; instalar mesmo assim (o serviço entraria em loop
   de "já está rodando"). **Adotada: recusar** com a instrução de parar o terminal antes.
8. **Vários runners sem `--runner`.** Opções: instalar todos; o mais antigo livre (regra do `start`); recusar.
   **Adotada: recusar** e pedir `--runner`. Instalar o "próximo livre" num serviço deixaria o par serviço/runner
   imprevisível entre reinicializações.
9. **Notificação nasce só na próxima leitura do board** (seção 1.3). Opções: aceitar no corte; fazer o sino rodar o
   `tick` dos boards da pessoa; agendador externo. **Adotada: aceitar.** O sino roda a cada 60 s em qualquer tela
   (`apps/app/shared/lib/notifications.ts:12`) e multiplicaria leituras do Firestore, que já estourou cota por polling;
   agendador é infra paga e já está em `PRE-PRODUCTION.md`. O sinal de pronto "em até 5 minutos" só vale com o board
   aberto, e o `/test` deve medir nessa condição.
10. **Flags do `start` no serviço** (`--dangerously-skip-permissions`, `--poll-interval`, `--api`). **Adotada: fora do
    corte.** O serviço roda o `start` padrão (`acceptEdits`); repassar flags fica para quando houver uso.

## Referências não lidas

- [Configuring the self-hosted runner application as a service](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/configure-the-application),
  citada pela spec. Não foi aberta nesta análise; o resumo da spec (launchd sem `sudo`, systemd, modelos de plist e
  unit no pacote) bastou para a decisão 5.
