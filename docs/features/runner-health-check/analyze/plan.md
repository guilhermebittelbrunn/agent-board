# Plano: runner avisa o board quando o login do Claude vai expirar

- Spec: [`specs/features/runner-health-check.md`](../../../../specs/features/runner-health-check.md) (aprovada no board)
- Branch: `feat/runner-health-check` (já criada pelo board)
- Achado de origem: A38 em `specs/reference/AUDIT.md:552-556`
- Plano feito dentro de um ciclo, sem perguntas. Cada ponto que seria pergunta está na seção 13, já com a decisão aplicada.

## 1. Contexto

O runner instalado como serviço (`runner-service`) roda sem ninguém olhando. O login interativo do Claude Code
expira em dias e a CLI só avisa no terminal. Quando expira, cada etapa disparada falha do mesmo jeito até alguém
perceber. Hoje o board sabe se o runner está online (`isRunnerOnline`, `apps/api/(shared)/lib/runner/runner-claim.ts:9-17`)
e qual a versão dele (`runner.mapper.ts:30-32`), mas não sabe se ele consegue rodar uma etapa.

Resumo em uma frase: o runner passa a conferir o Claude Code, o login, `git`, `gh` e o Node, manda o resumo no poll,
o board para de entregar etapa a quem está sem login e a tela de credenciais mostra o que falta.

### 1.1 Corte de MVP (da spec, sem mudança)

1. Comando `agent-board-runner doctor`: Claude Code instalado e versão, login válido, tipo de login (interativo,
   token de longa duração, chave de API), `git`, `gh auth status` e versão do Node.
2. O runner roda a mesma checagem ao subir, a cada 6 horas e depois de um salto de relógio, e manda o resumo no
   corpo do `POST /runner/claim`, em campos nomeados e sem token.
3. "Minhas credenciais" mostra por runner "Pronto" ou o que falta, e um aviso quando o login é interativo,
   sugerindo `claude setup-token` para o serviço.
4. Com login inválido, o runner não pega etapas e o board trata a pessoa como sem runner disponível.
5. `docs/SETUP.md` ganha a orientação sobre `claude setup-token` antes do `service install`.

Fora do corte (da spec): renovar o login sozinho e notificação push. Também fica fora, por decisão desta análise
(seção 13): mudar o indicador "Seus runners" do cabeçalho, o "próximo passo" do card e o texto da notificação
`runner_offline`.

### 1.2 Apps impactados e papel

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Schema `runnerHealthSchema`, campo `health` opcional no `runnerClaimSchema`, `runnerHealthIssues` e `runnerHealthBlocksWork`, intervalo de 6 h |
| `apps/runner` | Módulo `health.ts`, comando `doctor`, checagem ao subir e periódica, saúde no corpo do poll, recusa local |
| `apps/api` | Guarda `health` no runner só quando muda; o `claim` não entrega etapa a runner bloqueado; a escolha de executor ignora runner bloqueado |
| `packages/sdk` | `RunnerDTO.health` |
| `apps/app` | Estado de saúde por runner em `RunnerList` (tela "Minhas credenciais") |
| `packages/internationalization` | Textos de saúde no bloco `credentials.runners` e ajuste do `RUN_EXECUTOR_UNAVAILABLE` |
| `docs` | `SETUP.md` (seção do runner) e `board/CONTRACT.md` (protocolo do runner) |

Papel no board: N/A. O runner é recurso da pessoa (`docs/SETUP.md:580-581`, "O runner é da pessoa, não do board").
A lista sai de `GET /runners` com `requireSessionApi`, filtrada por `ctx.profile.id` (`runnerRepository.listByUser`,
`runner.repository.ts:149-157`). A saúde viaja no mesmo DTO, então quem vê o runner é só quem o registrou.

Dependências externas: Claude Code CLI (`claude --version`, `claude auth status --json`), `git`, `gh`. Nenhuma
variável de ambiente nova, nenhuma dependência npm nova.

### 1.3 Fontes

