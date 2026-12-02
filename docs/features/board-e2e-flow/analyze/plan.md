# Plano: teste E2E do fluxo principal do board

- **Spec:** [`spec.md`](../spec.md) (arquivada; estava em `specs/features/board-e2e-flow.md`). O problema, a evidência e o corte de MVP vêm de lá; este plano trata do como.
- **Modo:** gerado dentro de um `/cycle` autônomo. As decisões que viraram pergunta em outro modo estão em "Perguntas em aberto", cada uma com a opção adotada.
- **Restrição de paralelismo:** outras specs rodam depois no mesmo working tree. Esta feature não toca `orchestrator.ts`, `retry-events.ts`, `runner.repository.ts`, `kanban-contract/src/run.ts`, `kanban-contract/src/runner.ts`, a rota `runner/runs/[runId]/heartbeat`, `github/webhook/route.ts`, `apps/runner/src/session.ts` nem `apps/runner/src/cli.ts`. A lista fechada de arquivos está na seção 10.1.

## Etapa 1: análise

### 1. Contexto

**Resumo.** Uma spec Playwright nova, `boardFlow.spec.ts`, entra como dono pelo login do GitHub no emulador, importa o repositório `agent-board-demo/sample-app` do cliente falso do GitHub, sincroniza o backlog e leva três cards por Análise, Executando, Revisando e Testando até Aguardando PR com o executor falso. Um dos cards para numa pergunta, outro falha e é repetido. Por fim, um membro `viewer` abre o mesmo board e não vê os controles de disparo.

**Objetivo.** Colocar o fluxo que o board existe para fazer na rede de regressão do CI (job `e2e`, `.github/workflows/ci.yml:142-188`), que hoje só cobre login, conta e acessibilidade (`apps/e2e/tests/`).

**Corte de MVP (da spec, sem alteração):**

1. Importar como dono e ver as colunas do `board.yml`.
2. Mover um card de Tarefas para Análise; o card chega a Aguardando PR e a timeline mostra o relatório de cada etapa.
3. Roteiro com `needs_input`: a pergunta aparece no card, a resposta vai pela tela e a etapa segue.
4. Roteiro com falha: o card mostra a nova tentativa agendada e depois o sucesso.
5. Um `viewer` abre o board e não vê os controles de disparo.

**Fora de escopo (da spec):** runner real com `apps/runner/scripts/stub-agent.mjs`; ciclo, descoberta e merge de PR. Também fica fora: validar tema, responsivo e layout (regra de ouro 11; isso continua com o `agent-browser` no `/test` de cada feature) e rodar o board no projeto `mobile` do Playwright (`CRITICAL_FLOWS` em `apps/e2e/playwright.config.ts:24` continua só com `signIn`).

**Apps impactados:**

| Camada | Impacto |
|--------|---------|
| `apps/e2e` | Spec nova, helpers de suporte, env do app no `stackEnv`, aquecimento de rota no `global.setup` |
| `apps/api` | Só o script de emulador `scripts/fake-executor.mjs` ganha o comando `due`. Nenhuma rota, repositório ou orquestrador muda |
| `apps/app` | `hasActiveRun.ts` lê o intervalo de polling de uma env, só no emulador; `env.ts` e `.env.example` declaram a env |
| `packages/*` | Nenhum |
| `.github/workflows/ci.yml` | Nenhuma mudança: `pnpm e2e` já roda tudo em `apps/e2e/tests` |

**Papel no board.** Dono (import, sync, mover, responder, convidar) e `viewer` (só lê). A autorização já existe na API (`apps/api/app/(guards)/board.ts:25-55`, `apps/api/(shared)/lib/board-access.ts`); o teste observa o reflexo dela na tela.

**Genérico × específico.** Específico do produto: tudo fica em `apps/*`.

#### 1.1 Fontes

