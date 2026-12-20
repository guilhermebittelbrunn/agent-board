# Plano: permissões negadas da execução aparecem no card

Spec de origem: [`specs/features/run-permission-denials.md`](../../../../specs/features/run-permission-denials.md).
Branch: `feat/run-permission-denials`. Plano feito em modo board, dentro de um ciclo, sem perguntas: as decisões
estão na seção 11, com a regra usada.

## 1. Contexto

**Resumo.** O runner passa a mandar ao board cada chamada de ferramenta que a política de permissões negou (da sessão
principal e dos subagentes), com o trecho do comando ou caminho mascarado e a regra de `allow` sugerida. A lista de
execuções do card mostra a contagem, o registro da sessão mostra cada negação com um botão de copiar a regra, e o
relatório que o runner grava no fim cita a contagem.

**Problema.** No `claude -p`, uma ferramenta fora da lista `allow` é recusada sem ninguém para aprovar. O runner já
reconhece o evento (`apps/runner/src/activity.ts:151-153`), mas só o imprime no terminal da máquina. O registro da
sessão que chega ao board tem apenas eventos `tool` e `text` (`packages/kanban-contract/src/sessionLog.ts:18-31`).

**Objetivos (corte de MVP da spec, sem alteração):**

1. O runner envia cada negação, da sessão principal e dos subagentes: nome da ferramenta e um trecho curto do comando
   ou caminho, mascarado.
2. A execução com negações mostra a contagem na lista de execuções do card; ao abrir, cada item traz a ferramenta, o
   trecho e a regra de `allow` sugerida, com botão de copiar.
3. O relatório do fim da etapa gravado pelo runner cita a contagem quando ela passa de zero.
4. Negações que vêm da lista de negação do próprio runner aparecem como "Bloqueio do runner", sem sugestão de `allow`.

