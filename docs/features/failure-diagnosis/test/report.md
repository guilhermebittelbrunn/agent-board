# Relatório de teste: falha da etapa explicada

Branch `feat/failure-diagnosis`, 2026-12-23. O código de produção não mudou nesta etapa; entraram só testes.

**Resultado:** 16 dos 17 critérios passam. "Sem registro, sem promessa" falha num caso que o plano (seção 12) e a revisão já tinham aceitado: execução que morre antes de a sessão abrir.

`boards/` abaixo é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## Erro real da CLI

Medido com `claude` 2.1.356, `-p --output-format stream-json --verbose`, num diretório temporário vazio e com `CLAUDE_CONFIG_DIR` próprio. Uma chave inválida e um servidor local no lugar da API forçaram os erros, sem consumir a assinatura.

| Situação forçada | `error` da mensagem `assistant` | Causa no board |
|------------------|---------------------------------|----------------|
| chave inválida (401) | `authentication_failed` | Login do Claude recusado |
| sem login | `authentication_failed` | Login do Claude recusado |
| 500 | `server_error` | Serviço do Claude indisponível |
| 529 | `server_error` | Serviço do Claude indisponível |
| conexão recusada | `server_error` | Serviço do Claude indisponível |
| `stop_reason: max_tokens` repetido | `max_output_tokens` | Resposta passou do limite |
| 429 | `rate_limit` | Erro do Claude Code (se o runner não reconhecer limite de uso) |
| 404 de modelo | `model_not_found` | Erro do Claude Code |
| erro de cobrança (400) | `billing_error` | Erro do Claude Code |
| outro 400 | `unknown` | Erro do Claude Code, frase sem o código |

Em todos, o `result` veio com `subtype: "success"` e `is_error: true`, e o processo saiu com código 1. A leitura do plano está confirmada.

## Verificar no `/test`

| Item | Veredito |
|------|----------|
| 1. Erro real da CLI | **Confirmado** (tabela acima). O `STUB_CLI_ERROR` num runner ligado ao board não rodou; o caminho runner, API e Firestore está coberto só por testes unitários |
| 2. Comentário preservado | **Confirmado** no painel, no modal e na página do card: texto intacto e foco no item |
| 3. Registro pelos outros caminhos | **Confirmado** em quadro, painel, modal, página do card, 390 px e URL direta. Trocar de aba ou fechar o item tira o `?run=`, e o clique seguinte reabre. Voltar fecha o painel; Avançar reabre o card na aba Tarefa, sem o `?run=`. `build && start` **não verificado** |
| 4. Foco ao abrir o painel | **Confirmado** com e sem cache |
| 5. Abas e itens à mão | **Confirmado** |
| 6. Falha antes da sessão | **Confirmado o problema**: a faixa destaca "Ver registro da sessão" e a aba responde "Nenhum registro para esta execução." |
| 7. Outra pessoa e leitor | **Confirmado** no quadro |
| 8. Limite de turnos | **Confirmado**: "Continuar" em destaque; com uma continuação feita, desabilitado e o registro em destaque |
| 9. Destinos | **Confirmado**: `?section=runners`, `scheduled` e `stages` abrem a seção certa |
| 10. Aparência | **Confirmado**, com os números em "Qualidade visual". O clique no link de um card arrastável navega sem arrastar |

Do handoff, `useSearchParams` em `build && start` segue **não verificado**. Os outros itens estão na tabela.

## Critérios de aceite

| Critério | Status | Meio |
|----------|--------|------|
| Todo motivo de fim tem causa, texto e ação | PASS | unit (contrato 988) e typecheck |
| Código desconhecido da CLI não quebra nada | PASS | unit, rota e e2e manual (`quantum_flux_error`) |
| Faixa no card falho | PASS | e2e manual; estados sem faixa só por unit |
| Falha que rodar de novo não resolve | PASS | e2e manual |
| Ação externa leva à tela certa | PASS | e2e manual |
| Limite de turnos | PASS | e2e manual e unit (sem sessão guardada, prazo vencido). "Continuar" não foi clicado |
| Falha de outra pessoa | PASS | e2e manual e unit |
| Só leitura | PASS | e2e manual |
| Registro da sessão | PASS | e2e manual e unit |
| Sem registro, sem promessa | **FALHOU** | e2e manual. Nuvem, executor de teste e 30 dias passam; "nunca abriu" não |
| Mesma causa na lista de execuções | PASS | e2e manual e unit |
| Erro da CLI separado de etapa reprovada | PASS | unit e rota. Sem execução ponta a ponta com runner |
| O campo não muda decisões do board | PASS | unit e rota |
| Versões misturadas | PASS | unit do schema e do mapper; não houve teste com binários antigos |
| Sem leitura extra no Firestore | PASS | `cardReadBudget.test.ts` sem edição |
| Tema, celular e teclado | PASS | e2e manual |

## Defeito aberto

**Média.** `boards/(components)/cardFailure.ts:31` (`mayHaveSessionLog`). Clone, worktree ou instalação que falham antes de a sessão abrir terminam como `agent` com `executor: "local"`, e a faixa oferece um registro que não existe.

