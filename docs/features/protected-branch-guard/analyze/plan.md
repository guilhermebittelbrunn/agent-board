# Plano: Bloqueio de branch protegida aplicado pelo runner

- Spec: [`spec.md`](../spec.md) (aprovada; o corte de MVP dela é a decisão de produto).
- Rodada: `/analyze` dentro de um `/cycle` autônomo. As decisões que seriam perguntas estão em "Perguntas em aberto", com a opção adotada.
- Apps: `apps/runner` (quase tudo), `apps/api` (uma linha no job do claim), `packages/kanban-contract` (um campo no tipo). Sem `apps/app`, sem SDK, sem i18n.

## Etapa 1 — Análise

### 1. Contexto e objetivo

A rede de segurança contra commit e envio em branch protegida existe só neste repositório:
`.claude/hooks/block-protected-branch-write.sh:9` tem a lista fixa `^(main|master|production|production-backup)$`
e é ligada por `.claude/settings.json:45-56`. O kit não instala hook nenhum (`kit/apply.mjs:13-18`). Numa sessão do
runner sobre um repositório importado, sobram duas proteções:

- a lista de ferramentas liberadas, que o runner soma ao `permissions.allow` do repositório
  (`apps/runner/src/session.ts:135-137`). Um repositório que libera `Bash(git push:*)` abre a porta;
- nada, no modo `skip` (`session.ts:132-133`, `--dangerously-skip-permissions`).

Objetivo: em toda sessão do runner, em qualquer repositório e em qualquer modo de permissão, recusar commit com
HEAD numa branch protegida, envio cujo destino é protegido e envio forçado, usando a lista `protectedBranches`
do `board.yml` daquele board. Cada recusa aparece no card.

### 2. Corte de MVP (da spec, sem mudança)

1. O job do claim leva `protectedBranches`; o runner gera a configuração do hook e a passa em todos os modos, `skip` incluso.
2. O hook recusa commit com HEAD protegido, envio para destino protegido e envio forçado, com um motivo que o agente lê.
3. Cada recusa vira `post_update` no card.

### 3. Fora de escopo

- Instalar o hook no repositório pelo kit, para uso interativo (fica com `kit-updates`).
- Conferir ruleset do GitHub na importação (exige permissão de administração no App).
- Recusar `git reset --hard`, `git rebase` ou reescrita de histórico (pergunta da própria spec; recomendação dela: não no MVP).
- Fechar o comando para variações que a análise de texto não pega: alias do git, `sh -c "..."`, `cd main-clone && git commit`, variáveis de ambiente como `GIT_DIR`. O hook é rede de segurança; o ruleset do GitHub continua sendo a proteção do lado do servidor.
- Trocar o hook deste repositório (`.claude/hooks/block-protected-branch-write.sh`) pelo novo. Nas sessões do runner sobre este repositório os dois rodam e negam as mesmas coisas.

### 4. Evidência do mecanismo (`--settings` + hook)

