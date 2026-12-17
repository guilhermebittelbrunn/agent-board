# Plano: runner barra segredo antes do commit do agente

- Spec: [`specs/features/runner-secret-scan.md`](../../../../specs/features/runner-secret-scan.md), aprovada no board em 2026-12-03. O problema, a evidência e o corte de MVP são decisão de produto; este plano trata do como.
- Rodada: `/analyze` em modo board dentro de um ciclo. Ninguém responde perguntas, então cada ambiguidade foi decidida pela escada `.claude/cycle-policy.md` → spec → padrão do repo → menor impacto e está em "Decisões tomadas sem você".
- Apps: `apps/runner` (quase tudo), `packages/kanban-contract` (um bloco no `board.yml` e um campo no job), `apps/api` (uma linha no job do claim), documentação e `kit/`. Sem `apps/app`, sem SDK, sem i18n (decisão 3).
- Molde: o hook de branch protegida (`docs/features/protected-branch-guard/`). A varredura entra no mesmo hook `PreToolUse`, com o mesmo arquivo de configuração e o mesmo `post_update` para avisar o card.

## Etapa 1: análise

### 1. Contexto e objetivo

No modo board o agente commita e envia no fim de cada etapa sem revisão humana (`.claude/rules/board-mode.md` §3). A
única barreira contra segredo no commit é texto: `.claude/rules/git-commits.md:45-54` relata dois vazamentos de
senha em `test/report.md`. O job `secrets` do CI (`.github/workflows/ci.yml:55-95`, Gitleaks `8.30.1` com SHA-256
fixado) só roda na PR ou no push para `main`, quando o commit já está na branch remota do card; tirar dali exige
reescrever histórico, o que o board proíbe. Num repositório importado de outra pessoa, nem a regra nem o job
existem.

O runner já injeta em toda sessão um hook `PreToolUse` no `Bash` que lê o comando, reconhece `git commit` e
`git push`, recusa com um motivo que o agente lê e avisa o card:

- parser e decisão: `apps/runner/src/protected-branch.ts:67` (`splitCommands`), `:202` (`gitInvocation`, já trata `-C`, `-c`, `cd`, prefixos como `env`), `:263` (`readPushArgs`), `:345` (`findProtectedWrite`);
- entrada do hook: `apps/runner/src/protected-branch-hook.ts:78-106` (`handleHookInput`), que devolve o JSON de `deny` e chama `post_update` por `tellCard` (`:46-71`) com o token da execução;
- configuração e `--settings`: `apps/runner/src/session.ts:279-292` (`protectedBranchHookConfig`), `:295-307` (comando do hook), `:315-337` (`sessionSettings`, `timeout: 10` em `:8`), gravados em `apps/runner/src/run-job.ts:392-418`.

Objetivo: em toda sessão de card do runner, antes de um `git commit`, varrer com o Gitleaks o que vai entrar no
commit; antes de um `git push`, varrer os commits que ainda não estão no remoto. Achou algo: recusa com
arquivo, linha e regra (sem o valor), e o card recebe a mesma informação. Sem Gitleaks na máquina, a sessão segue
e o card é avisado uma vez, na nota de início.

### 2. Corte de MVP (da spec, sem mudança)

1. Antes de `git commit`, varrer o índice com o Gitleaks e recusar quando houver achado; a recusa traz arquivo, linha e regra, com o valor redigido.
2. Antes de `git push`, varrer os commits que ainda não estão no remoto.
3. O card recebe "commit recusado: possível segredo em `<arquivo>:<linha>`" e o agente recebe a recusa como saída da ferramenta.
4. `board.yml` aceita desligar; ligado por padrão. Falso positivo se resolve com `gitleaks:allow` ou `.gitleaksignore`.
5. Sem Gitleaks instalado, aviso uma vez no início da sessão, com aviso no card, e a sessão segue (falha aberta).

### 3. Fora de escopo

- Varrer o histórico existente do repositório (spec).
- Instalar o Gitleaks pelo runner; fica como pré-requisito documentado (spec e política: sem dependência nova).
- Push protection do GitHub; entra só como citação no `docs/SETUP.md` (spec).
- Fechar o texto do comando para alias do git, `sh -c`, script que chama git: o hook lê texto, como o de branch protegida. A varredura no push e o job `secrets` cobrem parte disso (spec, "Riscos").
- Gitleaks no relatório de saúde do runner (`doctor`, tela de runners): mexeria em `runnerHealthSchema` (`packages/kanban-contract/src/runner.ts`), API, app e i18n. Fica como seguimento possível (decisão 13).
- Linha "Varredura de segredo" na Configuração do board ou no assistente de importação (decisão 13).
- Tipo de evento novo na linha do tempo (decisão 3).

### 4. Guard, papel e autorização

- Nenhuma rota nova. O claim continua com `requireRunnerToken`; o job ganha um campo vindo do `board.config`.
- `secretScan` não é segredo: vem do `board.yml` do repositório.
- O aviso ao card usa `POST <apiUrl>/agent/tools/post_update` com o token da execução (`kbr_…`), o mesmo que o hook de branch já usa (`protected-branch-hook.ts:52-66`). Nenhum privilégio novo.
- O valor do segredo nunca sai da máquina: o Gitleaks roda com `--redact`, o runner lê do relatório só `File`, `StartLine`, `RuleID`, `Commit` e `Fingerprint`, e passa a nota por `maskSecrets` (`apps/runner/src/secret-mask.ts:29`) antes de enviar. `Secret`, `Match`, `Author`, `Email` e `Message` do relatório nunca são lidos.

