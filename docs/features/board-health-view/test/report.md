# Relatório de teste: Cards sem movimento na página Números

Data: 2026-12-23. Branch `feat/board-health-view`. Nenhum código de produção mudou nesta etapa.

`B` abaixo é `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

## Resultado

Aprovado. Sem defeito bloqueante. Há um defeito médio de layout e um baixo na URL, descritos abaixo. Dois critérios ficaram 🔒 (ver `criterios-aceite.md`).

## Cobertura

Testes criados ou ampliados:

- `apps/app/__tests__/stalledCardGroups.test.ts`: execução promovida que nenhum runner pegou cai em "Na fila" (a fixture `activeRun` passou a aceitar `waiting_runner`).
- `apps/app/__tests__/listBoardCardsPending.test.tsx` (novo): `useListBoardCards` devolve `isPending` enquanto a sessão não está pronta.

| Comando | Resultado |
|---|---|
| `pnpm turbo run test --continue` (sem carga da pilha) | 13 de 13 tarefas; app 2195, api 2761, kanban-contract 974, runner 466, auth 211, design-system 176, security 65, shared 51, analytics 41, e2e (unit) 40, next-config 34, internationalization 33, sdk 16 |
| `test:emulator`, via `pnpm stack:run` com JDK 21 | 221 testes passam |
| `pnpm --filter app typecheck` | passa |
| `pnpm check` | 1739 arquivos, sem erro |

As duas rodadas completas feitas com a pilha e o navegador de pé falharam por tempo esgotado: `kitApply` no contrato (5 s), `cardRuns` no app e a inicialização de um worker no design-system. Os três arquivos ficam fora do diff e tudo passou na rodada sem carga. O cache do turbo estava em 9 de 13 nessa rodada.

`pnpm e2e` não foi rodado. Nenhum dos fluxos do Playwright passa pela página Números, e o prazo da execução não comportava.

`apiErrorCodes` roda dentro da suíte da api; o diff não cria `error.code`.

## Itens de "Verificar no `/test`"

| Item | Veredito | O que foi medido |
|---|---|---|
| 1. Espera do limite do Claude em "Na fila" | confirmado | `running` + `waiting_runner` + `notBefore` em 2 dias saiu em "Na fila"; `phase: "running"` saiu em "Rodando" |
| 2. Trocar o limite sem requisição | confirmado | mesmo documento, sem pedido de métricas nem de página; só o polling incremental de cards, de 1 s nesta pilha |
| 3. Período e limite juntos | confirmado devagar, derrubado em cliques seguidos | período e, 30 ms depois, limite: a troca de período se perde. Limite e depois período: os dois ficam |
| 4. Abrir o card e voltar | confirmado | volta com `?period=30&stalled=7` |
| 5. Erro só na seção e sem piscar o vazio | confirmado | 2 tentativas, métricas visíveis, esqueleto durante o atraso de 4 s |
| 6. `updatedAt` recente não tira da lista | confirmado | card em Aguardando PR segue "há 6 dias" |
| 7. Temas, larguras, teclado | confirmado, com o defeito médio abaixo | ver critério de tema e tamanho |

Do "a verificar" do handoff: `useSearchParams` acompanha o `replaceState` no Next real (botão marcado e lista mudaram), confirmado. O link do título mede 20 px de altura, como o handoff estimou; as linhas têm espaço suficiente para o critério de espaçamento da WCAG 2.5.8.

## Defeitos

- **Médio.** `B/(components)/StalledCards.tsx:162`: o bloco de coluna e idade é `shrink-0`. Com coluna de 75 caracteres a 640 px, o título fica com 27 x 900 px. A 1280 e a 360 px não acontece, e com 23 ou 35 caracteres o título continua legível. Correção provável: trocar `shrink-0` por `min-w-0` com largura máxima a partir de `sm`.
- **Baixo.** `B/(pages)/[id]/metrics/BoardMetricsClient.tsx:144`: `changeStalledDays` monta a URL com o `searchParams` anterior enquanto a navegação do período está em andamento, e a troca de período se perde. A janela é o tempo da navegação; basta clicar de novo.

## Lacunas herdadas do review

| Lacuna | Veredito |
|---|---|
| Teste de `groupStalledCards` para `waiting_runner` | fechada |
| Teste de `useListBoardCards` com `isPending` | fechada |
| Resposta sem executor e escalada por checks não contam como movimento | aberta, aceita pela spec (sem mudança na API) |
| Mensagem de erro não anunciada por leitor de tela | aberta, fora de escopo (`LoadErrorState` é comum) |

Lacunas que continuam: efeito de um merge real sobre `behindBy`, card saindo da lista com etapa disparada ao vivo e visão do papel de leitura.

## Decisões de custo de teste

Nenhum teste novo que precise de emulador ou navegador. O diff não toca API, regra do Firestore nem consulta; o contrato e o agrupamento já têm testes puros, e os dois buracos fecharam com testes em memória.

## Evidências

Observadas no navegador, com dados semeados no emulador e gravação direta no Firestore:

- Limite 3: "7 cards sem movimento há 3 dias ou mais." Limite 1: 9. Limite 7: 2. Limite 14: 1.
- Contraste (claro / escuro): descrição e metadados 7,48 / 5,76; opção inativa 6,46 / 5,36; título 16,94 / 17,2.
- Seletor: 28 px de altura no desktop, 40 px até 640 px. Foco visível nos links (anel de 2 px) e `:focus-visible` no seletor.
- `agent-browser errors` sem erro de página no trecho final (nomes longos e teclado).

Capturas em `test/e2e/` (ignoradas pelo git). Cinco foram enviadas ao board: Números em claro e escuro, celular em claro e escuro, e o erro na seção.

## Qualidade visual (Impeccable)

Notas do `audit`, dadas sobre a tela renderizada e o código: acessibilidade 3, performance 3, theming 4, responsivo 3, anti-padrões 4. O `detect` rodou só por regex no `.tsx`, sem regras que precisam da página, e não serve como laudo limpo.

- Médio: título espremido com nome de coluna muito longo (`StalledCards.tsx:162`), nos dois temas.
- Baixo: links de título com 20 px de altura (`StalledCards.tsx`, lista).
- Baixo: erro da seção sem `role`, então o leitor de tela não anuncia.

O playbook `critique` não foi percorrido item a item. Na leitura das capturas, a seção segue as peças da própria página (mesmo seletor, mesmos títulos) e cabe no modo Operate: lista densa, grupos com contagem, um controle.

## Ambiente do e2e

Pilha própria nas portas 63468 (app), 63469 (api) e 63470 a 63475 (emuladores). `pnpm stack:down` confirmou as oito liberadas. A porta 47613, usada para ligar o `agent-browser` a um Chromium aberto por script (o popup de login não fecha no `agent-browser`), também foi liberada.

Estado de dev alterado: só no emulador, descartado com a pilha. Conta usada: `qa-board-health@example.com`, criada no emulador; nenhuma conta em projeto real.

## Trabalho que vale virar tarefa

- Contar resposta sem disparo e escalada por checks como movimento, o que pede um instante novo gravado pela API (`packages/kanban-contract/src/stalledCards.ts`).
- `kitApply.test.ts` estoura os 5 s quando a máquina está carregada.