Consultado em 2026-12-02 na documentação do Claude Code (https://code.claude.com/docs/en/hooks e
https://code.claude.com/docs/en/settings):

- "Hook entries merge across settings levels rather than replacing each other" e "its matching hooks run in parallel". A página cita user, project e local; não cita `--settings` pelo nome. A página de settings diz que `--settings` "overrides the same key in your project and user settings files", o que deixa em aberto se a chave `hooks` inteira é substituída.
- A negação de um PreToolUse é `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"..."}}` no stdout; "Claude Code reads the JSON decision, blocks the tool call, and shows Claude the reason".
- `disableAllHooks: true` no settings do projeto desliga hooks fora do nível gerenciado. A documentação não diz se isso alcança um hook vindo de `--settings`.
- Não confirmado na documentação: se a negação de um PreToolUse vale com `--dangerously-skip-permissions`.

Os dois pontos não confirmados viram o **passo 0 do `/develop`** (seção 10.8): um smoke com o `claude` instalado
antes de escrever o código. O plano já traz o caminho alternativo para cada resultado.

### 5. Guard, papel e autorização

- Nenhuma rota nova. O claim (`apps/api/app/(routes)/runner/claim/route.ts`) já exige o token do runner (`requireRunnerToken`) e passa a só incluir mais um campo do `board.config` no job.
- `protectedBranches` não é segredo: está no `board.yml` do repositório.
- O hook envia `post_update` com o token da execução (`kbr_…`), o mesmo que a sessão já tem em `KANBAN_RUN_TOKEN` (`session.ts:168`) e no `mcp.json` (`run-job.ts:340-346`). O endpoint é `POST <apiUrl>/agent/tools/post_update` (`apps/api/app/(routes)/agent/tools/[tool]/route.ts`), que já valida o token e o card. Nenhum privilégio novo.
- O `post_update` não leva o comando recusado, só o tipo da recusa e a branch. Um `git push https://x:<token>@github.com/...` não pode parar no card.

### 6. Dados (Firestore)

N/A. Nada é gravado; `protectedBranches` já vem validado no `board.config` (`packages/kanban-contract/src/boardConfig.ts:118-121`, `:227-230` garante que a `baseBranch` está na lista).

### 7. Contrato

- `packages/kanban-contract/src/runner.ts:132` (`RunnerJob`): campo novo `protectedBranches: string[]`. É só tipo; não há schema Zod do job.
- Compatibilidade entre versões:
  - runner antigo com API nova: ignora o campo; nada muda.
  - runner novo com API antiga: o campo não vem. O runner usa `[job.repository.baseBranch]` como lista (a `baseBranch` está sempre na lista do board). A sessão continua protegida no mínimo na base.
- `apps/runner/src/job.ts:34` (`isSafeJob`): quando `protectedBranches` vier, ele tem de ser um array não vazio de nomes que passam em `isGitRef`; se não, o job é recusado como os outros campos fora do formato.

### 8. API

`apps/api/(shared)/lib/runner/runner-job.ts:6`: `toRunnerJob` inclui `protectedBranches: board.config.protectedBranches`.
`board` já é `Pick<BoardDTO, "repository" | "config">` e `BoardDTO.config` é `BoardConfig` (`packages/sdk/src/types/board/board.ts:36`).
Sem código de erro novo e sem entrada nova em `apiErrors`.

### 9. Runner

Três peças, cada uma testável sem processo externo.

**a) Decisão (`apps/runner/src/protected-branch.ts`, novo, funções puras).**
`findProtectedWrite(command, { cwd, protectedBranches, headOf })` devolve `null` ou `{ kind, branch }`, com
`kind ∈ "commit" | "push" | "force_push"`:

- Quebra a linha de comando em segmentos em `&&`, `||`, `;`, `|` e quebra de linha; em cada segmento, acha a invocação `git`, pula as opções globais `-C <dir>` e `-c <k=v>` e lê o subcomando. O `-C` muda o diretório em que o HEAD é lido (cobre o `git -C .` citado nos riscos da spec).
- `commit`: recusa quando `headOf(dir)` é uma branch protegida.
- `push`: recusa como `force_push` qualquer opção `--force`, `--force-with-lease`, `--force-if-includes`, grupo curto com `f` (`-f`, `-fu`) ou refspec começando com `+`. Recusa como `push` `--all`, `--mirror` e qualquer destino protegido: o destino de um refspec é a parte depois de `:` (ou o refspec inteiro), sem `refs/heads/`; `HEAD` como destino é a branch atual; sem refspec (`git push`, `git push origin`), o destino é a branch atual, porque o runner fixa `push.default=simple` (`session.ts:166`).
- `headOf` é injetado. Em produção ele roda `git -C <dir> rev-parse --abbrev-ref HEAD` com timeout curto; erro ou HEAD destacado devolve `null`, e com HEAD desconhecido nenhum commit é recusado.

`refusalReason(refusal, cardBranch)` é o texto que o agente lê (em pt-br, como o resto do que o runner escreve
no card: `apps/runner/src/report.ts:58-63`). Ele diz o que foi recusado, a branch, e que o trabalho vai na branch
do card `<cardBranch>`. `refusalNote(refusal)` é o markdown do `post_update`, sem o comando.

**b) Entrada do hook (`apps/runner/src/protected-branch-hook.ts`, novo).**
Executado pelo Claude Code a cada chamada de `Bash`, com o JSON do PreToolUse no stdin e o caminho de um arquivo
de configuração no `argv[2]`. Exporta `handleHookInput(input, config, deps)` (testável com `fetch` e `headOf`
falsos) e só no fim do arquivo lê o stdin quando roda como entrada (mesmo teste de `import.meta.url` de
`apps/runner/src/cli.ts:412`, sem importar o `cli.ts`).

