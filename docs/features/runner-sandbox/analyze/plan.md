# Plano: sessões do runner dentro do sandbox do Claude Code

Spec de origem: [`spec.md`](../spec.md) (aprovada em
2026-12-01). Branch de trabalho: `feat/ui-ux-polish`. Rodada autônoma (`/cycle`): as decisões abaixo seguem
`.claude/cycle-policy.md`, depois a recomendação da spec, depois o padrão do repo e, por último, o menor
raio de impacto. Cada uma está em "Perguntas em aberto" com a alternativa descartada.

## Etapa 1. Análise

### 1. Contexto

O runner local abre `claude -p` sem supervisão, num worktree dentro de `~/.agent-board-runner`, e a sessão lê
conteúdo não confiável (spec, comentário de PR, anexo). Hoje as únicas barreiras são `acceptEdits` mais a lista
`--allowedTools` (`apps/runner/src/session.ts:109-152`) e o hook de branch protegida. Um comando liberado
(`pnpm test`, um script do repositório) lê qualquer arquivo do usuário e fala com qualquer host.

O caso concreto da spec: o runner tira os tokens `kbl_` do ambiente (`session.ts:158-177`), mas o mesmo token
está em `~/.agent-board-runner/runners/<runnerId>.json` (`apps/runner/src/credentials.ts:42-56`,
`config.ts:24-32`). Há mais dois lugares com segredo na pasta do runner que a spec não citou e que este plano
também fecha:

- `runs/<runId>/mcp.json` e `runs/<runId>/protected-branch.json` guardam o token da execução
  (`run-job.ts:320-343`, `run-job.ts:368-375`). O diretório `runs/` tem o de **todas** as execuções em curso
  na máquina, inclusive as de outros boards.
- `config.json` (formato antigo, `config.ts:26`) pode ainda existir até a migração rodar.

**Objetivo.** Um board pode ligar o sandbox nativo do Claude Code no `board.yml`. Ligado, os comandos de shell
da sessão só escrevem no worktree (e no que o git precisa), não leem as pastas com segredo e só falam com a
lista de domínios. Ligado ou não, a ferramenta Read nega as mesmas pastas. A execução registra se rodou com
sandbox e o card mostra isso.

**Corte de MVP (o da spec, sem mudança):**

1. Bloco opcional `sandbox` no `board.yml` (`enabled`, `allowedDomains`). Desligado por padrão.
2. Leitura negada da pasta do runner e de `~/.ssh` sempre; com sandbox, também no sandbox.
3. Rede: GitHub, registro do npm, o host da API do board e os domínios extras do `board.yml`.
4. A execução grava `sandboxed` e a linha do tempo do card mostra.
5. Bloco comentado no `kit/.kanban/board.yml`.

**Fora de escopo (da spec):** sandbox ligado por padrão; contêiner ou VM; sessões na nuvem (tarefa agendada).
Também fora, por decisão deste plano: recusar o claim de runner antigo para board com sandbox (ver P4), isolar
um repositório de outro dentro da pasta do runner (P6) e qualquer item no relatório de saúde do runner.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk` (só tipo), `apps/runner`, `apps/api`,
`apps/app`, `packages/internationalization`, `kit/`, docs (`docs/board/DECISIONS.md`, `docs/board/CONTRACT.md`,
`docs/PRE-PRODUCTION.md`).

#### 1.1 Fontes

- Spec `runner-sandbox` e as duas páginas que ela cita.
- [Sandboxing](https://code.claude.com/docs/en/sandboxing), relida em 2026-12-03 para fixar as chaves:
  `sandbox.enabled`, `sandbox.failIfUnavailable` (sai na partida se não houver sandbox),
  `sandbox.allowUnsandboxedCommands` (com `false`, o modelo não consegue pedir para rodar fora do sandbox),
  `sandbox.network.allowedDomains`, `sandbox.filesystem.denyRead` / `allowRead` / `allowWrite`
  (a regra de caminho mais estreito vence; `~/` é a home e `/x` é absoluto nesse bloco),
  `sandbox.excludedCommands`. Read e Edit seguem as regras de permissão, não o sandbox; nas regras de permissão
  o caminho absoluto é `//caminho`. No Linux exige `bubblewrap` e `socat`; no macOS usa Seatbelt.
  Com `--dangerously-skip-permissions`, hosts fora da lista passam sem pergunta (salvo opção de lista estrita),
  e o retry fora do sandbox roda sem pergunta.
- Precedente direto: `protected-branch-guard` (campo novo do `board.yml` → `RunnerJob` → arquivo
  `--settings` por execução), em `docs/features/protected-branch-guard/`.

Referências não lidas: o final da página de sandboxing (a partir do caractere 100000) não foi lido; o texto
exato da mensagem de `failIfUnavailable` não está na parte lida.

### 2. Dados (Firestore)

Coleção `run` (`apps/api/(shared)/mappers/run.mapper.ts:12`). Um campo novo:

| campo | tipo | default | null? | por quê |
|-------|------|---------|-------|---------|
| `sandboxed` | `boolean \| null` | `null` em `newRunDocument` | sim | `null` = o runner não informou (runner antigo, executor `fake`, nuvem). Gravado uma vez no `finishRun`. |

Nada muda no documento do board: o `config` guardado é reprocessado pelo schema na leitura
(`board.mapper.ts:107-109`), então boards antigos ganham `sandbox: { enabled: false, allowedDomains: [] }` sem
migração. Nenhuma consulta nova, nenhum índice.

### 3. Contrato

`@repo/kanban-contract` (fonte única, regra 12):

