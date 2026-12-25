# Relatório de teste: permissões negadas da execução

Branch `feat/run-permission-denials` (não protegida). Etapa em modo board, sem perguntas. Nada foi commitado por esta etapa.

## Resultado

Sem defeito bloqueante. A feature funciona contra um `claude -p` real e na tela, em claro, escuro e 390 px. Duas fragilidades ficam como sugestão: a recusa de hook gera sugestão de regra inútil, e a frase "saíram do registro" pode aparecer cedo demais numa execução viva. Recomendação: `success`.

## Cobertura

Todos os comandos rodados nesta etapa, na máquina do QA, com `JAVA_HOME` apontando para o `openjdk@21` do Homebrew.

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter runner test` | 463 passam (31 arquivos); depois dos testes novos, 466 no `pnpm test` |
| `pnpm --filter app test` | 2117 passam (236 arquivos) |
| `pnpm --filter api test` | 2754 passam (205 arquivos) |
| `pnpm --filter @repo/kanban-contract test` | 928 passam (43 arquivos) |
| `pnpm --filter @repo/internationalization test` | 33 passam |
| `pnpm --filter api test apiErrorCodes` | 2 passam. O diff não adiciona `error.code` |
| `pnpm --filter runner typecheck`, `app`, `api` | sem erro |
| `pnpm test` (raiz) | falhou só em `api#test:emulator`: já havia um emulador do Firestore de outra pessoa nas portas padrão ("both running or both stopped"). Não é defeito do diff |
| `pnpm stack:run pnpm test` | 14 de 14 tarefas ok; `test:emulator` com 221 testes passando, na pilha própria |

`pnpm check` não foi repetido: o `/review` mediu 1704 arquivos sem achado, e esta etapa só acrescentou testes, que passaram pelo `biome check` no arquivo tocado.

## Testes criados

Três casos em `apps/runner/__tests__/permissionDenial.test.ts` (19 casos no arquivo agora), todos unitários e sem processo externo:

- subcomando repetido (`pnpm a && pnpm a`) gera uma regra só;
- parte de Bash com barra invertida não gera regra;
- `pnpm test 2>&1` é recusado pelo `splitShell` e não gera regra, fixando o comportamento conservador.

### Decisões de custo

- Nenhum teste da faixa cara. Nada novo consulta Firestore, nem muda índice ou regra.
- Contrato, mapper, rota, máscara, `session-log` e a tela já tinham teste unitário do `/develop` (`sessionLog`, `runSessionMask`, `runnerRoutes`, `runMapper`, `cardRuns`). Não acrescentei cenário redundante.
- Rotas de heartbeat e `finish`: já cobertas por `runnerRoutes.test.ts` com repositório mockado.

## Verificar no `/test` (lista do review)