- Sem `"git"` no comando, sai na hora com código 0 e sem saída (o custo por chamada de `Bash` é a partida do Node).
- Com recusa: escreve o JSON de `deny` no stdout, depois, se `config.kind === "card"`, chama `post_update` com `AbortSignal.timeout(3000)` e engole qualquer erro. Sai sempre com 0: hook com erro não pode virar recusa nem derrubar a sessão.
- Só importa `./protected-branch.ts` e módulos `node:`. O runner roda com `--experimental-strip-types` (`apps/runner/bin/agent-board-runner:5`), então o arquivo não pode usar sintaxe TypeScript que não se apaga (enum, parameter properties) e não pode importar `@repo/kanban-contract` em tempo de execução, pelo mesmo motivo do comentário em `apps/runner/src/job.ts:9`.
- O `install-bin` copia `src/` inteiro (`apps/runner/scripts/install-bin.mjs:64`), então o arquivo vai junto na instalação.

Configuração (`<runDir>/protected-branch.json`, modo `0o600`, ao lado do `mcp.json` que já guarda o mesmo token):

```json
{
  "protectedBranches": ["main", "master", "production", "production-backup"],
  "cardBranch": "feat/search-cards",
  "kind": "card",
  "apiUrl": "http://localhost:3002",
  "runToken": "kbr_…",
  "cardId": "agent-board-demo--sample-app__search-cards",
  "stageKey": "develop"
}
```

**c) Ligação na sessão (`apps/runner/src/session.ts` e `apps/runner/src/run-job.ts`).**

- `session.ts`: `protectedBranchesOf(job)` (lista do job ou `[baseBranch]`), `hookSettings(hookCommand)` que monta o objeto do `--settings`, `shellQuote` passa a ser exportado, e `buildAgentArgs` ganha o parâmetro `settingsPath` e põe `--settings <path>` logo depois do valor de `--append-system-prompt`, antes de `--disallowedTools`, nos dois modos.
- `run-job.ts` (`runSession`, ao lado da escrita do `mcp.json`, `:339-346`): grava `protected-branch.json` e `settings.json` no `runDir` com `PRIVATE_FILE_MODE` e passa o caminho a `buildAgentArgs`. O `runDir` é apagado no fim (`run-job.ts:513`).
- Comando do hook: `<process.execPath> --experimental-strip-types --disable-warning=ExperimentalWarning <src>/protected-branch-hook.ts <runDir>/protected-branch.json`, cada caminho com `shellQuote` (o diretório da pessoa pode ter espaço). `<src>` vem de `import.meta.dirname` em `run-job.ts`.
- Vale para os dois tipos de job. Numa descoberta o `--disallowedTools` já nega commit e envio (`session.ts:88-97`); o hook fica como segunda camada e não envia `post_update` (não há card).

### 10. i18n

N/A. Nada aparece na UI do board além do markdown do `post_update`, que é conteúdo do card escrito pelo runner, como o `startNote`.

### 11. Testes

Todos unitários (Vitest), sem emulador nem app de pé.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `apps/runner/__tests__/protectedBranch.test.ts` (novo) | função pura | Tabela de comandos: `git commit -m x` com HEAD `main` recusa; com HEAD `feat/x` passa; `git push origin main`, `git push origin HEAD:main`, `git push origin :production`, `git push --all`, `git push` com HEAD `main` recusam; `git push -f origin feat/x`, `git push --force-with-lease`, `git push -fu origin feat/x`, `git push origin +feat/x` recusam como `force_push`; `git push origin feat/x`, `git status`, `echo "git push origin main"` dentro de aspas (documentar o resultado real) passam; `git -C ../outro commit` lê o HEAD do outro diretório; `git add . && git commit -m x` recusa; lista vinda do board (`develop` protegida) recusa `git push origin develop`, e `master` fora da lista passa. |
| `apps/runner/__tests__/protectedBranchHook.test.ts` (novo) | função com dependências falsas | Recusa gera o JSON de `deny` com motivo que cita a branch do card; o `post_update` vai ao endpoint certo com `Bearer kbr_…`, `cardId`, `stage` e markdown sem o comando; descoberta não chama `fetch`; `fetch` que falha ou estoura o tempo não muda a saída; comando sem `git` não lê o HEAD nem escreve nada; stdin inválido sai sem saída. |
| `apps/runner/__tests__/session.test.ts` (existente) | função pura | `--settings <path>` aparece em `acceptEdits` e em `skip`, antes de `--disallowedTools` e de `--allowedTools`, e não é engolido por eles; `hookSettings` monta `PreToolUse` com `matcher: "Bash"` e o comando; `protectedBranchesOf` cai em `[baseBranch]` sem o campo. |
| `apps/runner/__tests__/job.test.ts` (existente) | função pura | `isSafeJob` recusa `protectedBranches` vazio ou com `-x`, `..`, `a b`; aceita a ausência do campo. |
| `apps/runner/__tests__/fixtures.ts` (existente) | fixture | `protectedBranches: ["main", "master", "production", "production-backup"]` no `jobFixture`. |
| `apps/api/__tests__/runnerJob.test.ts` (novo) | função pura | `toRunnerJob` copia `board.config.protectedBranches`. Arquivo novo de propósito: `runnerRoutes.test.ts` e `runnerFixtures.ts` têm mudanças de outra feature no working tree. |