**Fora do escopo** (da spec): adicionar a regra ao repositório pelo board; erros de ferramenta sem negação
(`is_error` comum); nuvem (a tarefa agendada não passa pelo runner); selo da etapa (`result`). As negações não entram
no `result`.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/runner`, `apps/app`,
`packages/internationalization`, docs (`docs/board/CONTRACT.md`, `docs/board/ARCHITECTURE.md`).

**Papel no board.** Ver a contagem e a lista segue a capacidade `view` das rotas que já existem
(`GET .../runs` e `GET .../runs/<runId>/session`, `docs/board/CONTRACT.md:249-252`). Ninguém dispara nada novo.

**Dependências externas:** Claude Code (`stream-json`). Nenhuma variável de ambiente nova.

**Genérico ou específico:** específico do board. O schema vai em `@repo/kanban-contract` (regra de ouro 12); a lógica
de classificar e sugerir regra fica no runner, que é quem tem o comando inteiro antes do corte.

### 1.1 Fontes

- Spec (lida inteira). Problema, corte e "Fora do corte" são decisão de produto já tomada.
- `docs/features/runner-reliability/test/report.md:90`: um `claude -p` real (`--allowedTools Read`, pedido de `ls /`)
  trouxe `{"type":"system","subtype":"permission_denied","tool_name":"Bash","tool_use_id":…}`, depois o
  `tool_result` com `is_error: true`, e o `result` com `permission_denials`. O relatório não registra os demais campos
  do evento.
- https://code.claude.com/docs/en/headless (lido em 2026-12-20): "With `--output-format stream-json`, denials appear
  as `permission_denied` system messages, and the final result message lists them in `permission_denials`". Os
  subagentes aparecem no stream como `assistant`/`user` com `parent_tool_use_id` preenchido, e os blocos `tool_use`
  deles saem por padrão.
- Tipo `SDKPermissionDenial` do Agent SDK (busca na documentação, 2026-12-20):
  `{ tool_name: string; tool_use_id: string; tool_input: Record<string, unknown>; auto_mode_unchecked?: … }`.
- https://code.claude.com/docs/en/permissions: sintaxe das regras (`Bash(git commit *)`, `Read(./path)`,
  `WebFetch(domain:host)`), e a observação de que regras de Bash são conferidas por subcomando, de modo que
  `Bash(safe *)` não libera `safe && outro`.

**Premissa registrada:** o formato completo do evento `system/permission_denied` não está documentado. O parser não
depende dos campos dele além de `tool_use_id`: busca a ferramenta e a entrada no `tool_use` que o próprio stream já
trouxe antes (bloco `assistant`), e só cai para `record.tool_input`/`record.tool_name` se o `tool_use` não foi visto.
O `permission_denials` do `result` serve de rede para negação que não gerou evento de sistema. A passada do `/test`
com `claude -p` real confirma (seção 8).

**Referências não lidas:** nenhuma.

## 2. Dados (Firestore)

### 2.1 Coleções e documentos

Nenhuma coleção nova. Duas mudanças de forma, ambas retrocompatíveis:

| Onde | Campo | Tipo | Default | `null`? | Por quê |
|------|-------|------|---------|---------|---------|
| `run/<runId>` | `permissionDenials` | `number` (inteiro ≥ 0) | `0` em `newRunDocument`; ausente nos documentos antigos, lido como `0` | não | A lista de execuções lê só os documentos `run` (`runs/route.ts`, via `toCardRunDTO`, `apps/api/(shared)/mappers/run.mapper.ts:350-372`). Para mostrar a contagem na linha sem abrir cada `runSession`, ela precisa estar no `run`. |
| `runSession/<runId>.events[]` | evento `kind: "denial"` | objeto (seção 10.1) | n/a | n/a | O detalhe de cada negação entra no mesmo array de eventos, com `seq`, máscara, limites e TTL que já existem. |

Nomes considerados para o campo do `run`: `permissionDenials` (escolhido, igual ao vocabulário do `stream-json`) e
`deniedCount`.

**Escopo:** recurso de um board. `run` e `runSession` já carregam `boardId`; a leitura passa pelo `requireBoardApi`
das duas rotas existentes. Nenhuma rota nova.

**Retenção:** o evento herda a do `runSession`: `expiresAt` 30 dias depois da criação
(`packages/kanban-contract/src/sessionLog.ts:4,84-86`, política de TTL descrita em `docs/board/ARCHITECTURE.md:134`).
O número no `run` vive o quanto o `run` viver, como `turns`.

### 2.2 Consultas

Nenhuma consulta nova e nenhum índice. As escritas acontecem nas transações de heartbeat e `finish` que já gravam o
`run` e o `runSession` (`apps/api/(shared)/repositories/runner.repository.ts:715-767` e `:772-845`). O campo novo vai
no mesmo `transaction.update` do `run`, então não há escrita a mais por heartbeat.

### 2.3 Dados existentes e teto de bytes

- `run` antigo sem o campo: o mapper lê `0`.
- `runSession` antigo: não tem evento `denial`; nada muda.
- Um evento `denial` no pior caso: nome (100) + trecho (200) + até 5 regras de até 500 caracteres + chaves ≈ 3 KB. O
  lote do runner corta em 64 KiB (`apps/runner/src/session-log.ts:21-37`) e o documento em 700 KB
  (`sessionLog.ts:7`). `appendSessionEvents` conta os bytes de cada evento pelo JSON (`sessionLog.ts:95-96`), então o
  evento novo entra na conta sem mudança no algoritmo.
- Limite conhecido: quando a sessão passa de 600 eventos ou 700 KB, os mais antigos saem (`sessionLog.ts:119-129`), e
  uma negação antiga pode sair com eles. A contagem no `run` continua certa; a tela avisa quantas negações não estão
  mais no registro (seção 5). Reservar espaço para negações no corte fica fora do MVP.
- Backfill: nenhum.

## 3. Contrato

### 3.1 `@repo/kanban-contract`

- `sessionLog.ts`: terceiro membro da união `runSessionEventSchema` (`kind: "denial"`), constantes
  `RUN_SESSION_DENIAL_RULE_MAX = 500` e `RUN_SESSION_DENIAL_RULES_MAX = 5`, e o tipo `RunSessionDenialBlock`.
- `maskSessionSecrets` não muda.
- `runner.ts:224-241`: `runnerHeartbeatSchema` e `runnerFinishSchema` ganham
  `permissionDenials: z.number().int().min(0).optional().catch(undefined)`. O `.catch` segue o padrão do `session`
  (`runner.ts:226,239`): um valor estranho não derruba o heartbeat nem o `finish`.

### 3.2 `@repo/sdk`

- `packages/sdk/src/types/board/run.ts:74-96`: `CardRunDTO.permissionDenials: number`.
- `RunSessionEventDTO` é `RunSessionEvent` (`run.ts:72`): ganha o membro novo sozinho.
- Nenhuma action nova; `listRuns` e `findRunSession` (`packages/sdk/src/actions/boardCard/action.ts:194-215`) já
  devolvem os tipos.

**Quem quebra:** todo `switch`/ternário sobre `event.kind`. Pelo `rg`, são `RunSessionLog.tsx:32,44` (app) e
`run-session.repository.ts:35-38` (API, `maskEvent`). Os testes que montam eventos (`sessionLog.test.ts` do contrato e
do runner, `runSession.emulator.test.ts`) não quebram, porque só constroem `tool`/`text`.

## 4. API (`apps/api`)

Nenhuma rota nova. Mudanças:

| Arquivo | Mudança |
|---------|---------|
| `(shared)/validation/runner.schema.ts` | Nada: `parseRunnerHeartbeat`/`parseRunnerFinish` já usam os schemas do contrato. |
| `app/(routes)/runner/runs/[runId]/heartbeat/route.ts:23-28` | Repassa `permissionDenials` ao `recordTurns`. |
| `app/(routes)/runner/runs/[runId]/finish/route.ts:45-56` | Repassa `permissionDenials` ao `finishRun`. |
| `(shared)/repositories/runner.repository.ts` | `RunnerHeartbeatWrite`/`RunnerFinishWrite` (`:73-83`) ganham `permissionDenials?: number`; `recordTurns` grava o campo no `update` do run ativo (`:741-747`); `finishRun` grava no `update` (`:796-804`). Só grava quando veio número. |
| `(shared)/repositories/run-session.repository.ts:35-38` | `maskEvent` mascara `detail` e cada item de `rules` do evento `denial`. |
| `(shared)/mappers/run.mapper.ts` | `RunRecord.permissionDenials`, `newRunDocument` com `0`, `toDTO` com `count`, `toCardRunDTO` repassa. |
| `(shared)/mappers/run-session.mapper.ts:39-47` | Nada: `readEvents` valida pelo schema do contrato e passa a aceitar o evento novo. |
| `(shared)/lib/runner/runner-finish.ts:55-83` | `finishMarkdown` acrescenta uma linha quando `input.permissionDenials > 0`. É um número validado pelo schema, então a nota continua montada só com números e enums (`runner-finish.ts:51-54`). |

**Códigos de erro novos:** nenhum. Nada entra em `apiErrors`.

**Compatibilidade de versão.** Uma API antiga que recebe um lote com evento `denial` descarta o `session` inteiro pelo
`.catch(undefined)` e não devolve `sessionSeq`; o runner trata isso como entregue (`session-log.ts:164-166`) e o lote
se perde. Portanto a API vai ao ar antes de o runner ser atualizado. É o caminho normal (merge publica a API, a pessoa
roda `install-bin` depois), mas fica registrado em Pendências. O caminho inverso não tem problema: runner antigo não
manda `permissionDenials` (o run fica com `0`) e o Zod descarta chave desconhecida.

## 5. Front-end (`apps/app`)

Sem rota nova, sem `queryKey` nova, sem hook novo: `useListCardRuns` e `useFindCardRunSessionById` já trazem os dados.

**Tela · execuções do card (aba Execuções do detalhe do card) · estados: carregando, vazio, erro, cheio.** Os quatro
estados já existem em `CardRuns.tsx:103-153` e `RunSessionLog.tsx:81-104`; a feature só acrescenta conteúdo ao estado
cheio.

1. **Linha da execução** (`CardRuns.tsx`, `RunSummary`, `:38-90`): quando `run.permissionDenials > 0`, um terceiro
   `span` na primeira linha, depois do rótulo de resultado, com `text-warning text-xs font-normal`: "3 permissões
   negadas" / "1 permissão negada". Zero não mostra nada. `text-warning` é token de status do design system
   (`packages/design-system/styles/globals.css:34,93,166`) e já é usado em `RunnerList.tsx`.
2. **Bloco "Permissões negadas"** no topo de `RunSessionLog` (antes do aviso de truncado), só quando há eventos
   `denial` ou `run.permissionDenials > 0`:
   - título (`h3`, `text-sm font-medium`) e uma frase curta explicando onde colar a regra;
   - uma `ul` com um item por evento `denial`, na ordem do `seq`: hora, nome da ferramenta em mono, marca "subagente"
     quando `subagent`, o trecho (`detail`) em mono com `[overflow-wrap:anywhere]`;
   - embaixo de cada item: se `blockedBy` vier preenchido, o rótulo "Bloqueio do runner" ou "Bloqueio do repositório"
     com a frase de explicação, sem botão; se não, uma `RunnerCommandLine` por regra de `rules`, com `labels` próprios
     ("Copiar regra", "Copiada", falha e `aria-label` com a regra); com `rules` vazio, a frase "Sem regra sugerida…";
   - quando `run.permissionDenials` for maior que o número de eventos `denial` presentes, uma linha
     `text-muted-foreground text-xs` dizendo quantas saíram do registro.
3. **Linha do tempo** (`SessionEvent`, `RunSessionLog.tsx:23-61`): o evento `denial` aparece no lugar dele com o
   rótulo "Permissão negada" em `text-warning`, o nome e o trecho, sem as regras (elas ficam no bloco de cima). O
   recuo de subagente vale para `tool` e `denial`.

O componente de copiar é o `RunnerCommandLine` (`RunnerCommandLine.tsx:26-101`), que já aceita `labels` e cuida do
estado "copiado"/"falhou", do `aria-live` e da rolagem pelo teclado em tela estreita. Não se cria componente novo.

Novo arquivo pequeno `(components)/RunPermissionDenials.tsx` (o bloco do item 2), para não inchar o `RunSessionLog`.
Tudo renderiza como texto puro, como o resto do registro (`RunSessionLog.tsx:63`).

**Direção visual.** O sistema é o da [`design-overhaul`](../../design-overhaul/spec.md), travado: nenhuma cor, fonte
ou acento novo. Componentes reutilizados: `RunnerCommandLine`, os tokens `text-warning`/`text-muted-foreground`,
`Accordion` já existente. Sem motion nova. Não houve busca de referência visual da Uizze (MCP pago ausente).

### 5.1 i18n (pt-br)

Bloco `cardDetail.runs` de `packages/internationalization/translations/apps/app/pages/common/boards.ts:1546`. Chaves
na seção 10.6. Nenhum `apiErrors` novo. Os textos do runner (`report.ts`) e da nota de `finish`
(`runner-finish.ts`) continuam em português no próprio código, como todo o resto desses arquivos.

## 6. Autorização e segurança

- **Leitura:** as rotas existentes já exigem `view` no board (`requireBoardApi`). O dado novo não muda quem vê.
- **Escrita:** só o runner dono da run escreve, pelo `requireRunnerApi` e pela checagem `run.runnerId !== runner.id`
  das transações (`runner.repository.ts:736-738`, `:791-793`).
- **Segredo no comando:** o runner aplica `redactHome` e `maskSecrets` ao texto inteiro antes de cortar
  (`session-log.ts:81-82`, mesma ordem que o contrato pede em `sessionLog.ts:70-73`); a API mascara de novo antes de
  gravar. A regra sugerida é montada do comando inteiro, e se o mascaramento alterar qualquer parte dela o runner não
  sugere regra (uma regra com `***` viraria curinga, `*`, e liberaria mais do que o comando negado).
- **Pasta do usuário:** caminho sob a home vira `~/…` no trecho e na regra (`Read(~/…)`), e nunca sai o caminho
  absoluto com o nome de usuário.
- **Ampliar permissão pelo board:** fora do corte. O board só mostra texto; quem cola a regra no `.claude/settings.json`
  é a pessoa.
- **Conteúdo de card é dado:** o trecho e a regra vêm do que o agente tentou rodar, então são texto, nunca HTML ou
  markdown renderizado.
- Regras do Firestore e Arcjet: nada muda.

## 7. Testes

Todos no nível unitário. Nenhum precisa de emulador: não há consulta, índice nem regra nova, e a transação que grava
o campo novo já tem teste de emulador cobrindo a mesma escrita (`runnerClaim.emulator.test.ts`, `runSession.emulator.test.ts`).

| Workspace | Arquivo | O que prova |
|-----------|---------|-------------|
| contrato | `packages/kanban-contract/__tests__/sessionLog.test.ts` | Schema aceita `denial` válido; recusa `blockedBy` desconhecido, regra acima de 500, mais de 5 regras, `rules` com `blockedBy` preenchido; `appendSessionEvents` conta bytes do evento novo. |
| contrato | `packages/kanban-contract/__tests__/runner*.test.ts` (o que já testa os schemas de heartbeat/finish) | `permissionDenials` opcional; valor inválido vira `undefined` sem recusar o corpo. |
| runner | `apps/runner/__tests__/permissionDenial.test.ts` (novo) | Sugestão por ferramenta (Bash simples, composto com `&&`/`;`/`\|`, sintaxe não suportada, segredo, comando longo; Read/Edit dentro e fora do worktree e sob a home; WebFetch; WebSearch; MCP; Grep/Glob). Classificação: `~/.ssh`, `runs/`, `config.json` do runner → `runner`; `WebFetch` numa descoberta → `runner`; `git push` dentro de comando composto numa descoberta → `runner`; regra do `permissions.deny` do repositório → `repository`; sem casamento → `null`. |
| runner | `apps/runner/__tests__/sessionLog.test.ts` | Stream com `tool_use` + `system/permission_denied` gera um evento `denial` com `subagent` certo; o mesmo id no `result.permission_denials` não duplica; id do `result` sem `tool_use` visto é ignorado; `tool_use` visto + só o `result` gera o evento; trecho do Bash é o comando, não a `description`; `denialCount()`. |
| runner | `apps/runner/__tests__/runnerConstants.test.ts` | Constantes novas iguais às do contrato. |
| runner | `apps/runner/__tests__/report.test.ts` (ou onde `failureSummary` já é testado) | Pendências citam a contagem quando > 0; texto igual ao atual com 0. |
| runner | `apps/runner/__tests__/runJob.test.ts` | Heartbeat e `finish` levam `permissionDenials` (com o stub emitindo negações). |
| api | `apps/api/__tests__/runnerRoutes.test.ts` | Heartbeat e `finish` repassam o número ao repositório; nota de `finish` com e sem negações. |
| api | `apps/api/__tests__/runMapper.test.ts` | `permissionDenials` ausente → `0`; presente → número; `toCardRunDTO` repassa. |
| api | `apps/api/__tests__/runSessionMapper.test.ts` | `readEvents` mantém o evento `denial`. |
| api | teste do `maskEvent` (no arquivo que já cobre `writeSessionInTransaction`, ou novo `runSessionMask.test.ts`) | Token em `detail` e em `rules` sai como `***`. |
| app | `apps/app/__tests__/cardRuns.test.tsx` | Linha mostra "3 permissões negadas"/"1 permissão negada" e nada com 0; bloco com regra e botão "Copiar regra"; "Bloqueio do runner" sem botão; "Sem regra sugerida"; aviso de negações fora do registro; evento na linha do tempo. |

Comandos: `pnpm --filter runner test`, `pnpm --filter api test`, `pnpm --filter app test`,
`pnpm --filter @repo/kanban-contract test`, e `pnpm turbo run lint typecheck test` no fim.

## 8. O que o `/test` vai percorrer

**Como produzir o estado.** O agente de teste do runner (`apps/runner/scripts/stub-agent.mjs`) ganha a variável
`STUB_DENIALS=1`, que emite, numa etapa de card:

1. `tool_use` Bash `pnpm --filter app e2e` + `system/permission_denied` (sessão principal);
2. o mesmo par dentro de um subagente (`parent_tool_use_id` preenchido);
3. `tool_use` Read em `~/.ssh/id_ed25519` + negação (bloqueio do runner);
4. `tool_use` Bash com `GITHUB_TOKEN=ghp_` seguido de 36 caracteres falsos + negação (máscara);
5. `tool_use` Bash `cd apps/app && pnpm e2e` + negação (regra por subcomando);
6. o `result` final com `permission_denials` repetindo os ids acima.

O valor do token do item 4 é inventado no próprio stub, com o formato `ghp_` + 36 caracteres; não é credencial real.

**Fluxos:**

- **F1 · etapa com negações.** Pilha local (emulador + api + app + runner com o stub e `STUB_DENIALS=1`), disparar uma
  etapa. Na aba Execuções, a linha mostra "5 permissões negadas". Abrir: bloco com cinco itens; o item 2 marcado como
  subagente; o item 3 com "Bloqueio do runner" e sem botão; o item 4 com `***` no trecho e "Sem regra sugerida"; o
  item 5 com duas regras (`Bash(cd apps/app)` e `Bash(pnpm e2e)`). "Copiar regra" pelo teclado vira "Copiada" e o
  clipboard tem `Bash(pnpm --filter app e2e)`.
- **F2 · execução viva.** Com `STUB_HANG=1` depois das negações, a linha mostra a contagem antes do fim (vem do
  heartbeat, a cada 30 s).
- **F3 · relatório.** Linha do tempo do card: a nota de `finish` diz "5 permissões negadas nesta execução…". Com
  `STUB_OUTCOME=none` (o agente sai sem `complete_stage`), o relatório de falha do runner cita a contagem em
  Pendências.
- **F4 · sem negações.** Etapa normal: nenhuma contagem na linha, nenhum bloco no registro, nota de `finish` igual à
  de hoje.
- **F5 · `claude -p` real** (fora do browser, como na `runner-reliability`): `--allowedTools Read` e um pedido de
  `ls /` pelo Bash, stream passado por `createSessionLog`. Confirma a premissa da seção 1.1 (evento gerado, sem
  duplicata do `result`) e registra no relatório os campos que o evento real trouxe. Repetir com `--disallowedTools
  "Read(~/.ssh/**)"` e um pedido de ler `~/.ssh/config`, para ver se negação por regra `deny` também gera
  `permission_denied`.

**Combinações:** claro, escuro e 390 px no F1 (o botão de copiar divide a linha com a regra; ver o achado de 390 px
em `docs/features/runner-reliability/test/report.md`). Papel: um `viewer` vê a contagem e o bloco (capacidade
`view`).

**Sem infra externa disponível:** nenhum item. O F5 depende do `claude` instalado e logado na máquina do QA; sem ele,
vira 🔒.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Negação da sessão principal chega ao card**
  Uma chamada de Bash fora da lista `allow` gera, no registro da sessão da execução, um evento "Permissão negada" com o
  nome da ferramenta e o comando (não a `description`). O evento aparece no bloco "Permissões negadas" e na linha do
  tempo, na posição em que aconteceu. Sem abrir o terminal do runner.

- [ ] **Negação de subagente chega ao card**
  Uma negação dentro de um subagente aparece com a marca "subagente" no bloco e com o recuo de subagente na linha do
  tempo. A contagem a inclui.

- [ ] **Sem duplicata entre o evento e o resultado final**
  Cada negação conta uma vez, mesmo aparecendo no evento `system/permission_denied` e no `permission_denials` do
  `result`. Uma negação que só aparece no `result`, cujo `tool_use` foi visto na execução, entra uma vez. Um id do
  `result` que esta execução não viu (por exemplo, de uma sessão anterior retomada por `--resume`) não entra.

- [ ] **Contagem na lista de execuções**
  A linha da execução mostra "N permissões negadas" (ou "1 permissão negada") em cor de aviso quando o número passa de
  zero, e nada quando é zero. A contagem aparece durante a execução, atualizada pelo heartbeat, e fica com o valor
  final depois do `finish`. Execuções antigas, gravadas antes do campo, mostram zero.

- [ ] **Regra sugerida com o comando exato**
  Para um Bash simples, a regra é `Bash(<comando exato>)`. Para um comando composto com `&&`, `||`, `;` ou `|`, há uma
  regra por subcomando. Para Read/Edit dentro do worktree, `Read(./<caminho>)`/`Edit(./<caminho>)`; sob a home,
  `~/…`; fora dos dois, `//<caminho absoluto>`. Para WebFetch, `WebFetch(domain:<host>)`. Para ferramenta MCP ou
  WebSearch, o nome sozinho. Nenhuma regra usa curinga que o comando não tinha.