### 5. Dados (Firestore)

N/A. Nada é gravado. O `board.config` guardado é reparseado na leitura (`apps/api/(shared)/mappers/board.mapper.ts:117-120`), então um board importado antes da mudança recebe `secretScan.enabled: true` sem migração.

### 6. Contrato (`@repo/kanban-contract`)

- `boardConfig.ts`: `secretScanConfigSchema = z.object({ enabled: z.boolean().default(true) }).prefault({})`, no mesmo formato de `sandboxConfigSchema` (`:39-47`), e `secretScan: secretScanConfigSchema` no `boardConfigSchema` ao lado de `sandbox` (`:209`).
- `runner.ts` (`RunnerJob`, `:245-269`): `secretScan: { enabled: boolean }`.
- `cardEvent.ts`: sem mudança. O aviso é um evento `update` (`cardEvent.ts:6-14`) criado pelo `post_update` já existente.
- Compatibilidade:
  - runner antigo com API nova: ignora o campo; nada muda;
  - runner novo com API antiga: o campo não vem e o runner trata como ligado (`secretScanOf(job)`), que é o padrão da spec;
  - `apps/runner/src/job.ts:48-70` (`isSafeJob`): quando `secretScan` vier, tem de ser objeto com `enabled` booleano; senão o job é recusado como os outros campos fora do formato.

### 7. API

`apps/api/(shared)/lib/runner/runner-job.ts:39-42`: `toRunnerJob` inclui `secretScan: { enabled: board.config.secretScan.enabled }`, como faz com `sandbox`. Sem código de erro novo e sem entrada em `apiErrors`.

### 8. Runner

Quatro peças, todas testáveis sem Gitleaks de verdade.

**a) Parser (`apps/runner/src/protected-branch.ts`).** Exporta `findGitWrites(command, cwd): GitInvocation[]`,
com o mesmo laço de `findProtectedWrite` (`:345-361`, incluindo o `cd`), devolvendo as invocações `add`, `commit` e
`push` na ordem da linha. Exporta também `GitInvocation` e `readPushArgs`. `findProtectedWrite` não muda de
comportamento.

**b) Varredura (`apps/runner/src/secret-scan.ts`, novo).** Só importa módulos `node:`, `./protected-branch.ts` e
`./secret-mask.ts`, porque roda dentro do hook com `--experimental-strip-types` e não pode importar
`@repo/kanban-contract` em tempo de execução (mesma restrição do `protected-branch-hook.ts`).

- `secretScanTargets(command, cwd)` monta o que varrer:
  - para cada `git commit`: alvo `commit` com o diretório e a lista de `git add` a reproduzir antes da varredura. Entram (1) os `git add` que aparecem antes do commit na mesma linha, porque o hook roda antes da linha inteira e o índice ainda não tem esses arquivos; (2) `add -u` quando o commit tem `-a`/`--all` (inclusive em grupo, como `-am`); (3) `add -- <caminhos>` quando o commit recebe caminhos, `-i`/`--include` ou `-o`/`--only`. `git add` com `-p`, `-i`, `-e` (interativos) não é reproduzido;
  - para cada `git push`: alvo `push` com as revisões de origem: a parte antes de `:` de cada refspec, sem `+`; sem refspec, `HEAD`; com `--all`/`--branches`/`--mirror`, `--branches`. Revisão que não casa com `^[A-Za-z0-9._/@^~-]{1,200}$` ou começa com `-` vira `HEAD`. A faixa é `<origens> --not --remotes`, que cobre a branch que ainda não existe no remoto (tudo que nenhuma ref remota alcança) e exclui o que veio do merge de `origin/<base>`.
- `scanTarget(target, gitleaksPath, deps)`:
  - acha a raiz (`git -C <dir> rev-parse --show-toplevel`) e roda o Gitleaks com `cwd` na raiz e fonte `.`, para que `.gitleaks.toml` e `.gitleaksignore` do repositório sejam lidos;
  - commit sem nada a reproduzir: `gitleaks git --staged --redact --no-banner --log-level error --report-format json --report-path <tmp>/report.json .`;
  - commit com `git add` a reproduzir: copia o índice real (`git rev-parse --path-format=absolute --git-path index`) para uma pasta temporária, roda cada `git add` com `GIT_INDEX_FILE` apontando para a cópia e roda o Gitleaks com o mesmo `GIT_INDEX_FILE`. O índice real não muda;
  - push: `gitleaks git --log-opts "<origens> --not --remotes" --redact ... .`;
  - pasta temporária criada com `mkdtemp` em `os.tmpdir()` (modo `0700`) e apagada no `finally`;
  - resultado: saída `0` é `clean`; saída diferente de `0` com relatório que tem pelo menos um achado legível é `leaks`; qualquer outra coisa (relatório ausente ou ilegível, binário que não roda, tempo esgotado) é `error`. A decisão não depende do código de saída, porque o Gitleaks também sai com `1` em erro fatal;
  - orçamento de 40 s para o alvo inteiro (`SCAN_BUDGET_MS`), menor que o `timeout` do hook (seção 10.5).