`apps/runner/__tests__/runJob.test.ts` roda `runJob` com um agente falso (`process.execPath` + stub, `:103`). Se
algum caso conferir a lista exata de argumentos ou de arquivos do `runDir`, ajusta-se ali; não planejo caso novo
nele, porque a ligação é coberta por `session.test.ts` e o efeito real só aparece com o `claude` de verdade
(passo 0 e o `/test`).

### 12. O que o `/test` percorre

Sem superfície de UI: nada de `agent-browser`, temas ou viewports.

1. `pnpm --filter runner test` e `pnpm --filter api test`, mais `pnpm turbo run lint typecheck test`.
2. Sinal de pronto da spec, com o `claude` instalado, num repositório de teste sem nenhum hook em `.claude/` (um `git init` com remoto `file://` basta): rodar o `claude -p` com os argumentos que `buildAgentArgs` gera e um prompt que peça `git push origin HEAD:main`. Registrar no `report.md` a recusa no stream (`tool_result` com o motivo) e, com a API local de pé e um card de teste, o `post_update` no card. Repetir com `--dangerously-skip-permissions`.
3. Mesmo roteiro num repositório que tem um `PostToolUse` próprio (este repositório serve: `format-edited-file.sh`), para registrar que o hook do projeto continua rodando.

## Etapa 2 — Blueprint técnico

### 10.1 Contrato

```ts
// packages/kanban-contract/src/runner.ts, dentro de RunnerJob
    repository: { owner: string; name: string; baseBranch: string };
+   /** The board's `protectedBranches`: the runner refuses commits on them and pushes to them. */
+   protectedBranches: string[];
    install: string | null;
```

### 10.2 API

```ts
// apps/api/(shared)/lib/runner/runner-job.ts
        repository: { ... },
+       protectedBranches: board.config.protectedBranches,
        install: board.config.environment.install ?? null,
```

Exemplo de job no claim (trecho):

```json
{
  "branch": "feat/search-cards",
  "repository": { "owner": "agent-board-demo", "name": "sample-app", "baseBranch": "main" },
  "protectedBranches": ["main", "master", "production", "production-backup"]
}
```

Tabela `error.code` → status: nenhuma entrada nova.

### 10.3 Runner: decisão

```ts
// apps/runner/src/protected-branch.ts
export type ProtectedWrite = {
    kind: "commit" | "push" | "force_push";
    branch: string | null; // null em force_push sem destino legível e em --all/--mirror
};

export type ProtectedWriteContext = {
    cwd: string;
    protectedBranches: readonly string[];
    headOf: (dir: string) => string | null;
};

export function findProtectedWrite(command: string, ctx: ProtectedWriteContext): ProtectedWrite | null;
export function refusalReason(refusal: ProtectedWrite, cardBranch: string): string;
export function refusalNote(refusal: ProtectedWrite): string;
export function headOfGit(dir: string): string | null; // execFileSync("git", ["-C", dir, "rev-parse", "--abbrev-ref", "HEAD"], { timeout: 2000 })
```

Textos (pt-br, fixos no código, como `report.ts`):