1. **Formato real do `permission_denied` e duplicata com o `result`: confirmado.** `claude` 2.1.353, `claude -p "ls / ." --allowedTools Read --permission-mode acceptEdits`. O evento trouxe `type`, `subtype`, `tool_name` ("Bash"), `tool_use_id`, `message` (texto do motivo), `uuid`, `session_id`, `written_at`. Não traz `tool_input`, então o runner depende do `tool_use` visto antes, como o plano previa. O `result.permission_denials` repetiu o mesmo `tool_use_id` com `tool_input` completo. Passado por `createSessionLog`: `denialCount() === 1`, um evento `denial` com `detail: "ls / ."` (o comando, não a `description`) e `rules: ["Bash(ls / .)"]`. Observação: essa negação específica veio da restrição de diretórios ("only list files in the allowed working directories"), não da lista `allow`. O texto do motivo não é usado pelo runner.
2. **Negação por `deny` gera o evento: derrubado em parte.** Com `--disallowedTools "Read(~/.ssh/**)"` e pedido de ler `~/.ssh/config`, o CLI não emitiu `system/permission_denied` (0 ocorrências). A negação só apareceu no `permission_denials` do `result`, com `tool_name: "Read"` e o caminho. O runner a recuperou pela rede do `result`: com a regra em `deny.repository` o evento saiu com `blockedBy: "repository"`, com a regra em `deny.runner` saiu `"runner"`, `rules` vazio nos dois. A rede do plano é o que faz a feature funcionar para `deny`.
3. **Recusa de hook aparece em `permission_denials`: confirmado, e é o achado 🟡 do review.** Hook PreToolUse que sai com código 2, comando já liberado em `--allowedTools`. Resultado do CLI: nenhum `permission_denied`, mas `permission_denials` trouxe a chamada. O runner a contou (`denialCount() === 1`, `blockedBy: null`) e sugeriu `Bash(node -p "1+2")`, regra que já estava no allow. Defeito médio, ver Defeitos e sugestões.
4. **A regra copiada libera o comando: confirmado.** `node -p "(1+2)"` negado com `--allowedTools Read`; o runner sugeriu `Bash(node -p "(1+2)")` (parênteses entre aspas, sem escape). Com essa regra em `--allowedTools`, o comando rodou (`tool_result` "3", `is_error: false`) e o stream não teve negação. Caminho com parênteses (`Read(./apps/api/app/(routes)/x.ts)`): a regra é gerada e exibida pela tela, mas não rodei esse caso no CLI. Fica 🔒 para esse formato.
5. **Contagem viva e "saíram do registro" falso: parcialmente confirmado.** Não rodei execução viva (`STUB_HANG`); a pilha usou o executor falso da API, que não passa pelo runner. Pela leitura de `RunPermissionDenials.tsx:26`, `missing = total - events.length` não olha se a execução está ativa: com heartbeat adiantado em relação ao lote, a frase aparece. Na tela, com uma execução encerrada de 7 negações e 5 eventos, a frase saiu certa: "2 negações mais antigas saíram do registro para caber no limite." A parte viva fica 🔒, risco confirmado por leitura.
6. **Visual: confirmado**, ver evidências.
7. **Nota de `finish` e `failureSummary`: 🔒 não verificada na tela.** O executor falso não escreve essa nota. Continua coberta só pelos testes `runnerRoutes` e `failureSummary` (passam).

## Critérios de aceite

| Critério | Status | Meio |
|----------|--------|------|
| Negação da sessão principal chega ao card | PASS | `claude -p` real + unit + tela |
| Negação de subagente chega ao card | PASS | unit (`sessionLog`) + tela ("subagente" no bloco e na linha do tempo) |
| Sem duplicata entre evento e `result` | PASS | `claude -p` real (`denialCount() === 1`) + unit |
| Contagem na lista de execuções | PASS | tela ("5 permissões negadas", "1 permissão negada", nada em zero) e mapper (campo ausente = 0). Parte viva (heartbeat) 🔒 |
| Regra sugerida com o comando exato | PASS | unit + tela (`Bash(cd apps/app)` e `Bash(pnpm e2e)`, `WebFetch(domain:example.com)`, `mcp__github__create_issue`, `Edit(./apps/api/app/(routes)/x/route.ts)`) |
| Sem sugestão quando ela seria errada | PASS | unit (inclui os 3 casos novos) + tela ("Sem regra sugerida" sem botão) + CLI (comando com barra invertida saiu sem regra) |
| Copiar a regra | PASS | tela: Enter no botão vira "Copiada" com `status` anunciando; `writeText` recebeu `Bash(cd apps/app)`. Falha de clipboard: só unit |
| Regra copiada funciona | PASS | `claude -p` real com `--allowedTools`. Caminho com parênteses 🔒 |
| Bloqueio do runner | PASS | tela ("Bloqueio do runner", sem botão) + CLI com a regra em `deny.runner` |
| Bloqueio do repositório | PASS | CLI + classificação com `deny.repository`; copy na tela só por unit |
| Negação por `deny` chega sem evento de sistema | PASS | `claude -p` real: só o `result` trouxe a negação e o runner a contou |
| Recusa de hook não vira sugestão inútil | FALHOU | `claude -p` real com hook: sugere regra já existente |
| Segredo mascarado | PASS | tela (`GITHUB_TOKEN=*** gh pr list`) e o documento `runSession` no emulador não contém `ghp_`. Resposta de `GET .../session` não foi lida direto |
| Negações fora do registro | PASS (parcial) | tela com execução encerrada; execução viva 🔒 |
| Execução sem negações | PASS | tela: a execução "Revisando" não tem contagem nem bloco |
| Nota de `finish` e relatório de falha | 🔒 | só unit/rota |
| Compatibilidade de versões | PASS | unit (contrato e mapper). Runner novo contra API antiga não foi medido |
| Autorização | PASS (parcial) | as rotas e guards não mudaram; teste de rota passa. Papel `viewer` não foi percorrido na tela (🔒) |
| Tema e responsivo | PASS | claro, escuro e 390 px, ver evidências |