- Spec lida por completo. A referência externa da spec ([Playwright: Best Practices](https://playwright.dev/docs/best-practices)) foi coletada pela própria spec em 2026-12-01; não foi relida aqui porque nada no plano depende de um detalhe dela além do que a spec já resume (testar o visível e isolar o estado).
- Sem ClickUp, Figma ou prints.

#### 1.2 O que o código já oferece (evidência)

| Peça | Onde | O que importa para o E2E |
|------|------|--------------------------|
| Executor falso | `apps/api/(shared)/lib/orchestrator/executor.ts:56-94`, `fake-executor.ts:15,51-68,119-146` | Só existe com `isEmulated()`. Cada run responde depois de `FAKE_RUN_DURATION_MS = 3000`, consumindo o próximo resultado do roteiro em `fakeExecutorScript/<boardId>__<slug>`; sem roteiro, `success`. `needs_input` traz `FAKE_QUESTION` ("Qual caminho a etapa deve seguir?", opções "Seguir o plano" e "Reduzir o escopo") |
| Relatório na timeline | `orchestrator.ts:555-590` (só leitura) | O relatório falso vira evento `complete_stage` na timeline: `### Executor de teste: <comando> concluída` |
| Roteiro gravado por script | `apps/api/scripts/fake-executor.mjs:47-68` | `script <boardId> <slug> <outcome...>` e `expire`. Recusa rodar fora do emulador (`refuseSeedReason`, linhas 24-31) |
| Escolha do executor | `executor-mode.ts:18-31` | Sem runner online e sem tarefa agendada, o emulador escolhe `fake`; o board mostra os controles porque `board.executor !== null` (`BoardClient.tsx:101,138`) |
| Tick só em leitura | `tick-safely.ts:14-44`, chamado por `GET boards/[id]/cards` e `GET boards/[id]/cards/[slug]` | O card só anda quando alguém lê o board. Quem lê é o polling da tela |
| Polling da tela | `apps/app/.../boards/(components)/hasActiveRun.ts:4,19-21`, usado por `useListBoardCards.tsx:48` e `useFindBoardCardBySlug.tsx:49` | 15 s enquanto algum card está `queued` ou `running` |
| Timeline acompanha o card | `CardDetailClient.tsx:376-389` | Quando `card.updatedAt` muda, os eventos são relidos. Não precisa de polling próprio |
| Espera da nova tentativa | `run.repository.ts:536-540` + `kanban-contract/src/run.ts:68-87` | A primeira nova tentativa espera 30 s (`notBefore`). `decide.ts:673-674` só inicia a run quando `notBefore` passa |
| Falha repetível | `kanban-contract/src/run.ts:50-66`, `cardState.ts:67-73` | `failed` com `endReason: "agent"` volta para `queued` com `retries + 1` enquanto `retries < maxStageRetries` (default do schema em `boardConfig.ts:147-152`) |
| Gate de aprovação | `decide.ts:583-584`, `board.mapper.ts:180-181` | `approvalGate` é `false` por padrão, então o `approval: optional` da Análise não segura o card |
| Repositório de exemplo | `github-sample-repositories.ts:20-78,398-416` | `sample-app` tem as colunas Análise, Executando, Revisando, Testando, Aguardando PR e três specs `approved`: `search-cards`, `keyboard-shortcuts`, `dark-theme` |
| Permissão no GitHub falso | `github-sample-repositories.ts:11-18`, `github-fake-client.ts:282-296` | Logins fora de `SAMPLE_COLLABORATOR_ROLES` são `admin` no repositório |
| Acesso ao board exige GitHub | `board-access.ts:165-168` | Perfil sem `github` recebe `BOARD_NOT_FOUND`. As contas de e-mail do seed (`seed-emulator.mjs:19-22`) não servem: o teste entra pelo popup do GitHub do emulador, como `githubSignIn.spec.ts:24-41` já faz |
| Convite por login | `board-member.schema.ts:10-13`, `board-access.ts:94-100` | O convite pendente é ativado quando a pessoa com aquele login abre o board |
| Caminho de teclado para mover | `CardMoveMenu.tsx:42-109` | Menu "Ações de {title}" com "Mover para {column}". Para quem não pode disparar nem priorizar, o menu não é renderizado |
| Sync do backlog | `apps/api/app/(routes)/boards/[id]/cards/sync/route.ts`, botão `BoardSyncButton.tsx:31` ("Sincronizar backlog") | Depois do import, os cards só aparecem em Tarefas após o sync |
| Isolamento do E2E | `global.setup.ts:29-36`, `support/stackEnv.ts:117-148` | O setup zera os emuladores; o env dos servidores é reconstruído a partir do `.env.example` |
| Precedente de teste no emulador | `apps/api/__tests__/orchestratorRuns.emulator.test.ts:294` | O mesmo caminho (todas as etapas até a PR) já passa no nível de rota; o E2E prova a tela em cima dele |

### 2. Dados (Firestore)

N/A para produto: nenhuma coleção ou campo novo. O E2E escreve só pelo script de emulador:

- `fakeExecutorScript/<boardId>__<slug>`: `{ outcomes, claims }`, como hoje.
- Comando novo `due`: atualiza `run/<activeRunId>.notBefore` e `card/<cardId>.activeRun.notBefore` para o instante atual (ambos gravados como `Date`, como `activeRunDocument` faz em `card.mapper.ts:316-325`). Recusa quando o card não tem run viva ou a run não está `queued`.

Sem índice novo e sem mudança de regras.

### 3. Contrato `@repo/sdk`

N/A.

### 4. API

Nenhuma rota, guard, schema ou `error.code` novo. A única mudança em `apps/api` é o script `scripts/fake-executor.mjs` (comando `due`), que só roda contra o emulador.

### 5. Front-end

Nenhuma tela nova. Uma mudança pequena em `hasActiveRun.ts`:

- `ACTIVE_RUN_REFETCH_MS = 15_000` continua exportado como o padrão.
- Função pura nova `resolveActiveRunRefetchMs(raw, emulated)`: devolve o inteiro de `raw` quando `emulated` é verdadeiro e o valor é um inteiro ≥ 500; em qualquer outro caso, 15 000. String vazia conta como ausência (política do ciclo, §3).
- `activeRunRefetchInterval` passa a usar o valor resolvido uma vez no módulo, com `process.env.NEXT_PUBLIC_BOARD_REFETCH_MS` e `isEmulated()` de `@repo/auth/emulator` (que lê `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` no browser).
- `apps/app/env.ts` declara `NEXT_PUBLIC_BOARD_REFETCH_MS: z.string().optional()` no bloco `client` e no `runtimeEnv`; `apps/app/.env.example` publica `NEXT_PUBLIC_BOARD_REFETCH_MS=""` com uma linha dizendo que só vale no emulador.

Nenhum seletor acessível novo é necessário: o menu de mover tem `triggerLabel`, a pergunta é uma `region` com `aria-labelledby` (`CardQuestions.tsx:238-240`), e as colunas têm título visível.

### 5.4 i18n

Nenhuma chave nova. A spec E2E lê as cópias do dicionário real por `support/dictionary.ts`, como as specs atuais. Chaves usadas (todas em `packages/internationalization/translations/apps/app/pages/common/boards.ts`): `board.sync` (linha 131), `columns.tasks` (154), `card.actions` e `card.moveTo` (226, 228), `turn.retry` (288), bloco `trigger.confirm` (397), bloco de perguntas (`submit`/`submitAndResume`), bloco `members.invite` (`login`, `role`, `submit`) e `roles.viewer`.

### 6. Autorização e segurança

- A regra continua na API (`requireBoardApi` + `resolveBoardAccess`). O E2E só confere que a tela do `viewer` não oferece mover nem disparar.
- O comando `due` herda a recusa de `refuseSeedReason`: não alcança um projeto real.
- `NEXT_PUBLIC_BOARD_REFETCH_MS` é ignorada fora do emulador. Em produção, mesmo preenchida por engano, o polling continua em 15 s; o teste unitário prova isso.
- Logins e e-mails do teste são fictícios (`e2e-owner-<sufixo>@example.com`), criados só no Auth emulator. Nenhuma credencial vai para arquivo.

### 7. Testes

| Teste | Nível | O que prova |
|-------|-------|-------------|
| `apps/app/__tests__/hasActiveRun.test.ts` (estender) | Unit | `resolveActiveRunRefetchMs`: emulado com `"1000"` → 1000; não emulado com `"1000"` → 15 000; `""`, `"abc"`, `"0"`, `"-5"`, `"200"` → 15 000 |
| `apps/e2e/__tests__/stackEnv.test.ts` (estender) | Unit | O env do `app` sai com `NEXT_PUBLIC_BOARD_REFETCH_MS`; o da `api` não |
| `apps/e2e/tests/boardFlow.spec.ts` (novo) | E2E (processo externo) | O objeto do teste é a integração inteira: tela, API, orquestrador por leitura, executor falso e Firestore emulado. Nenhum teste de rota prova que a tela mostra a pergunta, aceita a resposta, mostra a nova tentativa e esconde os controles do `viewer` |

O comando `due` do script não ganha teste próprio: a spec E2E é quem o usa, e um erro nele faz o cenário de falha não terminar.

#### 7.1 Desenho da spec E2E

Um arquivo, `test.describe.configure({ mode: "serial", retries: 0 })`, só no projeto `chromium`.

- **Por que `retries: 0`:** o `sample-app` só pode ser importado uma vez por banco (`wizard.readConfig.alreadyHasBoard`), e o reset dos emuladores acontece só no `global.setup`. Uma nova tentativa da Playwright falharia no import e esconderia a falha real. Com `failOnFlakyTests: isCi` (`playwright.config.ts:40`), passar na segunda tentativa já reprova o CI, então a nova tentativa não acrescenta nada.
- **Estado compartilhado:** `beforeAll` cria um `BrowserContext` do dono e entra pelo popup do GitHub com o login `e2e-owner-<sufixo>`; o `sufixo` é `Date.now().toString(36)`, para não colidir com o cache de permissão do cliente falso dentro do mesmo processo da API. O `boardId` sai da URL depois do import.
- **Esperas:** nada de `waitForTimeout`. Cada mudança de estado é um `expect(...).toBeVisible({ timeout })` ou `expect.poll`, com o polling da tela em 1 s (env do `stackEnv`). Teto por espera: 30 s (o `expect.timeout` do config) para mudança de etapa; 60 s para o card chegar de Tarefas a Aguardando PR.

Cenários:

1. **Import.** `/pt-br/boards/new` → escolher `sample-app` → confirmar → a URL vira `/pt-br/boards/<id>` → as colunas Tarefas, Análise, Executando, Revisando, Testando e Aguardando PR estão visíveis → "Sincronizar backlog" → os cards de `search-cards`, `keyboard-shortcuts` e `dark-theme` aparecem em Tarefas.
2. **Caminho feliz (`search-cards`, sem roteiro).** Menu "Ações de <título>" → "Mover para Análise" → diálogo → "Disparar Análise" → o card aparece na coluna Aguardando PR → na página do card, a timeline tem "Executor de teste: /analyze concluída", "/develop concluída", "/review concluída" e "/test concluída".
3. **Pergunta (`keyboard-shortcuts`, roteiro `needs_input`).** Grava o roteiro, move para Análise, abre o card → a região de perguntas mostra "Qual caminho a etapa deve seguir?" com a recomendada marcada → envia → o card sai de "Aguardando você", a timeline mostra a resposta e "/analyze concluída", e o card chega a Aguardando PR.
4. **Falha e nova tentativa (`dark-theme`, roteiro `failed`).** Grava o roteiro, move para Análise → o card mostra "Nova tentativa em … s" → `fake-executor.mjs due <boardId> dark-theme` → a timeline mostra "/analyze falhou" seguida de "/analyze concluída" e o card sai de Análise.
5. **Viewer.** O dono convida `e2e-viewer-<sufixo>` como `viewer` na tela de membros. Um segundo contexto entra pelo popup com esse login e abre `/pt-br/boards/<id>` → vê os três cards → nenhum botão "Ações de <título>" existe → na página de um card, não há "Rodar de novo" nem "Parar".

### 8. O que o `/test` percorre

Esta feature não muda tela; o único efeito visível em produção é nenhum (o polling só muda no emulador). O `/test` então:

- roda `pnpm --filter app test`, `pnpm --filter e2e test` e `pnpm e2e` inteiro, e registra o tempo de `pnpm e2e` e o tempo só da spec nova;
- confere o sinal de pronto da spec: altera localmente `resolveTransition` para que o sucesso em Revisando não leve a Testando, roda `pnpm --filter e2e e2e -- boardFlow`, vê falhar, e reverte (nada disso é commitado);
- confere o modo degradado: sem `NEXT_PUBLIC_BOARD_REFETCH_MS`, `pnpm --filter app build` passa e o teste unitário cobre os 15 s;
- não precisa de passada com `agent-browser` em light/dark/mobile: o diff não altera layout. Se o `/develop` precisar mexer em algum componente para dar seletor acessível, aí sim a passada volta a valer para aquela tela.

### 9. Critérios de aceite (base para o `/test`)

1. A spec nova passa localmente com `pnpm e2e` a partir de um emulador limpo.
2. Ela falha quando a transição de Revisando para Testando é quebrada de propósito.
3. Teto de tempo: a spec `boardFlow` leva no máximo 4 min, e o job `e2e` do CI no máximo 8 min. Base medida em 2026-12-01 nas runs 46653845527 a 46708642029 do `ci.yml`: o job levou de 2 min 28 s a 3 min 6 s, e o passo `pnpm e2e` 85 s na run 46708642029.
4. Sem `NEXT_PUBLIC_BOARD_REFETCH_MS`, ou fora do emulador, o polling da tela continua em 15 s.
5. O `viewer` não vê "Ações de <título>" nem os controles de etapa na página do card.
6. As specs E2E existentes continuam passando na mesma rodada.

## Etapa 2: blueprint técnico

### 10.1 Arquivos tocados (lista fechada)

| Arquivo | Ação |
|---------|------|
| `apps/api/scripts/fake-executor.mjs` | Editar: comando `due` |
| `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/hasActiveRun.ts` | Editar: intervalo resolvido |
| `apps/app/env.ts` | Editar: `NEXT_PUBLIC_BOARD_REFETCH_MS` |
| `apps/app/.env.example` | Editar: variável vazia com comentário |
| `apps/app/__tests__/hasActiveRun.test.ts` | Editar: casos de `resolveActiveRunRefetchMs` |
| `apps/e2e/support/stackEnv.ts` | Editar: bloco do `app` com `NEXT_PUBLIC_BOARD_REFETCH_MS: "1000"` |
| `apps/e2e/__tests__/stackEnv.test.ts` | Editar: caso novo |
| `apps/e2e/support/githubSignIn.ts` | Criar: `signInThroughEmulatorPopup` extraído de `githubSignIn.spec.ts` |
| `apps/e2e/tests/githubSignIn.spec.ts` | Editar: importar o helper extraído |
| `apps/e2e/support/fakeExecutor.ts` | Criar: `scriptOutcomes(boardId, slug, outcomes)` e `releaseRetry(boardId, slug)` |
| `apps/e2e/support/board.ts` | Criar: `boardIdFromUrl`, `cardActions(page, title)`, `columnRegion(page, name)` |
| `apps/e2e/tests/global.setup.ts` | Editar: aquecer `/pt-br/boards/e2e-warm-up` e a página de card |
| `apps/e2e/tests/boardFlow.spec.ts` | Criar |
| `docs/SETUP.md` | Editar: uma linha sobre `NEXT_PUBLIC_BOARD_REFETCH_MS` na seção do E2E, se a seção listar envs |

Nada em `packages/*`, `.github/workflows/ci.yml` ou nos arquivos reservados para as outras specs.

### 10.2 Pseudo-diffs

`apps/api/scripts/fake-executor.mjs`

```js
// USAGE ganha:  node scripts/fake-executor.mjs due <boardId> <slug>
// cabeçalho: `due` traz para agora a nova tentativa agendada do card, para não esperar o backoff.
const COMMANDS = ["script", "expire", "due"];
...
} else if (command === "due") {
    const cardRef = db.collection("card").doc(cardId);
    const runId = (await cardRef.get()).data()?.activeRunId;
    const runRef = runId ? db.collection("run").doc(runId) : null;
    const run = runRef ? (await runRef.get()).data() : undefined;
    if (!run || run.status !== "queued") {
        process.stderr.write(`${cardId} has no queued run.\n`);
        process.exit(1);
    }
    const now = new Date();
    await runRef.update({ notBefore: now });
    await cardRef.update({ "activeRun.notBefore": now });
    process.stdout.write(`Run ${runId} of ${cardId} can start now. Open the board to apply it.\n`);
}
```

`hasActiveRun.ts`

```ts
import { isEmulated } from "@repo/auth/emulator";

export const ACTIVE_RUN_REFETCH_MS = 15_000;
const MIN_EMULATED_REFETCH_MS = 500;

/** The emulator may poll faster so a stage of the fake executor shows up in seconds. */
export function resolveActiveRunRefetchMs(raw: string | undefined, emulated: boolean): number {
    const parsed = Number(raw || Number.NaN);
    return emulated && Number.isInteger(parsed) && parsed >= MIN_EMULATED_REFETCH_MS
        ? parsed
        : ACTIVE_RUN_REFETCH_MS;
}

const activeRunRefetchMs = resolveActiveRunRefetchMs(
    process.env.NEXT_PUBLIC_BOARD_REFETCH_MS,
    isEmulated()
);

export const activeRunRefetchInterval = (...) =>
    hasActiveRun(data) ? activeRunRefetchMs : false;
```

O `/develop` decide entre ler `process.env.NEXT_PUBLIC_BOARD_REFETCH_MS` direto (como `packages/auth/emulator.ts` faz) ou importar `env` de `@/env`. Se `@/env` quebrar os testes que importam `hasActiveRun.ts`, fica a leitura direta, com a declaração em `env.ts` mantida para o build validar o formato.

`apps/e2e/support/stackEnv.ts`

```ts
// O polling da tela em 1 s faz cada etapa do executor falso aparecer em poucos segundos.
const E2E_APP_BLOCK = { NEXT_PUBLIC_BOARD_REFETCH_MS: "1000" };
...
Object.assign(env, emulatorBlock(emulators), OFFLINE_BLOCK, crossAppUrls(app, urls),
    app === "app" ? E2E_APP_BLOCK : {});
```

`apps/e2e/support/fakeExecutor.ts`

```ts
const runFakeExecutor = (args: string[]) =>
    execFileSync(process.execPath, ["scripts/fake-executor.mjs", ...args], {
        cwd: path.join(APPS_ROOT, "api"),
        env: { ...process.env, ...buildStackEnv("api") },
        stdio: "pipe",
    });

export const scriptOutcomes = (boardId: string, slug: string, outcomes: FakeOutcome[]) =>
    runFakeExecutor(["script", boardId, slug, ...outcomes]);
export const releaseRetry = (boardId: string, slug: string) =>
    runFakeExecutor(["due", boardId, slug]);
```

`apps/e2e/tests/boardFlow.spec.ts` (esqueleto)

```ts
const boardsCopy = ptBr.apps.app.pages.common.boards;
const suffix = Date.now().toString(36);
const owner = { email: `e2e-owner-${suffix}@example.com`, displayName: "E2E Owner", screenName: `e2e-owner-${suffix}` };
const viewer = { email: `e2e-viewer-${suffix}@example.com`, displayName: "E2E Viewer", screenName: `e2e-viewer-${suffix}` };

test.describe.configure({ mode: "serial", retries: 0 });

let ownerPage: Page;
let boardId: string;

test.beforeAll(async ({ browser }) => {
    ownerPage = await (await browser.newContext()).newPage();
    await signInThroughEmulatorPopup(ownerPage, owner);
    await expect(ownerPage).toHaveURL(`${APP_URL}/${LOCALE}/boards`);
});

test("the owner imports sample-app and sees the board.yml columns", ...);
test("a card walks from Tarefas to Aguardando PR and the timeline reports each stage", ...);
test("a question stops the stage and the answer resumes it", ...);
test("a failed stage shows its retry and then succeeds", ...);
test("a viewer sees the board without the run controls", ...);
```

`apps/e2e/tests/global.setup.ts`

```ts
await compileRoutes(page, [
    `/${LOCALE}/account`,
    `/${LOCALE}/boards/new`,
    `/${LOCALE}/boards/e2e-warm-up`,
    `/${LOCALE}/boards/e2e-warm-up/cards/e2e-warm-up`,
]);
```

A conta comum recebe 404 nessas URLs, mas a rota compila do mesmo jeito; é isso que tira o primeiro compile do `next dev` do orçamento da spec do board.

### 10.3 Env nova

| Variável | Onde | Valor |
|----------|------|-------|
| `NEXT_PUBLIC_BOARD_REFETCH_MS` | `apps/app` (`env.ts`, `.env.example` vazio) | Só o E2E preenche (`"1000"`, via `stackEnv`). Local opcional. Em produção não se configura e, se configurada, é ignorada |

Nenhuma env na `api` e nada no Vercel.

### 10.4 Ordem de implementação e commits

Sem SDK e sem i18n. Ordem proposta:

1. `chore(api): let the fake executor script release a scheduled retry` (`scripts/fake-executor.mjs`)
2. `feat(app): poll the board faster on the emulator when asked` (`hasActiveRun.ts`, `env.ts`, `.env.example`, teste)
3. `refactor(e2e): share the emulator GitHub sign-in` (helper + `githubSignIn.spec.ts`)
4. `test(e2e): cover the board stage flow with the fake executor` (`stackEnv` + teste, `fakeExecutor.ts`, `board.ts`, `global.setup.ts`, `boardFlow.spec.ts`)
5. `docs(features): board-e2e-flow`

### 10.5 Riscos

- **Tempo do CI.** Cada etapa do executor falso leva 3 s mais até 1 s de polling, e o card precisa de cinco etapas. Estimativa por card no caminho feliz: perto de 25 s; três cards e o import cabem nos 4 min. O `/test` mede e registra o número; se passar do teto, a primeira alavanca é rodar os cenários 3 e 4 só até o card sair de Análise.
- **Teste instável.** O roteiro é determinístico (transação em `claimFromScript`, `executor.ts:18-32`); a fonte de instabilidade que sobra é o compile do `next dev`, coberto pelo aquecimento no setup.
- **Popup do Auth emulator.** Os seletores do popup dependem da versão do `firebase-tools` (comentário em `githubSignIn.spec.ts:10-14`). Extrair o helper deixa essa dependência num lugar só.
- **Cópia de "nova tentativa".** O texto do próximo passo para uma nova tentativa fala de runner (`boards.ts:723-725`), o que soa estranho com o executor falso. O teste confere o selo `turn.retry` ("Nova tentativa em … s"), não esse parágrafo. Ajustar a cópia fica fora do corte.

## Pré-requisitos manuais de infra

Nenhum para a entrega. O `/develop` não precisa de nada além do que já roda o `pnpm e2e` hoje:

- **JDK 21** na máquina para os emuladores (o CI já instala em `ci.yml:157-161`).
- **Chromium da Playwright** instalado (`pnpm --filter e2e exec playwright install chromium`; o CI já cacheia).
- **Portas 3000, 3002, 8080, 9099 livres**, ou `E2E_APP_PORT`/`E2E_API_PORT` apontando para outras (`support/urls.ts:13-14`). O `reuseExistingServer: false` da API e do app faz o `pnpm e2e` recusar um `pnpm dev` aberto.

Se algum desses faltar na máquina do `/test`, o critério vira "não verificado", não reprovado (política do ciclo, §5).

## Perguntas em aberto

Decididas sem perguntar, pela escada spec, padrão do repo e menor raio de impacto:

1. **Acelerar o polling da tela no emulador por env?**
   Opções: (a) env `NEXT_PUBLIC_BOARD_REFETCH_MS`, lida só com `isEmulated()`; (b) nenhuma mudança no app, com o teste recarregando a página em laço.
   **Adotada: (a)**, porque é a recomendação da spec. O recarregamento em laço testaria um caminho que o usuário não usa (SSR a cada passo) e deixaria cada espera mais lenta.

2. **Como encurtar os 30 s da primeira nova tentativa?**
   Opções: (a) env no `run.repository.ts` que troca o backoff no emulador; (b) comando `due` no script de emulador que traz `notBefore` para agora; (c) esperar os 30 s.
   **Adotada: (b).** Não toca código de produção nem arquivo que a `run-heartbeat-lease` pode mexer, e segue o padrão do comando `expire` que já existe. (a) mexeria no caminho de produção por causa de um teste; (c) gasta 30 s do CI em cada rodada.

3. **Acelerar o tick do orquestrador?**
   Não é preciso. O tick roda em cada leitura (`tick-safely.ts`), então quem dita o ritmo é o polling da pergunta 1, e `FAKE_RUN_DURATION_MS` (3 s) já é curto. Nada muda em `orchestrator.ts`.

4. **Mover o card por arrastar ou pelo menu?**
   **Adotado: menu "Ações de <título>"** (`CardMoveMenu.tsx:42`), que é o caminho de teclado do mesmo `onMove`. Arrastar com dnd na Playwright é a fonte clássica de instabilidade, e a spec pede o comportamento (mover dispara a etapa), não o gesto.

5. **Teto de tempo do job.**
   **Adotado: spec `boardFlow` ≤ 4 min e job `e2e` ≤ 8 min.** A base medida é de 2 min 28 s a 3 min 6 s por job; o `timeout-minutes: 25` do `ci.yml` continua como está.

6. **Novas tentativas da Playwright na spec do board.**
   **Adotado: `retries: 0` só nesta spec**, pelo motivo da seção 7.1. A alternativa, um script que apaga o board do `sample-app` antes de cada tentativa, acrescenta um script de limpeza que nada mais usa.

Para revisar de manhã (escopo e nome visível): nenhuma. A spec não tem decisão de produto pendente e a feature não cria texto de UI.