- `boardConfig.ts`: `sandboxConfigSchema` + chave `sandbox` com `.prefault({})`; `SANDBOX_DOMAIN` (regex) e
  `MAX_SANDBOX_DOMAINS = 50`; `SANDBOX_BASE_DOMAINS`; `sandboxAllowedDomains(config)` junta base + extras
  sem repetição.
- `runner.ts`: `RunnerJob.sandbox: { enabled: boolean; allowedDomains: string[] }`; `RUNNER_EXITS` ganha
  `sandbox_unavailable`; `runnerFinishSchema` ganha `sandboxed: z.boolean().optional()`;
  `endReasonOfRunnerExit` mapeia `sandbox_unavailable` → `sandbox_unavailable`.
- `run.ts`: `RUN_END_REASONS` ganha `sandbox_unavailable`. Ele **não** entra em `RETRYABLE_END_REASONS`
  (`run.ts:61-67`): a máquina não muda sozinha entre tentativas, como `no_credential` e `runner_outdated`.

`@repo/sdk`: `RunDTO` (`packages/sdk/src/types/board/run.ts:16`) ganha `sandboxed: boolean | null`. Nenhuma
action nova. `BoardDTO.config` já é `BoardConfig`, então o app recebe `config.sandbox` de graça.

Quem quebra: todo `Record<RunEndReason, …>` exaustivo. Achado: o bloco `discoveries.detail.failed` do
dicionário (`boards.ts:695-715`), indexado em `DiscoveryNotices.tsx:30`. `PREVIOUS_FAILURE` em
`retry-events.ts:3` é `Partial`, não quebra. As fixtures `jobFixture` do runner e os testes de `toRunnerJob`
precisam do campo `sandbox`.

### 4. API

Nenhuma rota nova. Três pontos:

- `lib/runner/runner-job.ts` (`toRunnerJob`): envia `sandbox: { enabled, allowedDomains:
  sandboxAllowedDomains(board.config) }`.
- `runner/runs/[runId]/finish/route.ts` + `runnerRepository.finishRun` (`runner.repository.ts:602-650`):
  `RunnerFinishWrite` ganha `sandboxed: boolean | null`; a transação grava `sandboxed` junto de `turns`. A rota
  passa `parsed.value.sandboxed ?? null`.
- `lib/runner/runner-finish.ts` (`finishMarkdown`): uma linha a mais na nota da linha do tempo, montada só de
  valores já validados (mantém a regra do comentário em `runner-finish.ts:33-35`). `EXIT_NOTE` ganha
  `sandbox_unavailable`. A rota precisa do board para saber se ele pede sandbox; ela já tem o helper
  `boardRepository.findById` importado (`finish/route.ts:20-25`), e a leitura extra só acontece quando
  `finished.recorded` e `run.kind === "card"`.

Guard: `requireRunnerApi` / `requireRunnerToken`, sem mudança. Nenhum `error.code` novo: a recusa por sandbox
indisponível chega pelo `complete_stage` do runner como `runnerExit`, e o motivo vira `endReason`.

`mappers/run.mapper.ts`: `sandboxed` em `RunRecord`, `newRunDocument` (`null`), `toDTO`
(`typeof === "boolean" ? valor : null`) e `toRunDTO`.

### 5. Runner (`apps/runner`), o grosso da tarefa

O runner não importa `@repo/kanban-contract` em tempo de execução (`config.ts:39-45`), só tipos. As regras
ficam no runner, com cópia de constante onde precisar, como já é feito com `RUN_KINDS` em `job.ts:10`.

**5.1 Leitura negada (sempre).** Função nova `deniedReadPaths(home)` em `session.ts`:

```
<home>/runners      credenciais kbl_
<home>/runs         mcp.json e protected-branch.json de todas as execuções
<home>/logs         jsonl das sessões
<home>/config.json  formato antigo da credencial
~/.ssh
```

Ela vira regras `Read(//<caminho absoluto>/**)` (e `Read(//<home>/config.json)`, `Read(~/.ssh/**)`) somadas a
`deniedTools(job)`, que já vai em `--disallowedTools` e vale em todo modo de permissão, `skip` incluído
(comentário em `session.ts:88-91`). Hoje `deniedTools` devolve `[]` para card; passa a devolver as regras de
leitura para todo job. A assinatura muda para `deniedTools(job, home)`.

Limite, que vai escrito no `CONTRACT.md`: com sandbox desligado isso bloqueia a ferramenta Read (e Grep/Glob),
não um `cat` pelo Bash. Sem sandbox, o que segura o Bash é só a lista `permissions.allow` do repositório.

**5.2 Configurações do sandbox (board com `sandbox.enabled`).** `hookSettings(hookCommand)` vira
`sessionSettings({ hookCommand, sandbox })`, com `sandbox` `null` quando o board não pede:

```json
{
  "disableAllHooks": false,
  "hooks": { "PreToolUse": [ … igual a hoje … ] },
  "sandbox": {
    "enabled": true,
    "failIfUnavailable": true,
    "allowUnsandboxedCommands": false,
    "network": { "allowedDomains": ["github.com", "…", "<host da API>"] },
    "filesystem": {
      "denyRead": ["<home>/runners", "<home>/runs", "<home>/logs", "<home>/config.json", "~/.ssh"],
      "allowRead": ["<runDir>/bin"],
      "allowWrite": ["<git common dir do clone>"]
    }
  }
}
```

Dois pontos que a spec não previu e que quebrariam toda etapa:

- **O git do worktree escreve fora do worktree.** O worktree fica em `<home>/worktrees/<runId>` e o `.git` dele
  aponta para `<home>/repos/<owner>/<name>/.git/worktrees/<runId>` (`run-job.ts:180-199`, `git.ts`
  `worktreePlan`). `git commit` grava objetos e refs no diretório comum do clone. Sem `allowWrite` nele, todo
  commit falha dentro do sandbox. O caminho é `path.join(repoDir, ".git")`; `runSession` passa a receber
  `repoDir` (já existe em `runJob`).
- **O script `agent-board-upload` está em `<runDir>/bin`**, dentro de `runs/`, que fica negado. O
  `allowRead` do próprio `bin` (caminho mais estreito vence) mantém o envio de prints funcionando. O script
  chama `curl` para a API, por isso o host da API entra na lista de rede.

`allowUnsandboxedCommands: false` é obrigatório: sem ele o modelo pode pedir para rodar um comando fora do
sandbox, e com `skip` isso passaria sem pergunta.

Domínios: `job.sandbox.allowedDomains` (base + extras, montado pela API) mais `new URL(apiUrl).hostname`,
somado pelo runner porque só ele sabe o endereço que usa.

**5.3 Recusas antes de abrir a sessão** (em `runSession`, antes de escrever `mcp.json`):

- `ctx.permissions.mode === "skip"` e `job.sandbox.enabled` → falha com `sandbox_unavailable` e o texto
  "O board pede sandbox e este runner roda com --dangerously-skip-permissions; inicie o runner sem essa
  opção." A spec recomendava recusar "na partida do runner", mas na partida o runner não sabe quais boards
  pedem sandbox: a configuração chega com o job. Ver P3.
- Pré-requisito da máquina: função `sandboxSupport(platform, which)` em arquivo novo `sandbox.ts`.
  `darwin` → ok se `/usr/bin/sandbox-exec` existe; `linux` → ok se `bwrap` e `socat` estão no `PATH`;
  outra plataforma → indisponível. Falta → `sandbox_unavailable` com o texto do que instalar
  ("Instale bubblewrap e socat nesta máquina…"). `failIfUnavailable` fica como segunda barreira: se o Claude
  Code recusar mesmo assim, a sessão sai com código diferente de zero e cai no `error` de hoje.

Implementação: uma classe `SandboxUnavailable extends Error` em `run-job.ts`, tratada em `outcomeOfFailure`
como `exit: "sandbox_unavailable"`, como `JobRejected` (`run-job.ts:85-86`, `464-466`). `runnerClosesStage`
continua `true` para ela, então o runner manda `complete_stage` com `runnerExit: "sandbox_unavailable"`.

**5.4 Validação do job.** `isSafeJob` (`job.ts:47-68`) aceita `sandbox` ausente (API antiga → tratar como
desligado) ou `{ enabled: boolean, allowedDomains: string[] }` com no máximo 60 itens, cada um casando com a
cópia de `SANDBOX_DOMAIN`. Os domínios vão para JSON, não para shell, mas o runner não confia na rede (regra do
próprio `isSafeJob`). Helper `sandboxOf(job)` devolve `{ enabled: false, allowedDomains: [] }` quando ausente.

**5.5 Registro.** `ctx.api.finish` (`run-job.ts:544-552`) envia `sandboxed: true` quando a sessão abriu com o
bloco `sandbox`, `false` quando abriu sem, e nada quando falhou antes de abrir. `startNote` (`report.ts:63-68`)
ganha um sufixo "com sandbox" quando ligado. `REASON` em `report.ts:9-20` ganha `sandbox_unavailable`.

### 6. Front (`apps/app`)

Tela · Configuração do board · estados: carregando, vazio, erro, cheio (os da página, sem mudança).
Componentes reutilizados: `SettingsSection`, `SettingsHelp` (`apps/app/shared/components/ui/`) e a mesma `dl`
de `BoardRulesSummary.tsx:61-85`.

- **Configuração** (`[id]/settings/BoardSettingsClient.tsx`): seção nova "Sandbox das sessões", logo depois de
  "Etapas", somente leitura (a fonte é o `board.yml`). Componente novo
  `boards/(components)/BoardSandboxSummary.tsx`, sem `"use client"` próprio: dois itens na `dl`,
  "Situação" (Ligado / Desligado) e "Domínios liberados além dos padrões" (lista mono ou "—"), mais um
  `SettingsHelp` dizendo o que o sandbox faz e que a pasta do runner fica negada à leitura mesmo desligado.
  A spec dizia "na tabela de etapas", mas sandbox é do board inteiro, não de uma etapa; uma coluna repetiria o
  mesmo valor em toda linha. Ver P5.
- **Assistente de novo board** (`BoardRulesSummary.tsx`): um item a mais, "Sandbox das sessões", valor
  "Desligado" ou "Ligado · {count} domínios extras".
- **Card** (`cardRunReason.ts:56-104`): `endReason === "sandbox_unavailable"` → `reasonCopy.sandboxUnavailable`.
- **Linha do tempo**: nada no app; a linha vem pronta na nota do `finish` (seção 4).
- **Descobertas**: chave `sandbox_unavailable` em `failed`.

Sem direção visual nova, sem motion: a seção reaproveita os componentes da página. Não houve referência
visual (sem MCP da Uizze). Brainstorming/impeccable não foram acionados porque não há tela nova, só uma seção
de leitura no padrão das vizinhas.

### 7. i18n (pt-br)

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
board.card.runReason.sandboxUnavailable:
  "Esta máquina não roda o sandbox que o board pede. Veja o motivo na linha do tempo e rode de novo."
