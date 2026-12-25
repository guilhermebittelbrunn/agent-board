# Etapa interrompida pelo limite de uso ou pelo prazo continua da mesma sessão

Spec: `interrupted-stage-resume` · branch `feat/interrupted-stage-resume` · base `origin/main` em `e793f5d9`

Convenção deste plano: "verificado" quer dizer lido no código ou medido em 2026-12-24; "suposição" quer dizer que ninguém mediu e o `/test` ou o uso real precisa confirmar. Os caminhos de `apps/api/(shared)/` aparecem sem esse prefixo quando começam por `lib/`, `mappers/` ou `repositories/`.

## Resumo da solução

O disparo automático que já existe (`usage_limit` e `retry`) passa a levar o vínculo `continuation` que hoje só o botão "Continuar" cria. Nenhum disparo, estado de card ou rota nova. São quatro mudanças de comportamento:

1. O runner guarda a pasta também em `usage_limited` e `deadline`.
2. A API liga a execução seguinte à pasta guardada. Ela faz isso no fechamento da execução ou no `finish` do runner, o que vier por último.
3. O vínculo automático vale até 15 minutos depois da hora marcada. Depois disso qualquer runner da pessoa pega a execução, e quem não é o runner original recomeça do zero.
4. Se a pasta sumiu ou a sessão não abre, o runner recomeça dentro da mesma execução.

---

# Etapa 1: análise

## 1. Contexto, escopo e corte

**Problema.** Uma etapa cortada pelo limite de uso ou pelo prazo recomeça do zero, porque o runner apaga a pasta em qualquer saída que não seja o limite de turnos (`apps/runner/src/run-job.ts:753`). Somem os arquivos sem commit e os commits sem push. No prazo, repetir do começo tende a bater no mesmo corte até esgotar `maxStageRetries`.

**Corte de MVP** (aprovado na spec, sem alteração):

- etapa de card cortada pelo limite de uso guarda pasta e sessão, e a execução agendada continua dela;
- etapa cortada pelo prazo também guarda, e a repetição automática continua com prazo novo;
- a retomada vai para o mesmo runner; 15 minutos depois da hora marcada, recomeça do zero em qualquer runner da pessoa;
- sessão que não abre ou pasta que sumiu: a mesma execução recomeça, sem gastar repetição;
- no máximo uma retomada automática por prazo em cada etapa, e a linha do tempo diz se continuou ou recomeçou e por quê.

**Fora do escopo:** queda do runner ou da máquina, etapas na nuvem, descoberta, auditoria, preparo de repositório, mudar prazo ou turnos.

**Pessoas.** Dono do runner, que é sempre quem disparou a etapa (`lib/runner/runner-claim.ts:88`). Os outros membros do board só leem a linha do tempo.

## 2. Apps impactados

| Pacote | Impacto |
|---|---|
| `packages/kanban-contract` | módulo novo com limites e motivos; campos opcionais em `RunnerJob`, `runnerFinishSchema`, `RunnerHeartbeatResult` e `CardActiveRun` |
| `packages/sdk` | campo opcional em `CardRunDTO` |
| `apps/api` | decisão de continuar, vínculo no `finish`, soltura no claim, textos da linha do tempo |
| `apps/app` | "O que acontece agora" e a linha de fatos em Execuções |
| `packages/internationalization` | chaves pt-br |
| `apps/runner` | guardar em mais dois casos, prompts de retomada, recomeço na mesma execução |

Guards: nada muda. `finish`, `heartbeat` e `claim` continuam com o token do runner (`lib/runner/runner-guard.ts`), e as leituras do card com `requireBoardApi`. Não há papel novo no board.

## 3. Dados (Firestore)

Coleção de execuções. Todos os campos são opcionais na leitura, sem backfill, sem índice novo e sem mudança em `firestore.rules`.

| Campo | Tipo | Padrão na leitura | Para quê |
|---|---|---|---|
| `continuation.reason` | `"turn_limit" \| "usage_limited" \| "timeout"` | `turn_limit` | separar a continuação manual da automática |
| `continuation.runnerName` | `string \| null` | `null` | texto do card e da linha do tempo sem ler o runner |
| `timeoutResumes` | inteiro ≥ 0 | `0` | teto de uma retomada por prazo |
| `previousRunId` | `string \| null` | `null` | o `finish` só liga a execução que nasceu da que ele fecha |
| `resumeFailure` | motivo ou `null` | `null` | dizer que recomeçou e por quê |

`sessionId`, `worktreeId` e `runnerFinishedAt` já existem no documento (`mappers/run.mapper.ts:105`). No card, `activeRun.continuesOn` (nome do runner ou ausente) entra no objeto que `activeRunDocument` monta (`mappers/card.mapper.ts:441`).

`continuation.number` conta só as continuações manuais. A automática herda o número da execução anterior, que costuma ser 0. O mapper hoje recusa número menor que 1 (`mappers/run.mapper.ts:215`) e precisa aceitar 0. Sem isso, uma retomada automática consumiria o teto do botão "Continuar" (`MAX_STAGE_CONTINUATIONS`, `packages/kanban-contract/src/run.ts:102`).

Consultas: nenhuma nova. O `finish` lê o card e a execução ativa dele por id, dentro da transação que já existe.

## 4. Os onze pontos da tarefa

### 4.1 Ordem dos eventos no limite de uso

Verificado em `run-job.ts:809` e em `lib/orchestrator/orchestrator.ts:227`:

1. A sessão acaba e o runner chama `complete_stage` com `runnerExit: "usage_limited"`.
2. A API fecha a execução e cria a próxima, com `notBefore` na hora do reset. Nesse momento ninguém sabe ainda se a pasta ficou.
3. O runner chama `finish` com `worktreeKept` e `sessionId`.
4. O runner grava a marca em `kept/`.

O `finish` é quem liga a próxima execução à pasta. A janela entre 2 e 3 não abre disputa em condição normal: a próxima execução só pode ser pega depois do reset, com pelo menos 5 minutos de margem (`usageLimitResumeAt`, `run.ts:115`). Se alguém usar "Rodar agora" entre 2 e 3 e outro runner pegar, o `finish` encontra a execução já com dono e não liga nada; ela recomeça como hoje.

### 4.2 Ordem no prazo e a credencial

O runner não fecha a etapa no prazo (`apps/runner/src/report.ts:31`), porque o token da execução já venceu. O `finish` não depende dele: autentica com o token do runner. **É pelo `finish` que o board fica sabendo da pasta**, e isso resolve o risco "Aviso no prazo" da spec sem rota nem credencial nova.

As duas ordens acontecem:

- **`finish` antes do fechamento.** É o caso comum fora de ciclo, porque o board só fecha a execução vencida quando alguém lê o board (`tick`, `orchestrator.ts`), e o caso normal em ciclo, onde a própria rota de `finish` chama o `tick` depois de gravar (`closeExpiredCycleRun`). O `finish` grava `sessionId` e `worktreeId` na execução ainda ativa, e o fechamento por `timeout` lê os dois e cria a próxima já ligada. O runner já parou de mandar heartbeat nesse intervalo, mas a execução não vira `runner_lost`: o `tick` fecha as vencidas antes de procurar as perdidas (`orchestrator.ts`, `findExpired` antes de `endRunsWithoutRunner`).
- **Fechamento antes do `finish`.** Alguém leu o board no instante do prazo, ou os relógios divergem. A próxima execução nasce sem vínculo e com espera de 30 s (`retryBackoffMs`, `run.ts:155`). O `finish` chega em até cerca de 10 s, que é a tolerância entre SIGTERM e SIGKILL, e faz a ligação.

**Relógio adiantado na API.** Se o board fecha antes do temporizador do runner, o próximo heartbeat responde `active: false` e o supervisor encerra com `stopped`, saída que apaga a pasta. A resposta do heartbeat ganha `endReason`; com `timeout`, o supervisor encerra com `deadline` e a pasta fica.

### 4.3 Afinidade com o runner e soltura

O vínculo automático vale até `waitsUntil(run) + 15 min`. A regra é calculada na leitura, sem escrita agendada, porque o board não tem scheduler.

- Dentro da espera, só o runner original pega (`pickClaimable`, `runner-claim.ts:77`).
- Depois dela, qualquer runner da pessoa pega. O original ainda pode retomar se chegar primeiro. Quem tem um runner só nunca perde a sessão por estar ocupado.
- Quando outro runner pega, a transação do claim zera `continuation`, grava `resumeFailure: "runner_unavailable"` e entrega o trabalho sem `resume`.

Runner desligado, revogado, sem slot, com disco cheio ou com saúde ruim cai na mesma regra. Nenhum desses casos precisa de tratamento próprio. A espera também não esbarra no prazo da etapa, porque `findExpired` (`decide.ts:1101`) ignora execução local que ninguém pegou.

Três pontos do código encerrariam a execução antes da hora e precisam mudar:

| Onde | O que faz hoje | Mudança |
|---|---|---|
| `lib/orchestrator/executor-choice.ts:187` | sem runner online, a execução sem executor termina em `no_runner` na promoção | execução com vínculo automático responde `local` |
| `lib/runner/runner-claim.ts:127` | `no_runner` 4 min depois da hora | a contagem começa na soltura |
| `lib/orchestrator/orchestrator.ts:945` | continuação espera só `runner:<id>` | depois da soltura vale `userId:kind`, como numa execução comum |

Sem nenhum runner online, a execução termina em `no_runner` 19 minutos depois da hora (15 + 4). `no_runner` já segue a regra de repetição atual.

### 4.4 Recomeço na mesma execução

Só vale para retomada automática. O botão "Continuar" segue falhando com a mensagem atual (`WORKTREE_GONE`, `run-job.ts:283`), porque ali a pessoa pediu a continuação.

| Caso | Como o runner percebe |
|---|---|
| pasta apagada ou em outra branch | `resumeWorktree` (`run-job.ts:287`) |
| sessão não abre | nenhuma linha `init`, 0 turnos e código de saída diferente de 0 |

O segundo caso foi medido com o `claude` 2.1.356 e um id inexistente, num diretório temporário, sem credencial e com a URL da API apontando para uma porta morta (custo zero): saída 1, uma única linha `result` com `subtype: "error_during_execution"`, `num_turns: 0`, sem `init`, e `No conversation found with session ID` no stderr. No runner isso vira `sessionId === null`, porque `turns.ts` só lê o id da linha `init`. A detecção usa a forma do resultado, sem casar o texto do erro, que pode mudar. `SessionOutcome` não carrega o código de saída, então `runSession` calcula o booleano a partir do `SupervisorResult` e o devolve.

Ao recomeçar com a pasta antiga ainda no disco, o runner destaca a branch nela (`git switch --detach`) e marca a pasta de novo em `kept/`. Medido com git 2.50.1 num repositório temporário: depois disso o `worktree add -B` funciona em outra pasta, e a antiga mantém o arquivo sem commit e o commit sem push. Sem destacar, `releaseBranchWorktrees` (`apps/runner/src/leftovers.ts:189`) apagaria os dois. A varredura de 72 horas limpa depois.

O recomeço usa o prazo restante da mesma execução. Como os dois casos são percebidos no começo, a perda é pequena.

### 4.5 Teto, contadores e janela de 72 horas

- `retries` não muda: `usage_limit` não gasta tentativa, `retry` gasta uma, e o recomeço na mesma execução não gasta nenhuma.
- `timeoutResumes` sobe quando uma retomada por prazo é ligada. Passa adiante em `retry` e `usage_limit`, inclusive quando a tentativa recomeça do zero, e zera nos outros disparos. No segundo prazo a etapa recomeça do zero com o motivo escrito, se ainda houver tentativa.
- O limite de uso não tem teto próprio. Continua valendo `waitsForUsageLimit` (`run.ts:131`), que limita as esperas quando o reset é desconhecido.
- A retomada só é ligada se a hora marcada cair dentro de 72 horas do `finish` (`RUN_CONTINUE_WINDOW_MS`). Um limite semanal que passa disso recomeça do zero, com o motivo.
- Execução `continue` (manual) cortada pelo limite de uso também retoma. Cortada pelo prazo, continua sem repetição automática, como hoje (`lib/orchestrator/decide.ts:859`).

### 4.6 Pasta guardada que ninguém retoma

Acontece quando as tentativas acabaram, alguém parou o card, outro runner pegou ou o `finish` se perdeu. Já existem duas limpezas: a varredura de 72 horas, antes de cada trabalho e no início do runner, e `releaseBranchWorktrees`, quando o mesmo card roda de novo naquela máquina.

Falta um caso: com pouco disco o runner para de pegar trabalho (`apps/runner/src/poll.ts:99`), e a varredura só roda ao pegar trabalho. Uma pasta vencida seguraria o runner parado. O `poll` passa a varrer as pastas vencidas quando detecta pouco disco. Pasta dentro das 72 horas não é apagada.

### 4.7 Compatibilidade

