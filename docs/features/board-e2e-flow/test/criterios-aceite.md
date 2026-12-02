# Critérios de Aceite (Checklist)

Feature `board-e2e-flow`: spec Playwright `boardFlow.spec.ts` que leva cards pelo board com o executor falso. O status de cada item, com o meio que o comprovou, está em [`report.md`](report.md).

- [x] **A spec nova passa a partir de um emulador limpo**
  `pnpm stack:run pnpm --filter e2e e2e boardFlow --project chromium` sobe emuladores, API e app em portas isoladas, o `global.setup` zera os emuladores para o seed e os cinco testes da spec passam em sequência (import, caminho feliz, pergunta, viewer, falha e nova tentativa). A spec roda com `retries: 0`, porque o `sample-app` só pode ser importado uma vez por banco: uma segunda tentativa falharia no import e esconderia a falha real.

- [x] **O dono importa o `sample-app` e vê as colunas do `board.yml`**
  Pelo assistente em `/pt-br/boards/new`, o dono escolhe `agent-board-demo/sample-app` e cria o board. A URL vira `/pt-br/boards/<id>` e as colunas Tarefas, Análise, Executando, Revisando, Testando e Aguardando PR aparecem. Depois de "Sincronizar backlog", os cards "Busca por texto nos cards", "Atalhos de teclado no quadro" e "Tema escuro" aparecem em Tarefas.

- [x] **Um card sem roteiro vai de Tarefas a Aguardando PR e a timeline relata cada etapa**
  Pelo menu "Ações de <título>", o dono move "Busca por texto nos cards" para Análise e confirma "Disparar Análise". Em até 90 s o card aparece na coluna Aguardando PR. Na página do card, a timeline mostra "Executor de teste: <comando> concluída" para `/analyze`, `/develop`, `/review`, `/test` e `/observe`.

- [x] **A spec falha quando a transição de Revisando para Testando é quebrada**
  Se `resolveTransition` deixar o card parado em Revisando depois de um sucesso, o teste do caminho feliz estoura o teto de 90 s esperando o card na coluna Aguardando PR e a spec termina com falha. Os testes seguintes não rodam (modo serial). É isso que faz da spec uma rede de regressão do orquestrador, e não só da tela.

- [x] **Uma pergunta para a etapa e a resposta pela tela a retoma**
  Com o roteiro `needs_input`, o card "Atalhos de teclado no quadro" para em Análise. A região de perguntas mostra "Qual caminho a etapa deve seguir?" com "Seguir o plano" já marcada. Ao enviar com "Responder e retomar a etapa Análise", a região some, a timeline registra "<login> respondeu" e a pergunta passa a "Respondida", e a etapa segue até "/observe concluída".

- [x] **Uma falha agenda a nova tentativa, que depois termina com sucesso**
  Com o roteiro `failed`, o card "Tema escuro" mostra o selo "Nova tentativa em … s" e, para o dono, o botão "Parar: Tema escuro". O comando `due` do executor falso traz o `notBefore` da run agendada para agora. A timeline mostra "/analyze falhou" e depois "/analyze concluída", e o card sai da coluna Análise. O `due` só funciona enquanto a run está `queued`: se a espera de 30 s do backoff já tiver vencido, o script sai com 1 ("has no queued run") e o teste cai.

- [x] **O `viewer` não vê os controles de disparo**
  O dono convida `e2e-viewer-<sufixo>` como `viewer` na tela de membros. No board, para cada um dos três cards, o dono vê "Ações de <título>" e o `viewer` não vê, na mesma tela, o que impede a checagem de passar vazia. Na página do card com nova tentativa agendada (run viva), o `viewer` vê o selo e não tem "Parar" nem "Rodar de novo". A autorização de verdade continua na API (`requireBoardApi`); o teste confere o reflexo dela na tela.

- [x] **Sem `NEXT_PUBLIC_BOARD_REFETCH_MS`, ou fora do emulador, o polling continua em 15 s**
  `resolveActiveRunRefetchMs` só aceita o valor quando `isEmulated()` é verdadeiro e o número é inteiro e maior ou igual a 500. String vazia, texto, zero, negativo, valor abaixo de 500 e número com casa decimal voltam para 15 000 ms. `pnpm --filter app build` sem a variável passa, e o bundle deixa a leitura sem valor, o que no browser dá `undefined` e, portanto, 15 s.

- [x] **Teto de tempo da spec: no máximo 4 min**
  A soma dos cinco testes da `boardFlow` fica abaixo de 4 min em máquina local, mesmo na primeira rodada com compilação fria do `next dev`. O teto de 8 min do job `e2e` do CI depende de rodar no GitHub Actions.

- [ ] **Teto de tempo do job `e2e` no CI: no máximo 8 min**
  A base medida antes desta feature é de 2 min 28 s a 3 min 6 s por job. Só uma run do `ci.yml` com esta spec mostra o número novo; localmente a suíte inteira ficou em 3,9 min de Playwright.

- [x] **As specs E2E existentes continuam passando na mesma rodada**
  `pnpm stack:run pnpm e2e` roda as 25 entradas (setup, conta, acessibilidade, login pelo GitHub, login por e-mail no `chromium` e no `mobile`, e a `boardFlow`) sem falha e sem teste `flaky`. A `boardFlow` não roda no projeto `mobile`, que filtra só `signIn.spec.ts`, então o `sample-app` não é importado duas vezes no mesmo banco.

- [x] **A spec é estável em rodadas seguidas**
  Rodadas repetidas a partir de emulador limpo passam sem nova tentativa (a spec não tem `retries`). A única espera sem teto explícito, entre a falha e o `releaseRetry`, fica bem abaixo dos 30 s do backoff.