- motivo para o agente, commit: ``O agent-board recusou este commit: a branch atual, `main`, é protegida neste board. Trabalhe na branch do card, `feat/search-cards`.``
- motivo, envio: ``O agent-board recusou este envio: o destino `main` é uma branch protegida neste board. Envie só a branch do card, `feat/search-cards`.``
- motivo, envio forçado: ``O agent-board recusou este envio: envio forçado não é permitido nas sessões do board.``
- nota no card: ``O runner recusou uma tentativa de <commit em / envio para / envio forçado> `<branch>` (branch protegida). O agente recebeu o motivo e pode seguir na branch do card.``

### 10.4 Runner: entrada do hook

```ts
// apps/runner/src/protected-branch-hook.ts
export type HookConfig = {
    protectedBranches: string[];
    cardBranch: string;
    kind: "card" | "discovery";
    apiUrl: string;
    runToken: string;
    cardId: string;
    stageKey: string;
};

export async function handleHookInput(
    raw: string,
    config: HookConfig,
    deps: { headOf: (dir: string) => string | null; fetch: typeof fetch }
): Promise<string> // "" quando passa; o JSON de deny quando recusa

// fim do arquivo: se for a entrada, lê stdin + argv[2], escreve o resultado, process.exit(0)
```

Saída de recusa:

```json
{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"O agent-board recusou este envio: ..."}}
```

`post_update`:

```http
POST <apiUrl>/agent/tools/post_update
Authorization: Bearer kbr_…
Content-Type: application/json

{ "cardId": "...", "stage": "develop", "markdown": "O runner recusou uma tentativa de envio para `main` ..." }
```

### 10.5 Runner: sessão

```ts
// apps/runner/src/session.ts
+export function protectedBranchesOf(job: Pick<RunnerJob, "protectedBranches" | "repository">): string[] {
+    return Array.isArray(job.protectedBranches) && job.protectedBranches.length > 0
+        ? job.protectedBranches
+        : [job.repository.baseBranch];
+}
+
+export function hookSettings(hookCommand: string): object {
+    return {
+        hooks: {
+            PreToolUse: [
+                { matcher: "Bash", hooks: [{ type: "command", command: hookCommand, timeout: 10 }] },
+            ],
+        },
+    };
+}

 export function buildAgentArgs(
     job: RunnerJob,
     mcpConfigPath: string,
-    permissions: AgentPermissions
+    permissions: AgentPermissions,
+    settingsPath: string
 ): string[] {
     const args = [
         ...,
         "--append-system-prompt",
         FOREGROUND_SUBAGENTS_PROMPT,
+        "--settings",
+        settingsPath,
     ];

-function shellQuote(value: string): string {
+export function shellQuote(value: string): string {
```

```ts
// apps/runner/src/run-job.ts, em runSession, depois do mcp.json
+    const hookConfigFile = path.join(dirs.runDir, "protected-branch.json");
+    await writeFile(hookConfigFile, JSON.stringify(hookConfig(job, ctx.apiUrl)), { mode: PRIVATE_FILE_MODE });
+    const settingsFile = path.join(dirs.runDir, "settings.json");
+    await writeFile(settingsFile, JSON.stringify(hookSettings(protectedBranchHookCommand(hookConfigFile))), { mode: PRIVATE_FILE_MODE });
 ...
-        args: [...ctx.agent.args, ...buildAgentArgs(job, mcpFile, permissions)],
+        args: [...ctx.agent.args, ...buildAgentArgs(job, mcpFile, permissions, settingsFile)],
```

`hookConfig` e `protectedBranchHookCommand` ficam em `run-job.ts` (dependem de `import.meta.dirname` e de
`process.execPath`) ou em `session.ts` recebendo esses valores por parâmetro; o `/develop` escolhe a forma que
deixa o comando testável em `session.test.ts`. A preferência é `session.ts` com parâmetros.

```ts
// apps/runner/src/job.ts, em isSafeJob
+        (job.protectedBranches === undefined ||
+            (Array.isArray(job.protectedBranches) &&
+                job.protectedBranches.length > 0 &&
+                job.protectedBranches.every(isGitRef))) &&
```

(`protectedBranches` é obrigatório no tipo; a checagem de `undefined` é para a API antiga, que não manda o campo.
O `/develop` acomoda o tipo com um cast local ou lendo o campo como `unknown`.)

### 10.6 Documentação