- [ ] **Sem sugestão quando ela seria errada**
  Comando com substituição (`$(`, crase), heredoc, quebra de linha, aspas desbalanceadas, mais de 5 subcomandos, regra
  acima de 500 caracteres ou qualquer trecho alterado pela máscara de segredos: o item mostra "Sem regra sugerida…" e
  nenhum botão de copiar. O trecho continua visível.

- [ ] **Copiar a regra**
  "Copiar regra" põe a regra no clipboard e vira "Copiada" por 2 s; o leitor de tela anuncia. Sem permissão de
  clipboard, o botão mostra a mensagem de falha e a regra continua selecionável. Clique repetido não quebra o estado.

- [ ] **Regra copiada funciona**
  Colada em `permissions.allow` do `.claude/settings.json` do repositório, a regra sugerida faz a próxima execução
  passar pelo mesmo comando sem negação. Verificação: F1 + nova etapa com o allow aplicado, ou o `claude -p` do F5 com
  a regra em `--allowedTools`.

- [ ] **Bloqueio do runner**
  Leitura de `~/.ssh`, de `runners/`, `runs/`, `logs/` ou `config.json` da pasta do runner, e as ferramentas que o
  runner nega por tipo de etapa (web numa auditoria ou descoberta sem pesquisa, `git commit`/`git push` numa
  descoberta), aparecem como "Bloqueio do runner", com a explicação e sem regra nem botão.

