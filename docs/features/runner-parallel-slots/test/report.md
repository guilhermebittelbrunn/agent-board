# Relatório de teste — runner-parallel-slots

Branch `feat/runner-parallel-slots`. Resultado: **aprovado**, sem defeito de código. Os critérios estão em
[`criterios-aceite.md`](criterios-aceite.md).

## Verificação dos itens herdados do `/review`

| # | Item | Veredito | Como foi medido |
|---|------|----------|-----------------|
| 1 | Duas etapas de cards diferentes ao mesmo tempo | Confirmado | `agent-board-runner start --slots 2` real, com `--repo-base file://`, agente de teste e API fake. Dois worktrees simultâneos e commit nas três branches. |
| 2 | Terceiro card espera vaga | Confirmado | Com as duas vagas cheias, o contador de `claim` ficou parado por 5 s. |
| 3 | Ctrl+C com duas etapas | Confirmado, menos o 2º Ctrl+C | `SIGTERM` e `SIGINT` geraram 2× `failed/interrupted` e 2× `finish`, worktrees vazios, nenhum agente vivo, saída 0. O 2º Ctrl+C ao vivo ficou 🔒: o runner já tinha saído; só o `supervisor.test.ts` cobre. |
| 4 | Mesma branch em sequência | Confirmado | Três jobs na mesma branch terminaram `exited`, sem "already checked out". |
| 5 | `service install --slots 2` | 🔒 parcial | Geração de plist/unit coberta por testes; a instalação real alteraria o launchd da máquina. |
| 6 | Emulador | Confirmado | `runnerClaim` (9 testes) e `runnerLost` (4) passam. |
| 7 | Documento legado sem `currentRunIds` | Confirmado, com ressalva | Teste novo no emulador: o legado segue ocupado e o primeiro `claim` grava `currentRunIds`. A contagem de escritas do 2º poll só tem teste com fake. |
| 8 | UI em claro, escuro e 375 px | Confirmado | Ver "Validação no browser". |
| 9 | Duas pilhas em worktrees diferentes | 🔒 | Só há um worktree nesta máquina. A pilha deste worktree usou portas próprias e as liberou. |

## Testes

| Suíte | Resultado |
|-------|-----------|
| runner | 26 arquivos, 349 testes (2 novos) |
| api | 152 arquivos, 2025 testes (1 novo) |
| api `apiErrorCodes` | 2 testes |
| app | 179 arquivos, 1506 testes |
| `@repo/kanban-contract` | 28 arquivos, 517 testes |
| `@repo/internationalization` | 4 arquivos, 33 testes |
| api `test:emulator` | 14 arquivos, 189 testes (1 novo) |
| `pnpm test` na raiz | 14 de 14 tarefas, sem cache e sem `--force`, 1m59 |

Typecheck de runner, api, app, kanban-contract, sdk e internationalization sem erro; `pnpm check` limpo.

### Testes criados

- `apps/runner/__tests__/leftovers.test.ts` e `runJob.test.ts`: run viva sem pid file fora da limpeza; sinal já abortado sai antes de clonar.
- `apps/api/__tests__/runnerClaimTransaction.test.ts`: `finishRun` com dois ids.
- `apps/api/__tests__/runnerClaim.emulator.test.ts`: documento real sem `currentRunIds`. Roda no emulador porque o objeto do teste é o documento persistido.

### Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| `runJob` com duas runs no mesmo clone | Fechada na prática (runner real); sem teste automatizado |
| Remoção de worktree dentro do `withRepoLock` | Aberta como teste; efeito visto ao vivo |
| `installService` com `slots > 1` ponta a ponta | Aberta, 🔒 |
| `leftovers`: run viva sem pid file | Fechada |
| `runJob`: sinal já abortado | Fechada |
| `finishRun` com dois ids | Fechada |
| 2º Ctrl+C com várias vagas | Aberta, 🔒 |

## Validação no browser

Pilha própria via `pnpm stack:up`: app 58948, api 58949, auth 58950, firestore 58951 (websocket 58952),
storage 58953, hub 58954, logging 58955. O `pnpm stack:down` liberou 58948–58955 (saída 0, `lsof` sem ouvinte).
Sem `pkill`. Prints 01–11 em `test/e2e/` (descartados pelo `.gitignore`); 8 foram enviados ao card.

- **Minhas credenciais:** runner de 3 vagas mostra "2 de 3 vagas ocupadas", com a coluna quando a run é do
  board atual e a chave da etapa quando é de outro. Runner ocioso: "0 de 2 vagas ocupadas" e "Sem etapa em
  andamento". Runner de 1 vaga: só a linha da run, sem linha de vagas.
- **Navbar:** "3 online · 2 em uso"; o popover do runner de 3 vagas traz um link por run.
- **Novo ciclo, "Até 2":** sem aviso com runners de 3 e 2 vagas online. Com só o runner de 1 vaga, aviso
  citando `--slots 2` e "Agora você tem 1". `CYCLE_RUNNERS_UNAVAILABLE` da API só foi medido por teste de
  rota, porque o board de teste não tinha tarefa pronta.
- Legível em claro, escuro e 375 px.

## Qualidade visual

`impeccable` aplicado só pelos critérios de `critique` e `audit`, sem rodar `impeccable detect`; não há nota 0–4.

- **Médio (corrigido nesta etapa):** o passo "Mais de uma etapa ao mesmo tempo" da página de credenciais
  mandava gerar outro código e abrir um segundo terminal, contradizendo a introdução (`--slots`). Texto
  reescrito em `packages/internationalization/translations/apps/app/pages/common/boards.ts`.
- **Baixo:** em 375 px a página tem 456 px de largura por causa do botão "Primeira vez nesta máquina?
  Pré-requisitos e instalação". Já existia e não está no diff.
- **Baixo:** o resumo do popover conta runners, não vagas.
- **Baixo:** a `key` das runs na lista é `cardId || boardId`.

## Ambiente

Dev alterado: só o emulador efêmero e o harness em `/tmp/slots-harness`, descartável. Nenhuma conta nova para
`docs/PRE-PRODUCTION.md`. Os arquivos não rastreados `apps/api/AGENTS.md` e `apps/app/AGENTS.md` já estavam
no working tree e não entram neste commit.
