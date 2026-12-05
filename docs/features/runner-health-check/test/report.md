# Relatório de teste — runner-health-check

Resultado: sem defeito de código. Todos os testes passaram; um critério ficou sem medição (o `503` literal) e dois itens seguem abertos.

## Testes

| Workspace | Arquivos | Testes |
|---|---|---|
| app | 128 | 1126 |
| api | 133 | 1761 |
| runner | 23 | 246 |
| kanban-contract | 25 | 407 |
| sdk | 3 | 16 |
| internationalization | 4 | 33 |

- `pnpm --filter api test apiErrorCodes`: 2 testes, passaram.
- Typecheck dos seis workspaces: sem erro.
- `pnpm test` na raiz, com JDK 21: 14 de 14 tarefas. O `test:emulator` da API rodou 12 arquivos e 175 testes. Sem `--force`.

## Itens de "Verificar no /test"

1. **Tela em claro, escuro e 390 px: confirmado.** Contraste do aviso de login: 6,01:1 no claro e 9,56:1 no escuro. Do selo "Pronto": 5,05:1 e 7,11:1. A página rola na horizontal (439 px numa janela de 390 px), mas a causa é o botão "Primeira vez nesta máquina?" e as abas do board, que o diff não tocou. As linhas de saúde quebram sem estourar.
2. **`claim` grava `health` uma vez: confirmado.** Um campo extra gravado em `health` no emulador sobreviveu a três polls, então o runner não reescreve saúde igual.
3. **Recuperação sem reiniciar: confirmado.** Com um `claude` falso no PATH, o login voltou às 17:21:13 e o runner foi liberado às 17:26:07, ou seja, 4 min 54 s depois. Os 7 minutos do `SETUP.md` são conta, não medida.
4. **Disparo com o único runner bloqueado: parcial.** O emulador cai no executor de teste, então o `503 RUN_EXECUTOR_UNAVAILABLE` não aparece. O diálogo mostrou "Executor de teste" com o runner bloqueado e "Roda no seu runner local." com ele pronto. O `503` e o `no_runner` só têm teste mockado. 🔒
5. **Runner antigo: confirmado.** `{}` no claim recebeu `{ job: null }` e depois o job, depois de disparar a etapa pela tela. `health` malformado, ou com string de 150 caracteres, respondeu 200 e ficou `null` no documento. A tela mostrou "não informa se está pronta".
6. **`--agent-command` com stub: confirmado.** Não roda `claude auth status` e a tela mostra "Pronto".
7. **`doctor`: confirmado.** Sem login sai com 1. Com token, login interativo ou sem `gh`, sai com 0. Nenhuma linha traz e-mail ou organização.
8. **Launchd depois de reboot: não verificado.** Exige reiniciar a máquina. 🔒

## Decisões de custo

- Nenhum teste da faixa cara foi criado.
- `runner.repository`, `runner-claim`, `executor-choice` e as rotas `runner/claim` e `runners` já tinham cobertura mockada.
- `health.ts`, `poll.ts`, `run-job.ts` e `api.ts` já tinham teste com relógio falso.
- `cli.ts` ficou sem teste novo. Um teste da saída do `doctor` exigiria um processo com `claude` falso, e o `doctor` e o `start` foram medidos à mão.
- Teste criado: "warns about an interactive login without a date…" em `apps/app/__tests__/runnerList.test.tsx`.

## Lacunas herdadas do review

| Lacuna | Veredito |
|---|---|
| `RunnerList` com login sem data | Fechada: teste criado e tela medida |
| `start` com monitor | Fechada por medição; sem teste automatizado |
| Saída do `doctor` | Fechada por medição; sem teste automatizado |
| Gravação de `health` no emulador | Fechada por medição manual; fora de escopo para teste automatizado |
| `503` literal | Aberta: precisa de um executor real indisponível |
| Launchd depois de reboot | Aberta (🔒) |
| Cabeçalho "Runners: 1 online" conta runner "Não pronto" como online | Aberta; fora do corte da spec (decisão D10 do plano) |

## Validação visual

Feita em claro, escuro e 390 px. Estados percorridos: "Não pronto", "Pronto" com login interativo, runner antigo, aviso sem data e `gh` ausente. Os 12 prints ficam em `e2e/` e são ignorados pelo git; a evidência que vale é o texto acima.

O `agent-board-upload` falhou nas três tentativas com `STORAGE_NOT_CONFIGURED`, então nenhum print chegou ao card.

O daemon do `agent-browser` na sessão `default` foi compartilhado com outro agente e a aba foi parar na pilha de outra porta. A passada foi refeita na sessão própria `rhcqa`.

## Ambiente

- Portas da pilha: app 56803, API 56804, Auth 56805, Firestore 56806, Storage 56808. Também reservadas: 56807, 56809 e 56810.
- `pnpm stack:down` liberou as oito portas (cinco conferidas com `curl`).
- Estado de dev alterado só no emulador (conta de teste, board, runner e uma run de `/analyze`), descartado com o `stack:down`.

## Follow-ups

- Medir o `503 RUN_EXECUTOR_UNAVAILABLE` com executor real indisponível.
- Conferir o launchd depois de um reboot.
- Decidir se o cabeçalho "Runners: N online" deve excluir runner "Não pronto".
- Corrigir o `agent-board-upload` sem storage configurado no emulador, se se quiser prints no card nesse ambiente.