- [ ] **Bloqueio do repositório**
  Uma chamada que casa com o `permissions.deny` do repositório aparece como "Bloqueio do repositório", sem regra de
  allow, com a frase de que uma regra de allow não libera a chamada. Regra de deny em formato que o runner não sabe
  casar deixa o item como negação comum, com sugestão.

- [ ] **Segredo mascarado**
  Um token no comando negado aparece como `***` no trecho mostrado no card. O valor original não aparece no
  documento `runSession`, na resposta de `GET .../session` nem em regra sugerida. A pasta do usuário aparece como `~`.

- [ ] **Relatório do fim cita a contagem**
  A nota de `finish` na linha do tempo do card acrescenta "N permissões negadas nesta execução…" quando N > 0 e fica
  igual à de hoje com 0. Quando o runner fecha a etapa no lugar do agente (`failureSummary`), as Pendências citam a
  mesma contagem. O selo da etapa (`result`) não muda.

- [ ] **Negações que saíram do registro**
  Numa sessão longa em que o corte de 600 eventos ou 700 KB tirou negações antigas, o bloco mostra as que restaram e
  uma linha com quantas saíram; a contagem na linha da execução continua com o total.

- [ ] **Compatibilidade**
  Runner antigo com API nova: execuções sem negação, contagem zero, nada quebra. Heartbeat ou `finish` com
  `permissionDenials` inválido (negativo, texto) é aceito, com o campo ignorado. Registro de sessão antigo abre igual.