Reprodução: card com `lastRun` `{ endReason: "agent", executor: "local" }` e nenhum documento em `runSession`; clicar em "Ver registro da sessão". A causa e o relatório continuam visíveis e "Rodar de novo" funciona, por isso não bloqueia a etapa. Corrigir exige o runner informar que a sessão não abriu.

## Testes criados

Todos da faixa barata. Nenhum teste de emulador novo: o diff não tem consulta, índice nem regra.

| Arquivo | O que prova | Lacuna |
|---------|-------------|--------|
| `apps/app/__tests__/detailOverlay.test.tsx` | painel e modal não remontam quando só a busca do `href` muda | fechada |
| `apps/runner/__tests__/supervisor.test.ts` | `cliError` nulo quando o runner interrompe a sessão depois de um `result` com erro | fechada |
| `apps/app/__tests__/cardFailure.test.ts` | frase de `cliError: "unknown"` | fechada |
| `apps/app/__tests__/specDraftDetail.test.tsx` | `SpecDraftDetail` repassa `currentUserId` | fechada para o rascunho |

Sobre o repasse de `currentUserId`: em `BoardClient` o quadro mostrou a frase de outra pessoa; em `CardDetailClient` a lacuna **continua aberta**. A lacuna de foco no painel foi fechada no browser, sem teste automatizado.

## Comandos

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run typecheck` | 13/13 |
| `pnpm check` (com os testes novos) | 1736 arquivos, sem erro |
| `pnpm --filter api test apiErrorCodes` | 2/2 |
| `pnpm --filter app test` | 2191/2191 antes dos testes novos; 2195/2195 depois, via `pnpm turbo run test` |
| `pnpm --filter api test` | 2766/2766 |
| `pnpm --filter runner test` | 473/473 antes; 474/474 depois |
| `pnpm --filter @repo/kanban-contract test` | 988/988 |
| `pnpm --filter @repo/internationalization test` | 33/33 |
| `pnpm stack:run pnpm --filter api test:emulator` | 221/221 |
| `pnpm stack:run pnpm test` (root) | segunda rodada, 14/14 tasks: 13 do cache das execuções anteriores e `test:emulator` 221/221 executado de novo |

Na primeira rodada do `pnpm test` do root, três casos de `apps/api/__tests__/storageUpload.emulator.test.ts` falharam ("An unexpected error has occurred") enquanto as outras suítes rodavam em paralelo. A suíte de emulador sozinha passou 221/221 em seguida. O diff não toca em Storage.

`pnpm e2e` não rodou.

## Qualidade visual (Impeccable)

Notas pela rubrica de `reference/audit.md`, atribuídas na passada do `agent-browser`. `critique.md`, `detect` e `sloplint` não rodaram.

| Dimensão | Nota |
|----------|------|
| Acessibilidade | 3 |
| Performance | não medida |
| Theming | 4 |
| Responsivo | 3 |
| Integridade | 3 |

Contraste sobre a faixa: título 15,3 a 16,3; frase 5,2 a 5,5 no claro e 6,7 a 7,1 no escuro; botão em destaque 15,9 a 16,4. Em 390 px a página não rola na horizontal (`scrollWidth` 390) e os botões quebram linha. O foco por teclado no link mostra anel (`:focus-visible`) e o nome acessível é "Ver registro da sessão: {título}".

Achados baixos, sem bloqueio:

- Botões da faixa têm 28 px de altura no celular. É o tamanho `sm` do design system.
- No cabeçalho do card, com frase curta, a faixa fica estreita (perto de 190 px) ao lado do título, apesar do `md:max-w-md` (`boards/(components)/CardRunControls.tsx`).
- Para o leitor, a frase do limite de turnos fala em "Continuar retoma a sessão" sem existir o botão (`boards/(components)/cardRunReason.ts`, `continueReason`).

## Evidências

Observado em `http://localhost:49936`, com os dados do exemplo e contas do emulador:

- Onze cards falhos no quadro. Exemplos de título e destaque: "Sem credencial" com "Ver tarefas agendadas"; "Runner desatualizado" com "Ver meus runners"; "Serviço do Claude indisponível" com "Rodar de novo"; "Sandbox indisponível" com "Ver configuração do board"; "Motivo não registrado" com "Ver registro da sessão".
- "Rodar de novo" abre a confirmação "Rodar Revisando de novo?"; cancelar mantém a faixa.
- Prints em `test/e2e/` (ignorados pelo git). Doze foram para o card. Três da primeira leva saíram com o rótulo errado ("Card no limite de turnos, tema claro", "Card falho no celular, tema claro" e "Quadro no celular, tema claro" são telas escuras, porque a troca de tema falhou em 390 px). Os dois do celular foram reenviados com "(refeito)"; o do limite ficou, e não coube outro envio.

## Ambiente

Pilha do `stack:up` nas portas 49936 a 49943, derrubada com `stack:down` (todas liberadas). As rodadas de `stack:run` reservam e liberam as próprias portas. Os dados criados viviam só nos emuladores. Nenhuma conta em projeto real.

## O que falta

- `build && start` com `?run=` na URL.
- Falha real com um runner ligado ao board (ou o stub com `STUB_CLI_ERROR`), até ver o card.
- `pnpm e2e`, que roda no CI.
- Depois do merge, atualizar o runner em cada máquina (`pnpm --filter runner install-bin`).