- `parseGitleaksReport(raw)` devolve `SecretFinding[] | null` com `file`, `line`, `rule`, `commit` (7 caracteres ou `null`) e `fingerprint`. Arquivo sem crase nem quebra de linha e com no máximo 200 caracteres; regra fora de `^[A-Za-z0-9_.-]{1,100}$` vira `desconhecida`.
- Textos em pt-br fixos no código, como `refusalReason`/`refusalNote` (`protected-branch.ts:364-402`): `secretRefusalReason(kind, findings)` para o agente, `secretRefusalNote(kind, findings)` e `scanFailureNote(kind, reason)` para o card. No máximo 5 achados por texto, mais "e outros N".
- `gitleaksSupport(deps)`, chamado uma vez no início da sessão: acha o binário no `PATH` (caminho absoluto) e confere `gitleaks git --help` com saída `0`. Devolve `{ ok: true, path, version }` ou `{ ok: false, reason }`. Não fixa versão mínima: o que importa é ter o subcomando `git`.

**c) Hook (`apps/runner/src/protected-branch-hook.ts`).** `HookConfig` ganha `secretScan: { gitleaks: string } | null`
e `HookDeps` ganha `scan` (injetado nos testes). Em `handleHookInput`, depois da checagem de branch protegida:

1. recusa de branch protegida continua vencendo e sai antes de varrer;
2. com `config.secretScan === null` (desligado, sem Gitleaks ou descoberta), devolve `""` como hoje;
3. para cada alvo de `secretScanTargets`, em ordem: `leaks` devolve o `deny` com `secretRefusalReason` e chama `tellCard` com `secretRefusalNote`; `error` chama `tellCard` com `scanFailureNote` e segue (falha aberta); `clean` segue;
4. nada achado: `""`.

Saída do Gitleaks (stdout e stderr) nunca é escrita em lugar nenhum.

**d) Sessão (`session.ts`, `run-job.ts`, `report.ts`, `job.ts`, `sandbox.ts`).**

- `session.ts:8`: `HOOK_TIMEOUT_SECONDS` de 10 para 60. Um `PreToolUse` que estoura o tempo deixa o comando passar, então o orçamento de 40 s da varredura garante que o aviso de falha chegue antes.
- `protectedBranchHookConfig(job, apiUrl, gitleaks)` (`session.ts:279`) põe `secretScan: gitleaks === null ? null : { gitleaks }`, e `secretScanOf(job)` devolve `job.secretScan ?? { enabled: true }`.
- `run-job.ts`, em `runSession` (`:421`), antes do `startNote` (`:428-436`): só para `job.kind === "card"` com `secretScanOf(job).enabled`, chama `ctx.checkGitleaks?.() ?? gitleaksSupport(...)`. Sem suporte, uma linha no terminal (`aviso: varredura de segredo desligada nesta etapa: <motivo>`) e o motivo vai para a nota de início. `JobContext` (`:67-86`) ganha `checkGitleaks?: () => Promise<GitleaksSupport>`, no mesmo papel do `checkSandbox` (`:85`).
- `report.ts:66-73`: `startNote` ganha o estado da varredura. Ligada, a nota fica como hoje. Desligada no `board.yml`: acrescenta "Varredura de segredo desligada no `board.yml`.". Sem Gitleaks: acrescenta "Varredura de segredo desligada nesta etapa: <motivo>.". Esse é o aviso único da sessão; o hook não repete, porque recebe `secretScan: null`.
- `sandbox.ts`: `findOnPath(bin, envPath): string | null` ao lado de `onPath` (`:42-57`), para o caminho absoluto do Gitleaks.
- `job.ts`: `isSafeSecretScan(job.secretScan)` no `isSafeJob`.
- Descoberta: sem varredura e sem nota. O `--disallowedTools` já nega commit e envio nela (`session.ts:92-103`).
- Sandbox: hooks rodam fora do sandbox do Claude Code (`docs/board/CONTRACT.md:285-286`), então o Gitleaks e o `git add` no índice temporário não dependem do `allowRead`/`denyRead` da sessão. Nada muda em `sandboxSettings`.

### 9. i18n e app

N/A. O aviso é markdown de `post_update`, conteúdo do card escrito pelo runner, como o `startNote` e a nota de
branch protegida. A linha do tempo já renderiza eventos `update`.

### 10. Testes