- Spec lida inteira.
- Documentação de autenticação do Claude Code (https://code.claude.com/docs/en/authentication), lida em 2026-12-02.
  Fatos usados no plano:
  - `claude setup-token` gera um token OAuth de um ano, imprime no terminal e não salva em lugar nenhum. A pessoa
    coloca o valor em `CLAUDE_CODE_OAUTH_TOKEN`.
  - Ordem de precedência: `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_API_KEY`, `apiKeyHelper`, `CLAUDE_CODE_OAUTH_TOKEN`,
    perfis, e por último o login de `/login`.
  - `claude auth status --text` mostra a linha "Sign-in ends: between X and Y"; usar o Claude Code não estende o
    login.
  - Variáveis do bloco `env` de `~/.claude/settings.json` valem "não importa como o `claude` foi lançado" (página
    `env-vars`), e a página de autenticação cita as "settings files that can set it" para `CLAUDE_CODE_OAUTH_TOKEN`.
- Medido nesta máquina com a CLI 2.1.321 (sem gravar e-mail nem organização):

  | Situação | `loggedIn` | `authMethod` | `loginExpiresAt` | saída |
  |----------|-----------|--------------|------------------|-------|
  | login interativo | `true` | `claude.ai` | ISO, ~9 dias à frente | 0 |
  | `CLAUDE_CODE_OAUTH_TOKEN` no ambiente | `true` | `oauth_token` | `null` | 0 |
  | `CLAUDE_CODE_OAUTH_TOKEN` só no `env` de `settings.json` (via `CLAUDE_CONFIG_DIR` temporário) | `true` | `oauth_token` | `null` | 0 |
  | `ANTHROPIC_API_KEY` | `true` | `api_key` | `null` | 0 |
  | sem credencial (`CLAUDE_CONFIG_DIR` vazio) | `false` | `none` | `null` | 1 |

  A saída JSON também traz `email`, `orgId` e `orgName`. O runner lê só `loggedIn`, `authMethod` e
  `loginExpiresAt` e descarta o resto.
- O status é local: com um token falso, `loggedIn` volta `true`. Ele não prova que o servidor aceita o token
  (risco R1).

Referências não lidas: o relato em `claudeissues.com` citado pela spec (não era necessário depois da documentação
oficial).

## 2. Dados (Firestore)

Coleção existente `runner` (`RUNNER_TABLE`, `runner.mapper.ts:13`). Campo novo:

| Campo | Tipo | Default | `null`? | Justificativa |
|-------|------|---------|---------|---------------|
| `health` | objeto `RunnerHealth` (seção 10.1) | ausente | sim | O último resumo que o runner mandou no poll. `null` (ou ausente) para runner anterior a esta feature |

- Ownership: herdado do documento do runner (`userId`). Nenhuma consulta nova.
- `expiresAt` fica como string ISO dentro do objeto, não `Timestamp`: o valor é do runner, só é comparado e
  exibido, e a comparação "mudou ou não" fica trivial.
- Escrita só quando muda: `reportPatch` (`runner.repository.ts:99-107`) já grava `version` e `kinds` só quando
  diferem do que está guardado. A saúde entra na mesma comparação. Com o runner estável, a saúde muda só quando o
  login, uma versão ou o `gh` muda, o que dá poucas escritas por semana.
- Documentos antigos: o mapper lê `health` com `runnerHealthSchema.safeParse`; ausente ou inválido vira `null`.
  Sem backfill.
- Índice e regras do Firestore: nada muda (a API acessa pelo Admin SDK; `firestore.rules` é deny-all).

## 3. Contrato `@repo/sdk`

- `RunnerDTO` (`packages/sdk/src/types/board/runner.ts:12-24`) ganha `health: RunnerHealth | null`, com o tipo
  importado de `@repo/kanban-contract` como já é feito com `RunKind` (linha 1).
- Nenhuma action nova. `apiClient.runner.list` passa a trazer o campo.
- Quem quebra no typecheck: os fixtures de `RunnerDTO` em `apps/app/__tests__/runnerList.test.tsx:24-34`,
  `runnersStatus.test.tsx` e `cardNextStep.test.tsx` (ganham `health: null`). Nenhum código de produção monta
  `RunnerDTO` fora de `toRunnerDTO` na API.

## 4. API (`apps/api`)

Nenhuma rota nova e nenhum código de erro novo.

### 4.1 `POST /runner/claim`

- Guard e rota iguais (`app/(routes)/runner/claim/route.ts`). O corpo continua validado por `parseRunnerClaim`
  (`validation/run.schema.ts:75-80`), que usa o `runnerClaimSchema` do contrato. O campo `health` entra opcional
  e com `.catch(undefined)`: um resumo malformado vira `null` e não recusa o poll (decisão D7). Um runner que
  parasse de pegar trabalho por causa de um campo de diagnóstico seria pior que o problema que a feature resolve.
- `runnerRepository.claimNext` (`runner.repository.ts:310-401`): depois do `isBusy`, se
  `runnerHealthBlocksWork(report.health, now)`, grava o contato e o `reportPatch` e devolve `null` sem ler a fila
  de runs. O runner bloqueado segue com `lastSeenAt` em dia e aparece online na tela, com o motivo.
- `LEGACY_REPORT` (`runner.repository.ts:90-93`) ganha `health: null`.

### 4.2 Escolha de executor ("sem runner disponível")

Reaproveita o caminho que existe, sem motivo novo:

- `runner-claim.ts` ganha `isRunnerAvailable(runner, now)`: `isRunnerOnline(runner, now) &&
  !runnerHealthBlocksWork(runner.health, now)`. `isRunnerOnline` fica como está, porque o DTO usa ele para o
  selo Online/Offline (`runner.mapper.ts:91`).
- `executor-choice.ts:20` (`hasOnlineRunner`) e `executor-choice.ts:100-102` (`executorsForRuns`) passam a filtrar
  por `isRunnerAvailable`. `cycle.ts:53` (`onlineRunnerCount`) também, para um ciclo de duas specs não contar um
  runner sem login.
- Efeito, sem código novo no orquestrador:
  - Disparo (arrastar, rerun, resposta, ciclo): `chooseExecutorFor` devolve `no_executor`, e a rota responde
    `503 RUN_EXECUTOR_UNAVAILABLE` antes de o card entrar na fila (`docs/board/CONTRACT.md:208`).
  - Run que já estava na fila: `pumpBoard` termina com `no_runner` (`orchestrator.ts:456-468`), que é retentável
    (`run.ts:54-60`) e dispara a notificação `runner_offline` para quem disparou.
  - Run local já iniciado e não pego: `findUnclaimed` fecha com `no_runner` depois de 4 minutos, como hoje.
  - `hasOutdatedRunner` (`executor-choice.ts:141`) compara contra a lista já filtrada, então um runner sem login
    não vira `runner_outdated`.
- As views que decidem se os botões de rodar aparecem (`resolveExecutorFor`) passam a refletir a mesma regra.

### 4.3 Persistência

- `runner.mapper.ts`: `RunnerRecord` ganha `health: RunnerHealth | null`; `toDTO` lê com `toHealth(record.health)`;
  `toRunnerDTO` repassa `health`. `toPersistence` não muda (já passa o resto).
- `runner.repository.ts`: `reportPatch` compara `health` com `sameHealth` e grava `{ version, kinds, health }`
  quando qualquer um muda.

## 5. Front-end (`apps/app`)

- Tela: "Minhas credenciais" (`boards/(pages)/[id]/credentials/BoardCredentialsClient.tsx`), que já lista os
  runners com `RunnerList` e faz poll pelo `useListRunners`. Nenhuma rota, hook ou `queryKey` novo.
- `RunnerList.tsx` (`boards/(components)/RunnerList.tsx:78-147`): com o runner online, um segundo selo ao lado de
  Online/Offline e as linhas do que falta abaixo da linha de atividade. Detalhe na seção 10.5.
- Datas: `useFormatDisplayDateTime`, já usado no componente.
- Estados: health `null` (runner antigo), pronto, pronto com avisos, bloqueado. Offline não mostra saúde (D9).
- Fica igual: o popover "Seus runners" (`RunnersStatus.tsx`) e o `runnerAvailability` usado pelo "próximo passo"
  do card. O cabeçalho conta "online", e um runner sem login está online; mudar a contagem exige rever a copy do
  cabeçalho (D10).

## 6. i18n

Bloco `credentials.runners` de `packages/internationalization/translations/apps/app/pages/common/boards.ts:1177-1196`
ganha `health` (seção 10.6). Em `packages/internationalization/translations/packages/shared/utils.ts:169-170`, o
texto de `RUN_EXECUTOR_UNAVAILABLE` passa a cobrir o runner online sem login. Nenhum código de erro novo, então o
`apiErrorCodesTranslated.test.ts` não muda.

## 7. Autorização e segurança

- O token do Claude nunca sai da máquina. O runner monta o resumo campo a campo a partir do JSON de
  `claude auth status`; `email`, `orgId` e `orgName` não entram no objeto, nem no log, nem no `doctor`.
- O schema do contrato usa `z.object` (remove chaves desconhecidas), então um runner com defeito que mandasse
  campo extra não grava esse campo no Firestore.
- Strings do resumo têm teto de 100 caracteres (`MAX_RUNNER_VERSION_LENGTH`, `runner.ts:71`). O runner corta
  antes de mandar, para o board nunca descartar o resumo por tamanho.
- A saúde é dado da pessoa: só aparece em `GET /runners` (guard de sessão + `listByUser`).
- `docs/SETUP.md` vai orientar a guardar o token do `setup-token` no `env` de `~/.claude/settings.json`, que é do
  usuário. A alternativa de gravar o token no plist do LaunchAgent foi descartada: o plist precisa de modo `0644`
  (`cli.ts:471`), legível por outros usuários da máquina.

## 8. Testes (Vitest)

Todos unitários. Nenhum exige emulador: a consulta nova não existe (só um campo a mais no documento lido pela
transação já coberta), e a transação do `claim` tem teste com `db` falso em `runnerClaimTransaction.test.ts`.

| Arquivo | Nível | O que prova |
|---------|-------|-------------|
| `packages/kanban-contract/__tests__/runner.test.ts` | schema/função pura | `health` opcional vira `null`; resumo malformado vira `null` sem recusar o poll; chave extra é descartada; `runnerHealthIssues` para cada combinação; `runnerHealthBlocksWork` com `null`, login inválido, `expiresAt` no passado, Claude ausente, `gh` ausente (não bloqueia) |
| `apps/runner/__tests__/health.test.ts` (novo) | função pura com `exec` falso | Leitura de cada `authMethod` medido (seção 1.3); saída 1 com `loggedIn: false` vira `invalid`; JSON ilegível vira `unknown`; `claude` ausente; `expiresAt` no passado vira `invalid`; e-mail do JSON não aparece no resultado; corte em 100 caracteres; modo de teste pula o Claude; `describeHealth` nas linhas do `doctor` |
| `apps/runner/__tests__/health.test.ts` (monitor) | função pura com relógio falso | Primeira chamada checa; não checa de novo antes de 6 h; checa depois de 6 h; checa depois de um intervalo de 10 min sem chamada; bloqueado, checa de novo a cada 5 min |
| `apps/runner/__tests__/api.test.ts` | função pura | `claimRequest` leva `health` quando existe e omite quando `null` |
| `apps/runner/__tests__/poll.test.ts` | loop com `api` falso | O resumo vai em cada `claim`; um job recebido com saúde bloqueada vai para `runJob` com `blockedReason` |
| `apps/runner/__tests__/runJob.test.ts` | `runJob` com `api` falso | Com `blockedReason`, fecha a etapa como `failed` com o motivo, sem clonar nem abrir sessão |
| `apps/runner/__tests__/cli.test.ts` | parse | `parseArgs(["doctor"])` |
| `apps/runner/__tests__/runnerConstants.test.ts` | paridade | Intervalo de 6 h e `blocksWork` do runner iguais ao contrato, sobre uma tabela de resumos |
| `apps/api/__tests__/runnerClaimTransaction.test.ts` | repositório com `db` falso | Runner bloqueado: devolve `null`, não lê a fila de runs, grava `health` uma vez; saúde igual não grava; runner antigo sem `health` continua pegando run |
| `apps/api/__tests__/runnerClaim.test.ts` | função pura | `isRunnerAvailable`: online e pronto, online e bloqueado, offline, `health: null` |
| `apps/api/__tests__/executorChoice.test.ts` | lib com repositório mockado | Pessoa só com runner bloqueado recebe `no_executor` (não `runner_outdated`); com um bloqueado e um pronto, `local` |
| `apps/api/__tests__/runnersRoutes.test.ts` | rota com guard e repo mockados | `GET /runners` devolve `health` |
| `apps/app/__tests__/runnerList.test.tsx` | componente | Selo "Pronto"; selo "Não pronto" e linha de login inválido; aviso de login interativo com a data; texto de runner antigo; nada de saúde com runner offline |

Fixtures a atualizar: `apps/api/__tests__/runnerFixtures.ts` (`health: null` no `runnerFixture`) e os `RunnerDTO`
de `apps/app/__tests__/runnersStatus.test.tsx` e `cardNextStep.test.tsx`.

## 9. O que o `/test` vai percorrer

Diff com UI: a tela "Minhas credenciais" de um board, em claro, escuro e 390 px.

Como produzir cada estado com a API local e o emulador (`pnpm emulators`, `pnpm seed`, `pnpm dev`), registrando um
runner com `pnpm --filter runner cli register <código> --api http://localhost:3002`:

| Estado | Como produzir |
|--------|---------------|
| Pronto com aviso de login interativo | `pnpm --filter runner cli start` com o login normal da máquina |
| Pronto, token de longa duração | `start` com `CLAUDE_CODE_OAUTH_TOKEN=<qualquer valor>` no ambiente (o status é local) |
| Bloqueado, sem login | `start` com `CLAUDE_CONFIG_DIR=$(mktemp -d)` (medido: `loggedIn: false`) |
| Runner antigo | `POST /runner/claim` com corpo `{}` e o token do runner, sem o `start` rodando |
| Avisos de `gh` | `start` com um `PATH` sem `gh` |

Fluxos:

1. `agent-board-runner doctor` (pelo `pnpm --filter runner cli doctor`) em cada estado: linhas e código de saída.
2. Tela de credenciais em cada estado: selo, linhas, data do login interativo.
3. Com o runner bloqueado e nenhum outro: arrastar um card para uma etapa local mostra o erro
   `RUN_EXECUTOR_UNAVAILABLE` com o texto novo, e o card não entra na etapa.
4. Com o runner bloqueado, o terminal do runner mostra o aviso e não pega etapa; ao voltar o login (tirar o
   `CLAUDE_CONFIG_DIR`), a recuperação acontece em até 5 minutos sem reiniciar.

O que fica 🔒: o serviço launchd/systemd lendo o token do `settings.json` depois de um reboot, e o comportamento
com um login interativo expirado de verdade (precisa esperar a data).

## 10. Blueprint técnico

### 10.1 Contrato: `packages/kanban-contract/src/runner.ts`

```ts
const HOUR_MS = 60 * MINUTE_MS;
const HEALTH_INTERVAL_HOURS = 6;
/** The runner checks Claude Code, git and gh this often, and again when its clock jumps. */
export const RUNNER_HEALTH_INTERVAL_MS = HEALTH_INTERVAL_HOURS * HOUR_MS;

export const RUNNER_LOGIN_STATUSES = ["valid", "invalid", "unknown"] as const;
export type RunnerLoginStatus = (typeof RUNNER_LOGIN_STATUSES)[number];

/** `interactive` is the claude.ai sign-in, which ends in days; `long_lived_token` comes from `claude setup-token`. */
export const RUNNER_LOGIN_KINDS = [
    "interactive",
    "long_lived_token",
    "api_key",
    "other",
    "none",
] as const;
export type RunnerLoginKind = (typeof RUNNER_LOGIN_KINDS)[number];

const toolVersion = z
    .string()
    .trim()
    .min(1)
    .max(MAX_RUNNER_VERSION_LENGTH)
    .nullable();

/** What a runner reports about its machine. Named fields only: no token, e-mail or organization. */
export const runnerHealthSchema = z.object({
    claude: z.object({ installed: z.boolean(), version: toolVersion }),
    login: z.object({
        status: z.enum(RUNNER_LOGIN_STATUSES),
        kind: z.enum(RUNNER_LOGIN_KINDS),
        expiresAt: z.iso.datetime().nullable(),
    }),
    git: z.object({ installed: z.boolean(), version: toolVersion }),
    gh: z.object({ installed: z.boolean(), authenticated: z.boolean() }),
    node: z.object({ version: toolVersion }),
});
export type RunnerHealth = z.infer<typeof runnerHealthSchema>;

export const RUNNER_HEALTH_ISSUES = [
    "claude_missing",
    "login_invalid",
    "login_interactive",
    "git_missing",
    "gh_missing",
    "gh_unauthenticated",
] as const;
export type RunnerHealthIssue = (typeof RUNNER_HEALTH_ISSUES)[number];

const BLOCKING_ISSUES: ReadonlySet<RunnerHealthIssue> = new Set([
    "claude_missing",
    "login_invalid",
]);

const loginEnded = (login: RunnerHealth["login"], now: Date): boolean =>
    login.expiresAt !== null && Date.parse(login.expiresAt) <= now.getTime();

export function runnerHealthIssues(health: RunnerHealth, now: Date): RunnerHealthIssue[] {
    const issues: RunnerHealthIssue[] = [];
    if (!health.claude.installed) {
        issues.push("claude_missing");
    } else if (health.login.status === "invalid" || loginEnded(health.login, now)) {
        issues.push("login_invalid");
    } else if (health.login.kind === "interactive") {
        issues.push("login_interactive");
    }
    if (!health.git.installed) issues.push("git_missing");
    if (!health.gh.installed) issues.push("gh_missing");
    else if (!health.gh.authenticated) issues.push("gh_unauthenticated");
    return issues;
}

/** A runner older than the report sends no health and keeps taking work. */
export function runnerHealthBlocksWork(health: RunnerHealth | null, now: Date): boolean {
    return health !== null && runnerHealthIssues(health, now).some((issue) => BLOCKING_ISSUES.has(issue));
}
```

`runnerClaimSchema` (linhas 81-98):

```diff
         kinds: z.array(z.enum(RUN_KINDS)).min(1).max(MAX_REPORTED_KINDS).optional(),
+        health: runnerHealthSchema.optional().catch(undefined),
     })
     .transform((input) => ({
         version: input.version ?? null,
         kinds: [...new Set(input.kinds ?? LEGACY_RUNNER_KINDS)],
+        health: input.health ?? null,
     }));
```

O comentário do schema ganha uma frase: um resumo de saúde malformado vira `null` em vez de recusar o poll.

### 10.2 Runner: `apps/runner/src/health.ts` (novo)

O runner não importa `@repo/kanban-contract` em tempo de execução (`config.ts:41-46`), só tipos. As duas
constantes e o predicado de bloqueio são cópias, presas ao contrato por `runnerConstants.test.ts`, no mesmo padrão
de `POLL_MS` (`poll.ts:9-16`).

```ts
import type { RunnerHealth } from "@repo/kanban-contract";
import type { ExecResult } from "./service.ts";

/** Copy of `RUNNER_HEALTH_INTERVAL_MS` from `@repo/kanban-contract` (see `config.ts`). */
export const HEALTH_INTERVAL_MS = 21_600_000;
/** A runner without a login looks again this often, so signing in again takes effect without a restart. */
export const BLOCKED_RECHECK_MS = 300_000;
/** Polls are at most 2 minutes apart; a longer gap means the machine slept or a stage just ran. */
export const CLOCK_GAP_MS = 600_000;
const EXEC_TIMEOUT_MS = 15_000;
export const MAX_REPORTED_TEXT = 100;

export type HealthDeps = {
    exec: (file: string, args: string[], timeoutMs: number) => Promise<ExecResult>;
    nodeVersion: string;
    now: () => number;
};

const AUTH_METHOD_KIND: Record<string, RunnerHealth["login"]["kind"]> = {
    "claude.ai": "interactive",
    oauth_token: "long_lived_token",
    api_key: "api_key",
    none: "none",
};

/** Reads only `loggedIn`, `authMethod` and `loginExpiresAt`; the e-mail and organization stay out. */
export function loginOf(stdout: string, now: number): RunnerHealth["login"] { /* … */ }

/** `claudeCommand` is null in test mode (`--agent-command`), where the stub agent stands in for Claude. */
export async function checkHealth(deps: HealthDeps, claudeCommand: string | null): Promise<RunnerHealth> {
    // claude --version → installed/version
    // claude auth status --json → loginOf(stdout) (exit 1 still has the JSON)
    // git --version, gh --version, gh auth status
    // node: deps.nodeVersion
}

export function blocksWork(health: RunnerHealth | null, now: number): boolean { /* copy of the contract */ }

/** Lines for `doctor` and the runner's terminal, in the same words the board uses. */
export function describeHealth(health: RunnerHealth, now: number): string[] { /* … */ }

export type HealthMonitor = {
    current(): RunnerHealth | null;
    /** Checks again when the interval passed, the clock jumped, or the runner is blocked and 5 min passed. */
    refreshIfDue(): Promise<RunnerHealth>;
};

export function createHealthMonitor(input: {
    check: () => Promise<RunnerHealth>;
    now: () => number;
    log: (line: string) => void;
}): HealthMonitor { /* … */ }
```

Regras de `loginOf`:

| Entrada | `status` | `kind` |
|---------|----------|--------|
| `loggedIn: true`, `loginExpiresAt` nulo ou futuro | `valid` | pelo `authMethod` (desconhecido vira `other`) |
| `loggedIn: true`, `loginExpiresAt` no passado | `invalid` | pelo `authMethod` |
| `loggedIn: false` | `invalid` | `none` |
| saída que não é JSON, ou sem `loggedIn` booleano (CLI antiga sem `auth status`) | `unknown` | `other` |

`unknown` não bloqueia: uma CLI antiga sem `auth status` não pode tirar o runner do ar.

O monitor loga as linhas de `describeHealth` na primeira checagem e sempre que o conjunto de problemas muda. Quando
bloqueia, a linha diz: "sem login válido do Claude Code: o runner segue ligado mas não pega etapas até
`claude auth login` ou `claude setup-token`; nova checagem em 5 min".

### 10.3 Runner: arquivos existentes

`api.ts` (linhas 96-136):

```diff
-export function claimRequest(version: string | null): RunnerClaimRequest {
+export function claimRequest(version: string | null, health: RunnerHealth | null = null): RunnerClaimRequest {
     const sent = version?.trim().slice(0, MAX_VERSION_LENGTH).trim() ?? "";
     return {
         ...(sent === "" ? {} : { version: sent }),
         kinds: [...RUN_KINDS] as RunKind[],
+        ...(health === null ? {} : { health }),
     };
 }

 export function createRunnerApi(
     apiUrl: string,
     token: string,
     fetchImpl: Fetch = fetch,
-    version: string | null = null
+    version: string | null = null,
+    health: () => RunnerHealth | null = () => null
 ): RunnerApi {
     const base = trim(apiUrl);
-    const claimBody = claimRequest(version);
     return {
-        claim: () => call(fetchImpl, `${base}/runner/claim`, token, claimBody),
+        claim: () => call(fetchImpl, `${base}/runner/claim`, token, claimRequest(version, health())),
```

`poll.ts` (linhas 20-91):

```diff
 export type PollOptions = Omit<JobContext, "signal"> & {
     api: RunnerApi;
+    health?: HealthMonitor;
     …
 };
 …
     while (!options.signal.aborted) {
+        const health = (await options.health?.refreshIfDue()) ?? null;
         let job: …;
         try {
             job = (await options.api.claim()).job;
 …
-        const result = await runJob(job, options);
+        const blockedReason = blocksWork(health, now())
+            ? "O login do Claude Code nesta máquina não é válido. Rode claude auth login, ou claude setup-token para o runner como serviço."
+            : undefined;
+        const result = await runJob(job, { ...options, blockedReason });
```

A API desta feature não entrega etapa a runner bloqueado. O `blockedReason` só age contra uma API anterior a ela, e
transforma a falha confusa da sessão numa falha que diz o que fazer.

`run-job.ts`: `JobContext` ganha `blockedReason?: string`; em `runJob`, logo depois do `isSafeJob` (linha 499-503):

```diff
+        if (ctx.blockedReason !== undefined) {
+            throw new StepFailed(ctx.blockedReason);
+        }
```

`cli.ts`:

- `ParsedArgs` ganha `{ command: "doctor" }`; `parseArgs` reconhece `doctor`; `USAGE` ganha a linha
  `agent-board-runner doctor` com a frase "doctor confere Claude Code, login, git, gh e Node nesta máquina".
- `execQuietly(file, args, timeoutMs?)` repassa `timeout` ao `execFile`. O tipo de `ServiceDeps.exec` aceita o
  terceiro argumento opcional sem mudar quem já chama.
- `doctor()`: `checkHealth({ exec: execQuietly, nodeVersion: process.version, now: Date.now }, "claude")`, imprime
  `describeHealth` com `say` e devolve `1` quando `blocksWork`, senão `0`. Uma última linha lembra que o serviço
  usa o `PATH` gravado no `service install` e que a tela "Minhas credenciais" mostra o que o serviço enxerga.
- `start()`: cria o monitor com `check = () => checkHealth(deps, isDefaultAgent ? options.agent.command : null)`,
  em que `isDefaultAgent` é "o `--agent-command` não foi passado" (o `parseStart` precisa expor isso, por exemplo
  `agentIsClaude: agentCommand === undefined`). Chama `await monitor.refreshIfDue()` antes de "buscando trabalho",
  passa `monitor.current` ao `createRunnerApi` e `health: monitor` ao `pollForWork`.

### 10.4 API: pseudo-diffs

`runner-claim.ts`:

```ts
/** Online and able to run a stage: a runner without a Claude Code login is left out. */
export function isRunnerAvailable(
    runner: Pick<RunnerRecord, "lastSeenAt" | "deletedAt" | "health">,
    now: Date
): boolean {
    return isRunnerOnline(runner, now) && !runnerHealthBlocksWork(runner.health, now);
}
```

`executor-choice.ts`:

```diff
-    return runners.some((runner) => isRunnerOnline(runner, now));
+    return runners.some((runner) => isRunnerAvailable(runner, now));
 …
-            (await runnerRepository.listByUser(userId)).filter((runner) =>
-                isRunnerOnline(runner, now)
+            (await runnerRepository.listByUser(userId)).filter((runner) =>
+                isRunnerAvailable(runner, now)
```

O comentário de `executorsForRuns` (linhas 84-90) ganha: "Um runner sem login do Claude não conta, e a run termina
como sem runner."

`cycle.ts:53`: `isRunnerOnline` vira `isRunnerAvailable`.

`runner.mapper.ts`:

```diff
     kinds: RunKind[];
+    /** The last health report; `null` for a runner older than that report. */
+    health: RunnerHealth | null;
 …
+const toHealth = (value: unknown): RunnerHealth | null => {
+    const parsed = runnerHealthSchema.safeParse(value);
+    return parsed.success ? parsed.data : null;
+};
 …
             kinds: toKinds(record.kinds),
+            health: toHealth(record.health),
 …
 export function toRunnerDTO(…): RunnerDTO {
     return {
         …
         kinds: runner.kinds,
+        health: runner.health,
```

`runner.repository.ts`:

```diff
 const LEGACY_REPORT: RunnerClaimInput = {
     version: null,
     kinds: [...LEGACY_RUNNER_KINDS],
+    health: null,
 };
+
+const sameHealth = (left: RunnerHealth | null, right: RunnerHealth | null) =>
+    JSON.stringify(left) === JSON.stringify(right);

-/** The version and kinds the runner reports are written only when they change, not on every poll. */
+/** The version, kinds and health the runner reports are written only when they change, not on every poll. */
 function reportPatch(stored, report) {
     return stored.version === report.version &&
-        sameKinds(stored.kinds, report.kinds)
+        sameKinds(stored.kinds, report.kinds) &&
+        sameHealth(stored.health, report.health)
         ? {}
-        : { version: report.version, kinds: report.kinds };
+        : { version: report.version, kinds: report.kinds, health: report.health };
 }
 …
                 if (await this.isBusy(transaction, stored)) { … }
+                if (runnerHealthBlocksWork(report.health, now)) {
+                    touchInTransaction(transaction, runnerRef, { stored, now, extra: reported });
+                    return null;
+                }
```

`sameHealth` por `JSON.stringify` funciona porque os dois lados passam pelo mesmo `runnerHealthSchema`, que devolve
as chaves na ordem do schema.

Exemplo de corpo do poll:

```json
{
  "version": "57b932d (feat/runner-health-check) · instalado em 2026-12-02T15:00:00.000Z",
  "kinds": ["card", "discovery"],
  "health": {
    "claude": { "installed": true, "version": "2.1.321 (Claude Code)" },
    "login": { "status": "valid", "kind": "interactive", "expiresAt": "2026-12-11T07:15:31.364Z" },
    "git": { "installed": true, "version": "git version 2.47.1" },
    "gh": { "installed": true, "authenticated": true },
    "node": { "version": "v22.12.0" }
  }
}
```

Resposta: igual a hoje, `{ "data": { "job": null } }` ou `{ "data": { "job": { … } } }`. Com login inválido,
sempre `{ "data": { "job": null } }`.

Tabela `error.code` → status: nenhum código novo. Os que a feature passa a produzir em mais casos:

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `RUN_EXECUTOR_UNAVAILABLE` | 503 | Disparo sem runner online e pronto (agora inclui o online sem login) |

Documento no Firestore, `runner/{runnerId}`: os campos de hoje mais `health` no formato do exemplo acima (ou
`null`).

### 10.5 App: `RunnerList.tsx`

```tsx
const healthIssues =
    runner.online && runner.health !== null
        ? runnerHealthIssues(runner.health, new Date())
        : [];
const blocked = runner.online && runnerHealthBlocksWork(runner.health, new Date());
…
<Badge dot pulse=… variant=…>{online/offline}</Badge>
{runner.online && runner.health !== null ? (
    <Badge variant={blocked ? "destructive" : "success"}>
        {blocked ? runnersCopy.health.blocked : runnersCopy.health.ready}
    </Badge>
) : null}
…
<p className="text-sm">{activityLine(…)}</p>
{runner.online && runner.health === null ? (
    <p className="text-muted-foreground text-xs">{runnersCopy.health.unknown}</p>
) : null}
{healthIssues.length > 0 ? (
    <ul className="flex flex-col gap-0.5 text-xs">
        {healthIssues.map((issue) => (
            <li className={BLOCKING_TONE…} key={issue}>
                {fillMessage(runnersCopy.health.issues[issue], { date: … })}
            </li>
        ))}
    </ul>
) : null}
```

- Problema que bloqueia em `text-destructive`; aviso em `text-warning`. São tokens do tema, que já cobrem claro e
  escuro (`badge.tsx:15-17`).
- `{date}` só existe em `login_interactive`, formatado com `useFormatDisplayDateTime`.
- Os comandos (`claude setup-token`, `claude auth login`, `gh auth login`) ficam dentro da copy, como texto. A
  copy do passo de registro já faz assim (`boards.ts:1210-1228`).
- O `new Date()` no render é o mesmo relógio que o componente já usa para as datas; a lista refaz o poll e
  re-renderiza.
- Pode valer extrair `runnerHealthView(runner, now)` num módulo `runnerHealth.ts` ao lado, se o JSX ficar longo.
  Fica a critério do `/develop`.

### 10.6 i18n

Em `boards.ts`, dentro de `credentials.runners`:

```ts
health: {
    ready: "Pronto",
    blocked: "Não pronto",
    unknown: "Esta versão do runner não informa se está pronta. Atualize com pnpm --filter runner install-bin.",
    issues: {
        claude_missing: "Claude Code não encontrado no PATH do runner.",
        login_invalid:
            "Sem login válido do Claude Code. O board não manda etapas para este runner até você entrar de novo com claude auth login ou configurar um token com claude setup-token.",
        login_interactive:
            "Login interativo do Claude, válido no máximo até {date}. Para o runner como serviço, gere um token de longa duração com claude setup-token.",
        git_missing: "git não encontrado no PATH do runner.",
        gh_missing: "GitHub CLI (gh) não encontrado no PATH do runner.",
        gh_unauthenticated: "GitHub CLI (gh) sem login. Rode gh auth login.",
    },
},
```

As chaves de `issues` usam os mesmos nomes de `RUNNER_HEALTH_ISSUES`, para o componente indexar sem tabela de
tradução no meio. Um teste do componente percorre `RUNNER_HEALTH_ISSUES` e confere que toda chave existe.

Em `translations/packages/shared/utils.ts`:

```diff
             RUN_EXECUTOR_UNAVAILABLE:
-                "Nenhum runner seu está online. Inicie o runner e tente de novo.",
+                "Nenhum runner seu está online e pronto. Inicie o runner ou veja em Minhas credenciais o que falta, e tente de novo.",
```

### 10.7 Documentação

`docs/SETUP.md`, seção do serviço (depois do bloco de comandos, `:584-597`), um parágrafo:

> O login interativo do Claude Code termina em poucos dias e o serviço não tem ninguém para entrar de novo. Antes do
> `service install`, gere um token de um ano com `claude setup-token` e coloque o valor em
> `~/.claude/settings.json`, no bloco `"env": { "CLAUDE_CODE_OAUTH_TOKEN": "<token>" }`. O Claude Code lê esse
> arquivo não importa como foi aberto, então o serviço enxerga o token sem que ele vá para o plist ou para a unit.
> Deixe o arquivo só para o seu usuário (`chmod 600 ~/.claude/settings.json`). `agent-board-runner doctor` mostra o
> tipo de login que a máquina usa, e a tela "Minhas credenciais" mostra o que o runner em execução enxerga.

No bloco de comandos (`:584-589`), uma linha: `agent-board-runner doctor   # confere Claude Code, login, git, gh e Node`.

`docs/board/CONTRACT.md:193` e a regra em `:218-220`: o corpo do `claim` passa a `{ version?, kinds?, health? }`; nova
regra "Um runner que manda `health` com o Claude ausente ou sem login válido não recebe `run` e não conta como
executor: o disparo responde `503 RUN_EXECUTOR_UNAVAILABLE` e a fila termina a run com `no_runner`. Um resumo
malformado é ignorado, e um runner que não manda o campo conta como pronto."

### 10.8 Ordem de implementação e commits

1. `feat(kanban-contract)`: schema, funções, intervalo e testes.
2. `feat(runner)`: `health.ts` e testes do módulo.
3. `feat(runner)`: `doctor`, monitor no `start`, saúde no poll e recusa local (api, poll, run-job, cli e testes).
4. `feat(api)`: mapper, repositório e `claim` (com `runnerClaimTransaction.test.ts`, fixtures).
5. `feat(api)`: `isRunnerAvailable` na escolha de executor e no ciclo (com `executorChoice.test.ts`, `runnerClaim.test.ts`).
6. `feat(sdk)`: `RunnerDTO.health`.
7. `feat(app)`: saúde na `RunnerList` (com `runnerList.test.tsx` e fixtures).
8. `feat(internationalization)`: textos de saúde e `RUN_EXECUTOR_UNAVAILABLE`.
9. `docs`: `SETUP.md` e `board/CONTRACT.md`.
10. `docs(features): runner-health-check`.

O commit 6 pode vir logo depois do 1 se o typecheck da API pedir o tipo antes (a API importa `RunnerDTO` no mapper).

### 10.9 Env e config

Nenhuma variável nova no board. Na máquina do runner, a orientação do `SETUP.md` usa a variável que já existe no
Claude Code (`CLAUDE_CODE_OAUTH_TOKEN`). Repositórios importados não mudam (`kit/` e `.kanban/board.yml` intocados).

## 11. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **`doctor` lista o estado da máquina**
  `agent-board-runner doctor` mostra uma linha para Claude Code (versão ou "não encontrado"), login (tipo e, no
  interativo, a data máxima), git, gh (instalado e autenticado) e Node. Com o Claude ausente ou sem login válido,
  sai com código 1; com só avisos (gh sem login, login interativo), sai com 0. Nenhuma linha mostra e-mail,
  organização ou token.

- [ ] **O poll leva o resumo de saúde**
  Com o runner ligado, cada `POST /runner/claim` leva `health` com os cinco blocos nomeados. O documento do runner no
  Firestore ganha `health` na primeira chamada, e polls seguintes com a mesma saúde não gravam o campo de novo. O
  JSON enviado não contém o token do Claude, o e-mail nem a organização.

- [ ] **Checagem ao subir, a cada 6 horas e depois de um salto de relógio**
  O `start` checa antes de começar a buscar trabalho. Depois disso, checa de novo quando passam 6 horas, quando o
  intervalo entre duas voltas do poll passa de 10 minutos (máquina dormiu ou uma etapa acabou) e, com o runner
  bloqueado, a cada 5 minutos. Entrar de novo no Claude com o runner ligado libera o runner em até 5 minutos sem
  reiniciar.

- [ ] **Runner sem login não pega etapa**
  Com `loggedIn: false` (ou `loginExpiresAt` no passado), o `claim` responde `{ job: null }` mesmo com run local na
  fila, e o terminal do runner explica o motivo. A tela mostra o runner como Online e "Não pronto", com a linha
  de login inválido.

- [ ] **Board trata como sem runner disponível**
  Se o único runner online da pessoa está sem login, arrastar um card para uma etapa local responde
  `503 RUN_EXECUTOR_UNAVAILABLE` com o texto novo e o card não entra na etapa. Uma run já na fila termina com
  `no_runner` (retentável), e nenhuma sessão do Claude abre. Com um segundo runner pronto, a etapa vai para ele.

- [ ] **Login interativo é aviso, não bloqueio**
  Com login interativo válido, o runner pega etapas normalmente. A tela mostra "Pronto" e a linha
  "Login interativo do Claude, válido no máximo até {data}…" sugerindo `claude setup-token`. Com token de longa
  duração (`CLAUDE_CODE_OAUTH_TOKEN`) ou chave de API, a linha não aparece.

- [ ] **Runner antigo continua funcionando**
  Um runner que manda `{}` ou só `{ version, kinds }` continua recebendo etapas e contando como executor. A tela
  mostra "Esta versão do runner não informa se está pronta…" e nenhum selo de saúde. Um `health` malformado no corpo
  (campo com tipo errado, string acima de 100 caracteres) não recusa o poll: o runner é tratado como antigo.

- [ ] **Offline não mostra saúde**
  Um runner offline mostra só o selo Offline e "Sem contato desde…", mesmo que tenha saúde gravada, para a tela não
  dizer "Pronto" sobre uma máquina desligada.

- [ ] **Avisos de git e gh não bloqueiam**
  Sem `gh` no PATH, ou com `gh` sem login, o runner segue pegando etapas e a tela mostra a linha correspondente em
  tom de aviso. Sem `git`, idem (a etapa falha no clone, como hoje, com a mensagem do git).

- [ ] **Modo de teste não depende do Claude**
  `start --repo-base file://… --agent-command "node …/stub-agent.mjs"` não roda `claude auth status` nem bloqueia
  por login, e o fluxo de smoke do `SETUP.md` segue igual.

- [ ] **API anterior à feature: recusa local com motivo**
  Se uma API sem a regra entregar um job a um runner bloqueado, o runner fecha a etapa como falha com o texto
  "O login do Claude Code nesta máquina não é válido…", sem clonar nem abrir sessão.

- [ ] **Tela em claro, escuro e 390 px**
  Os selos e as linhas de saúde ficam legíveis nos dois temas, e a 390 px a lista quebra linha sem rolagem
  horizontal nova (a rolagem pré-existente de A39 não conta).

- [ ] **Documentação**
  `docs/SETUP.md` explica `claude setup-token` e onde colocar o token antes do `service install`, e lista o
  `doctor`. `docs/board/CONTRACT.md` descreve o campo `health` e a regra de bloqueio.

## 12. Riscos

| # | Risco | Mitigação |
|---|-------|-----------|
| R1 | `claude auth status` é local: um token revogado no servidor aparece como válido, e as etapas falham como hoje | O caso comum da spec (login interativo que expira) aparece pela data. Checar com chamada real gasta cota; fica como evolução se o caso aparecer |
| R2 | A semântica de `loginExpiresAt` (a data mais tardia das duas que o `--text` mostra) não está documentada no JSON | Copy diz "válido no máximo até {data}". O bloqueio pela data só age quando ela já passou, o que é seguro nos dois sentidos |
| R3 | O formato do JSON de `auth status` muda numa versão da CLI | Leitura defensiva: sem `loggedIn` booleano vira `unknown`, que não bloqueia |
| R4 | `gh auth status` usa a rede e pode demorar | Timeout de 15 s por comando; falha vira `authenticated: false`, só aviso |
| R5 | A notificação `runner_offline` diz "nenhum seu estava online" quando o runner estava online sem login | Aceito no MVP (D11); a tela de credenciais mostra o motivo real |
| R6 | O "próximo passo" do card pode dizer que um runner livre vai pegar a etapa enquanto ele está sem login | Só afeta run local já iniciada; ela fecha com `no_runner` em 4 minutos. Registrado como evolução (D10) |
| R7 | O token no `settings.json` vale para todo uso do Claude Code nessa conta da máquina, não só para o runner | Dito no `SETUP.md`; é o comportamento documentado do Claude Code |

## 13. Perguntas em aberto (decididas no ciclo)

| # | Pergunta | Decisão adotada | Regra | Tipo |
|---|----------|-----------------|-------|------|
| D1 | Login interativo vira aviso ou bloqueio? | Aviso. Bloqueia só Claude ausente ou login inválido/expirado | spec | produto |
| D2 | Intervalo da checagem? | 6 h, mais "depois de um salto de relógio", implementado como intervalo de mais de 10 min entre duas voltas do poll (inclui o fim de uma etapa longa). Custo: um `auth status` local por etapa, aceitável | spec + least_impact | técnica |
| D3 | Como saber se o login é válido: chamada real ou status local? | `claude auth status --json`, local e sem cota. Chamada real fica fora (R1) | least_impact | técnica |
| D4 | O que bloqueia além do login? | Só Claude ausente. `git` e `gh` aparecem como aviso | least_impact | escopo (produto) |
| D5 | Runner antigo, sem `health`? | Conta como pronto e continua pegando etapas; tela diz que a versão não informa | repo_pattern (`LEGACY_RUNNER_KINDS`) | técnica |
| D6 | Como o board trata o runner sem login? | Como sem runner: `isRunnerAvailable` na escolha de executor, reaproveitando `no_executor` → `RUN_EXECUTOR_UNAVAILABLE`/`no_runner`. Sem motivo novo. Texto do `RUN_EXECUTOR_UNAVAILABLE` passa a dizer "online e pronto" | repo_pattern | nome visível (produto) |
| D7 | Saúde malformada no poll? | Vira `null` (`.catch(undefined)`), sem recusar o claim | least_impact | técnica |
| D8 | Onde o serviço lê o token do `setup-token`? | `env` de `~/.claude/settings.json`, documentado no `SETUP.md`. Não gravar no plist (`0644`) nem criar armazenamento no runner | least_impact (medido na seção 1.3) | técnica |
| D9 | Mostrar saúde de runner offline? Mostrar versões na tela? | Não e não. Saúde só com runner online; versões só no `doctor` | least_impact | produto (UI) |
| D10 | Mudar o popover "Seus runners" e o "próximo passo" do card? | Não. A spec pede só a tela de credenciais; mudar a contagem exige rever a copy "online" do cabeçalho | spec + least_impact | escopo (produto) |
| D11 | Ajustar a notificação `runner_offline` para o caso sem login? | Não neste corte | least_impact | nome visível (produto) |
| D12 | Modo de teste (`--agent-command`) checa o Claude? | Não; Claude e login saem como `unknown`, sem bloquear | least_impact | técnica |
| D13 | Runner bloqueado para de fazer poll? | Não. Segue fazendo poll (presença e saúde); a API devolve `job: null`. Contra uma API antiga, recusa local com motivo | least_impact | técnica |
| D14 | Rechecagem com o runner bloqueado | A cada 5 min, para o login novo valer sem reiniciar | least_impact | técnica |
| D15 | Código de saída do `doctor` | 1 quando bloqueia, 0 com só avisos (como `service` devolve 1 em falha, `cli.ts:500-505`) | repo_pattern | técnica |
| D16 | Nome dos selos | "Pronto" e "Não pronto" | spec ("pronto ou o que falta") | nome visível (produto) |
