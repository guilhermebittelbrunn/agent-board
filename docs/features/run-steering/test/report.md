# QA: comentário no card chega à sessão que está rodando

Branch `feat/run-steering`, 2026-12-23. Nenhum defeito da tarefa encontrado.

## Suíte e gates

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test`, com JDK 21 | 14 de 14 tarefas. api 2794 e emulador 223, app 2185, runner 487, kanban-contract 965, design-system 176, auth 211, security 65, shared 51, analytics 41, e2e (unitários) 40, next-config 34, internationalization 33, sdk 16 |
| `turbo run typecheck` (api, app, runner, kanban-contract, sdk, internationalization) | 6 de 6 |
| `pnpm check` | 1736 arquivos, sem erro |
| `pnpm --filter api test apiErrorCodes` | 2 passaram |

A primeira rodada da suíte falhou em `api#test:emulator` porque o Java do `PATH` era anterior ao 21. Com
`JAVA_HOME` apontando para o `openjdk@21`, passou inteira. `agentCardFeedback.test.ts` passou.

A suíte completa rodou antes dos testes novos. Eles foram rodados por arquivo: `agentCardFeedback` 17,
`supervisor` 19, `runner` e `sessionLog` do contrato 77, todos verdes.

## Testes criados

Todos na faixa barata. Nenhum teste novo exige emulador.

| Arquivo | O que cobre |
|---------|-------------|
| `apps/api/__tests__/agentCardFeedback.test.ts` | Pedido e comentário entregue na espera do limite de uso; comentário perdido depois de execução parada na fila ou que falhou antes de abrir |
| `apps/runner/__tests__/supervisor.test.ts` | Heartbeat que responde com mensagem depois do `result`; limite de uso com mensagem na fila |
| `packages/kanban-contract/__tests__/runner.test.ts` | `liveMessages` no claim |
| `packages/kanban-contract/__tests__/sessionLog.test.ts` | Evento `message` e campos obrigatórios |

API (rotas de comentário, heartbeat, finish), corrida entre envio e fechamento, app e confirmação perdida já tinham
cobertura, e a suíte passou sem acréscimo.

## Verificar no `/test`: vereditos

| # | Item | Veredito |
|---|------|----------|
| 1 | CLI real de ponta a ponta | **Confirmado.** Runner real com `claude` 2.1.356, modelo haiku. `/analyze search-cards --board …` entrou pela entrada padrão e expandiu. Duas mensagens enviadas pela tela entraram uma vez cada, o resumo da etapa citou as duas e o processo saiu sozinho (`exited`, 7 turnos, 139 s) |
| 2 | `complete_stage` com e sem erro | **Confirmado.** O `complete_stage` com resumo vazio voltou `is_error: true` (`VALIDATION_FAILED`) e a mensagem enviada depois entrou. Depois do aceito e do fim da sessão, o envio pela API gravou "não entregue". O intervalo entre o aceite e a saída do processo não foi medido ao vivo; está coberto em `liveMessages.test.ts` |
| 3 | Continuação real | **Em parte.** `--resume` com `--input-format stream-json` funciona na CLI real: a segunda sessão lembrou a palavra da primeira. O clique em "Continuar" depois do limite de turnos não foi percorrido |
| 4 | Janela do `feedback` | **Confirmado por teste**, não no app. Os dois casos entraram em `agentCardFeedback.test.ts` |
| 5 | Menos de um minuto | **Confirmado.** 39 s com a CLI real (11:16:09 a 11:16:48 UTC) e 20 s com o agente de teste (11:25:31 a 11:25:51) |
| 6 | Heartbeat com falha | **Confirmado por teste** (`runJob.test.ts`, "sends a confirmation the heartbeat could not take with the finish"). Derrubar a API ao vivo não foi feito |
| 7 | `viewer` e nuvem pela API | **Confirmado por teste** (`cardEventsRoutes.test.ts`). Ao vivo não deu: o convite do `viewer` ficou pendente no emulador e a chamada respondeu 404 `BOARD_NOT_FOUND` |
| 8 | Tela | **Confirmado** em claro, escuro e 390 px. Leitor de tela real não foi usado |

Do handoff: o `/develop` pela CLI real, o `--resume`, a quebra dos botões, o selo em 390 px e o tempo até o registro
estão respondidos acima. O anúncio por leitor de tela continua sem verificação.

## Critérios de aceite