- [ ] **Autorização**
  Um membro com papel `viewer` vê a contagem e o bloco. Sem sessão, as rotas continuam respondendo 401; sem acesso ao
  board, 404 como hoje. Nenhuma rota nova existe para escrever negações pelo board.

- [ ] **Tema e tela estreita**
  O bloco e a linha da execução ficam legíveis em claro e escuro; a 390 px, a regra rola na horizontal pelo teclado e
  o botão de copiar continua alcançável.

## 10. Blueprint técnico

### 10.1 Contrato (`packages/kanban-contract/src/sessionLog.ts`)

```ts
export const RUN_SESSION_DENIAL_RULE_MAX = 500;
export const RUN_SESSION_DENIAL_RULES_MAX = 5;
export const RUN_SESSION_DENIAL_BLOCKS = ["runner", "repository"] as const;
export type RunSessionDenialBlock = (typeof RUN_SESSION_DENIAL_BLOCKS)[number];

// terceiro membro de runSessionEventSchema
z.object({
    ...eventBase,
    kind: z.literal("denial"),
    name: z.string().min(1).max(RUN_SESSION_TOOL_NAME_MAX),
    detail: z.string().max(RUN_SESSION_TOOL_DETAIL_MAX),
    subagent: z.boolean(),
    /** Who refused the call when a deny rule did; `null` is a call no `allow` rule covered. */
    blockedBy: z.enum(RUN_SESSION_DENIAL_BLOCKS).nullable(),
    /** The `allow` rules that let the same call through; empty when blocked or when none is safe to suggest. */
    rules: z
        .array(z.string().min(1).max(RUN_SESSION_DENIAL_RULE_MAX))
        .max(RUN_SESSION_DENIAL_RULES_MAX),
}).refine((event) => event.blockedBy === null || event.rules.length === 0, {
    path: ["rules"],
    message: "a blocked call has no allow rule",
}),
```

`z.discriminatedUnion` aceita membro com `.refine` no Zod 4; se o typecheck reclamar, a checagem vai para o
`superRefine` do lote (`runnerSessionBatchSchema`, `sessionLog.ts:41-52`) e para o mapper, com o mesmo teste.

```ts
// runner.ts
const deniedCount = z.number().int().min(0).optional().catch(undefined);
export const runnerHeartbeatSchema = z.object({
    turns: z.number().int().min(0),
    permissionDenials: deniedCount,
    session: runnerSessionBatchSchema.optional().catch(undefined),
});
// runnerFinishSchema: mesmo campo
```

### 10.2 Runner

**Arquivo novo `apps/runner/src/permission-denial.ts`** (funções puras):

```ts
export type DenyRules = { runner: string[]; repository: string[] };

/** What the call targeted, uncut: the Bash command, the file path, the URL. */
export function deniedTarget(name: string, input: Json): string;

/** Which deny list refused the call, when one of its rules matches it. */
export function blockedBy(
    name: string, input: Json, rules: DenyRules, ctx: { worktreeDir: string; home: string }
): RunSessionDenialBlock | null;

/** The exact `allow` rules for the call, or `[]` when a rule would be wrong or wider than the call. */
export function suggestAllowRules(
    name: string, input: Json, ctx: { worktreeDir: string; home: string }
): string[];
```

