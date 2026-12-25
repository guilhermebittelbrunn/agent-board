# Revisão: falha da etapa explicada

Diff revisado: `origin/main...HEAD`, 52 arquivos. `boards/` abaixo é
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

Nenhum achado bloqueante e nada a reimplementar. Dos seis achados, três foram corrigidos e três ficaram
registrados.

## Branch

`feat/failure-diagnosis`, criada pelo board e reutilizada. O nome passa no regex de
[`git-commits.md`](../../../../.claude/rules/git-commits.md) (`branch OK`).

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🟡 | `boards/(components)/DetailOverlay.tsx:140` | A `key` do corpo do painel era o `href` inteiro. Clicar em "Ver registro da sessão" com o painel aberto acrescenta `?run=`, muda a `key` e remonta o card. Um comentário digitado e não enviado se perdia (o formulário de `CardTimeline.tsx:90` guarda o texto em estado local). | Corrigido: a `key` é só o caminho |
| 🟡 | `apps/runner/src/supervisor.ts:114` | `cliError` também valia com `exit: "error"`, que só acontece quando o próprio runner interrompe a sessão (disco cheio, runner revogado) ou quando o processo não abre. Se a CLI escrevesse um `result` com `error_during_execution` ao receber o SIGTERM, o card culparia o Claude Code por uma falha da máquina. | Corrigido: só com `exited` |
| 🟡 | `boards/(components)/cardFailure.ts:31` | Clone, worktree ou instalação que falham antes de a sessão abrir terminam como `agent`, com `executor: "local"`. A faixa destaca "Ver registro da sessão" e a aba responde "Nenhum registro para esta execução". Contraria o critério "Sem registro, sem promessa", que inclui a execução que nunca abriu. | Aberto, ver Decisões |
| 🟢 | `boards/(components)/cardRunReason.ts:112` | Resultado com erro sem nome chega como `unknown`, e a frase saía "encerrou a sessão com o erro unknown". | Corrigido com a chave `claudeErrorUnnamed` |
| 🟢 | `boards/(components)/cardFailure.ts:94` | Etapa retirada do `board.yml` enquanto rodava: o card fica `failed` mesmo com resultado `success` (`planUnknownStage`, `decide.ts:691`), e a faixa de erro ganha o título "Concluída". | Registrado; caso raro |
| 🟢 | `boards/(components)/DetailOverlay.tsx:131` | "Página inteira" usa o `href` guardado no painel. Se a pessoa já trocou de aba, a página volta a abrir a execução do link. | Registrado |

## Corte da spec

| Item | Situação |
|------|----------|
| `describeFailure` com todos os motivos e caso padrão | Atendido. `Record<FailureCause, …>` quebra o `typecheck` e `failure.test.ts` percorre `RUN_END_REASONS` |
| Faixa com causa e ação em destaque; "Rodar de novo" com peso menor | Atendido por leitura. `no_credential`, `runner_outdated` e `turn_limit` não sugerem `rerun` |
| Mesma causa na linha do tempo das execuções | Atendido: faixa e lista chamam `runOutcomeLabel` |
| API guarda o erro da CLI | Atendido, com desvio registrado no plano: guarda `cliError`, porque o `subtype` cru viria `success` nos erros de API |
| Textos no dicionário | Atendido |

## Correções aplicadas

- `boards/(components)/DetailOverlay.tsx`: `key={pathOfHref(overlay.href)}`. O `?run=` chega ao card por
  `useSearchParams`, sem precisar remontar.
- `apps/runner/src/supervisor.ts`: `closing` devolve `null` para qualquer saída diferente de `exited`.
- `boards/(components)/cardRunReason.ts` e `translations/apps/app/pages/common/boards.ts`: frase própria para o erro
  sem nome: "O Claude Code encerrou a sessão com um erro que ele não identificou. Veja o registro antes de rodar de
  novo."

## Raio de impacto

- Runner antigo com API nova: sem `cliError`, a causa é `stage_failed`. Runner novo com API antiga: o schema não é
  estrito e descarta a chave.
- Card antigo no Firestore: `executor` e `triggeredBy` ficam `undefined`, a faixa trata a falha como da própria pessoa
  e pode oferecer o registro. `lastRunOf` grava `null`, nunca `undefined`, inclusive em `stopOnCard`.
- `CardRunDTO.cliError` é obrigatório; o `typecheck` dos 13 workspaces confirma que nenhum consumidor ficou para trás.
- `runs.endReason.agent` continua em uso nos números do fluxo (`flowMetricsRows.ts:74`).
- Descoberta, auditoria e preparo também recebem `cliError` do runner e o ignoram. Está fora do corte.
- `DetailOverlay` também mostra ciclo e descoberta. Os caminhos deles são diferentes entre si, então trocar de item
  continua remontando o corpo.

## Segurança

Leitura do contrato dos agentes, do runner e das ações sugeridas. Nenhuma fronteira violada.

- `cliError` aceita `a-z`, `0-9` e `_` até 64 caracteres. Fora disso é descartado, sem recusar a etapa. O texto da
  mensagem da CLI não sai da máquina por esse campo.