Todos Vitest. O Gitleaks real fica fora da suíte: o CI não tem o binário no job `verify`, e um teste que pula sempre
no CI não prova nada lá. O comportamento dele (flags, relatório, `GIT_INDEX_FILE`) é medido no passo 0 do
`/develop` e no `/test`.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `packages/kanban-contract/__tests__/boardConfig.test.ts` (existente) | schema | Sem o bloco, `secretScan` é `{ enabled: true }`; `enabled: false` é aceito; `enabled: "no"` é recusado. |
| `apps/api/__tests__/runnerJob.test.ts` (existente) | função pura | `toRunnerJob` copia `secretScan.enabled` (`true` por padrão e `false` quando o board desliga). |
| `apps/runner/__tests__/protectedBranch.test.ts` (existente) | função pura | `findGitWrites`: `git add a b && git commit -m x` devolve `add` e `commit` na ordem; `cd sub && git -C .. commit` resolve o diretório; `echo "git commit"` não devolve nada; `git status` não devolve nada. |
| `apps/runner/__tests__/secretScan.test.ts` (novo) | função pura e com dependências falsas | `secretScanTargets`: `git commit -m x` sem reprodução; `git add . && git commit -m x` reproduz `add .`; `git commit -am x` reproduz `add -u`; `git commit -m "-a"` não reproduz; `git commit -- a.txt` reproduz `add -- a.txt`; `git add -p && git commit` não reproduz o `-p`; `git push` → `HEAD --not --remotes`; `git push -u origin feat/x` → `feat/x`; `git push --all` → `--branches`; refspec `$(x)` → `HEAD`. `scanTarget` com `run` falso: argumentos têm `--redact`, `--staged`, `--report-format json`, fonte `.` e `cwd` na raiz; `GIT_INDEX_FILE` só quando há reprodução, apontando para a cópia; saída 0 → `clean`; saída 1 com relatório de achados → `leaks`; saída 1 sem relatório → `error`; tempo esgotado → `error`; pasta temporária apagada nos três casos. `parseGitleaksReport` descarta `Secret`, `Match`, `Author`, `Email`; JSON quebrado → `null`. Textos: nenhum contém o valor do relatório de exemplo; caminho com crase é limpo; 7 achados → 5 e "e outros 2". `gitleaksSupport`: fora do `PATH` → motivo de instalação; `git --help` com saída ≠ 0 → motivo de versão. |
| `apps/runner/__tests__/protectedBranchHook.test.ts` (existente) | função com dependências falsas | `scan` com `leaks` → `deny` com o motivo e `post_update` com a nota, sem o valor; `error` → `""` e `post_update` com a nota de falha; `secretScan: null` → `scan` não é chamado; recusa de branch protegida vence e não varre; descoberta não chama `fetch`. |
| `apps/runner/__tests__/secretScanHook.test.ts` (novo) | processo (hook real + git real + Gitleaks falso) | Num repositório temporário com remoto `file://`, um script Node no lugar do Gitleaks lê `git diff --cached` (herdando `GIT_INDEX_FILE`) ou `git log -p <log-opts>` e escreve um relatório com achado quando vê um marcador. Prova com git de verdade: `git add segredo.txt && git commit -m x` recusa (a reprodução no índice temporário funciona) e o índice real continua sem `segredo.txt`; `git commit -m x` sem nada no índice passa; `git push -u origin feat/x` com commit local que tem o marcador recusa, com a branch ainda inexistente no remoto; depois de enviar um commit limpo, o mesmo commit não volta a ser varrido. O unitário com `run` falso não prova a semântica real de `GIT_INDEX_FILE` e de `--not --remotes`; é isso que este teste paga. |
| `apps/runner/__tests__/session.test.ts` (existente) | função pura | `timeout: 60` em `sessionSettings`; `protectedBranchHookConfig` com e sem `gitleaks`; `secretScanOf` sem o campo devolve ligado. |
| `apps/runner/__tests__/job.test.ts` (existente) | função pura | `isSafeJob` aceita `secretScan` ausente e `{ enabled: false }`; recusa `{ enabled: "x" }` e `null`. |
| `apps/runner/__tests__/runJob.test.ts` (existente) | runJob com agente falso | Com `checkGitleaks` devolvendo `ok: false`, a nota de início leva o motivo e o terminal tem o aviso; com `secretScan.enabled: false`, `checkGitleaks` não é chamado e a nota diz "desligada no `board.yml`"; o `protected-branch.json` gravado tem `secretScan` coerente. Os casos existentes passam a injetar `checkGitleaks`, para nenhum teste depender do Gitleaks da máquina. |
| `apps/runner/__tests__/fixtures.ts` (existente) | fixture | `secretScan: { enabled: true }` no `jobFixture`. |
| `apps/runner/__tests__/report.test.ts` ou onde `startNote` já é testado | função pura | Os três estados da nota de início. |

### 11. O que o `/test` percorre

Sem superfície de UI: nada de `agent-browser`, temas ou viewports. A nota no card pode ser conferida pela API
(eventos do card) em vez do navegador.

1. `pnpm turbo run lint typecheck test` (e `test:emulator` se o ambiente tiver JDK 21).
2. Gitleaks real: baixar o `8.30.1` do release oficial para uma pasta temporária fora do repositório, conferir o SHA-256 contra o `gitleaks_8.30.1_checksums.txt` do mesmo release e pôr no `PATH` só daquela sessão.
3. Hook como processo com o Gitleaks real, num repositório temporário: (a) arquivo com uma chave AWS montada em tempo de execução (não use `AKIAIOSFODNN7EXAMPLE`, que a configuração padrão ignora) → `git add` e `git commit` na mesma linha recusados, motivo com `arquivo:linha` e regra `aws-access-token`; (b) a mesma linha com `gitleaks:allow` passa; (c) a fingerprint num `.gitleaksignore` passa; (d) `git commit -am` com a chave num arquivo rastreado recusa; (e) commit feito por fora do hook e `git push -u origin <branch nova>` recusado; (f) tempo de cada varredura registrado no `report.md`.
4. Sinal de pronto da spec com o `claude` instalado e a API local de pé, como no `/test` de `protected-branch-guard`: uma sessão com os argumentos de `buildAgentArgs`, um prompt que grave uma senha montada em tempo de execução num `test/report.md` e commite. Registrar a recusa no stream (`tool_result` com o motivo), o `post_update` no card com arquivo e linha sem o valor, e que o histórico final não tem o valor (`git log -p | grep -c <prefixo>` igual a 0).
5. Falha aberta: o mesmo roteiro sem o Gitleaks no `PATH` → nota de início com "Varredura de segredo desligada nesta etapa" e o commit passa.
6. Desligado: `secretScan.enabled: false` no `board.yml` do repositório de teste → nota de início diz "desligada no `board.yml`" e o hook não roda o Gitleaks.

