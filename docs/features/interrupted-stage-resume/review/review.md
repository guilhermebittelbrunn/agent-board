# Revisão: interrupted-stage-resume

Veredito: **segue para o `/test`**. Nenhum achado exige reimplementar. Seis foram corrigidos.

O que está aqui saiu de leitura do código. A exceção é a corrida do merge (achado 2), medida com git num repositório temporário. Nada do produto foi executado.

## Branch

`feat/interrupted-stage-resume`, criada pelo board a partir de `origin/main` e mantida. Não é protegida e o nome passa na regex de `git-commits.md`. A base está integrada: 0 commits atrás, 15 à frente.

## Achados

| # | Sev. | Onde | Problema | Ação |
|---|---|---|---|---|
| 1 | 🟡 | `apps/api/app/(routes)/runner/claim/route.ts:82` | A nota "recomeçou do zero no runner X" é gravada depois da transação do claim. Se a escrita falhasse, a rota responderia 500: a execução já teria dono, o runner não receberia o trabalho nem o token, e o card ficaria "rodando" até vencer o prazo | corrigido |
| 2 | 🟡 | `apps/runner/src/resume.ts:56` | `git switch --detach` falha com `cannot switch branch while merging` (saída 128). Develop, review e test começam com um merge da base. Uma sessão cortada nesse ponto que depois não abrisse deixaria a pasta presa à branch, e `releaseBranchWorktrees` a apagaria com o trabalho sem commit | corrigido |
| 3 | 🟡 | `CardRunControls.tsx:117` | O botão "Rodar agora" ignorava se a hora já tinha passado. "Rodar agora" passou a gravar `notBefore: now`, então o botão voltava depois do clique quando a execução ainda estava na fila, e o segundo clique dava `CARD_RUN_NOT_WAITING`. A espera de até 19 min pelo runner também o deixava na tela | corrigido |
| 4 | 🟢 | `runner.repository.ts:741` | Se o agente fecha a etapa segundos antes do prazo, ou alguém para o card, o runner guarda a pasta e a linha do tempo dizia que ela ficou "para a etapa continuar" | corrigido: diz que a pasta fica por até 72 h |
| 5 | 🟢 | `docs/board/ARCHITECTURE.md:133` | Faltavam na coleção `run` o disparo `continue` e os campos da retomada, previstos na seção 10.9 do plano | corrigido |
| 6 | 🟢 | `runner.repository.ts`, `runner.ts`, `leftovers.ts`, `config.ts` | O JSDoc da classe tinha ido parar em cima de `awaitsSessionOf`, e três comentários ainda diziam que a pasta só fica depois do limite de turnos | corrigido |
| 7 | 🟡 | `orchestrator.ts:950`, `run.repository.ts` (`resumeForNext`) | Runner desligado por mais de 19 min: a execução termina em `no_runner` e a repetição nasce sem vínculo, mesmo com a pasta intacta. Máquina suspensa à noite é o caso comum. Se o board for lido antes do primeiro poll do runner, a sessão se perde | não mexi: a spec manda recomeçar do zero. Virou sugestão |
| 8 | 🟡 | rota `finish`, `closeExpiredCycleRun` | Fora de ciclo, a etapa vencida só fecha quando alguém lê o board. Sem leitura, a retomada por prazo não começa, e passadas 72 h ela não é mais ligada | não mexi: o plano (seção 9) aceitou. Virou sugestão |
| 9 | 🟢 | `run.mapper.ts`, `timeoutResumes` | O teto conta a retomada ligada, não a que aconteceu. Se outro runner assumiu ou a pasta sumiu, o segundo prazo diz "já continuou uma vez por prazo" sem ter continuado | não mexi: o critério de aceite fala em segundo prazo da etapa |
| 10 | 🟢 | `leftovers.ts:237`, `markKeptWorktree` | A marca não é gravada de forma atômica. Outra vaga que leia o arquivo vazio trata a marca como ilegível e apaga a pasta. Já existia; agora ocorre em mais saídas | não mexi. Virou sugestão |
| 11 | 🟢 | heartbeat e `retryBackoffMs` | Com o relógio da API adiantado em mais de uns 20 s, o aviso do prazo pode chegar depois dos 30 s de espera, e outra vaga ou outro runner pega a execução sem vínculo. Ela recomeça do zero, como hoje | aceito pelo plano (R5) |