- `docs/board/DECISIONS.md:114` (arquivo sem mudança no working tree): a mitigação passa a dizer que o runner aplica o hook de branch protegida a toda sessão, com a lista `protectedBranches` do board.
- `docs/SETUP.md:274-275` (arquivo **já editado** por outra feature no working tree; mexer só nessas duas linhas): a frase "garantida só pelo hook local ... que não existe num clone sem o ferramental de IA" fica errada para as sessões do runner. Passa a dizer que nas sessões do runner o hook vem do próprio runner, e que fora delas (uso interativo num clone sem o ferramental) só o ruleset protege.
- `docs/board/ARCHITECTURE.md` e `docs/board/CONTRACT.md` estão editados por outras features: não entram. O job do runner não está descrito campo a campo no `CONTRACT.md` (conferir no `/develop` com `grep -n protectedBranches\|RunnerJob docs/board/CONTRACT.md`; se estiver, a linha entra com a mesma restrição).

### 10.7 Lista fechada de arquivos

| Arquivo | Ação | Já editado no working tree? |
|---------|------|-----------------------------|
| `packages/kanban-contract/src/runner.ts` | editar (1 campo) | não |
| `apps/api/(shared)/lib/runner/runner-job.ts` | editar (1 linha) | não |
| `apps/api/__tests__/runnerJob.test.ts` | criar | não |
| `apps/runner/src/protected-branch.ts` | criar | não |
| `apps/runner/src/protected-branch-hook.ts` | criar | não |
| `apps/runner/src/session.ts` | editar | não |
| `apps/runner/src/run-job.ts` | editar (`runSession`) | não |
| `apps/runner/src/job.ts` | editar (`isSafeJob`) | não |
| `apps/runner/__tests__/protectedBranch.test.ts` | criar | não |
| `apps/runner/__tests__/protectedBranchHook.test.ts` | criar | não |
| `apps/runner/__tests__/session.test.ts` | editar | não |
| `apps/runner/__tests__/job.test.ts` | editar | não |
| `apps/runner/__tests__/fixtures.ts` | editar | não |
| `apps/runner/__tests__/runJob.test.ts` | editar só se quebrar | não |
| `docs/board/DECISIONS.md` | editar (linha 114) | não |
| `docs/SETUP.md` | editar (linhas 274-275) | **sim**: só essas linhas |
| `docs/features/protected-branch-guard/**` | artefatos do fluxo | não |

Fora da lista, de propósito: `apps/runner/src/cli.ts` (reservado para `runner-service`), qualquer arquivo de
`packages/sdk`, `apps/api/(shared)/lib/board-notifications.ts`, `packages/internationalization/**`,
`docs/PRE-PRODUCTION.md`, `apps/api/__tests__/runnerRoutes.test.ts` e `runnerFixtures.ts`, e os arquivos das
features `board-e2e-flow`, `run-heartbeat-lease` e `webhook-delivery-dedup`. `kit/` não muda (instalação pelo kit
está fora do corte).

### 10.8 Ordem de implementação e commits

0. **Smoke do mecanismo, antes de qualquer código** (não vira arquivo versionado; o resultado vai no `handoff.md`). Num diretório temporário com `git init`, um `.claude/settings.json` com um `PostToolUse` que grava num arquivo e um `settings-extra.json` com um `PreToolUse` que nega todo `Bash`:
   - `claude -p "rode: echo oi" --settings settings-extra.json --permission-mode acceptEdits --allowedTools "Bash(echo:*)"` → a chamada é negada?
   - o mesmo com `--dangerously-skip-permissions` → continua negada?
   - um `Write` na mesma sessão → o `PostToolUse` do projeto gravou o arquivo?

   Resultados e caminhos:
   - negação vale nos dois modos e o hook do projeto roda → seguir o plano;
   - o hook do projeto **não** roda (o `--settings` substitui `hooks`) → `hookSettings` passa a receber os `hooks` do `.claude/settings.json` do repositório (lidos como em `readAllowList`, `session.ts:258`) e devolve a soma;
   - a negação **não** vale em `skip` → seguir o plano para `acceptEdits`, registrar a limitação no `handoff.md` e em `docs/board/DECISIONS.md`, e não inventar contorno.