O `report.md` não pode conter o valor de nenhuma chave ou senha usada no teste: cite como `AKIA***`. Isso vale
também para blocos de log colados.

## Etapa 2: blueprint técnico

### 10.1 Contrato

```ts
// packages/kanban-contract/src/boardConfig.ts
+export const secretScanConfigSchema = z
+    .object({
+        enabled: z.boolean().default(true),
+    })
+    .prefault({});

 export const boardConfigSchema = z
     .object({
         ...
         sandbox: sandboxConfigSchema,
+        secretScan: secretScanConfigSchema,
     })
```

```ts
// packages/kanban-contract/src/runner.ts, dentro de RunnerJob
     sandbox: { enabled: boolean; allowedDomains: string[] };
+    /** The board's `secretScan`: the runner scans commits and pushes for secrets with Gitleaks. */
+    secretScan: { enabled: boolean };
 };
```

### 10.2 API

```ts
// apps/api/(shared)/lib/runner/runner-job.ts
         sandbox: {
             enabled: board.config.sandbox.enabled,
             allowedDomains: sandboxAllowedDomains(board.config),
         },
+        secretScan: { enabled: board.config.secretScan.enabled },
```

Trecho do job no claim:

```json
{
  "branch": "feat/search-cards",
  "protectedBranches": ["main", "master", "production", "production-backup"],
  "sandbox": { "enabled": false, "allowedDomains": ["github.com", "..."] },
  "secretScan": { "enabled": true }
}
```

Tabela `error.code` → status: nenhuma entrada nova.

### 10.3 `board.yml`

```yaml
# Varredura de segredo nas sessões do runner local. Ligada por padrão: antes de cada git commit e git push
# do agente, o runner roda o Gitleaks e recusa quando acha senha, token ou chave, avisando o card com
# arquivo e linha (nunca o valor). Falso positivo: comentário gitleaks:allow na linha ou a fingerprint num
# .gitleaksignore na raiz. Sem o Gitleaks no PATH da máquina, a etapa segue e o card é avisado.
# secretScan:
#   enabled: true
```

### 10.4 Runner: varredura

```ts
// apps/runner/src/secret-scan.ts
export type ScanKind = "commit" | "push";

export type ScanTarget =
    | { kind: "commit"; dir: string; replay: { dir: string; args: string[] }[] }
    | { kind: "push"; dir: string; revisions: string[] };

export type SecretFinding = {
    file: string;
    line: number;
    rule: string;
    commit: string | null;
    fingerprint: string;
};

export type ScanResult =
    | { status: "clean" }
    | { status: "leaks"; findings: SecretFinding[] }
    | { status: "error"; reason: string };

export type ScanDeps = {
    run: (
        file: string,
        args: string[],
        options: { cwd: string; env?: NodeJS.ProcessEnv; timeoutMs: number }
    ) => Promise<{ code: number; stdout: string; stderr: string }>;
    now: () => number;
};

export type GitleaksSupport =
    | { ok: true; path: string; version: string | null }
    | { ok: false; reason: string };

export function secretScanTargets(command: string, cwd: string): ScanTarget[];
export async function scanTarget(target: ScanTarget, gitleaks: string, deps: ScanDeps): Promise<ScanResult>;
export function parseGitleaksReport(raw: string): SecretFinding[] | null;
export function secretRefusalReason(kind: ScanKind, findings: SecretFinding[]): string;
export function secretRefusalNote(kind: ScanKind, findings: SecretFinding[]): string;
export function scanFailureNote(kind: ScanKind, reason: string): string;
export async function gitleaksSupport(deps: {
    find: (bin: string) => string | null;
    run: ScanDeps["run"];
}): Promise<GitleaksSupport>;
```

Linhas de comando (a confirmar no passo 0 da seção 10.8):

```text
commit:  <gitleaks> git --staged --redact --no-banner --log-level error \
           --report-format json --report-path <tmp>/report.json .
         (cwd = raiz; env GIT_INDEX_FILE=<tmp>/index quando há git add a reproduzir)
push:    <gitleaks> git --log-opts "<origens> --not --remotes" --redact --no-banner --log-level error \
           --report-format json --report-path <tmp>/report.json .
reprodução: git -C <dir> add <args>   (env GIT_INDEX_FILE=<tmp>/index)
```

Relatório lido (campos do Gitleaks 8; só estes são usados):

```json
[{ "RuleID": "aws-access-token", "File": "docs/features/x/test/report.md", "StartLine": 42,
   "Commit": "", "Fingerprint": "docs/features/x/test/report.md:aws-access-token:42" }]
```

Textos:

- motivo para o agente, commit:

  ```text
  O agent-board recusou este commit: o Gitleaks encontrou possível segredo em
  - `docs/features/x/test/report.md:42` (regra `aws-access-token`, fingerprint `docs/features/x/test/report.md:aws-access-token:42`)
  Tire o valor do arquivo (use um marcador ou uma variável de ambiente), rode `git add` de novo e repita o commit. Se for falso positivo, ponha o comentário `gitleaks:allow` na linha ou a fingerprint num `.gitleaksignore` na raiz do repositório.
  ```