### Correções não óbvias

`resume.ts`: `["switch", "--detach"]` virou `["update-ref", "--no-deref", "HEAD", "HEAD"]`. O comando só destaca o `HEAD`, sem tocar no índice nem nos arquivos. Medido com um merge em conflito e outro resolvido sem commit: o `switch` saiu com 128 nos dois; o `update-ref` saiu com 0 nos dois, e o `worktree add -B` funcionou em seguida. No caso com conflito, o arquivo em conflito e o arquivo sem commit continuaram na pasta antiga.

`claim/route.ts`: a falha da nota vira `logEvent("runner", "abandoned_note_failed")` e o trabalho segue na resposta.

## Caminhos conferidos no código

- As transações de `finish`, claim e fechamento leem tudo antes de escrever. `finish` e fechamento gravam o mesmo documento `run`, então o Firestore serializa os dois e as duas ordens dão no mesmo `continuation`.
- O `finish` só liga a execução ativa do card que nasceu da que ele fecha (`previousRunId`), sem dono, sem vínculo e com disparo `retry` ou `usage_limit`. Card parado, descartado, em outra etapa ou em retrabalho não casa. Um `finish` repetido não grava.
- O token vencido não atrapalha: o `finish` autentica com o token do runner, e no prazo o runner não chama `complete_stage`.
- O vínculo automático é solto em `waitsUntil + 15 min`; o manual nunca. A execução sem dono termina 4 min depois da soltura. O claim por outro runner zera o vínculo na mesma transação e devolve o trabalho sem `resume`.
- Cada execução recomeça no máximo uma vez, e só na retomada automática. `resumeFailed` faz API e runner concordarem que a pasta passou a ser `worktrees/<runId>`.
- Limpeza: a marca sai antes da varredura, então a pasta de uma execução em andamento não é candidata, nem na varredura nova por pouco disco. Pasta dentro das 72 h não é apagada.
- Documento antigo lê os padrões. Runner antigo não manda `worktreeKept` nessas saídas. Runner novo com API antiga não recebe `reason` e não recomeça.

## Raio de impacto

`kanban-contract` atinge API, app e runner; `sdk` atinge API e app. Todos os campos novos são opcionais. Os usos de `notBefore`, `continuation` e `activeRun` foram percorridos; o único que quebrava é o achado 3.

## Segurança

Leitura com a `security-audit` em modo guidance: sem achado. `resumeFailed` é enum, `sessionId` passa por regex na API e no runner, e `worktreeId` é decidido pela API. O vínculo aponta sempre para o runner autenticado que fechou a execução, e o claim filtra por dono. O texto da retomada é fixo no runner. `endReason` só chega a quem pegou a execução.

## Interface

`web-design-guidelines` por leitura: sem achado nos textos novos. Não há motion no diff. A quebra dos textos longos em 390 px depende de tela.

## Verificar no `/test`

Primeiro as que sustentam o corte.