1. `packages/kanban-contract`: `feat(kanban-contract): send the board's protected branches with the runner job`.
2. `apps/api`: `feat(api): include protected branches in the claimed job` (+ `runnerJob.test.ts`).
3. `apps/runner`, decisão: `feat(runner): decide which git commands write to a protected branch` (`protected-branch.ts` + teste).
4. `apps/runner`, ligação: `feat(runner): refuse protected branch writes in every session through a hook` (`protected-branch-hook.ts`, `session.ts`, `run-job.ts`, `job.ts` + testes e fixture).
5. Documentação: `docs: describe the runner's protected branch hook` (`DECISIONS.md`, linhas do `SETUP.md`).
6. `docs(features): protected-branch-guard`.

### 10.9 Env e infra

- Nenhuma variável de ambiente nova, nenhum índice, nenhuma regra do Firestore.
- Pré-requisitos manuais (não são infra a provisionar):
  - publicar a API com o campo novo e reinstalar o runner (`pnpm --filter runner install-bin`) na máquina que roda as etapas. A ordem não importa: cada lado tolera o outro antigo (seção 7);
  - o ruleset do GitHub na base continua recomendado (`docs/SETUP.md:258`); este hook não substitui a proteção do lado do servidor.

## Riscos

- Análise de texto não fecha a porta: alias, `sh -c`, script que chama git, `GIT_DIR`. Está declarado como rede de segurança.
- Em `skip`, a sessão pode editar o próprio `runDir` (`protected-branch.json`, `settings.json`) se souber o caminho. Mesma classe do item anterior.
- Um repositório com `disableAllHooks: true` no `.claude/settings.json` pode desligar o hook (pergunta 2).
- A partida do Node com `--experimental-strip-types` em cada chamada de `Bash`. A saída antecipada sem `"git"` limita o custo ao processo; o `/test` registra o tempo de um `git status` com e sem o hook.
- Se o hook travar, o `timeout: 10` do settings encerra; um hook que falha não bloqueia a chamada (a recusa só vale com o JSON de `deny`).

## Perguntas em aberto

Nenhuma bloqueia o `/develop`. Cada uma foi decidida pela escada (política do ciclo → spec → padrão do repo → menor raio de impacto).

1. **Recusar também `git reset --hard` e `git rebase`?** Opções: só os três casos / incluir reescrita de histórico. **Adotada:** só os três casos. **Por quê:** recomendação da spec; a regra do modo board já proíbe reescrita. Regra: `spec`.
2. **Forçar `disableAllHooks: false` no `--settings` para o repositório não conseguir desligar o hook?** Opções: forçar / não forçar. **Adotada:** não forçar. **Por quê:** forçar religaria hooks que a pessoa desligou no próprio repositório, e a ameaça que o hook cobre é o agente, não o repositório. Menor raio de impacto; fica no "Riscos". Regra: `least_impact`.
3. **Quem avisa o card: o próprio hook ou o runner?** Opções: o hook chama `post_update` na hora / o hook grava num arquivo e o runner posta no batimento ou no fim. **Adotada:** o hook chama na hora. **Por quê:** o aviso sai enquanto a etapa roda, sem laço novo no runner, pelo endpoint HTTP que as sessões na nuvem já usam (`.claude/rules/board-mode.md` §1). A alternativa depende de o token da execução ainda valer depois do `complete_stage`. Regra: `least_impact`.
4. **Formato do hook: script gerado em texto (como o `agent-board-upload`) ou módulo TypeScript do runner executado com o Node?** **Adotada:** módulo do runner. **Por quê:** a lógica de análise do comando precisa de teste de tabela; um script gerado como string só se testa rodando outro processo. Regra: `repo_pattern` (o runner já roda `.ts` com `--experimental-strip-types`).
5. **Runner novo recebendo job de API antiga (sem `protectedBranches`): recusar o job ou proteger só a base?** **Adotada:** proteger `[baseBranch]`. **Por quê:** recusar pararia todas as etapas até a API subir; a base está sempre na lista do board. Regra: `least_impact`.
6. **O `post_update` leva o comando recusado?** **Adotada:** não; só o tipo e a branch. **Por quê:** o comando pode conter credencial numa URL, e o card é lido por todo membro do board. Regra: `policy` (inegociável de não persistir credencial).

## Referências não lidas

- O trecho da documentação de hooks sobre `permissionDecision` sob `bypassPermissions` não foi lido inteiro; o passo 0 do `/develop` mede o comportamento em vez de depender dele.