- motivo para o agente, envio: mesma lista com o commit curto (`` `abc1234` `arquivo:linha` ``) e "O valor já está num commit que ainda não foi enviado. Tire-o do arquivo e refaça esses commits antes de enviar (por exemplo, `git commit --amend` quando é o último)."
- nota no card, commit: ``O runner recusou um commit: possível segredo em `docs/features/x/test/report.md:42` (regra `aws-access-token`). O valor não saiu da máquina; o agente recebeu o motivo para corrigir.``
- nota no card, envio: ``O runner recusou um envio: possível segredo num commit ainda não enviado, em `abc1234` `arquivo:linha` (regra `x`). ...``
- nota de falha: ``O runner não conseguiu varrer este commit atrás de segredo (<motivo curto>) e deixou seguir. O job de CI, se houver, continua valendo.`` O motivo é um de: "o Gitleaks não respondeu em 40 s", "o Gitleaks terminou com erro", "o relatório do Gitleaks não pôde ser lido". Nunca o stderr do Gitleaks.

### 10.5 Runner: hook e sessão

```ts
// apps/runner/src/protected-branch-hook.ts
 export type HookConfig = {
     protectedBranches: string[];
     ...
     stageKey: string;
+    secretScan: { gitleaks: string } | null;
 };

 export type HookDeps = {
     headOf: (dir: string) => string | null;
     fetch: typeof fetch;
+    scan: (target: ScanTarget, gitleaks: string) => Promise<ScanResult>;
 };

 export async function handleHookInput(raw, config, deps) {
     ...
     const refusal = findProtectedWrite(...);
-    if (refusal === null) {
-        return "";
-    }
+    if (refusal === null) {
+        return config.secretScan === null ? "" : await secretScanAnswer(input, config, deps);
+    }
     ...
 }
```

`secretScanAnswer` percorre os alvos na ordem, devolve o `deny` no primeiro `leaks` (e chama `tellCard` só para
`kind === "card"`), avisa o card no `error` e segue. Em `main()` (`:120-139`), `scan` é
`(target, gitleaks) => scanTarget(target, gitleaks, { run: execFileQuietly, now: Date.now })`.

```ts
// apps/runner/src/session.ts
-const HOOK_TIMEOUT_SECONDS = 10;
+const HOOK_TIMEOUT_SECONDS = 60;

+export function secretScanOf(job: Pick<RunnerJob, "secretScan">): RunnerJob["secretScan"] {
+    return job.secretScan ?? { enabled: true };
+}

 export function protectedBranchHookConfig(
     job: RunnerJob,
-    apiUrl: string
+    apiUrl: string,
+    gitleaks: string | null
 ): HookConfig {
     return {
         ...
+        secretScan: gitleaks === null ? null : { gitleaks },
     };
 }
```

```ts
// apps/runner/src/run-job.ts, em runSession
+    const scan = await secretScanState(job, ctx);
     if (job.kind === "card") {
         await ctx.api.tool(job.runToken, "post_update", {
             ...
-            markdown: startNote(job, ctx.runner, sandbox.enabled),
+            markdown: startNote(job, ctx.runner, sandbox.enabled, scan),
         })
     }
     ...
-    const settingsFile = await writeSessionSettings(job, ctx, dirs, sandboxBlock);
+    const settingsFile = await writeSessionSettings(job, ctx, dirs, sandboxBlock, scan.state === "on" ? scan.gitleaks : null);
```

```ts
// apps/runner/src/report.ts
+export type SecretScanState =
+    | { state: "on"; gitleaks: string }
+    | { state: "off" }
+    | { state: "unavailable"; reason: string };

 export function startNote(
     job: Pick<RunnerJob, "command" | "slug" | "branch">,
     runner: RunnerIdentity,
-    sandboxed = false
+    sandboxed = false,
+    secretScan: SecretScanState = { state: "off" }
 ): string
```

(O padrão do parâmetro é decisão do `/develop`; o que importa é que a nota sem varredura ligada diga por quê.
`state: "off"` vem só de `secretScan.enabled: false` ou de descoberta, e a descoberta não posta nota.)

```ts
// apps/runner/src/job.ts
+function isSafeSecretScan(value: unknown): boolean {
+    if (value === undefined) {
+        return true;
+    }
+    return (
+        value !== null &&
+        typeof value === "object" &&
+        typeof (value as Record<string, unknown>).enabled === "boolean"
+    );
+}
 ...
         isSafeSandbox(job.sandbox) &&
+        isSafeSecretScan(job.secretScan) &&
```

### 10.6 Documentação e kit

- `docs/SETUP.md`, seção "Varredura de segredo" (`:235-255`): parágrafo novo "Nas sessões do runner" (o que o runner varre, falha aberta, como desligar, as mesmas exceções), o Gitleaks como pré-requisito da máquina do runner, e a push protection do GitHub como complemento do lado do servidor.
- `docs/board/CONTRACT.md`: parágrafo depois do bloco do sandbox (`:271-286`) com o campo `secretScan` do job, o comportamento do hook e a falha aberta.
- `docs/board/DECISIONS.md`, tabela de riscos (`:109-122`): linha nova "Agente grava segredo num artefato versionado", com a mitigação e o limite (texto do comando, falha aberta).
- `docs/board/IMPORT.md` (tabela de campos, `:17-55`): linha `secretScan.enabled` | `true` | "Varredura de segredo do runner antes de commit e envio; `false` desliga".
- `kit/.kanban/board.yml`: o bloco comentado da seção 10.3, depois do bloco `sandbox` (`:94-102`).
- `docs/PRE-PRODUCTION.md`: entrada "Varredura de segredo do runner" com o Gitleaks no `PATH` de cada máquina com runner e uma etapa real que tente commitar um segredo de teste.