Detalhes:

- `splitShell(command)`: percorre o comando respeitando aspas simples e duplas e separa em `&&`, `||`, `;` e `|`.
  Devolve `null` para quebra de linha, `$(`, crase, `<<`, aspas abertas ou parte vazia. Cerca de 30 linhas.
- Sugestão:

  | Ferramenta | Regra |
  |------------|-------|
  | `Bash` | `Bash(<parte>)` para cada parte de `splitShell`; `[]` se `null` ou mais de 5 partes |
  | `Read`, `Grep`, `Glob` | `Read(<caminho>)` (as regras de Read valem para Grep e Glob); sem caminho, `[]` |
  | `Edit`, `Write`, `NotebookEdit`, `MultiEdit` | `Edit(<caminho>)` |
  | `WebFetch` | `WebFetch(domain:<hostname>)`; URL inválida, `[]` |
  | `WebSearch`, `mcp__*`, demais | o nome sozinho |

  Caminho: dentro do worktree `./<relativo>`; sob a home `~/<relativo>`; senão `//<absoluto sem a barra inicial>`
  (mesma convenção de `sandbox.ts:120-122`).
  Por fim, cada regra passa por `maskSecrets(redactHome(...))`: se algo mudar, ou se uma regra passar de 500, devolve
  `[]` inteiro.
- Classificação (`blockedBy`): testa `rules.runner` e depois `rules.repository` com `matchesRule(rule, name, input)`,
  que entende só os formatos usados aqui:
  - nome sozinho (`WebSearch`, `WebFetch`, `mcp__x`): mesmo nome;
  - `Bash(<prefixo>:*)` e `Bash(<prefixo> *)`: alguma parte do comando começa com o prefixo; `Bash(<exato>)`: alguma
    parte igual;
  - `Read(...)`/`Edit(...)` com caminho: resolve `//` (absoluto), `~/` (home), `/` e `./` (worktree); `/**` no fim
    casa a pasta e tudo abaixo; `*` vira "qualquer coisa sem barra"; Read casa Read/Grep/Glob, Edit casa
    Edit/Write/NotebookEdit/MultiEdit;
  - `WebFetch(domain:<host>)`: hostname igual ou subdomínio quando a regra começa com `*.`;
  - qualquer outro formato: não casa.

**`apps/runner/src/session-log.ts`:**

```ts
export type SessionLog = {
    observe(line: string, now?: Date): void;
    pending(): RunnerSessionBatch | null;
    tail(): RunnerSessionBatch | null;
    ack(seq: number | undefined, sent: RunnerSessionBatch): void;
    /** Set once the session's permissions are known; denials seen before it are not classified. */
    useDenyRules(rules: DenyRules): void;
    /** Distinct calls refused in this run. */
    denialCount(): number;
};
```

Pseudo-diff do `observe`:

```ts
const toolUses = new Map<string, { name: string; input: Json; subagent: boolean }>();
const denied = new Set<string>();
let denyRules: DenyRules = { runner: [], repository: [] };

observe(line, now = new Date()) {
    const record = parse(line);
    const at = now.toISOString();
    if (record?.type === "assistant") {
        // como hoje, e também: toolUses.set(id, { name, input, subagent }) para cada tool_use
    }
    if (record?.type === "system" && record.subtype === "permission_denied") {
        pushDenial(text(record.tool_use_id), {
            name: text(record.tool_name), input: asRecord(record.tool_input) ?? {},
            subagent: record.parent_tool_use_id != null,
        }, at);
    }
    if (record?.type === "result" && Array.isArray(record.permission_denials)) {
        for (const item of record.permission_denials.map(asRecord)) {
            const id = text(item?.tool_use_id);
            if (toolUses.has(id)) pushDenial(id, null, at);
        }
    }
}

function pushDenial(id: string, fallback: ToolUse | null, at: string) {
    if (id === "" || denied.has(id)) return;
    const use = toolUses.get(id) ?? fallback;
    if (use === null || use.name === "") return;
    denied.add(id);
    const block = blockedBy(use.name, use.input, denyRules, ctx);
    push({
        seq: nextSeq++, at, kind: "denial",
        name: use.name.slice(0, RUN_SESSION_TOOL_NAME_MAX),
        detail: clip(clean(denialDetail(use.name, use.input, input.worktreeDir)), RUN_SESSION_TOOL_DETAIL_MAX),
        subagent: use.subagent,
        blockedBy: block,
        rules: block === null ? suggestAllowRules(use.name, use.input, ctx) : [],
    });
}
```

`denialDetail` usa o comando do Bash (e não a `description`, que é o que `toolDetail` mostra, `activity.ts:55-56`) e o
`toolDetail` atual para as demais ferramentas.

O `home` de `createSessionLog` (`session-log.ts:74-77`) é a pasta do usuário, usada no `redactHome`; a pasta do runner
(`ctx.home`) é outra. A classificação usa a pasta do usuário para resolver `~`, e as regras do runner já chegam com
caminho absoluto, montadas por `readDenyRules(ctx.home)` (`sandbox.ts:124-130`).

**`apps/runner/src/run-job.ts`:**

```ts
// runSession, logo depois de resolvePermissions (:587)
sessionLog.useDenyRules({
    runner: deniedTools(job, ctx.home),
    repository: permissions.deny ?? [],
});

// heartbeat (:617-622)
const answer = await ctx.api.heartbeat(job.runId, current, batch, sessionLog.denialCount());

// runJob, complete_stage do runner (:861-866)
summary: failureSummary(job, ctx.runner, outcome.exit, detail, sessionLog.denialCount()),

// finish (:874-885)
permissionDenials: sessionLog.denialCount(),
```

`deniedTools` precisa ser exportado de `session.ts` (hoje já é, `session.ts:121`).

**`apps/runner/src/api.ts:66-70,144-150`:** `heartbeat(runId, turns, session, permissionDenials)` manda
`permissionDenials` no corpo quando o número passa de zero.

**`apps/runner/src/report.ts:48-80`:** `failureSummary(job, runner, exit, detail, denials = 0)`; com `denials > 0`,
a linha de Pendências ganha a frase:
`"{N} permissão(ões) negada(s) nesta execução: a lista, com a regra de allow sugerida, está em Execuções no card."`
(singular e plural escritos por extenso no código, sem o "(ões)").