1. **Prazo continua e termina.** Runner real com `stub-agent.mjs`, prazo curto e `STUB_DIRTY_FILE`. A segunda execução abre com o mesmo `sessionId`, na mesma pasta, com o arquivo lá e prazo inteiro. Nenhum teste percorre isso: o emulador só prova que o `finish` grava pasta e sessão.
2. **As duas ordens do prazo.** No emulador: `finish` com `exit: "deadline"` e depois `tick`; em outra execução, `tick` e depois `finish`. Compare `continuation`, `timeoutResumes` (1 nos dois) e `activeRun.continuesOn`. Repita o `finish` e confira que nada muda.
3. **Segundo prazo.** Deixe a retomada vencer de novo: a próxima nasce sem `continuation` e a linha do tempo diz que já continuou uma vez.
4. **Outro runner assume.** Dois runners da mesma pessoa, o original desligado, `notBefore` recuado 15 min. O trabalho chega sem `resume`, a nota aparece uma vez e Execuções mostra "Recomeçou do zero: o runner original não estava disponível".
5. **Corte no meio de um merge** (achado 2). Pasta guardada com `MERGE_HEAD` e arquivo sem commit, depois `STUB_RESUME_MISSING=1`. A execução termina em `worktrees/<run nova>`, e a pasta antiga continua com o merge aberto e o `HEAD` destacado.
6. **Nota do claim falhando** (achado 1). Faça `appendAgentEvent` rejeitar: a rota responde 200 com o trabalho e o token.
7. **"Rodar agora"** (achado 3). Com a coluna cheia, clique numa espera do limite de uso, libere a vaga e confira que o botão não volta. O vínculo permanece e os 15 min contam do clique.
8. **Pouco disco.** `minFreeDiskBytes` alto, uma marca com 73 h e outra com 71 h: só a primeira some.
9. **Sem runner online.** A execução ligada continua viva aos 18 min 59 s e termina em `no_runner` aos 19 min.
10. **Detalhe do card** em claro, escuro e 390 px: espera do limite, repetição por prazo e espera do runner com `continuesOn`; sem runner online; Execuções com "Continuou" e os três motivos.
11. **`--resume` depois de SIGTERM** no meio de uma ferramenta, e sob sandbox. Exige sessão paga; se não rodar, registre como não verificado.

## Lacunas de teste

| Lacuna | Situação |
|---|---|
| `poll` com pouco disco | aberta |
| nota do claim abandonado (sucesso e falha) | aberta; a falha entrou com a correção 1 |
| `endReason` na rota de heartbeat | fechada em parte por `runnerLost.emulator.test.ts`, com `runner_lost`; falta `timeout` |
| `runResumeLabel` e `resume` em `toCardRunDTO` | aberta |
| textos de `retry-events` e `runner-finish` | aberta |
| fechamento por `timeout` depois do `finish`, e `finish` com `endReason: "timeout"` | aberta; os testes do emulador só ligam por `usage_limited` |
| claim transacional por outro runner limpando `continuation` | aberta |
| `resumeFailed` definindo `worktreeId = run.id` no `finish` | aberta |
| `setAsideWorktree` com merge em andamento | aberta, da correção 2 |
| `CardRunControls` com `notBefore` no passado | aberta, da correção 3 |
| `waitTemplate` em `retry` e `usage_limit` com `continuesOn` | aberta; só `waiting_runner` tem teste |

## Decisões

| Decisão | Regra | Produto |
|---|---|---|
| Falha da nota do claim não impede a entrega do trabalho | `least_impact` | não |
| Pasta guardada sem vínculo usa o texto "fica por até 72 h" | `repo_pattern` | não |
| "Rodar agora" some quando a hora marcada passa, como o selo do card já fazia | `repo_pattern` | não |
| Depois de `no_runner` a etapa recomeça do zero, mesmo com a pasta intacta | `spec` | sim |
| Retomada por prazo ligada e não aproveitada continua contando no teto | `least_impact` | sim |

Nada ficou em aberto.

## Gates

| Comando | Resultado |
|---|---|
| `pnpm turbo run typecheck` | 13 de 13, sem cache |
| `pnpm check` | 1732 arquivos, sem correção pendente |
| `pnpm --filter api test apiErrorCodes` | 2 testes passaram |
| `pnpm turbo run test` (app, api, runner, kanban-contract e dependências) | 12 de 12 tasks; api 2765, app 2172, runner 470 e kanban-contract 965 testes passaram |

A suíte rodou depois das correções. A `test:emulator` não rodou nesta etapa: os números dela no `handoff.md` são anteriores à mudança em `runner.repository.ts`, então o `/test` precisa repeti-la.

## Commits realizados

- `18cebf99` docs(kanban-contract): describe when a worktree is kept
- `695cd668` fix(api): hand over the run even when its restart note fails
- `f1db490b` fix(api): say how long an unlinked worktree is kept
- `c4692db4` fix(app): hide run now once the wait is over
- `30e14da4` fix(runner): set aside a worktree cut in the middle of a merge
- `08316126` docs: list the resume fields of a run

Este arquivo e o `STATE.md` entram no commit seguinte, `docs(features): interrupted-stage-resume`. O push de todos vai para `origin/feat/interrupted-stage-resume` no fim da etapa.
