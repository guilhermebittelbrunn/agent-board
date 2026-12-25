# Critérios de aceite: falha da etapa explicada

São os critérios da seção 9 do plano. O status de cada um está em [`report.md`](report.md).

- [ ] **Todo motivo de fim tem causa, texto e ação**

  `describeFailure` devolve causa e ação da lista fechada para cada `RunEndReason` e para `null`. Um motivo novo sem entrada quebra o `typecheck` e o teste que percorre `RUN_END_REASONS`.

- [ ] **Código desconhecido da CLI não quebra nada**

  Um `cliError` que o board não conhece vira "Erro do Claude Code", com o código na frase e "Ver registro da sessão" em destaque. Um valor fora do formato é descartado, e a etapa fecha como falha sem 400.

- [ ] **Faixa no card falho**

  O card com `state: "failed"` e sem execução ativa mostra a causa, a frase e no máximo um botão em destaque, o primeiro da fila. Card parado, aguardando aprovação, com perguntas ou com nova tentativa marcada não mostra faixa.

- [ ] **Falha que rodar de novo não resolve**

  Com `no_credential`, `runner_outdated` ou `turn_limit`, o botão em destaque não é "Rodar de novo". Ele continua na faixa, com peso menor, para quem pode disparar.

- [ ] **Ação externa leva à tela certa**

  Runner leva à seção Runners, credencial da nuvem à seção Tarefas agendadas e sandbox à seção Etapas da Configuração do board. O link aceita abrir em nova aba.

- [ ] **Limite de turnos**

  Com sessão guardada e dentro de 72 h, "Continuar" está em destaque para quem disparou. Depois de uma continuação ou do prazo, "Continuar" fica desabilitado e "Ver registro da sessão" assume o destaque. Sem sessão guardada, "Continuar" não aparece.

- [ ] **Falha de outra pessoa**

  Quando o ajuste é no runner ou na credencial de quem disparou, os outros membros veem "Quem disparou foi {login}" e nenhum botão em destaque. Em documento antigo, sem `triggeredBy`, a faixa se comporta como se fosse da própria pessoa.

- [ ] **Só leitura**

  Quem não tem `trigger` vê a causa e pode abrir o registro, sem "Rodar de novo" nem "Continuar". Uma causa cuja ação seria rodar de novo aparece sem botão em destaque.

- [ ] **Registro da sessão**

  O botão abre a aba Execuções com a execução que falhou expandida, no quadro, no painel e na página do card. Depois de trocar de aba, clicar de novo volta a abrir. Um `run` inexistente na URL abre a aba sem erro.

- [ ] **Sem registro, sem promessa**

  Execução na nuvem, no executor de teste, que nunca abriu ou com mais de 30 dias não oferece "Ver registro da sessão".

- [ ] **Mesma causa na lista de execuções**

  A execução que falhou mostra o texto do título da faixa. Execuções concluídas, com perguntas ou com retrabalho mantêm o rótulo atual, e as que estão vivas mostram o estado.

- [ ] **Erro da CLI separado de etapa reprovada**

  Quando o runner fecha a etapa por erro do Claude Code, `run.cliError` e `card.lastRun.cliError` têm o mesmo código. Quando o agente já fechou a etapa como `failed`, os dois ficam vazios e a causa é "Etapa terminou em falha".

- [ ] **O campo não muda decisões do board**

  `cliError` sem `runnerExit`, com outra saída ou com `outcome` diferente de `failed` é ignorado. Repetição automática, transição e trava por limite de uso se comportam igual com e sem ele.

- [ ] **Versões misturadas**

  Runner antigo com API nova e runner novo com API antiga encerram a etapa normalmente.

- [ ] **Sem leitura extra no Firestore**

  Abrir o quadro ou o card não faz consulta nova, e `cardReadBudget.test.ts` passa sem mudança nas contagens.

- [ ] **Tema, celular e teclado**

  A faixa é legível em claro e escuro, não estoura a coluna em 390 px, e os botões têm foco visível e nome acessível com o título do card.

## Roteiro de teste manual

Pré-requisito: `pnpm stack:up` (JDK 21), o board do repositório de exemplo e cards em falha gravados no emulador com o `lastRun` de cada cenário.

| Passo | Entrada | Esperado |
|-------|---------|----------|
| 1 | Card com `endReason: no_credential` | "Sem credencial"; "Ver tarefas agendadas" em destaque; o clique abre Configuração, Tarefas agendadas |
| 2 | `runner_outdated` | "Runner desatualizado"; "Ver meus runners" abre Runners |
| 3 | `sandbox_unavailable` | "Ver configuração do board" abre Etapas |
| 4 | `turn_limit` com sessão guardada e `continuations: 0` | "Continuar" em destaque |
| 5 | `turn_limit` com `continuations: 1` | "Continuar" desabilitado; "Ver registro da sessão" em destaque |
| 6 | `agent` com `cliError: server_error` | "Serviço do Claude indisponível"; "Rodar de novo" em destaque e, ao clicar, a confirmação de sempre |
| 7 | `agent` com um código inventado | "Erro do Claude Code" com o código na frase |
| 8 | `agent` sem `cliError`, com registro | Digitar um comentário e clicar em "Ver registro da sessão": aba Execuções, item aberto com foco, comentário intacto |
| 9 | Trocar para a aba Tarefa e clicar de novo | O parâmetro `run` sai do endereço na troca e volta no clique |
| 10 | `triggeredBy` de outra pessoa com `authentication_failed` | Frase com o login dela, sem destaque |
| 11 | Papel de leitor | Causa visível, sem "Rodar de novo" nem "Continuar" |
| 12 | Tema escuro e 390 px | Faixa legível, sem rolagem horizontal |
| 13 | Runner real numa máquina de teste sem login no Claude | Depois da falha, o card mostra "Login do Claude recusado" |