**`apps/runner/src/secret-mask.ts`:** cópias de `RUN_SESSION_DENIAL_RULE_MAX` e `RUN_SESSION_DENIAL_RULES_MAX`, com o
teste de deriva em `runnerConstants.test.ts`.

**`apps/runner/scripts/stub-agent.mjs`:** `STUB_DENIALS=1`, como na seção 8.

### 10.3 API

```ts
// runner-finish.ts, dentro de finishMarkdown, depois da linha do sandbox
const denials = input.permissionDenials ?? 0;
if (denials > 0) {
    lines.push(
        "",
        denials === 1
            ? "1 permissão negada nesta execução. A lista e a regra de allow sugerida estão em Execuções."
            : `${denials} permissões negadas nesta execução. A lista e as regras de allow sugeridas estão em Execuções.`
    );
}
```

```ts
// run-session.repository.ts
const maskEvent = (event: RunSessionEvent): RunSessionEvent => {
    if (event.kind === "text") return { ...event, text: maskSessionSecrets(event.text) };
    if (event.kind === "tool") return { ...event, detail: maskSessionSecrets(event.detail) };
    return { ...event, detail: maskSessionSecrets(event.detail), rules: event.rules.map(maskSessionSecrets) };
};
```

```ts
// runner.repository.ts, recordTurns
if (run.active) {
    transaction.update(ref, {
        turns,
        ...(permissionDenials === undefined ? {} : { permissionDenials }),
        lastHeartbeatAt: now,
        updatedAt: now,
    });
}
// finishRun: mesmo spread no update de :796-804 e no run devolvido
```

Payload de heartbeat de exemplo:

```json
{
  "turns": 12,
  "permissionDenials": 2,
  "session": {
    "events": [
      {
        "seq": 41,
        "at": "2026-12-20T12:40:03.000Z",
        "kind": "denial",
        "name": "Bash",
        "detail": "pnpm --filter app e2e",
        "subagent": false,
        "blockedBy": null,
        "rules": ["Bash(pnpm --filter app e2e)"]
      },
      {
        "seq": 42,
        "at": "2026-12-20T12:40:09.000Z",
        "kind": "denial",
        "name": "Read",
        "detail": "~/.ssh/id_ed25519",
        "subagent": true,
        "blockedBy": "runner",
        "rules": []
      }
    ]
  }
}
```

Resposta de `GET /boards/<id>/cards/<slug>/runs` (trecho): `{ "data": [ { "id": "…", "turns": 12,
"permissionDenials": 2, … } ] }`.

`error.code` → status: nenhum código novo. Os existentes (`RUNNER_RUN_MISMATCH` 403, `VALIDATION_FAILED` 400/413)
não mudam.

Forma do documento `run` depois do `finish`: os campos de hoje + `permissionDenials: 2`.

### 10.4 SDK

```ts
// packages/sdk/src/types/board/run.ts, CardRunDTO
/** Calls the permission policy refused in this run; 0 for cloud runs and runs older than the count. */
permissionDenials: number;
```

### 10.5 App

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/
  CardRuns.tsx               ← span da contagem em RunSummary
  RunSessionLog.tsx          ← RunPermissionDenials no topo; SessionEvent trata kind "denial"
  RunPermissionDenials.tsx   ← novo: bloco da lista, usa RunnerCommandLine com labels próprios
  cardRunLabels.ts           ← runPermissionDenialsLabel(count, runsCopy) (singular/plural, como runTurnsLabel)
```

```tsx
// RunPermissionDenials.tsx (esqueleto)
export function RunPermissionDenials({ events, total, boardsDictionary, formatTime }: Props) {
    const denialsCopy = boardsDictionary.cardDetail.runs.session.denials;
    const missing = Math.max(0, total - events.length);
    return (
        <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-2">
            <h3 className="font-medium text-sm" id={headingId}>{denialsCopy.title}</h3>
            <p className="text-muted-foreground text-xs">{denialsCopy.intro}</p>
            <ul className="flex flex-col gap-3">
                {events.map((event) => (
                    <li className="flex min-w-0 flex-col gap-1" key={event.seq}>
                        {/* hora · subagente, nome + trecho em mono */}
                        {event.blockedBy !== null ? (
                            <p className="text-xs">
                                <span className="font-medium">{denialsCopy.blockedBy[event.blockedBy]}</span>{" "}
                                <span className="text-muted-foreground">{denialsCopy.blockedByHint[event.blockedBy]}</span>
                            </p>
                        ) : event.rules.length === 0 ? (
                            <p className="text-muted-foreground text-xs">{denialsCopy.noRule}</p>
                        ) : (
                            event.rules.map((rule) => (
                                <RunnerCommandLine
                                    boardsDictionary={boardsDictionary}
                                    command={rule}
                                    key={rule}
                                    labels={{
                                        copy: denialsCopy.copy,
                                        copied: denialsCopy.copied,
                                        copyFailed: denialsCopy.copyFailed,
                                        copyAria: fillMessage(denialsCopy.copyAria, { rule }),
                                    }}
                                />
                            ))
                        )}
                    </li>
                ))}
            </ul>
            {missing > 0 ? <p className="text-muted-foreground text-xs">{fillMessage(denialsCopy.missing, { count: missing })}</p> : null}
        </section>
    );
}
```

`RunSessionLog` mostra o bloco quando `denialEvents.length > 0 || run.permissionDenials > 0`. Se o registro estiver
vazio ou não existir mas `run.permissionDenials > 0`, o estado vazio de hoje continua, seguido da linha "missing".
Nenhum `"use client"` novo além dos arquivos que já são client.

### 10.6 i18n

Em `cardDetail.runs` (`boards.ts:1546`):

```ts
permissionDenials: "{count} permissões negadas",
permissionDenialsOne: "1 permissão negada",
session: {
    // chaves atuais…
    deniedEvent: "Permissão negada",
    denials: {
        title: "Permissões negadas",
        intro: "Chamadas que a política de permissões recusou nesta execução. Para liberar uma delas, copie a regra para permissions.allow no .claude/settings.json do repositório.",
        blockedBy: {
            runner: "Bloqueio do runner.",
            repository: "Bloqueio do repositório.",
        },
        blockedByHint: {
            runner: "O runner nunca libera este acesso: credenciais, chaves SSH e os tokens das execuções ficam fora do alcance da sessão.",
            repository: "O permissions.deny do repositório recusa esta chamada, e uma regra de allow não passa por cima dele.",
        },
        noRule: "Sem regra sugerida: o comando é complexo demais para uma regra exata ou continha um segredo.",
        copy: "Copiar regra",
        copied: "Copiada",
        copyFailed: "Não foi possível copiar. Selecione a regra e copie à mão.",
        copyAria: "Copiar a regra {rule}",
        missing: "{count} negações mais antigas saíram do registro para caber no limite.",
    },
},
```

`apiErrors`: nada.

### 10.7 Docs

- `docs/board/CONTRACT.md:244-252` (parágrafo "Registro da sessão"): o terceiro tipo de evento, a regra sugerida, o
  `permissionDenials` do heartbeat e do `finish`.
- `docs/board/ARCHITECTURE.md:134`: `events` inclui as negações; o `run` ganha `permissionDenials`.

### 10.8 Ordem de implementação e commits

1. `feat(kanban-contract): permission denial event in the session log` (schema, constantes, campos de
   heartbeat/finish, testes).
2. `feat(sdk): permission denial count on card runs`.
3. `feat(api): store permission denials of a run` (repositório, mapper, rotas, nota de `finish`, máscara, testes).
4. `feat(runner): classify permission denials and suggest allow rules` (`permission-denial.ts` + testes).
5. `feat(runner): send permission denials to the board` (`session-log.ts`, `run-job.ts`, `api.ts`, `report.ts`,
   `secret-mask.ts`, stub, testes).
6. `feat(app): permission denials in the card's runs` (componentes + testes).
7. `feat(internationalization): copy for permission denials`.
8. `docs(board): permission denials in the session log`.
9. `docs(features): run-permission-denials`.

