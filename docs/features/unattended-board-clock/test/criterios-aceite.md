# Critérios de Aceite (Checklist)

Status: ✅ passou, ❌ falhou, 🔒 não verificado. "HTTP" quer dizer chamada real à API da pilha de teste sobre o
emulador; "teste" quer dizer Vitest.

- ✅ **A busca de trabalho move o relógio dos boards do dono do runner**
  Com o app fechado, um `POST /runner/claim` autorizado move, depois da resposta, todo board com execução ativa em que
  o dono do runner é membro, inclusive quando outra pessoa disparou a execução. Vale quando a resposta traz trabalho e
  quando traz `job: null`.
  Provado por HTTP (runner de um membro que não disparou fechou a execução vencida) e por teste. Os casos "runner sem
  login" e "em espera de limite de uso" têm só teste.

- ✅ **O heartbeat move o relógio com todas as vagas ocupadas**
  Um runner com as vagas cheias chama só o heartbeat. O heartbeat aceito agenda o mesmo movimento e a resposta não
  muda. O heartbeat de uma execução já encerrada (`active: false`) também move.
  Provado por HTTP (runners que só mandaram heartbeat por 10 minutos) e por teste (execução encerrada).

- ✅ **Chamada recusada não move o relógio**
  Token inválido e runner revogado (401), corpo inválido (400) e execução de outro runner (403
  `RUNNER_RUN_MISMATCH`) não agendam nada.
  Provado por teste; o 401 também por HTTP.

- ✅ **No máximo um movimento por minuto por board, somando runners e telas**
  Duas consultas no mesmo minuto movem uma vez. Duas tentativas simultâneas passam pela transação do board e só uma
  grava.
  Provado por HTTP (dois membros consultando juntos, uma gravação de `clockMovedAt`; 10 minutos de runners e telas sem
  nenhum intervalo abaixo de 60 s) e por teste.

- ✅ **A tela sem a trava mostra o estado certo sem agir**
  Dentro do minuto a lista de cards responde `meta.liveActivity` com uma consulta de runs e não fecha nem solta nada.
  Board sem execução ativa continua sem consulta de runs e sem escrita.
  Provado por teste (`cardReadBudget`, `tickSafely`). Por HTTP, 102 leituras de tela responderam 200.

- ✅ **Só membros atuais contam**
  Board em que a pessoa não é membro, tem convite pendente ou perdeu o repositório não é movido pelo runner dela.
  Provado por HTTP nos três casos (a execução vencida seguiu ativa) e por teste. Membro removido perde o documento,
  então cai no primeiro caso.

- ✅ **Runner perdido termina e a repetição começa com o app fechado**
  A execução cujo runner foi morto depois do primeiro heartbeat termina com `runner_lost`, e outro runner da mesma
  pessoa pega a tentativa seguinte. Com `maxStageRetries: 0`, nenhuma outra nasce.
  Provado por HTTP com `kill -9` (consulta a 30 s e a 120 s) e, para zero tentativas, pelo teste de emulador.

- ✅ **Prazo vencido solta a fila com o app fechado**
  A execução além do prazo termina com `timeout` e a que esperava a vaga da coluna começa no mesmo movimento. Execução
  com `notBefore` futuro continua esperando. Board pausado não solta nada.
  Provado por HTTP (coluna com limite 1); `notBefore` e pausa por teste.

- ✅ **A conferência de PRs entra no movimento com a própria trava**
  Num board com etapa de PR e execução ativa, o movimento do runner confere os cards da etapa. Board com PR aberta e
  nenhuma execução ativa não é movido.
  Por HTTP, o movimento do runner gravou `pullRequestCheckedAt` sem tela aberta. Nenhum card estava na etapa de PR:
  o disparo de `/resolve-conflicts` e `/fix-checks` por esse caminho não foi exercitado em runtime e depende dos testes
  que já existiam.

- ✅ **Falha no relógio não chega ao runner**
  Erro depois da resposta vira log. O runner recebe a mesma resposta, sem esperar o movimento. Um board que falha não
  impede os outros.
  Provado por HTTP (board corrompido: `tick_failed` no log, `claim` 200 em 19 ms, o board seguinte fechou a execução
  vencida). Falha na consulta global e cota esgotada só por teste.

- ✅ **O prazo de ciclo continua fechando na hora**
  O `finish` com `exit: "deadline"` de uma execução de ciclo move o relógio sem esperar o minuto.
  Provado por teste (`runnerRoutes`, `tickSafely`). Não exercitado por HTTP.

- ✅ **O cron diário move todo board com execução ativa**
  Com o segredo certo, `GET /cron/cycle-schedules` varre os boards das execuções ativas, inclusive com
  `activeRunCount` nulo, e regrava a contagem. Sem o segredo, 401.
  Provado por HTTP (73 boards, um deles de contagem nula) e por teste. O 503 de cota esgotada só por teste.

- ✅ **Leituras do runner ocioso registradas**
  Com nada ativo, a consulta custa 3 leituras, 2 antes da resposta: 2.160 por dia com 720 consultas.
  Leituras por consulta medidas no `fakeFirestore`; o total por dia é conta.

- ✅ **O executor de teste continua respondendo a cada leitura**
  No emulador, execuções `fake` e execuções na fila não esperam o minuto.
  Provado pelo `pnpm e2e` (25 de 25) sem mudar tempos de espera, e por teste.

## Roteiro de teste manual

Pré-requisito: `pnpm stack:up`, um board importado do repositório de exemplo e dois runners da mesma pessoa.

| # | Passos | Resultado esperado |
|---|---|---|
| 1 | Dispare uma etapa, deixe o runner A pegar e mandar um heartbeat, ligue o runner B, mate A com `kill -9` e não abra o board | Em 3 a 5 minutos a execução termina como runner perdido; B pega a tentativa |
| 2 | Limite a coluna Análise a 1, deixe uma execução pega e outra na fila, ponha o `deadlineAt` da primeira no passado, deixe só um runner consultando | Na consulta seguinte a primeira termina por `timeout` e a segunda sai da fila |
| 3 | Com um runner no heartbeat e o board aberto, acompanhe `clockMovedAt` | O campo nunca avança menos de 60 s |
| 4 | Consulte com o runner de alguém que não é membro do board com execução vencida | `job: null` e a execução continua ativa |
| 5 | Chame o cron sem o header e com o segredo | 401; depois `{ boards, fired, moved }` |