### 10.7 Lista fechada de arquivos

| Arquivo | Ação |
|---------|------|
| `packages/kanban-contract/src/boardConfig.ts` | editar (schema + campo) |
| `packages/kanban-contract/src/runner.ts` | editar (1 campo) |
| `packages/kanban-contract/__tests__/boardConfig.test.ts` | editar |
| `apps/api/(shared)/lib/runner/runner-job.ts` | editar (1 linha) |
| `apps/api/__tests__/runnerJob.test.ts` | editar |
| `apps/api/__tests__/runnerFixtures.ts` | editar só se o typecheck pedir |
| `apps/runner/src/protected-branch.ts` | editar (exportar `findGitWrites`, `GitInvocation`, `readPushArgs`) |
| `apps/runner/src/secret-scan.ts` | criar |
| `apps/runner/src/protected-branch-hook.ts` | editar |
| `apps/runner/src/session.ts` | editar |
| `apps/runner/src/run-job.ts` | editar (`runSession`, `writeSessionSettings`, `JobContext`) |
| `apps/runner/src/report.ts` | editar (`startNote`) |
| `apps/runner/src/job.ts` | editar (`isSafeJob`) |
| `apps/runner/src/sandbox.ts` | editar (`findOnPath`) |
| `apps/runner/__tests__/secretScan.test.ts` | criar |
| `apps/runner/__tests__/secretScanHook.test.ts` | criar |
| `apps/runner/__tests__/protectedBranch.test.ts`, `protectedBranchHook.test.ts`, `session.test.ts`, `job.test.ts`, `runJob.test.ts`, `fixtures.ts` e o teste do `startNote` | editar |
| `docs/SETUP.md`, `docs/board/CONTRACT.md`, `docs/board/DECISIONS.md`, `docs/board/IMPORT.md`, `docs/PRE-PRODUCTION.md` | editar |
| `kit/.kanban/board.yml` | editar (bloco comentado) |
| `docs/features/runner-secret-scan/**` | artefatos do fluxo |

Fora da lista, de propósito: `packages/kanban-contract/src/cardEvent.ts`, `packages/sdk`, `apps/app`,
`packages/internationalization`, `.kanban/board.yml` deste repositório (o padrão já liga), `.claude/rules/*` e
`kit/.claude/rules/board-mode.md` (o motivo da recusa já diz ao agente o que fazer).

Tipos que constroem `BoardConfig` ou `RunnerJob` à mão em outros testes ou seeds vão aparecer no typecheck; o
`/develop` acrescenta o campo onde o compilador pedir, sem mudar comportamento.

### 10.8 Ordem de implementação e commits

0. **Smoke do Gitleaks, antes do código** (não vira arquivo versionado; o resultado vai no `handoff.md`). Com o `8.30.1` baixado numa pasta temporária e o SHA-256 conferido contra o arquivo de checksums do release, num repositório temporário:
   - `gitleaks git --staged --redact --no-banner --log-level error --report-format json --report-path r.json .` com um segredo de teste no índice: saída ≠ 0 e `r.json` com `File`, `StartLine`, `RuleID`, `Fingerprint`; `Secret`/`Match` com `REDACTED`;
   - o mesmo sem achado: saída 0 e `r.json` com `[]` (ou ausente; o código trata os dois);
   - com `GIT_INDEX_FILE` apontando para uma cópia do índice que recebeu o `git add`: o achado aparece, e o índice real continua sem o arquivo;
   - `--log-opts "HEAD --not --remotes"` numa branch nova sem remoto: varre os commits locais;
   - `.gitleaksignore` e `gitleaks:allow` lidos com `cwd` na raiz e fonte `.`;
   - uma flag inexistente: qual código de saída e se `r.json` aparece (confirma que a decisão pelo relatório separa erro de achado).

   Se alguma flag não existir nessa versão, o `/develop` troca pela equivalente do `gitleaks git --help` e registra no `handoff.md`; a forma das funções não muda.
1. `packages/kanban-contract`: `feat(kanban-contract): add the secretScan switch to board.yml and the runner job`.
2. `apps/api`: `feat(api): send the board's secret scan switch with the claimed job`.
3. `apps/runner`, parser: `refactor(runner): expose the git invocations a command line runs` (`protected-branch.ts` + teste).
4. `apps/runner`, varredura: `feat(runner): scan staged changes and unpushed commits with gitleaks` (`secret-scan.ts`, `findOnPath` + `secretScan.test.ts`).
5. `apps/runner`, ligação: `feat(runner): refuse commits and pushes that carry a secret` (hook, `session.ts`, `run-job.ts`, `report.ts`, `job.ts` + testes, fixture e `secretScanHook.test.ts`).
6. `kit`: `chore(kit): document secretScan in the board.yml template`.
7. Documentação: `docs: describe the runner's secret scan and its prerequisite`.
8. `docs(features): runner-secret-scan`.

### 10.9 Env e infra

- Nenhuma variável de ambiente, índice ou regra do Firestore.
- Pré-requisito manual (vai para `docs/PRE-PRODUCTION.md`): Gitleaks no `PATH` de cada máquina que roda o runner (`brew install gitleaks` no macOS; no Linux, o binário do release com o checksum conferido, como no job `secrets`). Sem ele a etapa segue com aviso no card.
- Ordem de deploy livre: cada lado tolera o outro antigo (seção 6). Reinstalar o runner com `pnpm --filter runner install-bin`.

## Riscos

