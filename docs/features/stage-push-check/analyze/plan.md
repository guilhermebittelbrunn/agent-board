# Plano: a etapa só fecha como concluída com o trabalho na branch do remoto

Spec: `specs/features/stage-push-check.md`. Branch: `feat/stage-push-check`. Base lida: `e793f5d9`.

As linhas citadas são dessa base. Nenhum código foi escrito e nenhuma suíte rodou nesta etapa.

## 1. Contexto

O runner apaga o worktree quando a etapa termina (`apps/runner/src/run-job.ts:901-902`) e a etapa seguinte parte de
`origin/<branch>` (`apps/runner/src/git.ts:23-63`). Um agente que chama `complete_stage` com `success` sem dar push perde
os commits, e o card avança mostrando um relatório de trabalho que não existe no remoto. A regra "toda etapa termina com
commit e push" já está em `.claude/rules/board-mode.md`, mas nada a confere.

A pessoa que usa o board passa a ter duas garantias: o agente recebe a recusa enquanto ainda pode corrigir, e o que
mesmo assim não subiu aparece no relatório do card.

**Corte de MVP** (o da spec, sem mudança):

- `success` é recusado enquanto houver commit fora da branch remota, arquivo versionado com mudança não commitada ou
  arquivo novo não ignorado. A recusa diz quantos commits e quais arquivos.
- `needs_input`, `needs_rework`, `failed` e `discarded` não são recusados. O relatório ganha o aviso.
- Depois de três recusas na mesma execução: fora de um ciclo, a etapa fecha com aviso; dentro de um ciclo, fecha como
  `failed` e a etapa seguinte não começa.
- Se a conferência não consegue responder, a etapa fecha com um aviso próprio, também dentro de um ciclo.

**Fora de escopo**: dar push pelo agente, etapas na nuvem, descoberta, auditoria e preparação do repositório, rodar lint
ou testes.

| Área | Impacto |
|------|---------|
| `apps/runner` | A conferência, o hook, o contador, o agente de teste |
| `packages/kanban-contract` | Campo opcional em `complete_stage` |
| `packages/sdk` | Campo no evento `report` |
| `apps/api` | Grava e devolve o campo |
| `apps/app` + `packages/internationalization` | Aviso no relatório do card |
| `docs/board` | `CONTRACT.md`, `ARCHITECTURE.md`, `DECISIONS.md` |

Não há rota, guard, tela, variável de ambiente nem `error.code` novos.

### 1.1 Fontes