## Evidências do e2e

Pilha própria do `stack:up`: app 59878, API 59879, emuladores de Auth 59880, Firestore 59881, Storage 59883. Conta do emulador `qa-denials@example.com` (login GitHub do emulador, sem senha). Prints em `docs/features/run-permission-denials/test/e2e/` (`01` a `08`, gitignored) e quatro enviados ao board.

Como o estado foi produzido: importei o `agent-board-demo/sample-app`, disparei a análise de um card pela UI e deixei o executor falso da API caminhar as etapas. Depois gravei, pelo Firebase Admin no emulador, `permissionDenials` nos documentos `run` e um documento `runSession` por execução. Os eventos de negação vieram de `createSessionLog` do próprio runner, alimentado com o mesmo fluxo do `stub-agent` (cinco chamadas), mais uma execução com WebFetch, MCP, Edit e um comando longo. Não rodei o runner de ponta a ponta com o stub.

- Linha das execuções: "Testando … 1 permissão negada", "Executando … 7 permissões negadas", "Análise … 5 permissões negadas", e nada em "Revisando" e "Aguardando PR".
- Bloco "Permissões negadas" (`h4`, dentro do `h3` do item do acordeão) com a frase "Chamadas que a política de permissões recusou nesta execução. Para liberar uma delas, copie a regra para permissions.allow no .claude/settings.json do repositório." Itens na ordem: `pnpm --filter app e2e` com botão; o mesmo com "· subagente"; `Read ~/.ssh/id_ed25519` com "Bloqueio do runner. O runner nunca libera este acesso: credenciais, chaves SSH e os tokens das execuções ficam fora do alcance da sessão."; `GITHUB_TOKEN=*** gh pr list` com "Sem regra sugerida: o comando é complexo demais para uma regra exata ou continha um segredo."; `cd apps/app && pnpm e2e` com dois botões.
- Linha do tempo repete o evento com o rótulo "Permissão negada" e o recuo de subagente.
- Contraste do texto de contagem (12 px, `text-warning`): 5,76:1 no tema claro (texto 161,74,0 sobre 251,250,249) e 10,10:1 no escuro. Acima de 4,5:1.
- 390 px: `scrollWidth` 390 igual a `innerWidth`, sem rolagem horizontal da página. A contagem quebra para uma segunda linha sob o título e fica legível. O botão de copiar vira só o ícone, com `aria-label` com a regra inteira. Duas caixas de regra passam da largura (1607 px e 312 px de conteúdo em 308 px) e têm `overflow-x: auto` e `tabindex=0`, então rolam pelo teclado.
- O botão tem anel de foco visível quando focado por teclado.

## Qualidade visual (Impeccable)

Passada única com o `agent-browser`, sem o `impeccable shot` nem o `sloplint`. Notas informais de `audit` (0 a 4): acessibilidade 4, tema 4, responsivo 3, anti-padrões 3. Nenhum achado alto.