| Combinação | Resultado |
|---|---|
| runner antigo, API nova | não envia `worktreeKept` nessas saídas; recomeça como hoje |
| runner novo, API antiga | a API ignora, porque exige `turn_limit` (`repositories/runner.repository.ts:669`); a pasta espera a varredura |
| execução antiga no banco | sem os campos novos, vale o padrão da leitura |
| runner antigo pega `resume` sem conhecer `reason` | só ocorre se o mesmo runner voltar de versão no meio; ele abre a sessão com o texto do limite de turnos |

O schema do `finish` descarta chave desconhecida (padrão do Zod), então `resumeFailed` não quebra uma API antiga. O deploy sobe a API antes do runner.

### 4.8 Textos

Ver a seção 7 e o blueprint 10.6.

### 4.9 Tipos de execução

Só `kind: "card"`. A etapa que escreve a spec de um rascunho também é `kind: "card"`, passa pelo mesmo runner e usa a mesma repetição (`planSpecCompletion`), então entra sem código próprio. Execuções disparadas por PR (`/mediate`, `/fix-checks`) mantêm o comando e também retomam.

### 4.10 Custo da sessão retomada × sessão nova

**Não foi medido.** A leitura de `~/.agent-board-runner/logs` foi recusada pelas permissões desta sessão, e rodar uma sessão paga estava fora do combinado. Não há número para afirmar que a retomada gasta menos. O que se sabe:

- a retomada reenvia a conversa anterior a cada turno, e uma pausa de horas deve encontrar o cache de prompt vencido no primeiro turno (suposição);
- em troca, ela não refaz a exploração nem o código sem commit.

Procedimento, no primeiro caso real depois do deploy:

1. Pegue o id da execução cortada, o da retomada e o de uma execução inteira da mesma etapa, no mesmo repositório e modelo.
2. Em `~/.agent-board-runner/logs/<runId>.jsonl`, some o `usage` das linhas `assistant`, uma vez por `message.id`: `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens` e `output_tokens`. A soma por mensagem serve para as três, porque a sessão morta por SIGTERM não grava resultado do turno interrompido.
3. Compare a retomada com a execução inteira. A parte da cortada é igual nos dois caminhos.
4. Não compare `total_cost_usd` direto: numa sessão retomada ele traz o total da conversa, com o gasto das execuções anteriores incluído ([documentação do modo não interativo](https://code.claude.com/docs/en/headless), lida em 2026-12-24). Pelo mesmo motivo, a linha "custo informado pela sessão" do log do runner (`run-job.ts`, em `runSession`) passa a mostrar o acumulado nas retomadas; o texto deve dizer isso.

Registre só os números, sem trecho de conversa.

### 4.11 Conflito com as branches em andamento

Verificado com `git rev-list --left-right`: `origin/feat/failure-diagnosis` e `origin/feat/run-steering` estão 24 e 28 commits à frente de `main`, e nenhuma foi integrada.

| Branch | Pontos em comum | Como reduzir |
|---|---|---|
| `feat/failure-diagnosis` | `lastRunOf`, `completeRun`, `run.mapper`, `card.mapper`, `CardRunDTO`, `SessionOutcome` em `run-job.ts`, `supervisor.ts`, `CardRuns.tsx`, `cardRunLabels.ts`, `stub-agent.mjs` | campos aditivos, sem mexer em `lastRun` |
| `feat/run-steering` | `CONTINUE_PROMPT`, `buildAgentArgs` (prompt pelo stdin), assinatura de `runSession`, relatório do `finish`, `RunnerHeartbeatResult`, `recordTurns`, `finishRun`, `CardActiveRun` | `CONTINUE_PROMPT` intocado; lógica nova em `runResume.ts` (contrato) e `resume.ts` (runner) |

`feat/agent-config-from-base`, também aberta, declara `run-job.ts` e `session.ts` em `contends_on`; inclua-a no merge de teste.

Se `feat/run-steering` entrar antes, meça de novo a detecção de "sessão não abre": com o prompt no stdin, a forma da saída pode mudar. O `/develop` deve começar com um merge de teste (`git merge --no-commit --no-ff` seguido de `git merge --abort`) contra as três, só para conhecer os conflitos.

## 5. Cenários de corrida

| # | Situação | Resultado |
|---|---|---|
| R1 | `complete_stage` (limite) → `finish` | o `finish` liga a próxima execução |
| R2 | `finish` (prazo) → fechamento por `timeout` | o fechamento cria a próxima já ligada |
| R3 | fechamento por `timeout` → `finish` | o `finish` liga a próxima, ainda em espera |
| R4 | board fecha primeiro e o heartbeat avisa | o runner encerra com `deadline`, guarda a pasta e cai em R3 |
| R5 | "Rodar agora" ou relógio torto: outro runner pega antes do `finish` | `runnerId !== null`; nada é ligado, recomeça como hoje |
| R6 | pessoa para o card antes do `finish` | `activeRunId` é `null` ou outro; `previousRunId` não bate, nada é ligado |
| R7 | `finish` repetido | `runnerFinishedAt` já preenchido; não grava (`runner.repository.ts:805`) |
| R8 | `finish` nunca chega (rede, máquina dormiu) | recomeça do zero; a pasta espera a varredura |
| R9 | mesmo runner com vários slots pega a retomada antes de terminar de guardar | `branchKey` faz esperar o slot da mesma branch (`poll.ts`) |
| R10 | runner original e outro disputam depois da soltura | a transação do claim decide; um fica com a execução |
| R11 | "Rodar agora" numa retomada agendada | a espera de 15 min conta do clique (correção em 10.3.6) |
| R12 | limite de uso volta a bater na retomada | nova espera, liga de novo na mesma pasta |
| R13 | card muda de etapa entre as duas | a próxima não é `retry` nem `usage_limit`; nada é ligado |
| R14 | outra etapa da pessoa descobre que o limite continua | `deferForHold` empurra `notBefore`; os 15 min contam da hora nova |
| R15 | a retomada bate no limite de uso antes da linha `init` | `sessionId` viria nulo e a pasta seria apagada; o runner usa o id de `current.resume` (10.4) |

## 6. Autorização e segurança

- `resumeFailed` é enum fechado no schema. Nenhum texto livre do runner entra na linha do tempo.
- O `finish` só liga execução do mesmo card e da mesma pessoa. A próxima execução copia `triggeredBy` da anterior, e o claim filtra por dono.
- `sessionId` e `worktreeId` seguem validados por `isSafeResume` antes de virarem caminho ou argumento (`apps/runner/src/job.ts`). `reason` desconhecido no runner deve ser tratado como `turn_limit`, sem interpolar.
- O nome do runner exibido já é público para os membros do board.
- A pasta guardada tem o mesmo conteúdo e as mesmas permissões da que o limite de turnos já deixa. Muda a frequência.

Códigos de erro novos: nenhum. `apiErrors` não muda.

## 7. Front

**Tela · detalhe do card · estados:** em espera pela hora marcada, em espera do runner original, sem runner online, rodando, histórico com retomada ou recomeço. Reutiliza o bloco "O que acontece agora" e a linha de fatos de Execuções. Não há componente, rota, hook, `queryKey`, formulário, tabela nem motion novos; por isso as skills de design não foram acionadas. A referência visual é a tela atual.

- `nextStepOf.ts` escolhe a variante "continua" quando `card.activeRun.continuesOn` existe, em `usage_limit`, `retry` e `waiting_runner`. As variantes sem runner online continuam na frente, porque pedem uma ação.
- `CardRuns.tsx` ganha um fato: "Continuou a sessão anterior" ou "Recomeçou do zero: motivo".
- `CardTurnBadge` e `cardTurnStatus.ts` ficam como estão.

i18n: `cardDetail.nextStep.*` e `cardDetail.runs.resume.*` em `packages/internationalization/translations/apps/app/pages/common/boards.ts`.

## 8. Critérios de aceite e o que o `/test` percorre

# Critérios de Aceite (Checklist)

- [ ] **Limite de uso continua a mesma sessão**
  Com o agente de teste simulando o limite de uso, a segunda execução abre com `--resume` e o `sessionId` da primeira, na mesma pasta. Um arquivo sem commit deixado pela primeira execução está lá, e a instalação de dependências não roda de novo. O número de tentativas do card não muda.

- [ ] **Prazo continua com prazo novo**
  Uma etapa cortada pelo prazo gera a repetição automática já ligada ao runner, à sessão e à pasta. A nova execução recebe o prazo inteiro da etapa, contado do claim, e consegue terminar com `success`. A tentativa conta em `retries`, como hoje.

- [ ] **As duas ordens entre `finish` e fechamento dão no mesmo resultado**
  A próxima execução fica com o mesmo `continuation` se o `finish` chegar antes ou depois do fechamento por `timeout`. Um `finish` repetido não grava nada nem sobe `timeoutResumes` duas vezes.

- [ ] **Só uma retomada por prazo**
  No segundo prazo da mesma etapa, a execução seguinte recomeça do zero, se ainda houver tentativa. A linha do tempo diz que a etapa já tinha continuado uma vez por prazo. Passar de etapa, retrabalho ou rodar de novo pelo botão zera a contagem.

- [ ] **Limite de uso não gasta o teto**
  Uma retomada por limite de uso que bate no limite outra vez continua de novo. Ela não muda `timeoutResumes` nem o teto do botão "Continuar", que segue disponível depois de um limite de turnos.

- [ ] **Espera de 15 minutos pelo runner original**
  Até 15 minutos depois da hora marcada, outro runner da mesma pessoa não recebe a execução, e ela não termina em `no_runner`, mesmo com o original desligado. A partir daí outro runner recebe o trabalho sem `resume`, e a linha do tempo diz que recomeçou porque o runner original não estava disponível. Se o original voltar antes de outro pegar, ele retoma.

- [ ] **Nenhum runner volta**
  Sem runner online, a execução termina em `no_runner` 19 minutos depois da hora marcada. O card segue a regra de repetição que já existe e não fica parado para sempre.

- [ ] **Pasta apagada à mão**
  A mesma execução cria uma pasta nova, instala as dependências, roda o comando da etapa e termina. A linha do tempo mostra o motivo, `retries` não muda e não aparece execução extra no histórico.

- [ ] **Sessão que não abre**
  Quando o CLI sai com erro sem abrir a sessão, a mesma execução recomeça. O conteúdo da pasta antiga continua no disco com a branch destacada, até a varredura de 72 horas. Falha depois de aberta a sessão não aciona o recomeço.

- [ ] **Limite que volta depois de 72 horas**
  Quando o reset cai fora da janela, a execução agendada recomeça do zero. A linha do tempo diz que a pasta guardada vence antes da hora marcada.

- [ ] **"Rodar agora" numa retomada**
  O clique antecipa a execução e mantém o vínculo com o runner original. A espera de 15 minutos conta do clique, e o prazo da etapa não estica com as horas que já tinham passado.

- [ ] **Botão "Continuar" sem mudança**
  Depois do limite de turnos, o botão aparece com as mesmas regras e a execução continua presa ao runner original sem soltura. Com a pasta apagada, ela falha com a mensagem atual em vez de recomeçar.

- [ ] **Pasta que ninguém retoma**
  Uma pasta guardada some depois de 72 horas ou quando o mesmo card roda de novo na máquina. Com pouco disco, o runner varre as vencidas mesmo sem pegar trabalho. Pasta dentro da janela não é apagada.

- [ ] **Versões misturadas**
  Runner antigo com API nova e runner novo com API antiga recomeçam do zero, sem erro 400. Execuções gravadas antes da mudança aparecem no histórico sem o fato de retomada.

- [ ] **Textos do card**
  Em espera, o card diz que a etapa continua de onde parou, em qual runner, e que recomeça em outro 15 minutos depois. Sem runner online, a orientação de iniciar um continua visível. Os textos cabem em 390 px, em tema claro e escuro.

**O `/test` percorre** o detalhe do card nestes estados, em claro, escuro e 390 px: espera do limite de uso com `continuesOn`; repetição por prazo com `continuesOn`; espera do runner original; sem runner online; Execuções com "continuou" e com cada motivo de recomeço. Os estados saem do seed no emulador, gravando `activeRun` e as execuções. O caminho inteiro roda com runner real e `stub-agent.mjs`, sem sessão paga.

Ficam como suposição, para o primeiro uso real:

- `--resume` de uma sessão morta por SIGTERM no meio de uma ferramenta. A documentação descreve o comportamento (o comando em andamento é encerrado e registrado como morto, o turno fica como estava e o próximo prompt conduz a conversa), mas ninguém o mediu com o runner. Se passar da tolerância de 10 s, o runner manda SIGKILL, caso que a documentação não cobre;
- `--resume` sob sandbox, que `turn-limit-resume` já deixou em aberto;
- custo (4.10).

## 9. Riscos

| Risco | Tratamento |
|---|---|
| sessão morta no meio de uma ferramenta não retoma bem | se não abre, recomeça; se abre e se perde, há uma retomada por prazo só |
| etapa em círculo gasta mais um prazo | teto de uma, o mesmo número de tentativas de hoje |
| `finish` perdido | recomeça como hoje |
| disco | varredura de 72 h, estendida ao caso de pouco disco |
| etapa vencida fora de ciclo só fecha quando alguém lê o board | comportamento atual; se o board ficar 72 h sem leitura, a retomada não é ligada |
| relógio do runner adiantado em ciclo: o `tick` do `finish` não vê a execução vencida | comportamento atual; a próxima leitura fecha |
| a vaga da coluna fica ocupada durante a espera | comportamento atual da espera do limite de uso |

---

# Etapa 2: blueprint técnico

## 10.1 `packages/kanban-contract`

Arquivo novo `src/runResume.ts`, exportado em `src/index.ts`:

```ts
export const RUN_RESUME_RUNNER_WAIT_MS = 15 * 60_000;
export const MAX_TIMEOUT_RESUMES = 1;

export const RUN_RESUME_REASONS = ["turn_limit", "usage_limited", "timeout"] as const;
export type RunResumeReason = (typeof RUN_RESUME_REASONS)[number];

/** Why a run that should have continued a session started over. */
export const RUN_RESTART_REASONS = [
    "worktree_gone",
    "session_unavailable",
    "runner_unavailable",
] as const;
export type RunRestartReason = (typeof RUN_RESTART_REASONS)[number];

/** What only the runner can find out, sent on finish. */
export const RUNNER_RESUME_FAILURES = ["worktree_gone", "session_unavailable"] as const;

export const isAutomaticResume = (reason: RunResumeReason): boolean =>
    reason !== "turn_limit";
```

Campos aditivos:

```ts
// runner.ts
RunnerJob.resume?: { sessionId: string; worktreeId: string; reason?: RunResumeReason } | null
runnerFinishSchema: resumeFailed: z.enum(RUNNER_RESUME_FAILURES).optional()
RunnerHeartbeatResult = { active: boolean; sessionSeq?: number; endReason?: RunEndReason }

// run.ts
CardActiveRun.continuesOn?: string | null   // runner that kept the session

// stageEstimate.ts
StageEstimateRun.resumed?: boolean          // isStageSample descarta quando true
```

Uma execução retomada dura menos que a etapa inteira e entraria na amostra da estimativa, porque o disparo dela é `retry` ou `usage_limit` (`stageEstimate.ts:21`). `lib/stage-estimates.ts` preenche `resumed` com `continuation !== null`.

## 10.2 `packages/sdk`

`src/types/board/run.ts`:

```ts
/** Set on a run the board resumed by itself: it continued the session or started over, and why. */
resume?: "continued" | RunRestartReason | null;
```

## 10.3 `apps/api`

### 10.3.1 Decisão (`lib/orchestrator/decide.ts`)

Uma função pura, usada pelos dois pontos que ligam a execução:

```ts
export type AutomaticResume =
    | { ok: true; continuation: RunContinuation; timeoutResumes: number }
    | { ok: false; reason: "window_expired" | "timeout_ceiling" | null };

export function automaticResume(
    run: Pick<RunRecord, "id" | "kind" | "runnerId" | "runnerName" | "sessionId"
        | "worktreeId" | "continuation" | "timeoutResumes">,
    input: { endReason: RunEndReason; startsAt: Date; keptAt: Date }
): AutomaticResume {
    const { endReason } = input;
    if (
        (endReason !== "usage_limited" && endReason !== "timeout") ||
        run.kind !== "card" ||
        run.runnerId === null || run.sessionId === null || run.worktreeId === null
    ) {
        return { ok: false, reason: null };
    }
    if (endReason === "timeout" && run.timeoutResumes >= MAX_TIMEOUT_RESUMES) {
        return { ok: false, reason: "timeout_ceiling" };
    }
    if (input.startsAt.getTime() >= input.keptAt.getTime() + RUN_CONTINUE_WINDOW_MS) {
        return { ok: false, reason: "window_expired" };
    }
    return {
        ok: true,
        continuation: {
            fromRunId: run.id,
            runnerId: run.runnerId,
            runnerName: run.runnerName,
            sessionId: run.sessionId,
            worktreeId: run.worktreeId,
            number: run.continuation?.number ?? 0,
            reason: endReason,
        },
        timeoutResumes: run.timeoutResumes + (endReason === "timeout" ? 1 : 0),
    };
}
```

`newRunFor` recebe `continuation`, `timeoutResumes` e `previousRunId` opcionais.

### 10.3.2 Fechamento (`repositories/run.repository.ts:984`, `applyCompletion`)

```ts
const inherits = next?.trigger === "retry" || next?.trigger === "usage_limit";
const resume = inherits && run.runnerFinishedAt !== null
    ? automaticResume(run, {
          endReason: input.close.endReason,
          startsAt: nextNotBefore ?? now,
          keptAt: new Date(run.runnerFinishedAt),
      })
    : null;
// newRunFor({ ...,
//   previousRunId: run.id,
//   continuation: resume?.ok ? resume.continuation : null,
//   timeoutResumes: resume?.ok ? resume.timeoutResumes : inherits ? run.timeoutResumes : 0 })
// activeRun.continuesOn = resume?.ok ? resume.continuation.runnerName : ausente
// FinishResult ganha `resume`, para a nota da linha do tempo
```

`runnerFinishedAt !== null` garante que só vale o que o runner já informou. No fluxo do limite de uso ele ainda é `null` aqui, e a ligação fica para o `finish`.

### 10.3.3 `finish` (`repositories/runner.repository.ts:655` e `:805`)

`keepWorktreeForContinuation` continua cuidando do limite de turnos. O resto entra ao lado:

```ts
const keepsForBoard =
    write.worktreeKept && write.sessionId !== null && run.kind === "card" &&
    (run.endReason === "turn_limit" ||
     run.endReason === "usage_limited" ||
     run.endReason === "timeout" ||
     (run.endReason === null && write.exit === "deadline"));

const worktreeId = keepsForBoard
    ? write.resumeFailed === undefined
        ? (run.continuation?.worktreeId ?? run.id)
        : run.id                       // recomeçou em worktrees/<runId>
    : null;

// Todas as leituras antes da primeira escrita: run, runner, sessão, card e próxima execução.
const next = await this.nextRunOf(transaction, run);   // card.activeRunId -> run
const attachable =
    next !== null && next.active && next.runnerId === null &&
    (next.executor === null || next.executor === "local") &&
    next.previousRunId === run.id && next.continuation === null &&
    (next.trigger === "retry" || next.trigger === "usage_limit");
if (attachable && run.endReason !== null) {
    const resume = automaticResume(
        { ...run, sessionId: write.sessionId, worktreeId },
        { endReason: run.endReason, startsAt: startOf(next, now), keptAt: now }
    );
    if (resume.ok) {
        transaction.update(this.runRef(next.id), {
            continuation: resume.continuation,
            timeoutResumes: resume.timeoutResumes,
            updatedAt: now,
        });
        transaction.update(cardRef, {
            "activeRun.continuesOn": resume.continuation.runnerName,
            updatedAt: now,
        });
        bumpBoardInTransaction(transaction, this.db, run.boardId, { now });
    }
}
// grava também resumeFailure: write.resumeFailed ?? run.resumeFailure
```

`RunnerFinishWrite` ganha `exit` e `resumeFailed`, e a rota (`runner/runs/[runId]/finish/route.ts`) os repassa. `RunnerFinishResult` ganha `resume`, que `finishMarkdown` usa para o texto. O `runner.repository` não pode criar ciclo de import com `decide.ts`; se criar, mova `automaticResume` para `lib/orchestrator/automatic-resume.ts`.

### 10.3.4 Afinidade (`lib/runner/runner-claim.ts`)

```ts
/** Until when only the runner that kept the session may take the run; `null` for any runner, Infinity for a manual continuation. */
export function pinnedUntil(run: RunRecord): number | null {
    if (run.continuation === null) return null;
    return isAutomaticResume(run.continuation.reason)
        ? waitsUntil(run) + RUN_RESUME_RUNNER_WAIT_MS
        : Number.POSITIVE_INFINITY;
}

// pickClaimable
const pinned = pinnedUntil(run);
(pinned === null || run.continuation?.runnerId === runner.id || pinned <= now.getTime())

// findUnclaimed: a tolerância do vínculo automático conta da soltura
const from = automatic ? pinnedUntil(run) : waitsUntil(run);
now.getTime() - from >= RUNNER_CLAIM_GRACE_MS
```

`claimDeadline` não muda: ele soma toda a espera desde `waitsUntil`, então quem pega depois da soltura recebe o prazo inteiro.

`endRunsWithoutRunner` (`orchestrator.ts:945`) usa `busy.has("runner:<id>")` só para a continuação manual. Para a automática vale `userId:kind`.

`executorsForRuns` (`executor-choice.ts:187`) devolve `{ ok: true, executor: "local" }` para execução com vínculo automático, antes de olhar quem está online. O `Pick` de entrada ganha `continuation`.

### 10.3.5 Claim (`claimNext`, `runner.repository.ts:390`)

```ts
const abandoned =
    run.continuation !== null && run.continuation.runnerId !== stored.id;
transaction.update(this.runRef(run.id), {
    /* campos atuais */
    ...(abandoned ? { continuation: null, resumeFailure: "runner_unavailable" } : {}),
});
// o run devolvido reflete a mudança, senão toRunnerJob manda `resume` para a máquina errada
```

A rota `runner/claim/route.ts` grava a nota da linha do tempo quando `abandoned`. `runner-job.ts:61` passa a mandar `reason` em `resume`. `markCardRunning` tira `continuesOn` do card. `deferForHold` (`:579`) remonta `activeRun` inteiro e precisa preservar `continuesOn`.

`pinnedRunnerName` (`lib/runner/runner-queue.ts:56`) continua valendo enquanto houver vínculo.

### 10.3.6 "Rodar agora" (`startNow`, `run.repository.ts:1160`)

Hoje grava `notBefore: null`, e `waitsUntil` volta para o `startedAt` da promoção, que pode ser de horas antes. Com a soltura calculada, a retomada seria solta na hora. A correção é gravar `notBefore: now` na execução e manter `activeRun.notBefore: null` no card, para a tela sair da contagem. Atualize a expectativa em `apps/api/__tests__/runRepositoryStartNow.test.ts`.

### 10.3.7 Heartbeat

`recordTurns` já lê a execução. A rota acrescenta `endReason` à resposta quando `active` é `false`.

### 10.3.8 Pedido original na retomada

`CONTINUES_PREVIOUS` (`lib/agent-contract/agent-card-view.ts:129`) tem `retry` e `answer`, sem `usage_limit`. Hoje, depois do limite de uso, o `get_card` perde o pedido que disparou a etapa. Como o recomeço na mesma execução depende desse dado, inclua `usage_limit`.

### 10.3.9 Textos da linha do tempo

São textos do servidor, em pt-br, como os vizinhos em `retry-events.ts` e `runner-finish.ts`.

| Quando | Texto |
|---|---|
| fechamento por prazo, já ligado | `Tentativa 2 de 3: a execução anterior passou do tempo limite. A etapa continua da mesma sessão no runner <nome> em 30 s. Se ele não estiver disponível em 15 min, recomeça do zero em outro runner.` |
| fechamento por prazo, teto usado | `… A etapa já continuou uma vez por prazo, então recomeça do zero em 2 min.` |
| `finish` que ligou a próxima | `A pasta e a sessão ficaram nesta máquina: a próxima execução continua daqui. Se este runner não estiver disponível 15 min depois da hora marcada, a etapa recomeça do zero em outro.` |
| `finish` fora da janela | `A pasta fica guardada por 72 h, e a próxima execução só começa depois disso: ela recomeça do zero.` |
| `finish` que guardou sem próxima ligada | `A pasta fica nesta máquina por até 72 h.` |
| claim por outro runner | `A etapa recomeçou do zero no runner <novo>: o runner <original>, que guardou a sessão, não estava disponível 15 min depois da hora marcada.` |

O limite de turnos mantém o texto atual. A nota da espera do limite de uso continua dizendo "roda de novo", porque é gravada antes de o board saber da pasta. O `finish`, logo depois, diz que continua.

### 10.3.10 Exemplos

`POST /runner/runs/<id>/finish`:

```json
{ "turns": 41, "durationMs": 2700000, "exit": "deadline", "sessionId": "<uuid>", "sandboxed": true, "worktreeKept": true }
```

Resposta, sem mudança: `{ "data": { "recorded": true } }`.

`resume` no trabalho entregue pelo claim:

```json
{ "sessionId": "<uuid>", "worktreeId": "<runId original>", "reason": "timeout" }
```

`error.code` → status: nenhum código novo. `RUNNER_RUN_MISMATCH` segue 403.

## 10.4 `apps/runner`

Arquivo novo `src/resume.ts`. O runner não importa o contrato em execução, então os motivos são copiados e `runnerConstants.test.ts` confere a igualdade.

```ts
const RESUME_TASK =
    "Chame get_card, confira git status e git log na branch do card e continue de onde parou, sem refazer a exploração: termine o que falta, faça commit e push e encerre com complete_stage.";

export const resumePrompt = (reason: RunResumeReason): string => {
    switch (reason) {
        case "usage_limited":
            return `A sessão parou porque o limite de uso acabou, e ele já voltou. ${RESUME_TASK}`;
        case "timeout":
            return `A sessão foi interrompida pelo prazo da etapa, talvez no meio de um comando. O prazo foi renovado. ${RESUME_TASK}`;
        default:
            return CONTINUE_PROMPT;
    }
};

/** The session ended in a way that lets the board resume it. */
export const keepsSession = (job, outcome): boolean =>
    job.kind === "card" && outcome.sessionId !== null &&
    ["turn_limit", "usage_limited", "deadline"].includes(outcome.exit);

/** `--resume` found no conversation: the CLI fails before opening a session. Takes the SupervisorResult. */
export const sessionNeverOpened = (result): boolean =>
    result.exit === "exited" && result.sessionId === null &&
    result.turns === 0 && result.exitCode !== 0;
```

`get_card` entra no prompt porque respostas e comentários podem ter chegado durante a espera.

Recomeço em `runJob` (`run-job.ts:809`):

```ts
let current = job;                 // job.resume some quando recomeça
let resumeFailed: RunnerResumeFailure | null = null;

const startOver = async (why: RunnerResumeFailure) => {
    resumeFailed = why;
    await releaseKeptFolder(oldWorktreeDir, repoDir);   // detach + marca em kept/, se a pasta existe
    current = { ...job, resume: null };
    dirs = { ...dirs, worktreeDir: path.join(paths.worktrees, job.runId) };
    sessionLog = createSessionLog({ worktreeDir: dirs.worktreeDir });
    await writeRunFile(dirs.runDir, /* sem worktreeId */);
    await postUpdate(restartNote(why));
    repoDir = await openWorktree(current, ctx, dirs.worktreeDir);
};

try {
    repoDir = await openWorktree(current, ctx, dirs.worktreeDir);
} catch (error) {
    if (!(isAutomatic(job) && error instanceof WorktreeGone)) throw error;
    await startOver("worktree_gone");
}
outcome = await runSession(current, ctx, dirs, { repoDir, sessionLog });
if (isAutomatic(job) && resumeFailed === null && outcome.neverOpened) {
    await startOver("session_unavailable");
    outcome = await runSession(current, ctx, dirs, { repoDir, sessionLog });
}
```

Cuidados:

- Não ligue `CLAUDE_CODE_RESUME_INTERRUPTED_TURN`. Sem ela o prompt de retomada conduz a conversa, que é o que o texto acima espera.
- `WorktreeGone` estende `StepFailed` e mantém a mensagem atual, para o caminho manual não mudar.
- A ordem em `startOver` importa: destacar a branch vem antes de `openWorktree`, senão `releaseBranchWorktrees` apaga a pasta antiga. Se o `detach` falhar, siga com o recomeço e registre no log local.
- `settleWorktree` usa a pasta em uso no fim, e não `job.resume?.worktreeId`.
- `runSession` só pula a instalação com `resume` presente (`run-job.ts:560`); com `current.resume` nulo ela roda.
- Numa retomada que termina em `usage_limited`, `turn_limit` ou `deadline` sem ter lido a linha `init`, use `outcome.sessionId ?? current.resume?.sessionId` em `keepsSession` e no `finish`. Sem isso o runner apaga a pasta que acabou de retomar. Cubra com um teste do runner.
- Verifique `ctx.signal.aborted` antes de recomeçar, com `assertNotInterrupted`.
- `finish` envia `resumeFailed` quando houver. `startNote` diz "continua a sessão anterior" quando há retomada automática.
- Texto de `restartNote`: `A etapa recomeçou do zero nesta execução: a pasta da sessão anterior não existe mais nesta máquina.` ou `…: a sessão anterior não abriu.`

Supervisor (`supervisor.ts`): `heartbeat` com `active: false` e `endReason: "timeout"` chama `stop("deadline")`; nos outros casos, `stop("stopped")`.

`poll.ts`: na detecção de pouco disco, `sweepKeptWorktrees(paths, Date.now(), removeWorktree)`, uma vez por verificação, com erro engolido no log.

`scripts/stub-agent.mjs`: com `--resume <id>`, repetir esse id na linha `init`; `STUB_RESUME_MISSING=1` reproduz a saída medida em 4.4; `STUB_DIRTY_FILE=<nome>` deixa um arquivo sem commit. Hoje o id é sempre aleatório.

## 10.5 `apps/app`

```ts
// nextStepOf.ts, case "usage_limit" (retry e waiting_runner seguem a mesma forma)
const continuesOn = card.activeRun?.continuesOn ?? null;
const template = offline
    ? stepCopy.usageLimitOffline
    : continuesOn === null
      ? stepCopy.usageLimit
      : stepCopy.usageLimitContinues;
fillMessage(template, { column, when, runner: continuesOn ?? "" });
```

`cardRunLabels.ts` ganha `runResumeLabel(run.resume, runsCopy)`, e `CardRuns.tsx` mostra o texto na linha de fatos quando não for `null`.

Na API, `toCardRunDTO` devolve `resumeFailure` se houver, `"continued"` se a continuação for automática e a execução já tiver sido pega, e `null` no resto. Enquanto a execução roda depois de um recomeço local, o fato ainda diz "continuou", porque `resumeFailed` só chega no `finish`. A nota do runner na linha do tempo já conta o recomeço nesse intervalo.

## 10.6 i18n (pt-br)

```ts
nextStep: {
    usageLimitContinues:
        "O limite de uso do Claude acabou. {column} continua de onde parou em {when}, no runner {runner}, e isso não conta como tentativa. Se ele não estiver disponível 15 minutos depois, a etapa recomeça em outro runner seu.",
    retryContinues:
        "{column} passou do prazo e continua de onde parou {when}, no runner {runner}. Se ele não estiver disponível 15 minutos depois, a etapa recomeça em outro runner seu.",
    waitingRunnerContinues:
        "Agora é com o runner {runner}, que guardou a sessão: {column} continua de onde parou. Se ele não estiver disponível em 15 minutos, a etapa recomeça em outro runner seu.",
},
runs: {
    resume: {
        continued: "Continuou a sessão anterior",
        worktree_gone: "Recomeçou do zero: a pasta não existia mais",
        session_unavailable: "Recomeçou do zero: a sessão não abriu",
        runner_unavailable: "Recomeçou do zero: o runner original não estava disponível",
    },
},
```

## 10.7 Testes

| Nível | Arquivo | O que prova |
|---|---|---|
| unitário, contrato | `packages/kanban-contract/__tests__/runResume.test.ts`, `runner.test.ts`, `stageEstimate.test.ts` | motivos, schema do `finish`, amostra sem retomada |
| unitário, api | `orchestratorDecide.test.ts` | `automaticResume`: cada motivo, teto, janela de 72 h no limite exato, herança de `number` |
| unitário, api | `runnerClaim.test.ts` | vínculo em 14:59 e 15:00, soltura, `findUnclaimed` em 18:59 e 19:00, manual sem soltura |
| unitário, api | `executorChoice.test.ts`, `orchestratorTick.test.ts` | runner desligado não encerra a execução na promoção |
| transação simulada, api | `runnerClaimTransaction.test.ts`, `runRepositoryStartNow.test.ts` | claim por outro runner limpa o vínculo; "Rodar agora" grava `now` |
| rota com `vi.mock`, api | `runnerRoutes.test.ts`, `runnerJob.test.ts` | `finish` com os campos novos, notas, `endReason` no heartbeat, `reason` no trabalho |
| mapper, api | `runMapper.test.ts`, `cardMapper.test.ts` | documento antigo, `number: 0`, `continuesOn` |
| emulador, api | `runFinishContinuation.emulator.test.ts` | R1, R2, R3, R5, R6 e R7 contra o Firestore. O unitário não prova a ordem leitura/escrita da transação nem o `update` com caminho pontilhado no card |
| runner com stub | `apps/runner/__tests__/runJob.test.ts` | mesma sessão e arquivo sem commit; prazo; pasta apagada; sessão que não abre preservando a antiga; manual sem recomeço |
| unitário, runner | `supervisor.test.ts`, `poll.test.ts`, `job.test.ts`, `session.test.ts`, `runnerConstants.test.ts` | `endReason` → `deadline`, varredura com pouco disco, prompts, constantes |
| componente, app | `cardNextStep.test.tsx`, `cardRunLabels.test.ts`, `cardRuns.test.tsx` | variante de cada estado, sem runner online na frente, documento antigo sem o fato |

Gate: `pnpm turbo run lint typecheck test test:emulator` (JDK 21 para o emulador).

## 10.8 Ordem de implementação e de commits

1. `feat(kanban-contract): add automatic resume limits and reasons`
2. `feat(sdk): expose how a run resumed`
3. `feat(api): store automatic resume data on runs`
4. `feat(api): resume a stage cut by the usage limit or the deadline` (decisão, fechamento e `finish`)
5. `feat(api): release a resumed run after waiting for its runner` (claim, tick, executor, "Rodar agora")
6. `feat(api): explain resumed and restarted runs on the timeline`
7. `feat(app): show when a stage continues where it stopped`
8. `feat(internationalization): add resumed stage copy`
9. `feat(runner): keep the session on usage limit and deadline`
10. `feat(runner): start over when the session cannot be resumed`
11. `docs(board): document automatic stage resume`
12. `docs(features): interrupted-stage-resume`

O commit 7 usa chaves que só entram no 8, na ordem que `git-commits.md` manda. Rode os gates na ponta da branch, e não commit a commit.

## 10.9 Documentos a atualizar

- `docs/board/CONTRACT.md`: campos do trabalho, do `finish` e do heartbeat (perto das linhas 220 e 262 a 286).
- `docs/board/ARCHITECTURE.md`: falha e repetição (linha 55), campos da execução (linha 133) e o disparo `continue`, que falta na lista.
- `docs/board/DECISIONS.md`: 15 minutos fixos, uma retomada por prazo, limite de uso fora do teto.
- `docs/SETUP.md`: pasta guardada em três saídas e a varredura com pouco disco (linhas 674 a 679).

`docs/board/ROADMAP.md` e `docs/PRE-PRODUCTION.md` não mudam.

## 10.10 Infraestrutura

Nenhuma variável, índice, regra ou permissão. Ordem de deploy: API primeiro, depois atualizar o runner em cada máquina.

---

## 11. Decisões tomadas

| # | Decisão | Regra | Tipo |
|---|---|---|---|
| 1 | Limite de uso não conta no teto; uma retomada por prazo | `spec` | produto |
| 2 | 15 minutos fixos no contrato, contados da hora marcada | `spec` | produto |
| 3 | Textos do card e da linha do tempo como em 10.3.9 e 10.6 | `repo_pattern` | produto |
| 4 | Depois dos 15 minutos o runner original ainda retoma se chegar primeiro | `least_impact` | produto |
| 5 | Escrita da spec de um rascunho e comandos de PR também retomam | `least_impact` | produto |
| 6 | O botão "Continuar" não ganha soltura nem recomeço | `least_impact` | produto |
| 7 | Limite que volta depois de 72 h recomeça do zero | `spec` | produto |
| 8 | "Continuar" manual cortado pelo limite de uso também retoma | `least_impact` | produto |
| 9 | Disparos `retry` e `usage_limit` mantidos, com `continuation` preenchido | `repo_pattern` | técnica |
| 10 | O board sabe da pasta pelo `finish`, nas duas ordens | `least_impact` | técnica |
| 11 | Soltura calculada na leitura, sem agendador | `repo_pattern` | técnica |
| 12 | `number` conta só continuação manual; `timeoutResumes` é separado | `least_impact` | técnica |
| 13 | "Sessão não abre" detectada pela forma da saída | `least_impact` | técnica |
| 14 | Pasta antiga preservada com a branch destacada | `least_impact` | técnica |
| 15 | "Rodar agora" grava `notBefore: now` | `policy` | técnica |
| 16 | `usage_limit` entra em `CONTINUES_PREVIOUS` | `policy` | técnica |
| 17 | Execução retomada fica fora da estimativa de duração | `repo_pattern` | técnica |
| 18 | Varredura das pastas vencidas também com pouco disco | `least_impact` | técnica |
| 19 | Não esperar as duas branches em andamento | `least_impact` | técnica |

As decisões 15 e 16 seguem a linha "defeito encontrado no caminho, corrija" de `.claude/cycle-policy.md`: a feature depende das duas correções.

## 12. Perguntas em aberto

Nenhuma bloqueia o `/develop`. Duas dependem de uso real: o saldo de consumo da retomada (4.10) e o `--resume` depois de SIGTERM no meio de uma ferramenta. Recomendação: entregar com o teto de uma retomada por prazo e medir no primeiro caso.

## 13. Referências não lidas

`~/.agent-board-runner/logs`, com leitura recusada pelas permissões desta sessão. A referência externa da spec, sobre o modo não interativo do Claude Code, foi lida em 2026-12-24.