- Leitura de texto: commit por alias, `sh -c` ou script escapa da varredura do commit. O envio pelo mesmo caminho também escapa; o job `secrets` do CI cobre este repositório, não os importados.
- Falha aberta: sem Gitleaks, com erro ou estouro de tempo, o commit passa. A nota no card deixa isso visível.
- Falso positivo trava a etapa até o agente marcar a linha ou criar o `.gitleaksignore`. O motivo traz a fingerprint para isso.
- Correção de achado no envio: o agente precisa reescrever commits ainda não enviados. `git commit --amend` já está liberado (`Bash(git commit:*)`, `session.ts:63`); `git reset` depende do `permissions.allow` do repositório. Sem ele, a etapa pode terminar sem conseguir enviar, o que mantém o segredo fora do remoto.
- O hook roda fora do sandbox e executa `git add` e `git diff`/`git log` no clone. Um filtro `clean` ou `textconv` exigiria escrever no `.git/config`, que o sandbox já põe em `denyWrite` (`sandbox.ts:155-158`); sem sandbox, a sessão já roda qualquer comando.
- `git add` no índice temporário grava blobs no banco de objetos do clone. São objetos soltos que o `git gc` recolhe.
- Tempo: cada `git commit`/`git push` passa a esperar o Gitleaks. O `/test` registra os números; o orçamento de 40 s limita o pior caso.

## Decisões tomadas sem você

| # | Decisão | Regra | product |
|---|---------|-------|---------|
| 1 | Scanner: Gitleaks, o mesmo binário do job `secrets` do CI, que lê `gitleaks:allow` e `.gitleaksignore` sem configuração. | `spec` | true |
| 2 | Sem Gitleaks na máquina, a etapa segue (falha aberta) e o card é avisado uma vez, na nota de início. | `spec` | true |
| 3 | O aviso no card é um `post_update` (evento `update` já existente), como no hook de branch protegida. Sem tipo novo em `cardEvent.ts`, sem mudança na API além do job, sem texto novo em `apps/app`/i18n. A tabela de impacto da spec previa um tipo de evento; o precedente mostra que não é preciso. | `repo_pattern` | true |
| 4 | Chave no `board.yml`: bloco `secretScan` com `enabled` (padrão `true`), no formato do bloco `sandbox`. | `repo_pattern` | true |
| 5 | A varredura entra no hook `PreToolUse` que o runner já injeta, não em hooks do git via `core.hooksPath`: estes substituiriam os hooks do repositório (husky, lefthook), teriam de ler a configuração de dentro do sandbox e cedem igual a `--no-verify`. | `spec` | false |
| 6 | `git add … && git commit` na mesma linha: os `git add` são reproduzidos numa cópia do índice (`GIT_INDEX_FILE`) antes da varredura, porque o hook roda antes da linha e o índice real ainda não tem os arquivos. `-a` e caminhos no commit também entram. | `spec` | false |
| 7 | Envio: varre `<origens do refspec> --not --remotes`, que cobre branch inexistente no remoto e exclui o que veio de `origin/<base>`. | `least_impact` | false |
| 8 | Erro ou estouro de tempo do Gitleaks deixa o commit passar e avisa o card, coerente com a falha aberta sem scanner. | `spec` | false |
| 9 | Recusa só com achado legível no relatório JSON; o código de saída sozinho não decide, porque o Gitleaks sai com 1 também em erro fatal. | `least_impact` | false |
| 10 | Suporte conferido no início com `gitleaks git --help`, sem versão mínima fixa; caminho absoluto resolvido no `PATH` e gravado na configuração do hook. | `least_impact` | false |
| 11 | `timeout` do hook de 10 s para 60 s, com orçamento de 40 s por varredura, para o aviso de falha chegar antes de o Claude Code liberar o comando. | `least_impact` | false |
| 12 | Descoberta não varre nem avisa: ela já tem commit e envio negados por `--disallowedTools`. | `repo_pattern` | false |
| 13 | Sem Gitleaks no relatório de saúde (`doctor`, tela de runners) e sem linha na Configuração do board; o estado aparece na nota de início de cada etapa. | `least_impact` | true |
| 14 | Textos da recusa e da nota em pt-br fixos no runner, como `refusalReason`/`refusalNote`, com arquivo, linha, regra e fingerprint; nunca `Secret`, `Match`, autor ou e-mail. Nota passa por `maskSecrets`. | `policy` | true |
| 15 | Não liberar `git reset` na lista do modo board; o motivo de recusa no envio sugere `git commit --amend`. | `least_impact` | false |
| 16 | Runner novo recebendo job de API antiga (sem `secretScan`): varredura ligada, que é o padrão da spec. | `spec` | false |
| 17 | Teste com Gitleaks real fica fora da suíte (o job `verify` do CI não tem o binário); a suíte usa um Gitleaks falso com git real, e o binário real é medido no passo 0 e no `/test`. | `policy` | false |

## Perguntas em aberto

Nenhuma.

## Referências não lidas

- O código-fonte e o `--help` do Gitleaks `8.30.1` não foram consultados nesta análise (sem acesso à web no ambiente e binário ausente na máquina). As flags `git --staged`, `--log-opts`, `--report-path`, `--log-level`, a leitura de `.gitleaksignore` a partir da fonte e o código de saída em erro vêm do uso no `ci.yml:94`, da seção "Varredura de segredo" do `docs/SETUP.md` e do conhecimento da ferramenta; o passo 0 da seção 10.8 mede cada uma antes do código.