- Spec e código deste repositório.
- [Hooks do Claude Code](https://code.claude.com/docs/en/hooks), lido em 2026-12-25. O que o plano usa:
  - um `matcher` só com letras, dígitos, `_` e `-` compara o nome exato, e ferramenta MCP aparece como
    `mcp__<servidor>__<ferramenta>`;
  - `permissionDecision: "deny"` entrega `permissionDecisionReason` ao Claude;
  - `updatedInput` "Replaces the entire input object, so include unchanged fields", e combina com `"allow"`;
  - hook que estoura o tempo ou sai com outro código não bloqueia a chamada (o padrão de `onFailure`).
- [Referência do sandbox](https://code.claude.com/docs/en/sandbox-reference), lida em 2026-12-25: hooks de comando rodam fora
  do sandbox.
- Experimento com git 2.50.1 em diretório temporário (seção 10.2).

**Referências não lidas**: nenhuma.

## 2. Dados (Firestore)

### 2.1 Coleções e documentos

O campo entra no evento `report` de `cardEvent`, já gravado por `completeStage`. Não há coleção, índice nem regra nova.

| Campo | Tipo | Default | Por quê |
|-------|------|---------|---------|
| `unpushedWork` | objeto ou `null` | `null` | Diz o que não estava no remoto quando a etapa fechou |

```ts
{ state: "pending", commits: 2, fileCount: 23, files: ["apps/api/x.ts", "..."] } // até 20 caminhos
{ state: "unchecked" }
```

### 2.2 Consultas

Nenhuma nova. A linha do tempo já lê o evento inteiro.

### 2.3 Dados existentes

Relatório antigo não tem o campo e o mapper devolve `null`. Sem backfill. O pior caso soma cerca de 4 KB ao documento
(20 caminhos de até 200 caracteres).

## 3. Contrato

### 3.1 `@repo/kanban-contract`

`completeStageInputSchema` (`packages/kanban-contract/src/agentContract.ts:119-138`) ganha `unpushedWork`, opcional. O
schema já tem campos que só o runner preenche (`runnerExit`, `usageResetAt`), então o caminho existe.

O campo usa `.optional().catch(undefined)`, como `deniedCount` em `packages/kanban-contract/src/runner.ts:224`: um valor
malformado some e não impede a etapa de fechar.

### 3.2 `@repo/sdk`

O evento `report` em `packages/sdk/src/types/board/cardEvent.ts:100-116` ganha `unpushedWork: UnpushedWork | null`. Quem
monta esse tipo em teste precisa do campo novo; o typecheck aponta os lugares (`cardEventItem.test.tsx:82-99`,
`suggestionListFocus.test.tsx`, `cardPullRequest.test.tsx` e os testes de ciclo).

## 4. API (`apps/api`)

Sem rota nova. `complete_stage` chega por MCP ou por `POST /agent/tools/complete_stage`, e os dois caminhos já passam por
`callAgentTool` (`apps/api/(shared)/lib/agent-contract/agent-tools.ts:297`) com o token da execução.

- Gravação: `apps/api/(shared)/lib/card-events.ts:109-121` passa o campo adiante depois de limpar os caminhos.
- Mapper: `apps/api/(shared)/mappers/card-event.mapper.ts`, em `CardEventDocument` (`:78-117`), `CardEventWrite`
  (`:120-147`), `cardEventDocument` (`:165-194`) e no caso `report` do `toDTO` (`:455-467`). A leitura passa pelo schema do
  contrato, como `asSuggestions` (`:244`).
- `asRefusedDiscard` (`agent-tools.ts:76-86`) espalha a entrada, então o campo sobrevive a um descarte recusado.
- `mcp.ts:145-151` gera o schema das ferramentas com `z.toJSONSchema`. Uma união discriminada opcional com `.catch` foi
  convertida sem erro num teste avulso. Transformação no schema quebraria essa conversão, por isso a limpeza dos caminhos
  fica fora dele.

**Ordem dos eventos.** O agente fala direto com a API: a configuração MCP da sessão é um servidor HTTP em `<api>/mcp`
(`apps/runner/src/session.ts:295-305`). `completeStage` grava o relatório e move o card no mesmo pedido
(`agent-tools.ts:150-200`), antes do `finish` do runner. Um dado enviado no `finish` chegaria com o card já movido e a
próxima etapa já na fila. Por isso o aviso viaja dentro do próprio `complete_stage`, e não no fim da execução como a tabela
de impacto da spec sugeria.

**Compatibilidade.**

| API | Runner | O que acontece |
|-----|--------|----------------|
| nova | nova | Tudo funciona |
| antiga | nova | O schema da API é um `z.object` comum e descarta a chave. Recusa e `failed` em ciclo funcionam; o aviso estruturado não aparece |
| nova | antiga | Nada é conferido, o campo fica `null` |

A API vai ao ar antes do runner. O runner não tem número de versão a subir: `install-bin` grava o arquivo `VERSION`, e cada
máquina precisa rodar `pnpm --filter runner install-bin`.

## 5. Front-end (`apps/app`)

Tela · o relatório da etapa na linha do tempo do card · estados: sem aviso, trabalho pendente, conferência sem resposta.
Os estados carregando, vazio e erro são os da linha do tempo e não mudam.

O aviso entra em `ReportEventBody` (`CardEventItem.tsx:313-355`), entre o `Badge` do resultado e o `SpecMarkdown`, para ser
lido antes do texto do agente. Usa a caixa de aviso que o board já tem
(`rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm`, em `TriggerStageDialog.tsx:207`) e, nos caminhos,
o mesmo tratamento de `RunPermissionDenials.tsx` (`font-mono text-xs [overflow-wrap:anywhere]`). Sem animação, sem token
novo, sem `"use client"` novo.

Os caminhos são renderizados como texto do React, nunca pelo `SpecMarkdown`.

Um componente só, `UnpushedWorkNotice.tsx`, ao lado de `CardEventItem.tsx`.

### 5.1 i18n (pt-br)

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, dentro de `cardDetail` (`:1371`), ao lado de
`infraPending`:

```ts
unpushedWork: {
    title: "Parte do trabalho não subiu para a branch",
    commitOne: "1 commit não estava no remoto quando a etapa fechou.",
    commitMany: "{count} commits não estavam no remoto quando a etapa fechou.",
    files: "Arquivos sem commit:",
    moreOne: "e mais 1 arquivo",
    moreMany: "e mais {count} arquivos",
    unchecked:
        "O runner não conseguiu conferir se o trabalho subiu para a branch. Confira a branch antes de seguir.",
},
```

`apiErrors` não muda.

## 6. Autorização e segurança

- **Quem envia**: o token da execução, como hoje. Leitura: quem já lê a linha do tempo do board.
- **`allow` não amplia nada.** O hook só responde `allow` ao reescrever `complete_stage`, e `mcp__kanban` já está nas
  ferramentas liberadas da sessão (`session.ts:65-97`).
- **O hook roda fora do sandbox.** O arquivo `.git` do worktree é gravável pelo agente e poderia apontar para outro
  repositório, cujo `config` executa programas (`fsmonitor`, filtros). A conferência só roda git depois de
  `isCardRepository` (`secret-scan.ts:404-422`), usa o diretório da configuração e não o `cwd` da chamada, e passa
  `-c core.fsmonitor=false`.
- **Nome de arquivo é dado.** O runner remove caracteres de controle e crases, mascara segredos com `maskSecrets`
  (`secret-mask.ts:31`) e corta em 200 caracteres. A API remove de novo caracteres de controle e de formatação antes de
  gravar. Na mensagem ao agente os caminhos vêm entre crases, um por linha, em quantidade limitada.
- **O texto do `summary` recebe só números**, porque ele vai para o corpo da PR (`pull-request-open.ts:64-71`).
- **Valor enviado pelo agente** em `unpushedWork` é trocado pelo medido, ou removido quando não há pendência.
- **O contador** fica em `runs/<runId>/`, com leitura negada à sessão e fora das pastas graváveis do sandbox
  (`sandbox.ts:105-172`). Com o sandbox desligado, um agente que quisesse poderia alterá-lo. A conferência pega
  esquecimento, não é barreira contra agente hostil.
- `UnpushedWorkScope` não acrescenta segredo ao `protected-branch.json`, que já guarda o token com modo 0600.

## 7. Testes

Todos no nível unitário ou com git local em diretório temporário. Nenhum precisa de emulador.

| Arquivo | O que prova |
|---------|-------------|
| `packages/kanban-contract/__tests__/agentContract.test.ts` | Aceita `pending` e `unchecked`; valor inválido vira `undefined` e o resto da entrada passa; ausência é aceita |
| `apps/runner/__tests__/unpushedWork.test.ts` (novo) | Com um repositório temporário: branch sem commit nem remoto, commit à frente, depois do push, merge da base, HEAD fora da branch, arquivo modificado, novo, ignorado, renomeado e com acento; outro repositório e git com erro dão `unchecked`. O git real é o objeto do teste, e um `run` falso não provaria a fórmula |
| idem, com `run` falso | Limpeza, máscara, corte em 20 caminhos, estouro de tempo |
| `apps/runner/__tests__/protectedBranchHook.test.ts` (`:16-54` fixtures) | Três recusas e a quarta passa; em ciclo vira `failed`; outros resultados não são recusados; etapa limpa não gera saída; contador ilegível deixa passar; `Bash` segue igual |
| `apps/runner/__tests__/session.test.ts` (`:854-872`, `:903-940`) e `sandbox.test.ts:180-184` | Segundo `matcher` só para execução de card; formato da configuração |
| `apps/runner/__tests__/runJob.test.ts` | Os quatro sinais de pronto da spec com o agente de teste, e o runner fechando a etapa com trabalho pendente |
| `apps/runner/__tests__/sessionLog.test.ts` | Recusa de `complete_stage` não vira evento `denial` |
| `apps/runner/__tests__/runnerConstants.test.ts` | Limites copiados do contrato |
| `apps/api/__tests__/cardEvents.test.ts:95`, `cardEventMapper.test.ts:36-150`, `agentToolsRoutes.test.ts:749-817` | Grava limpo, lê documento antigo como `null`, descarta valor malformado sem recusar a etapa |
| `apps/app/__tests__/cardEventItem.test.tsx` | Aviso com contagem, lista e "e mais N"; `unchecked`; ausência; caminho com markdown aparece literal |

Que a etapa seguinte não começa em ciclo depois de `failed` já é regra de `planCompletion`
(`orchestrator/decide.ts:831-949`). O teste do runner prova que o resultado enviado é `failed`.

## 8. O que o `/test` vai percorrer

Serviços: emuladores, `api`, `app` e o runner com `apps/runner/scripts/stub-agent.mjs`.

| Fluxo | Como produzir | O que olhar |
|-------|---------------|-------------|
| F1 corrige | `STUB_UNPUSHED=once` | Uma recusa, push, etapa concluída sem aviso |
| F2 insiste | `STUB_UNPUSHED=always`, fora de ciclo | Três recusas; quarta fecha com o aviso no card |
| F3 insiste em ciclo | igual, com o card num ciclo | Relatório `failed` com o aviso; nenhuma execução da etapa seguinte |
| F4 limpa | agente de teste sem variável | Nenhuma recusa, um só `complete_stage`, sem aviso |
| F5 não conferido | evento gravado no emulador com `state: "unchecked"` | Texto próprio, sem lista |
| F6 Claude Code real | `claude -p` com o `--settings` do runner, numa pasta temporária | Os três pontos abaixo |

F2, F3 e F5 em tema claro, escuro e 390 px, com um caminho longo para conferir a quebra de linha.

O F6 mede o que a documentação não diz e o plano assume:

1. o Claude Code aceita `updatedInput` com uma chave a mais numa ferramenta MCP, inclusive quando o schema anunciado não a
   tem (API antiga);
2. o hook dispara para `mcp__kanban__complete_stage` também com `--dangerously-skip-permissions`;
3. a recusa por hook de uma ferramenta MCP aparece em `permission_denials`.

O item 1 é o de maior risco. O `/develop` deve tentar medi-lo antes de terminar, com o servidor MCP da `api` local. A
seção 10.2 traz uma saída caso falhe.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Commit sem push impede concluir a etapa**

  Quando o agente encerra a etapa como concluída com commits que não estão na branch remota, o encerramento é recusado. A
  recusa informa quantos commits faltam e o comando de push da branch do card.

- [ ] **Arquivo sem commit impede concluir a etapa**

  Um arquivo versionado com mudança, ou um arquivo novo que o repositório não ignora, também recusa o encerramento. A
  mensagem lista os arquivos e oferece as duas saídas: commitar ou apagar.

- [ ] **Quem corrige conclui normalmente**

  Depois de commitar e dar push, o agente encerra de novo e a etapa fecha como concluída. O relatório do card não mostra
  aviso, porque nada ficou para trás.

- [ ] **Etapa limpa não muda**

  Com tudo no remoto, a etapa fecha na primeira tentativa, sem chamada extra do agente. Uma branch que ainda não existe no
  remoto e não tem commit próprio conta como limpa.

- [ ] **Trazer a base para a branch não conta commits dos outros**

  Depois de um merge da base, só os commits que faltam do próprio card entram na contagem. Os commits que já estão na
  branch base do remoto ficam de fora.

- [ ] **Terceira recusa fora de um ciclo**

  Depois de três recusas na mesma execução, a tentativa seguinte passa e a etapa fecha como concluída. O relatório mostra
  "Parte do trabalho não subiu para a branch", a quantidade de commits e os arquivos.

- [ ] **Terceira recusa dentro de um ciclo**

  Num ciclo, a tentativa seguinte à terceira recusa fecha a etapa como falha, com o mesmo aviso no relatório. A etapa
  seguinte não começa.

- [ ] **Outros resultados não são bloqueados**

  Pedir resposta, pedir retrabalho, falhar ou descartar com trabalho pendente fecha na primeira tentativa. O relatório
  mostra o aviso com o que não subiu.

- [ ] **Etapa encerrada pelo runner também avisa**

  Quando o agente para sem encerrar a etapa, o runner a fecha como falha. Se havia trabalho fora do remoto, o relatório
  mostra o mesmo aviso.

- [ ] **Conferência sem resposta não trava o card**

  Se o git falhar ou demorar, a etapa fecha com o resultado que o agente informou, também dentro de um ciclo. O relatório
  diz que o runner não conseguiu conferir a branch.

- [ ] **Lista longa e nomes estranhos**

  Com mais de 20 arquivos, o card mostra os 20 primeiros e quantos ficaram de fora. Um nome de arquivo com sintaxe de
  markdown ou HTML aparece como texto literal.

- [ ] **Descoberta, auditoria e preparação seguem iguais**

  Essas execuções fecham sem conferência e sem aviso. Relatórios gravados antes desta mudança abrem normalmente, sem o
  bloco novo.

## 10. Blueprint técnico

### 10.1 Contrato

`packages/kanban-contract/src/agentContract.ts`:

```ts
export const MAX_UNPUSHED_FILES = 20;
export const MAX_UNPUSHED_FILE_LENGTH = 200;

export const unpushedWorkSchema = z.discriminatedUnion("state", [
    z.object({
        state: z.literal("pending"),
        commits: z.number().int().min(0),
        fileCount: z.number().int().min(0),
        files: z
            .array(z.string().min(1).max(MAX_UNPUSHED_FILE_LENGTH))
            .max(MAX_UNPUSHED_FILES),
    }),
    z.object({ state: z.literal("unchecked") }),
]);
export type UnpushedWork = z.infer<typeof unpushedWorkSchema>;

// em completeStageInputSchema, ao lado de runnerExit
/** Filled by the runner, never by the agent: what was not on the remote branch when the stage closed. */
unpushedWork: unpushedWorkSchema.optional().catch(undefined),
```

Entrada de exemplo, já reescrita pelo hook:

```json
{
  "cardId": "abc", "stage": "develop", "outcome": "success", "summary": "...",
  "unpushedWork": { "state": "pending", "commits": 1, "fileCount": 1, "files": ["apps/api/x.ts"] }
}
```

### 10.2 Runner: a conferência

Arquivo novo, `apps/runner/src/unpushed-work.ts`. O runner não importa o contrato em tempo de execução, então os dois
limites são copiados e conferidos em `runnerConstants.test.ts`, como os demais.

```ts
export type UnpushedWorkScope = {
    worktreeDir: string;
    gitCommonDir: string;
    branch: string;
    baseBranch: string;
    inCycle: boolean;
    stateFile: string;
};
export type UnpushedWork =
    | { state: "pending"; commits: number; fileCount: number; files: string[] }
    | { state: "unchecked" };

/** `null` quando tudo está no remoto. Nunca lança. */
export function findUnpushedWork(
    scope: Pick<UnpushedWorkScope, "worktreeDir" | "gitCommonDir" | "branch" | "baseBranch">,
    run: typeof runQuietly
): Promise<UnpushedWork | null>;
```

Passos, todos com `git --no-optional-locks -c core.fsmonitor=false -C <worktreeDir>`:

1. `isCardRepository` (exportar de `secret-scan.ts:404`). Falso devolve `unchecked`.
2. `rev-parse --verify --quiet` para `refs/heads/<branch>`, `refs/remotes/origin/<branch>` e
   `refs/remotes/origin/<baseBranch>`. As que não existem saem da fórmula. Sem nenhuma referência remota, `unchecked`.
3. `rev-list --count HEAD refs/heads/<branch> --not refs/remotes/origin/<branch> refs/remotes/origin/<baseBranch>`.
4. `status --porcelain=v1 -z --untracked-files=normal --no-renames`. Cada registro é `XY caminho`, e com `--no-renames` um
   arquivo renomeado vira dois registros de um caminho só.

Limites: 5 s por chamada e 10 s no `status`, dentro dos 60 s do hook (`session.ts:8`). Código diferente de zero, estouro
ou saída acima de 1 MiB (`runQuietly`, `secret-scan.ts:451-478`) dão `unchecked`.

Não há `fetch` nem `ls-remote`: a spec pede só referências locais, e o `git push` do agente atualiza a referência. O que o
experimento mediu:

| Situação | Commits contados |
|----------|------------------|
| Branch sem commit, sem referência remota | 0 |
| Um commit, sem referência remota | 1 |
| Depois de `git push -u origin <branch>` | 0 |
| Um commit à frente | 1 |
| Merge da base com 2 commits novos | 1 (seriam 3 sem excluir a base) |
| HEAD solto com um commit | 1 |
| Push por URL, que não atualiza a referência | 1; um `git push origin <branch>` seguinte corrige para 0 |

HEAD e a branch local entram juntos para pegar o commit feito fora da branch do card. Um commit feito com HEAD solto e
abandonado com a volta para a branch não é visto; fica registrado como limite.

`stage-command.ts:14-53` põe em `info/exclude` o arquivo de comando que o runner copia, então ele não suja o `status`.

### 10.3 Runner: o hook

A regra fica no hook `PreToolUse` que já existe, no mesmo processo e arquivo de configuração, como a varredura de segredo.

| Opção | Por que não |
|-------|-------------|
| Hook `PreToolUse` em `mcp__kanban__complete_stage` | **Escolhida.** Roda antes de a API receber a chamada, na máquina que tem o worktree |
| Conferir no `finish` | O card já andou |
| Conferir na API | Ela não vê o worktree nem os arquivos sem commit |
| Servidor MCP local como intermediário | Um processo novo por sessão para o que o hook já faz |
| Hook `Stop` | Dispara depois do `complete_stage`, com o card já movido |

`apps/runner/src/session.ts`:

```ts
const COMPLETE_STAGE_TOOL = "mcp__kanban__complete_stage";

export function sessionSettings(hookCommand, sandbox, checksUnpushedWork: boolean) {
    const entry = (matcher: string) => ({ matcher, hooks: [/* o mesmo de hoje */] });
    // PreToolUse: [entry("Bash"), ...(checksUnpushedWork ? [entry(COMPLETE_STAGE_TOOL)] : [])]
}
// protectedBranchHookConfig ganha o parâmetro unpushedWork: UnpushedWorkScope | null
```

`HookConfig` (`protected-branch-hook.ts:21-31`) ganha `unpushedWork: UnpushedWorkScope | null`. `handleHookInput`
(`:134-157`) decide por `tool_name` antes de `commandOf`. O caminho de `Bash` não muda.

```ts
const REFUSALS_BEFORE_CLOSING = 3;

async function completeStageAnswer(input, scope, deps): Promise<string> {
    const work = await deps.findUnpushedWork(scope);
    const { unpushedWork: _claimed, ...asked } = input;
    if (work === null) {
        return "unpushedWork" in input ? allowOutput(asked) : "";
    }
    const state = deps.readState(scope.stateFile); // { refusals, annotated }
    if (asked.outcome === "success" && work.state === "pending" && state.refusals < REFUSALS_BEFORE_CLOSING) {
        if (deps.writeState(scope.stateFile, { ...state, refusals: state.refusals + 1 })) {
            return denyOutput(unpushedReason(work, scope, state.refusals + 1));
        }
    }
    const closing =
        scope.inCycle && asked.outcome === "success" && work.state === "pending"
            ? asFailedForUnpushedWork(asked, work)
            : asked;
    if (state.annotated) {
        return allowOutput(withNote(closing, work));
    }
    deps.writeState(scope.stateFile, { ...state, annotated: true });
    return allowOutput({ ...closing, unpushedWork: work });
}
```

**Contador.** `runs/<runId>/unpushed-work.json`, apagado com a pasta da execução. Uma continuação tem outro `runId` e
começa do zero.

| Tentativa de `success` com pendência | Fora de ciclo | Em ciclo |
|--------------------------------------|---------------|----------|
| 1ª, 2ª e 3ª | recusada | recusada |
| 4ª | `success` com aviso | `failed` com aviso |

Só conta a recusa desta conferência. Uma recusa da API (rascunho que não pode ser aprovado, descarte não permitido) não
soma. Arquivo ausente vale zero recusas. Se ele existir e não puder ser lido, ou não puder ser gravado, a chamada passa com
o aviso, em vez de recusar para sempre. Em ciclo essa passagem é `failed`, porque a pendência foi medida, e a nota do
`summary` só diz "depois de três avisos" quando as três recusas aconteceram.

**`annotated`.** Se o Claude Code ou a API recusar a chamada reescrita com a chave nova, o agente tenta outra vez. A segunda
passagem vai sem a chave, com uma linha de números no início do `summary`. Isso evita que uma recusa da chave nova impeça
a etapa de fechar. Se o F6 mostrar que a chave é sempre aceita, inclusive com API antiga, esse ramo pode sair.

**`asFailedForUnpushedWork`.** Troca `outcome` para `failed`, remove `result` (o selo diria "aprovado" numa etapa que
falhou), mantém `decisions`, `infraPending` e `suggestions`, e põe a nota de números no início do `summary`, cortando o fim
para caber em 20.000 caracteres:

```
O runner fechou esta etapa como falha: depois de três avisos, 2 commits e 5 arquivos ainda não estavam na branch do remoto.
```

O board repete a mesma etapa enquanto houver tentativas (`maxStageRetries`, hoje 2 em `.kanban/board.yml:84`), porque
`failed` informado pelo agente é repetível (`packages/kanban-contract/src/run.ts:44-86`). Só depois disso a spec sai do
ciclo como falha. A etapa seguinte não começa em nenhum dos casos. A repetição parte do remoto, sem o trabalho perdido.

**Mensagem ao agente** (singular e plural tratados no código; no máximo 10 arquivos no texto):

```
A etapa não foi encerrada: o worktree é apagado no fim da execução e parte do trabalho não está na branch do remoto.
2 commits fora de `origin/feat/x`.
3 arquivos sem commit:
- `apps/api/a.ts`
- `docs/b.md`
- `tmp/c.txt`
Commite o que faz parte da tarefa, apague o que não faz e rode `git push -u origin feat/x`. Depois chame complete_stage de novo.
Se o push não for possível, encerre com `failed` e explique o motivo. (recusa 1 de 3)
```

Se `HEAD` não está na branch do card, a mensagem acrescenta em qual branch ele está (`headOfGit`,
`protected-branch.ts:421-436`).

**Recusas no registro da sessão.** Recusa de hook chega pelo `result.permission_denials` e hoje vira "Permissões negadas"
com uma regra de allow que não resolve nada (medido em `docs/features/run-permission-denials/test/report.md`). `pushDenial`
(`session-log.ts:145-170`) passa a ignorar `mcp__kanban__complete_stage`. A ferramenta está sempre liberada, então a única
recusa possível é a deste hook.

### 10.4 Runner: `run-job.ts`

- `runSession` passa o escopo a `writeSessionSettings` (`:465-494`, chamada em `:572-586`). O valor é `null` quando
  `job.kind !== "card"`. `branch` e `baseBranch` vêm de `job.branch` e `job.repository.baseBranch`; `inCycle`, de
  `job.cycleId`, tratando `undefined` (API antiga) como fora de ciclo.
- Quando o runner fecha a etapa (`:859-878`), ele mede antes do envio, com o worktree ainda de pé:

```ts
if (runnerClosesStage(outcome.exit)) {
    const unpushed = await unpushedWorkOf(job, dirs.worktreeDir, repoDir); // null se não for card ou repoDir null
    await ctx.api.tool(job.runToken, "complete_stage", {
        // ...
        ...(unpushed === null ? {} : { unpushedWork: unpushed }),
```

Se o agente já tinha fechado a etapa, a API ignora a segunda chamada (`agent-tools.ts:297`). O `finish` não muda.

**Quais execuções entram.** O critério é `job.kind`.

| Execução | Entra | Por quê |
|----------|-------|---------|
| Etapa do card, incluindo escrita da spec | sim | Escreve na branch do card |
| Registro de descarte | sim | Commita o registro na mesma branch |
| `/resolve-conflicts`, `/fix-checks`, `/mediate` | sim | São `kind: "card"` e dão push na branch da PR |
| Continuação depois do limite de turnos | sim | Mesmo worktree; o contador recomeça |
| Etapa em ciclo | sim | Com o desfecho `failed` |
| Descoberta | não | Fora do corte; roda sem branch |
| Auditoria do backlog e preparação | não | Fora do corte |
| Nuvem | não | Não passa pelo runner |

`/mediate` grava um markdown em `pr-review/`. Se o repositório não ignora a pasta, a sessão precisa commitar ou apagar o
arquivo, como qualquer outro.

### 10.5 Agente de teste

`apps/runner/scripts/stub-agent.mjs` fala HTTP com a API e não executa hooks. Antes do `complete_stage` (`:339`), passa a
ler os hooks `PreToolUse` do `--settings` (`:56`) cujo `matcher` é `mcp__kanban__complete_stage`, rodar o comando com o JSON
na entrada e respeitar `deny` e `updatedInput`.

`STUB_UNPUSHED=once` commita sem push e envia depois da primeira recusa. `STUB_UNPUSHED=always` insiste até a chamada passar,
com teto de seis tentativas. Sem a variável, o comportamento de hoje.

### 10.6 API

```ts
// card-events.ts, caso report
unpushedWork: cleanUnpushedWork(event.input.unpushedWork),

// card-event.mapper.ts
const asUnpushedWork = (value: unknown): UnpushedWork | null => {
    const parsed = unpushedWorkSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
};
```

`cleanUnpushedWork` tira `\p{Cc}` e `\p{Cf}` de cada caminho, descarta os que ficarem vazios e devolve `null` para
`undefined`.

### 10.7 App

```tsx
<Badge dot variant={OUTCOME_VARIANT[event.outcome]}>...</Badge>
{event.unpushedWork === null ? null : (
    <UnpushedWorkNotice boardsDictionary={boardsDictionary} work={event.unpushedWork} />
)}
<SpecMarkdown content={event.markdown} links={links} />
```

`UnpushedWorkNotice` mostra o título (`h3`, como os blocos vizinhos), a frase dos commits se `commits > 0`, e a lista se
`files.length > 0`. O resto é `fileCount - files.length`. Os textos com número usam `fillMessage`
(`boardConfigIssueMessage.ts:18`).

### 10.8 Docs

- `docs/board/CONTRACT.md`: linha do `complete_stage` (`:84`), o que o runner faz por execução (`:279-286`) e um parágrafo
  depois da varredura de segredo (`:326-336`).
- `docs/board/ARCHITECTURE.md:135`: campo no `cardEvent`.
- `docs/board/DECISIONS.md:115`: linha na tabela de riscos sobre trabalho que não subiu.

`.claude/rules/board-mode.md` e a cópia em `kit/` não mudam. A regra já manda commitar e dar push, e a mensagem da recusa
explica o resto. Mudar o kit exigiria subir `KIT_VERSION` para 10, número que `feat/run-steering` já usa.

### 10.9 Conflitos com branches em andamento

| Branch | Arquivos em comum | Cuidado |
|--------|-------------------|---------|
| `feat/failure-diagnosis` | `run-job.ts` (dentro do `complete_stage` do runner), `agentContract.ts` (fim do schema), `stub-agent.mjs`, `CONTRACT.md:84` | Uma linha espalhada, separada das dela; no conflito, ficam as duas |
| `feat/run-steering` | `run-job.ts` (`runSession`, `finish`), `session.ts`, `session-log.ts`, `card-event.mapper.ts`, `cardEvent.ts`, `CardEventItem.tsx`, `stub-agent.mjs`, `CONTRACT.md` | Não tocar em `finish`; inserir em pontos distintos dos dela |

Nenhuma das duas mexe em `protected-branch-hook.ts`, `secret-scan.ts`, `sessionSettings` ou `writeSessionSettings`. A regra
fica num arquivo novo por isso.

### 10.10 Ordem de implementação e commits

1. `feat(kanban-contract): accept unpushed work on stage completion`
2. `feat(sdk): expose unpushed work on the report event`
3. `feat(api): store unpushed work with the stage report`
4. `feat(internationalization): add unpushed work copy`
5. `feat(app): show unpushed work on the stage report`
6. `feat(runner): detect work missing from the remote branch` (`unpushed-work.ts` e testes)
7. `feat(runner): refuse to complete a stage with unpushed work` (hook, `session.ts`, `run-job.ts`, `session-log.ts`)
8. `test(runner): cover unpushed work with the stub agent`
9. `docs(board): describe the unpushed work check`
10. `docs(features): stage-push-check develop`

As chaves de i18n vêm antes do app porque o typecheck dele depende delas.

### 10.11 Env e configuração

Nenhuma variável nova na API ou no app. `STUB_UNPUSHED` só existe no agente de teste.

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| 1 | A conferência fica no hook `PreToolUse` que já existe, com um segundo `matcher` para `mcp__kanban__complete_stage` | `repo_pattern` | não |
| 2 | O aviso viaja no `complete_stage`, e não no fim da execução como a tabela da spec dizia, porque o card já andou quando o `finish` chega | `least_impact` | não |
| 3 | São três recusas; a quarta tentativa fecha. O contador vale por execução, e uma continuação começa do zero | `spec` | não |
| 4 | A comparação usa só referências locais do git e desconta a branch base | `spec` | não |
| 5 | Em ciclo, o `failed` segue a regra de tentativas do board: a etapa pode repetir até `maxStageRetries` antes de a spec sair do ciclo | `repo_pattern` | sim |
| 6 | `/mediate`, `/fix-checks`, `/resolve-conflicts`, escrita da spec e registro de descarte também são conferidos | `least_impact` | sim |
| 7 | `discarded` não é bloqueado e ganha o aviso, como os outros resultados que não são `success` | `least_impact` | sim |
| 8 | Quando o runner fecha a etapa pelo agente, o relatório também ganha o aviso | `spec` | sim |
| 9 | Título do aviso: "Parte do trabalho não subiu para a branch"; até 20 arquivos no card | `least_impact` | sim |
| 10 | A recusa de `complete_stage` não aparece em "Permissões negadas" | `least_impact` | sim |
| 11 | O kit e `board-mode.md` não mudam | `least_impact` | não |
| 12 | O selo do resultado (`result`) some quando o ciclo transforma `success` em `failed` | `least_impact` | sim |

### Perguntas em aberto

Nenhuma.

## 12. Pós-entrega

**Infraestrutura**

- Publicar a API antes de atualizar os runners.
- Rodar `pnpm --filter runner install-bin` em cada máquina com runner.

**Limites conhecidos**

- Arquivo que a instalação de dependências modifica conta como pendência do agente.
- Commit feito com HEAD solto e abandonado não é visto.

**Fora do escopo, para outra tarefa**

- Toda recusa de hook (branch protegida, segredo) entra em "Permissões negadas" com uma regra de allow inútil
  (`session-log.ts:145-170`). Aqui só `complete_stage` sai dessa lista.