O runner vem depois da API para respeitar a ordem de publicação da seção 4.

### 10.9 Env e configuração

Nenhuma variável nova, nenhum índice, nenhuma regra do Firestore. O repositório importado não precisa mudar nada; a
regra que a pessoa copia vai para o `.claude/settings.json` dela, por escolha dela.

## 11. Decisões tomadas sem você

| # | Decisão | Regra |
|---|---------|-------|
| 1 | A negação é um terceiro tipo de evento (`kind: "denial"`) no array `events` do `runSession`, e não um campo separado. Reaproveita `seq`, reenvio idempotente, máscara, teto de bytes e TTL, e mostra a negação no ponto da sessão em que aconteceu. | repo_pattern |
| 2 | A contagem fica num campo `permissionDenials` do `run`, gravado no heartbeat e no `finish`, porque a lista de execuções lê só o `run`. Ler cada `runSession` para contar custaria uma leitura por linha. | least_impact |
| 3 | Deduplicação pelo `tool_use_id`. Entra o evento `system/permission_denied` e, como rede, o `permission_denials` do `result`, mas só para ids cujo `tool_use` a execução viu, o que também barra ids de sessão anterior retomada. | least_impact |
| 4 | O parser busca nome e entrada no `tool_use` já visto no stream e só usa os campos do evento de sistema como reserva, porque o formato completo do evento não está documentado. A premissa vai para o `/test` medir com `claude -p` real. | least_impact |
| 5 | "Bloqueio do runner" sai de casar a chamada com as regras que o próprio runner passa em `--disallowedTools` (`deniedTools`). Um casador pequeno cobre só os formatos que existem ali e no deny comum; formato desconhecido não casa. | repo_pattern |
| 6 | Negação pelo `permissions.deny` do repositório aparece como "Bloqueio do repositório", sem sugestão de allow: o deny vence o allow, e a regra copiada não funcionaria. A spec só pedia o rótulo do runner. | least_impact (product) |
| 7 | Regra sugerida exata: `Bash(<comando>)`; comando composto vira uma regra por subcomando, porque o Claude Code confere regras de Bash por subcomando; caminhos em `./`, `~/` ou `//`; WebFetch por `domain:`. Sem sugestão quando o comando tem sintaxe que o separador não entende. | spec |
| 8 | Se a máscara de segredos mudar qualquer parte da regra, nenhuma regra é sugerida. Um `***` dentro de uma regra viraria curinga e liberaria mais do que o comando negado. | least_impact |
| 9 | A contagem aparece no relatório de falha que o runner grava (`failureSummary`, em Pendências) e na nota de `finish` que a API escreve para toda execução do runner, montada só com o número validado. | spec |
| 10 | Copiar usa o `RunnerCommandLine` existente, que já aceita `labels` e trata copiado, falha, `aria-live` e rolagem pelo teclado. Nenhum componente novo no design system. | repo_pattern |
| 11 | Textos novos no bloco `cardDetail.runs` do dicionário pt-br; os textos do runner e da nota de `finish` continuam no código, como o resto desses arquivos. Nomes visíveis: "Permissões negadas", "Bloqueio do runner", "Bloqueio do repositório", "Copiar regra". | repo_pattern (product) |
| 12 | Na linha da execução, a contagem é um texto em `text-warning`, ao lado do resultado; zero não mostra nada. | repo_pattern (product) |
| 13 | Negações antigas que o corte de 600 eventos ou 700 KB tirou do registro não ganham reserva de espaço. A tela diz quantas saíram, e a contagem do `run` continua com o total. | least_impact |
| 14 | O stub do runner ganha `STUB_DENIALS=1` para o `/test` produzir o estado sem depender do `claude` real. | repo_pattern |

## 12. Pós-entrega

- **Ordem de publicação:** a API (merge para `main`) antes de atualizar o runner (`pnpm --filter runner install-bin`).
  Um runner novo falando com a API antiga perde os lotes do registro da sessão que tiverem negações.
- Índices e regras do Firestore: nada.
- Rollback: reverter os commits. Os eventos `denial` gravados somem da tela (o mapper antigo os descarta ao validar,
  `run-session.mapper.ts:39-47`) e expiram em 30 dias; o campo `permissionDenials` fica órfão no `run`, sem efeito.
- Repositório importado: nada a ajustar.