wizard.rules.sandbox: "Sandbox das sessões"
wizard.rules.sandboxOff: "Desligado"
wizard.rules.sandboxOn: "Ligado · {count} domínios extras"
wizard.rules.sandboxOnOne: "Ligado · 1 domínio extra"
wizard.rules.sandboxOnNone: "Ligado"
settings.sandbox.title: "Sandbox das sessões"
settings.sandbox.status: "Situação"
settings.sandbox.on: "Ligado"
settings.sandbox.off: "Desligado"
settings.sandbox.domains: "Domínios liberados além dos padrões"
settings.help.sandbox:
  "Ligado, os comandos do agente só escrevem no worktree e só acessam GitHub, o registro do npm, o board e os domínios do board.yml. Ligado ou não, o agente não lê a pasta de credenciais do runner nem ~/.ssh."
discoveries.detail.failed.sandbox_unavailable:
  "A máquina do runner não roda o sandbox que o board pede. Veja o motivo e comece de novo."
```

Nenhum `apiErrors` novo.

### 8. Autorização e segurança

- Nenhuma rota nova e nenhum papel novo. Quem muda o sandbox é quem muda o `board.yml` no repositório e
  recarrega a configuração (papel com `canConfigureBoard`, como hoje).
- Um repositório pode pôr `sandbox` em `.claude/settings.json` com `enabled: false`. O `--settings` da linha de
  comando tem precedência sobre as configurações do projeto, e `denyRead` é lista que soma entre escopos.
  Um `.claude/settings.local.json` do repositório fica abaixo do `--settings` também. Isso vai para a lista de
  "Verificar no `/test`" porque depende do Claude Code, não do nosso código.
- Hooks e servidores MCP locais rodam fora do sandbox (doc oficial). O hook do runner continua igual; hooks do
  repositório importado não ficam contidos. Registrado como risco, sem mitigação neste corte.
- Falsa segurança com runner antigo: ele ignora `job.sandbox` e roda sem sandbox. A nota do `finish` mostra
  "O board pede sandbox, mas este runner não informou se usou: atualize o runner" (seção 10.4). Ver P4.
- `~/.config/gh` continua legível: o `git push` por https usa o `gh` como helper de credencial. Negar quebraria
  o push. Registrado como risco.

### 9. Testes (Vitest, todos no nível unitário)

| arquivo | nível | prova |
|---------|-------|-------|
| `packages/kanban-contract/__tests__/boardConfig*.test.ts` | schema | `sandbox` ausente vira `{ enabled: false, allowedDomains: [] }`; domínio com `https://`, path ou espaço → `bad_format`; `*.npmjs.org` e `host:8080` passam; 51 domínios → `too_big`; `sandboxAllowedDomains` deduplica. |
| `packages/kanban-contract/__tests__/runner*.test.ts` | função pura | `endReasonOfRunnerExit("sandbox_unavailable")`; `isRetryableFailure("failed", "sandbox_unavailable") === false`; `runnerFinishSchema` aceita `sandboxed` e aceita sem ele. |
| `apps/runner/__tests__/session.test.ts` | função pura | regras `Read(//…)` em `--disallowedTools` para card, descoberta e `skip`; `sessionSettings` sem bloco `sandbox` quando desligado; com bloco, `failIfUnavailable`, `allowUnsandboxedCommands: false`, `denyRead`, `allowRead` do `bin`, `allowWrite` do `.git` e host da API na rede. |
| `apps/runner/__tests__/sandbox.test.ts` (novo) | função pura | `sandboxSupport` com `platform` e `which` injetados: darwin com/sem `sandbox-exec`, linux sem `socat`, win32. |
| `apps/runner/__tests__/job.test.ts` | função pura | `isSafeJob` com `sandbox` ausente, válido, domínio inválido, lista longa. |
| `apps/runner/__tests__/runJob.test.ts` | integração com agente falso (padrão existente) | board com sandbox + `skip` → `complete_stage` com `runnerExit: "sandbox_unavailable"` e nenhuma sessão aberta; `finish` com `sandboxed: true`/`false`; `settings.json` escrito contém o bloco. |
| `apps/api/__tests__/runnerJob.test.ts` | função pura | `toRunnerJob` leva `sandbox` com base + extras. |
| `apps/api/__tests__/runnerFinish*.test.ts` | rota com `vi.mock` do repositório e do guard | `sandboxed` repassado ao `finishRun`; `finishMarkdown` nas três variantes (com, sem, board pede e runner não informou); `EXIT_NOTE.sandbox_unavailable`. |
| `apps/api/__tests__/runMapper*.test.ts` | mapper | `sandboxed` não booleano → `null`. |
| `apps/app/__tests__/cardRunReason*.test.ts` e `boardFlowSettingsForm.test.tsx` | função / componente | texto de `sandboxUnavailable`; `BoardRulesSummary` com o item novo; `BoardSandboxSummary` ligado com domínios e desligado. |

Nenhum teste contra emulador: não há consulta nova nem regra do Firestore.

### 10. O que o `/test` percorre

**Browser (uma passada, claro + escuro + 390 px):** página Configuração de um board do seed com
`sandbox.enabled: true` e dois domínios extras, e de outro sem o bloco (mostra "Desligado"); assistente de novo
board com um `board.yml` que tem o bloco. Para o estado de card com `endReason: "sandbox_unavailable"`, gravar
o run direto no emulador (ou usar o seed, se o `/develop` incluir um caso) e abrir o board.

**Sessão real do Claude Code (o que só o `/test` mede).** Num diretório temporário, com o runner apontado para
um `--home` de teste e um remoto `file://`:

1. Gerar o `settings.json` com as funções do runner e rodar `claude -p --model haiku --settings <arquivo>`
   pedindo `cat <home>/runners/probe.json` e `curl -sS https://example.com`. Esperado: as duas recusadas, a
   sessão segue.
2. Na mesma configuração, `git commit` e `git push` para o remoto `file://`. Esperado: passam (prova o
   `allowWrite` do diretório comum).
3. Ferramenta Read em `<home>/runners/probe.json` com sandbox desligado. Esperado: negada.
4. Repositório com `.claude/settings.json` contendo `"sandbox": { "enabled": false }`. Esperado: o
   `--settings` vence.

O arquivo `probe.json` tem conteúdo falso; nada de token real. O sinal "uma etapa de `/develop` comum termina
com sucesso dentro do sandbox neste repositório" exige runner registrado num board e uma etapa inteira; se o
`/test` não puder rodar, fica como **não verificado** e entra no `PRE-PRODUCTION.md`.

### 11. Critérios de aceite (§9.1)

```markdown
# Critérios de Aceite (Checklist)

- [ ] **board.yml aceita o bloco sandbox opcional**
  Um board.yml sem `sandbox` continua válido e o board passa a ter `sandbox.enabled: false` e
  `allowedDomains: []` sem migração. Com `sandbox.enabled: true` e `allowedDomains` com host simples, curinga
  `*.dominio` ou host com porta, a importação e o recarregamento aceitam. Domínio com esquema, caminho ou
  espaço, ou mais de 50 itens, gera um problema de configuração com o caminho `sandbox.allowedDomains[n]` e a
  regra `bad_format` ou `too_big`, sem quebrar o board já salvo.

- [ ] **Leitura da pasta do runner negada com sandbox desligado**
  Em toda sessão, card ou descoberta, inclusive com `--dangerously-skip-permissions`, a ferramenta Read
  recusa `runners/`, `runs/`, `logs/` e `config.json` dentro da home do runner (também quando ela vem de
  `AGENT_BOARD_RUNNER_HOME` ou `--home`) e `~/.ssh`. A sessão continua lendo o próprio worktree. Com sandbox
  desligado, um `cat` pelo Bash só é bloqueado se o comando não estiver na lista allow do repositório; isso
  está documentado no CONTRACT.md.

- [ ] **Sessão com sandbox recusa leitura de segredo e host fora da lista**
  Num board com sandbox ligado, um comando de shell que lê `<home>/runners/*.json` ou outro `runs/<id>/mcp.json`
  recebe recusa, e um acesso a host fora da lista falha; a etapa segue e o agente pode continuar. O modelo não
  consegue rodar o comando fora do sandbox, porque `allowUnsandboxedCommands` vai `false`.

- [ ] **Commit, push e envio de print funcionam dentro do sandbox**
  O `git commit` no worktree grava no diretório comum do clone sem erro de permissão, o `git push` para o
  GitHub passa, e `agent-board-upload` lê o próprio script e envia o print ao host da API. Se algum deles falhar
  no /test, o critério reprova: sem eles nenhuma etapa fecha.

- [ ] **Máquina sem suporte falha com motivo claro e sem nova tentativa**
  Num Linux sem `bwrap` ou `socat`, ou em plataforma sem sandbox, a etapa de um board com sandbox não abre a
  sessão; o runner fecha a etapa com `runnerExit: "sandbox_unavailable"`, o card mostra "Esta máquina não roda o
  sandbox que o board pede…" e o resumo diz o que instalar. O board não reagenda a etapa sozinho
  (`sandbox_unavailable` não é falha que se repete).

- [ ] **Runner com --dangerously-skip-permissions recusa board com sandbox**
  O runner iniciado com a opção pega o job, vê `sandbox.enabled` e fecha a etapa com `sandbox_unavailable` e o
  texto pedindo para reiniciar sem a opção, sem abrir sessão. Jobs de boards sem sandbox continuam rodando
  normalmente nesse modo.

- [ ] **A execução registra se rodou com sandbox**
  O `finish` grava `sandboxed: true` quando a sessão abriu com o bloco, `false` quando abriu sem, e o campo
  fica `null` quando o runner não informou (runner antigo, executor fake, nuvem). O `RunDTO` expõe o campo.
  Um `finish` repetido não sobrescreve o valor.

- [ ] **Linha do tempo mostra o sandbox da execução**
  A nota do runner ao terminar diz "Sessão com sandbox." ou "Sessão sem sandbox.". Quando o board pede sandbox
  e o runner não informou, a nota diz que o runner precisa ser atualizado. A nota de início do runner diz
  "com sandbox" quando ligado.

- [ ] **Configuração e assistente mostram o sandbox do board**
  A página Configuração tem a seção "Sandbox das sessões", só leitura, com a situação e os domínios extras (ou
  "—"), legível em claro, escuro e 390 px sem rolagem horizontal; domínio longo quebra linha. O resumo de
  regras do assistente de novo board mostra o item com a contagem de domínios extras.

- [ ] **Kit traz o exemplo comentado**
  `kit/.kanban/board.yml` tem o bloco `sandbox` comentado, com `enabled: false`, um exemplo de domínio extra e
  uma linha sobre Chromium e docker; o arquivo continua passando no schema sem descomentar nada.
```

## Etapa 2. Blueprint técnico

### 10.1 Contrato

```ts
// packages/kanban-contract/src/boardConfig.ts
export const MAX_SANDBOX_DOMAINS = 50;
export const SANDBOX_DOMAIN = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/i;
export const SANDBOX_BASE_DOMAINS = [
    "github.com",
    "api.github.com",
    "codeload.github.com",
    "*.githubusercontent.com",
    "registry.npmjs.org",
] as const;

export const sandboxConfigSchema = z
    .object({
        enabled: z.boolean().default(false),
        allowedDomains: z
            .array(z.string().regex(SANDBOX_DOMAIN))
            .max(MAX_SANDBOX_DOMAINS)
            .default([]),
    })
    .prefault({});

// dentro de boardConfigSchema, depois de environment:
sandbox: sandboxConfigSchema,

export function sandboxAllowedDomains(config: Pick<BoardConfig, "sandbox">): string[] {
    return [...new Set([...SANDBOX_BASE_DOMAINS, ...config.sandbox.allowedDomains])];
}
```

```ts
// packages/kanban-contract/src/runner.ts
export const RUNNER_EXITS = [ …, "usage_limited", "sandbox_unavailable" ] as const;

export const runnerFinishSchema = z.object({
    turns: …, durationMs: …, exit: …, sessionId: …,
    sandboxed: z.boolean().optional(),
});

export type RunnerJob = {
    …
    sandbox: { enabled: boolean; allowedDomains: string[] };
};

export function endReasonOfRunnerExit(runnerExit) {
    if (runnerExit === "turn_limit" || runnerExit === "usage_limited" || runnerExit === "sandbox_unavailable") {
        return runnerExit;
    }
    …
}
```

```ts
// packages/kanban-contract/src/run.ts
export const RUN_END_REASONS = [ …, "usage_limited", "sandbox_unavailable" ] as const;
// RETRYABLE_END_REASONS sem mudança
```

```ts
// packages/sdk/src/types/board/run.ts
export type RunDTO = { …; finishedAt: string | null; sandboxed: boolean | null };
```

### 10.2 Exemplo de job e de finish

```json
{ "job": { "runId": "r1", "kind": "card", "…": "…",
  "sandbox": { "enabled": true,
    "allowedDomains": ["github.com", "api.github.com", "codeload.github.com",
                       "*.githubusercontent.com", "registry.npmjs.org", "pypi.org"] } } }
```

`POST /runner/runs/r1/finish`

```json
{ "turns": 42, "durationMs": 812000, "exit": "exited", "sandboxed": true }
```

Resposta igual à de hoje: `{ "data": { "recorded": true } }`. Erros sem mudança
(`RUNNER_RUN_MISMATCH` → 403; corpo inválido → 400 pelo `parseWith`).

### 10.3 Persistência

```ts
// run.mapper.ts
RunRecord.sandboxed: boolean | null;
newRunDocument: { …, sandboxed: null }
toDTO: sandboxed: typeof record.sandboxed === "boolean" ? record.sandboxed : null,
toRunDTO: sandboxed: run.sandboxed,

// runner.repository.ts
export type RunnerFinishWrite = { turns: number; sandboxed: boolean | null };
transaction.update(ref, { turns: write.turns, sandboxed: write.sandboxed, runnerFinishedAt: now, updatedAt: now });
```

### 10.4 Nota da linha do tempo

```ts
// runner-finish.ts
export function finishMarkdown(run, runner, input, boardWantsSandbox: boolean): string {
    …
    const sandboxLine =
        input.sandboxed === true ? "Sessão com sandbox."
        : input.sandboxed === false ? "Sessão sem sandbox."
        : boardWantsSandbox ? "O board pede sandbox, mas este runner não informou se usou: atualize o runner."
        : null;
    // a linha entra depois da nota de saída, antes da sessão local
}
EXIT_NOTE.sandbox_unavailable = "Recusada pelo runner: a máquina não roda o sandbox que o board pede.";
```

Na rota, `boardWantsSandbox` vem de `boardRepository.findById(run.boardId)` só dentro do ramo
`finished.recorded && run.kind === "card"`; board `null` conta como `false`.

### 10.5 Runner, pseudo-diffs

```ts
// apps/runner/src/sandbox.ts (novo)
export type SandboxSupport = { ok: true } | { ok: false; reason: string };
export function sandboxSupport(platform: NodeJS.Platform, has: (bin: string) => boolean): SandboxSupport;
export const SANDBOX_DOMAIN = /…/;   // cópia do contrato, com o comentário de por que é cópia (como job.ts:9)
export function sandboxOf(job: RunnerJob): RunnerJob["sandbox"];   // ausente → desligado
export function deniedReadPaths(home: string): { dirs: string[]; files: string[] };
export function readDenyRules(home: string): string[];            // Read(//…/**), Read(~/.ssh/**)
export function sandboxSettings(input: {
    home: string; runDir: string; gitCommonDir: string; apiUrl: string; allowedDomains: string[];
}): object;
```

```ts
// session.ts
-export function deniedTools(job) {
-    if (job.kind !== "discovery") return [];
+export function deniedTools(job, home: string) {
+    const reads = readDenyRules(home);
+    if (job.kind !== "discovery") return reads;
     return job.discovery?.webSearch
-        ? GIT_WRITE_TOOLS
-        : [...GIT_WRITE_TOOLS, ...WEB_TOOLS];
+        ? [...reads, ...GIT_WRITE_TOOLS]
+        : [...reads, ...GIT_WRITE_TOOLS, ...WEB_TOOLS];
 }

-export function buildAgentArgs(job, mcpConfigPath, permissions, settingsPath)
+export function buildAgentArgs(job, mcpConfigPath, permissions, settingsPath, home)

-export function hookSettings(hookCommand: string): object
+export function sessionSettings(hookCommand: string, sandbox: object | null): object
+    // { disableAllHooks: false, hooks: …, ...(sandbox === null ? {} : { sandbox }) }
```

```ts
// run-job.ts
+class SandboxUnavailable extends Error {}

 async function runSession(job, ctx, dirs, repoDir) {
+    const sandbox = sandboxOf(job);
+    if (sandbox.enabled) {
+        if (ctx.permissions.mode === "skip") throw new SandboxUnavailable(SKIP_WITH_SANDBOX);
+        const support = sandboxSupport(process.platform, onPath);
+        if (!support.ok) throw new SandboxUnavailable(support.reason);
+    }
     …
-    const settingsFile = await writeHookSettings(job, ctx, dirs);
+    const settingsFile = await writeSessionSettings(job, ctx, dirs, sandbox.enabled
+        ? sandboxSettings({ home: ctx.home, runDir: dirs.runDir, gitCommonDir: path.join(repoDir, ".git"),
+                            apiUrl: ctx.apiUrl, allowedDomains: sandbox.allowedDomains })
+        : null);
     …
-    return { exit, turns, … };
+    return { exit, turns, …, sandboxed: sandbox.enabled };
 }

 function outcomeOfFailure(error, ctx, aborted) {
+    if (error instanceof SandboxUnavailable) return { ...base, exit: "sandbox_unavailable", detail: error.message };
     …
 }

 await ctx.api.finish(job.runId, {
     …,
+    ...(outcome.sandboxed === null ? {} : { sandboxed: outcome.sandboxed }),
 });
```

`SessionOutcome` ganha `sandboxed: boolean | null` (`null` em `outcomeOfFailure`). A verificação de `PATH`
usa `fs.accessSync` sobre `process.env.PATH.split(path.delimiter)`; nada de `spawn` de `which`.

`apps/runner/src/api.ts`: o tipo do corpo de `finish` vem de `RunnerFinishInput`, então o campo novo entra
sozinho; conferir.

### 10.6 Front, árvore de arquivos

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (components)/BoardSandboxSummary.tsx      novo
  (components)/BoardRulesSummary.tsx        + item sandbox
  (components)/cardRunReason.ts             + sandbox_unavailable
  (pages)/[id]/settings/BoardSettingsClient.tsx   + <SettingsSection> com BoardSandboxSummary
```

```tsx
// BoardSandboxSummary.tsx (esqueleto)
type Props = { sandbox: BoardConfig["sandbox"]; boardsDictionary: BoardsDictionary };
export function BoardSandboxSummary({ sandbox, boardsDictionary }: Props) {
    const copy = boardsDictionary.settings.sandbox;
    const rows = [
        { label: copy.status, value: sandbox.enabled ? copy.on : copy.off, mono: false },
        { label: copy.domains,
          value: sandbox.allowedDomains.length > 0 ? sandbox.allowedDomains.join(", ") : boardsDictionary.wizard.rules.none,
          mono: sandbox.allowedDomains.length > 0 },
    ];
    // mesma <dl> de BoardRulesSummary, com sm:grid-cols-2
}
```

Sem hook novo, sem `queryKeys` novo: o dado vem de `useFindBoardById`, que a página já usa.

### 10.7 Kit e docs

```yaml
# kit/.kanban/board.yml, depois de environment
# Sandbox do Claude Code nas sessões do runner local. Desligado por padrão: Chromium (agent-browser)
# e docker costumam quebrar dentro dele. Ligado, os comandos do agente só escrevem no worktree e só
# acessam GitHub, o registro do npm, o board e os domínios abaixo. No Linux a máquina precisa de
# bubblewrap e socat.
# sandbox:
#   enabled: false
#   allowedDomains: [pypi.org]
```

- `docs/board/CONTRACT.md` (perto da linha 251): o que o runner nega sempre, o bloco `sandbox`, a recusa com
  `--dangerously-skip-permissions` e o limite do Bash sem sandbox.
- `docs/board/DECISIONS.md` (tabela de riscos, linha "Injeção de prompt"): somar a mitigação.
- `docs/PRE-PRODUCTION.md`: entrada "bubblewrap e socat nas máquinas Linux com runner" e, se o `/test` não
  rodar a etapa real, "validar uma etapa de /develop com sandbox".

### 10.8 Ordem de implementação e commits

1. `feat(kanban-contract): add sandbox block to board config and sandbox_unavailable exit` (+ testes)
2. `feat(sdk): expose sandboxed on run`
3. `feat(api): send sandbox settings in runner job and record sandboxed on finish` (runner-job, mapper,
   repositório, rota finish, runner-finish + testes)
4. `feat(runner): deny reads of runner secrets in every session` (readDenyRules, deniedTools + testes)
5. `feat(runner): run sessions in the Claude Code sandbox when the board asks` (sandbox.ts, sessionSettings,
   run-job, isSafeJob, report + testes)
6. `feat(app): show the board sandbox in settings and the sandbox failure on the card`
7. `feat(internationalization): add sandbox copy`
8. `docs(kit): add commented sandbox block to board.yml example`
9. `docs: describe the runner sandbox in contract, decisions and pre-production`
10. `docs(features): runner-sandbox`

Deploy: a API tem de ir antes de qualquer runner atualizado. Uma API antiga recusa `runnerExit` e `exit`
`sandbox_unavailable` com 400, e o card ficaria "rodando" até o prazo. Mesma ordem que `usage_limited` exigiu.

### 10.9 Env nova

Nenhuma variável. Pré-requisito de máquina, só para boards com sandbox ligado:

| plataforma | precisa | quem provisiona |
|------------|---------|-----------------|
| macOS | nada (Seatbelt, `/usr/bin/sandbox-exec`) | — |
| Linux | `bubblewrap` e `socat` (`apt-get install bubblewrap socat`) | você, em cada máquina com runner |
| Windows / WSL1 | não suportado; a etapa falha com `sandbox_unavailable` | — |

## Pré-requisitos manuais de infra

O ciclo não provisiona nada disso:

1. Instalar `bubblewrap` e `socat` em toda máquina Linux que rode runner para board com sandbox ligado.
2. Atualizar a API em produção antes de atualizar qualquer runner (`pnpm --filter runner install-bin`).
3. Ligar `sandbox.enabled: true` no `.kanban/board.yml` do board que você quiser proteger e recarregar a
   configuração. Este plano não liga o sandbox no `.kanban/board.yml` deste repositório.
4. Rodar uma etapa de `/develop` real com sandbox ligado (sinal de pronto da spec), se o `/test` não puder.

## Riscos

- **`gh` como helper de credencial dentro do sandbox.** A doc oficial avisa que CLIs em Go (`gh`) podem
  precisar de exclusão. Se o `git push` falhar no `/test`, a correção é `excludedCommands: ["git push *"]`
  (o push já é restrito à branch do card pela lista allow e pelo hook). Não entra antes de medir.
- **Chromium e docker** quebram no sandbox (doc oficial): `/test` com `agent-browser` não roda num board com
  sandbox. É o motivo do opt-in.
- **Hooks e MCP do repositório** rodam fora do sandbox.
- **Runner antigo** ignora o bloco e roda sem sandbox; a nota da linha do tempo avisa, mas não impede (P4).
- **Bash sem sandbox** continua lendo a pasta do runner quando o comando está na lista allow.
- **`~/.config/gh` e outros segredos da home** (`~/.aws`, `~/.npmrc`) seguem legíveis: o corte nega só a pasta
  do runner e `~/.ssh`. Domínios extras podem ser usados para exfiltrar o que a sessão ler.

## Perguntas em aberto

Todas decididas pela escada do ciclo; ficam para você revisar.

**P1. Negar a leitura da pasta do runner também com sandbox desligado?**
Opções: (a) sim, via `--disallowedTools`; (b) só com sandbox.
**Adotada: (a).** Recomendação da spec; não afeta compatibilidade e fecha o caso do token na ferramenta Read.

**P2. Quais caminhos da pasta do runner negar?**
Opções: (a) só `runners/` e `~/.ssh` (texto da spec); (b) `runners/`, `runs/`, `logs/`, `config.json` e `~/.ssh`;
(c) a home inteira do runner com exceção do worktree e do clone.
**Adotada: (b).** `runs/` guarda o token de toda execução em curso na máquina e `config.json` é a credencial no
formato antigo; deixar de fora repetiria o caso que a spec quer fechar. (c) precisaria de exceções para o
clone e o worktree e entra em P6.

**P3. Runner com `--dangerously-skip-permissions` em board com sandbox.**
Opções: (a) recusar na partida (texto da spec); (b) recusar por job, com `sandbox_unavailable`; (c) rodar com
aviso.
**Adotada: (b).** Na partida o runner não sabe quais boards pedem sandbox. Recusar por job mantém o runner útil
para os boards sem sandbox e segue a intenção da spec.

**P4. Impedir que runner antigo pegue job de board com sandbox?**
Opções: (a) a API só entrega o job a runner que declare suporte no claim (como `kinds`); (b) aceitar e avisar
na nota do `finish`.
**Adotada: (b).** (a) exigiria ler o board dentro da transação de `claimNext` e esperar runner novo, com risco de
`no_runner` em boards hoje funcionando. Menor raio de impacto. Se quiser o bloqueio, vira spec própria.

**P5. Onde mostrar o sandbox na Configuração.**
Opções: (a) coluna na tabela de etapas (texto da spec); (b) seção própria, só leitura.
**Adotada: (b).** O sandbox é do board, não da etapa; a coluna repetiria o mesmo valor em toda linha.

**P6. Isolar um repositório de outro dentro da pasta do runner (`repos/`, `worktrees/` de outros boards).**
Opções: (a) negar `repos/` e `worktrees/` com exceção do próprio clone e worktree; (b) fora deste corte.
**Adotada: (b).** Não está no corte da spec e dobra as regras de caminho que o `/test` precisa medir.

**P7. Domínios base da rede.**
Opções: (a) `github.com`, `api.github.com`, `codeload.github.com`, `*.githubusercontent.com`,
`registry.npmjs.org` mais o host da API; (b) incluir também registros de outras linguagens.
**Adotada: (a).** É o que a spec lista; outra linguagem entra pelo `allowedDomains` do board.

**P8. Motivo de falha próprio para sandbox indisponível.**
Opções: (a) `runnerExit`/`endReason` novo `sandbox_unavailable`, sem nova tentativa; (b) reaproveitar `error`.
**Adotada: (a).** A spec pede o motivo no contrato; com `error` o card mostraria o título genérico e o board
tentaria de novo duas vezes numa máquina que não muda. Custo: a API precisa ir para produção antes do runner.

**P9. Fixar `allowUnsandboxedCommands: false`.**
Opções: (a) sim; (b) deixar o padrão.
**Adotada: (a).** Com o padrão, o modelo pode pedir para rodar fora do sandbox, e no modo `skip` isso passaria
sem pergunta. Não muda compatibilidade além do que o próprio sandbox já muda.