- O token da execução permite que um agente mande `runnerExit` e `cliError`. O efeito é só a frase do próprio card: o
  campo não entra em repetição, transição nem trava de runner.
- `triggeredBy` leva id e login a quem vê o board. `requestedBy` já expõe os dois. Sem e-mail.
- Os destinos dos botões são rotas fixas, e o `runId` vai codificado. Rodar de novo e continuar seguem conferidos na
  API.

## Interface e movimento

Pela leitura, a faixa cumpre as guidelines: link para navegar, botão para agir, foco visível do design system, nome
acessível que começa pelo texto visível, quebra de palavra longa. O diff não acrescenta animação.

## Verificar no `/test`

1. **Erro real da CLI.** É a afirmação de maior risco: a leitura de `error` e `is_error` veio da documentação. Rodar
   `claude -p --output-format stream-json` com credencial inválida num ambiente de teste e conferir os dois campos e o
   código de saída. Depois, o runner com `STUB_CLI_ERROR` em `server_error`, `authentication_failed`, `unknown` e um
   código inventado.
2. **Comentário preservado.** Painel aberto num card falho, texto digitado no comentário, clique em "Ver registro da
   sessão": a aba Execuções abre na execução certa, o item recebe foco e o texto continua lá. Repetir no modo modal.
3. **Registro pelos outros caminhos.** Quadro, página do card, modo página e celular; Voltar e Avançar depois. Trocar
   de aba e clicar de novo. Abrir `?run=` direto pela URL, inclusive em `build && start`.
4. **Foco ao abrir o painel.** Com as execuções em cache e sem cache, o foco termina no item. Pela leitura o painel
   não o toma de volta.
5. **Abas e itens à mão.** Abrir, fechar e trocar sem `?run=`.
6. **Falha antes da sessão.** `environment.install` que falha: registrar o que a faixa oferece e o que a aba mostra.
7. **Outra pessoa e leitor.** Membro que não disparou vê o login e nenhum destaque; leitor vê a causa e o registro.
8. **Limite de turnos.** "Continuar" em destaque; depois de uma continuação, desabilitado, com o registro em destaque.
9. **Destinos.** Runners, Tarefas agendadas e Etapas abrem na seção certa da Configuração.
10. **Aparência.** Contraste da frase sobre `destructive/5` nos dois temas; três botões na coluna do quadro e em
    390 px; clicar no link de um card arrastável sem iniciar arraste.

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| Repasse de `currentUserId` em `BoardClient`, `CardDetailClient` e `SpecDraftDetail` (do handoff) | aberta |
| Foco dentro do painel (do handoff) | aberta, item 4 |
| `DetailOverlay` não remonta quando só a busca do `href` muda | aberta, nasceu da correção |
| `cliError` nulo quando o runner interrompe a sessão depois de um `result` com erro | aberta, nasceu da correção |
| Frase de `cliError: "unknown"` | aberta, nasceu da correção |

## Decisões

| Decisão | Regra | Produto |
|---------|-------|---------|
| Frase própria para o erro sem nome | `spec` (causa em linguagem simples) | sim |
| `cliError` só com `exited` no runner; a API continua aceitando `error` | `least_impact` | não |
| Painel não remonta quando só a busca muda | `least_impact` | não |
| Deixar aberta a falha antes da sessão: distinguir exige um dado novo do runner até o `lastRun`. O plano já aceitava o risco (seção 12), e o relatório na linha do tempo traz o motivo | `least_impact` | sim |

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm check` | 1736 arquivos, sem erro |
| `pnpm turbo run typecheck` | 13/13 |
| `pnpm --filter api test apiErrorCodes` | 2/2 |

Rodados depois das correções. O orquestrador da revisão também rodou a suíte Vitest sobre elas: `api` 2766 testes,
`app` 2191, `runner` 473, `@repo/kanban-contract` 988 e os demais pacotes, sem falha. O `test:emulator` não rodou.

## Pendência fora do código

Atualizar o runner em cada máquina depois do merge (`pnpm --filter runner install-bin`).

## Plano de commits

1. `fix(runner): blame the CLI only for sessions it ended itself`
   - `apps/runner/src/supervisor.ts`
2. `fix(internationalization): add a phrase for an unnamed Claude Code error`
   - `packages/internationalization/translations/apps/app/pages/common/boards.ts`
3. `fix(app): explain an unnamed Claude Code error in plain words`
   - `boards/(components)/cardRunReason.ts`
4. `fix(app): keep the open card mounted when a run is linked`
   - `boards/(components)/DetailOverlay.tsx`
5. `docs(features): failure-diagnosis`
   - `docs/features/failure-diagnosis/review/review.md`
   - `docs/features/failure-diagnosis/STATE.md`

## Commits realizados

- `d254ddca` fix(runner): blame the CLI only for sessions it ended itself
- `e654d1f4` fix(internationalization): add a phrase for an unnamed Claude Code error
- `97f747aa` fix(app): explain an unnamed Claude Code error in plain words
- `590e3e97` fix(app): keep the open card mounted when a run is linked

O commit deste arquivo fecha a lista. A branch vai para `origin/feat/failure-diagnosis` no fim da etapa.