| Critério | Status | Meio |
|----------|--------|------|
| Ação só quando a sessão aceita | ✅ | unit (`liveComment.test.tsx`) e e2e manual: botão sumiu com a etapa encerrada ou na fila |
| Dica de runner antigo | ✅ | unit |
| Entra uma vez e aparece entregue | ✅ | e2e manual com CLI real |
| Registro da sessão | ✅ | e2e manual e unit |
| Sessão termina sozinha | ✅ | e2e manual e unit |
| Recusa do `complete_stage` | ✅ | e2e manual e unit |
| Depois do fim: não entregue | ✅ | API ao vivo |
| Parar com mensagem à espera | ✅ | e2e manual |
| Chega na próxima execução | ✅ | unit |
| Limite com fila | ✅ | unit |
| Confirmação perdida | ✅ | unit |
| Permissão na API | ✅ | rota; 🔒 ao vivo |
| Teto de mensagens | ✅ | rota |
| Comentário como dado | ✅ | unit; ao vivo, `@README.md` foi com o `@` escapado e o agente o leu como texto |
| Envio repetido, vazio e erro | ✅ | unit; carregamento visto na tela |
| Comentário comum e runner antigo | ✅ | unit |
| Tema, celular e anúncio | ✅ | e2e manual; 🔒 o anúncio falado |

## Evidências observadas

- Painel de atividade em 1440 px: dois botões empilhados à direita, com a ajuda "O agente recebe quando terminar a
  ferramenta em curso." Durante o envio, o botão clicado mostra o indicador e o outro fica desabilitado.
- Selos vistos: "Aguardando o agente", "Entregue ao agente às 08:16" e "Não entregue: vai na próxima execução"
  (horário local). Toast "Mensagem enviada. Ela entra na sessão em instantes."
- Depois de "Parar execução", o selo pendente virou "Não entregue" sem recarregar a página.
- Registro da análise: "Mensagem de qa-steering" duas vezes, cada uma depois da ferramenta que estava em curso.
- 390 px: botões com 332 px, largura da página 390 px; o selo mais longo mede 235 px e não é cortado.
- O selo que nasceu pendente continuou dentro de `aria-live="polite"` depois de mudar para "Não entregue".

Prints em `test/e2e/` (fora do git). Seis foram enviados ao card: atividade em claro e escuro, selo não entregue,
registro da sessão em escuro e os dois de 390 px.

## Qualidade visual (Impeccable)

A skill não foi carregada por causa do prazo, então não há notas de `audit` por dimensão. A passada foi feita à mão
sobre a tela do card. Não apareceu achado alto. Contraste dos selos não foi medido em número (🔒).

| Severidade | Onde | Observação |
|------------|------|------------|
| Baixo | Registro da sessão, `apps/runner/src/session-log.ts` | A chamada de `complete_stage` que o board recusou aparece como `complete_stage success`, porque o registro mostra o `outcome` pedido e não a resposta. Já era assim antes desta tarefa |
| Baixo | Card em 1440×900 | O toast de envio cobre o botão "Enviar ao agente agora" por alguns segundos |

Numa das primeiras cargas o indicador do Next em desenvolvimento mostrou "1 Issue". O console só trazia o aviso de
`scroll-behavior`, e o indicador não voltou nas telas seguintes. Não investiguei.

## Ambiente do e2e

Pilha própria por `pnpm stack:up`: app 52968, API 52969, emuladores em 52970 a 52975. `pnpm stack:down` liberou as
oito portas. Login pelo GitHub do emulador feito com o Playwright do repo, porque a janela do emulador não devolvia o
resultado no `agent-browser`; a navegação seguiu no `agent-browser`. O runner usou pasta e repositório temporários
em `/tmp`, apagados no fim. Nada foi gravado fora do emulador, além das transcrições que o Claude Code guarda das
sessões de teste.

O disco da máquina chegou a 0,7 GiB livres durante a passada, e o runner de teste precisou de `--min-free-disk 0`.

## Suíte Playwright

`pnpm stack:run pnpm e2e`, com pilha dedicada: 25 de 25 passaram em 2,1 min. O comando liberou as portas ao terminar.

## O que falta

- Clique em "Continuar" depois do limite de turnos, com CLI real.
- Envio por `viewer` ao vivo e execução na nuvem ao vivo.
- Leitor de tela na passagem de "Aguardando" para "Entregue".
- Contraste dos selos em número.
- Lacunas do `review.md`: as quatro abertas foram **fechadas** (`feedbackOf`, heartbeat depois do `result`, contrato,
  limite de uso com fila). As duas que o `/develop` já tinha fechado continuam fechadas.

## Pendências de infraestrutura

- Atualizar e reiniciar os runners.
- O Claude Code da máquina do runner precisa aceitar `--input-format stream-json` e `--replay-user-messages`.
  Conferido só na 2.1.356.