- Médio, `RunPermissionDenials.tsx` (tela de execuções, claro e escuro, desktop): o bloco não tem separador do registro de eventos que vem logo abaixo; o último botão de copiar fica colado na primeira linha do tempo ("Vou rodar os testes…", 17:50) e quem lê não vê onde um termina e o outro começa. Um título ou uma borda acima da linha do tempo resolveria.
- Baixo, mesma tela: cada item gasta três linhas (hora, nome e trecho, regra), então cinco negações ocupam bastante altura. Hora e nome na mesma linha cortaria um terço.
- Baixo, 390 px: o botão só com ícone não diz "Copiar" em texto. O `aria-label` cobre leitor de tela, mas o ícone isolado depende do hábito de quem usa.
- Baixo: as horas dos eventos seguem o horário em que o runner os observou, não o da execução; no seed ficou 17:50 contra 17:58 da execução. É artefato do meu seed.

## Ambiente do e2e

`stack:up` usou as portas 59878, 59879, 59880, 59881 e 59883. O `stack:down` registrou "pilha derrubada; portas 59878 a 59885 liberadas" e conferi por `lsof` que as cinco portas em uso pararam de ouvir. O `pnpm stack:run pnpm test` usou e liberou a própria pilha. Existia um emulador de outra pessoa nas portas padrão; não toquei nele.

## Lacunas herdadas

- Gravação de `permissionDenials` em `recordTurns` e `finishRun` contra o Firestore real: **continua aberta**. O emulador mostrou só que `newRunDocument` grava `0` e que o mapper lê o valor que gravei à mão. A escrita real a partir do heartbeat ou do `finish` só passa por teste de rota com repositório mockado.
- Correções do review sem teste (subcomando repetido, barra invertida): **fechada**, testes criados.
- `splitShell` com `2>&1`: **fechada**, teste criado.
- `RunPermissionDenials` com `total` maior que os eventos numa execução viva: **continua aberta**. Há teste de unidade só para o caso encerrado; o falso positivo vivo é achado de leitura (ver sugestões).
- Premissa do formato do `permission_denied`: **fechada**.
- Papel `viewer` na tela: **continua aberta**. Não é da feature (as rotas e os guards não mudaram).
- Sessão real acima de 600 eventos: **continua aberta**. A frase de corte foi vista só com 7 contra 5.
- Negação dentro de um subagente real: **continua aberta**. O subagente foi medido só com o stream do stub e na tela com eventos gerados por ele.

## Defeitos e sugestões

Nenhum defeito que exija reimplementar.

1. **Recusa de hook vira "permissão negada" com sugestão de regra inútil** (`apps/runner/src/session-log.ts:145-170`). Medido com o CLI real (item 3). Os hooks do próprio runner (branch protegida, `gitleaks`) recusam chamadas que já casam com `allow`, e o card passa a contar a recusa e oferecer um botão de copiar que não muda nada. Contraria o critério "sem sugestão quando ela seria errada". Como a recusa de hook não gera `permission_denied` mas chega no `result`, uma saída barata é sugerir regra só quando o evento de sistema existiu, ou quando a chamada não casa com nenhuma regra do `--allowedTools` da sessão.
2. **"N negações mais antigas saíram do registro" pode aparecer durante a execução viva** (`RunPermissionDenials.tsx:26`). A frase usa `total - events.length` sem olhar se a execução está ativa. Esconder a frase enquanto `run.active` ou dizer "ainda chegando" evita a afirmação errada.
3. **Bloco sem separador da linha do tempo** (achado visual médio acima).
4. `toolUses` no `session-log.ts:181` guarda o `input` inteiro de toda chamada. Em sessão longa são alguns MB na memória do runner. Só `command`, caminhos e os campos que `toolDetail` lê bastam.

## Estado de dev alterado

Só no emulador da pilha própria, que morreu com o `stack:down`: um usuário, um board, onze cards, cinco execuções e três documentos `runSession` que gravei à mão. Nenhum projeto Firebase real foi tocado e nenhuma conta nova entra em `PRE-PRODUCTION.md`. Arquivos temporários do QA (scripts em `apps/api` e `apps/e2e`) foram removidos; o único arquivo de código alterado é o teste do runner. Os streams do `claude -p` ficaram em `/tmp`, fora do repositório (uso do CLI: seis chamadas curtas).
