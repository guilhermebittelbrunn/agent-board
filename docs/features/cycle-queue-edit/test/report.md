# Relatório de teste: tirar e reordenar tarefas de um ciclo em andamento

Branch `feat/cycle-queue-edit`, 2026-12-24. Resultado: passou. Não achei defeito no código da tarefa.

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm test` (raiz, sem `--force`, com JDK 21, dentro de `pnpm stack:run`), antes da validação em tela | 14 tasks, 0 do cache, saída 0 |
| `pnpm test` (raiz), repetido no fim | 14 tasks, 12 do cache, saída 0 |
| api / emulador / app | 2775 / 224 / 2190 passando |
| kanban-contract / internationalization / runner / sdk | 975 / 33 / 466 / 16 passando |
| `pnpm --filter api test apiErrorCodes` | 2 passando |
| `pnpm --filter api typecheck`, `pnpm --filter app typecheck` | sem erro |
| `pnpm check` | 1733 arquivos, nada a corrigir |
| `pnpm stack:run pnpm e2e` | 25 passando em 2,1 min |

Testes criados:

- `boardCyclesRoutes.test.ts`: ciclo de outro board responde 404 `CYCLE_NOT_FOUND` sem escrever.
- `orchestratorRuns.emulator.test.ts`: cada recusa de `editQueue` no repositório real, o corte em 20 mudanças e, à parte,
  a retirada disputando com o avanço em 8 rodadas.
- `cycleDetailClient.test.tsx`: o clique em mover com a edição anterior em voo não envia nada.

A corrida depende de tempo. Na primeira execução saíram 4 rodadas com a tarefa tirada e 4 com `CYCLE_ITEM_STARTED`; na
segunda, 1 e 7. As asserções valem para os dois desfechos, mas uma execução específica pode não passar pelos dois.

### Decisões de custo

A corrida, as recusas do repositório e o corte em 20 foram para o emulador porque o que se prova é a transação e o
código do `cycle.repository`, que o repositório em memória do teste de rota reimplementa. O resto ficou em unitário.
Contrato, mapper, detalhe, aviso, agenda, hooks e tela já tinham cobertura do `/develop` e do `/review`.

### Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| Edição e avanço em paralelo | Fechada (emulador) |
| Recusas de `editQueue` no repositório real | Fechada (emulador) |
| Ciclo de outro board em `POST …/queue` | Fechada (rota e emulador) |
| Corte em `MAX_CYCLE_QUEUE_CHANGES` | Fechada (emulador) |
| Clique em mover com a edição anterior em voo | Fechada (componente) |
| Foco ao cancelar sem o botão de origem | Já fechada no `/review`; confirmada no Chromium |

## Verificar no `/test`

| # | Item | Veredito | O que medi |
|---|------|----------|------------|
| 1 | Selo longo em 390 e 360 px | Confirmado | Login de 39 caracteres: primeira coluna com 160 px, selo em três linhas, sem estouro da célula nem da página; o último botão termina em 300 px |
| 2 | Edição e avanço ao mesmo tempo | Confirmado | Nenhuma rodada deixou a tarefa tirada com execução |
| 3 | Última pendente com ciclo pausado | Confirmado | "Concluído", um aviso "0 de 1 tarefas concluídas" com cinco tiradas, próximo ciclo rodando |
| 4 | Card tirado noutro ciclo | Confirmado | Com o ciclo novo rodando, o antigo mostrou "Tirada por" e traços, sem atividade do novo; os selos em Tarefas apontavam para o ciclo certo |
| 5 | Foco ao mover | Confirmado | `activeElement` continuou em "Subir/Descer Tema escuro", inclusive nas pontas |
| 6 | Foco ao tirar e cancelar, página e painel | Confirmado | Cancelar devolve ao botão (o tooltip "Tirar do ciclo" abre); tirar leva ao `h2` "Andamento"; o painel lateral segue aberto |
| 7 | Cancelar depois que a tarefa começou | Confirmado | Esperei 18 s com o diálogo aberto; ao cancelar, foco em "Andamento" |
| 8 | Tela velha | Confirmado | Texto de `CYCLE_ORDER_CHANGED` e tabela atualizada. Troquei a ordem direto no Firestore do emulador: com duas abas, a segunda releu ao ganhar foco antes do clique |
| 9 | Alvos de toque | Confirmado | Com `pointer: coarse` emulado, áreas de 40 px em x 180–220, 220–260 e 260–300, sem cruzar |
| 10 | Contraste da linha tirada | Confirmado | Claro: título 6,00:1, selo 5,36:1. Escuro: título 7,08:1, selo 6,46:1 |
| 11 | Cliques seguidos em "Subir" | Confirmado | Três cliques moveram uma posição, sem recusa |
| 12 | Atividade | Confirmado | As mudanças entraram entre as entradas de `/review` pelo horário |
| 13 | Papel | Confirmado, com código diferente | `viewer` sem coluna e sem botão; `POST` direto respondeu 403 `BOARD_ROLE_INSUFFICIENT`, não `BOARD_FORBIDDEN` como o review e o plano diziam |

Os seis pontos da seção "A verificar" do handoff estão nos itens 5, 6, 9, 10, 12 e 11.

## Critérios de aceite

| Critério | Status | Meio |
|----------|--------|------|
| Ações só nas tarefas pendentes | ✅ | componente, tela |
| Subir e descer trocam só entre pendentes | ✅ | contrato, rota, tela |
| Cliques seguidos não geram recusa | ✅ | componente, tela |
| Confirmação antes de tirar | ✅ | componente, tela |
| Aviso de dependência | ✅ | componente, tela |
| Estado da tarefa tirada | ✅ | mapper, componente, tela |
| Card livre depois de tirado | ✅ | rota, tela |
| Última pendente encerra o ciclo | ✅ | rota, emulador, tela |
| Recusa quando a tarefa já começou | ✅ | rota, emulador, tela |
| Recusa com a tela desatualizada | ✅ | rota, emulador, tela |
| Edição concorrendo com o avanço | ✅ | emulador |
| Recusas de escopo e de estado | ✅ | rota, emulador |
| Permissão | ✅ | rota, chamada direta na API |
| Registro na atividade | ✅ | emulador, tela |
| Foco no teclado | ✅ | componente, tela |
| Celular e temas | ✅ | tela |

O texto de cada um e o roteiro manual estão em [`criterios-aceite.md`](criterios-aceite.md).

## Validação em tela

Fiz o percurso com `agent-browser` no Chromium, em 1280 px e em 390/360 px (toque emulado por CDP), nos temas claro e
escuro, com contas criadas no emulador de Auth. Alguns estados eu forcei direto no Firestore do emulador: três cards
extras com uma dependência, tarefa começando com o diálogo aberto, vizinha trocada e o login longo.

Observado além dos itens acima:

- O ciclo passou de "6 tarefas" para "5" ao tirar a primeira, e o contador de PR foi de `0 / 6` para `0 / 5`.
- O diálogo com dependência diz "Resumo semanal do board depende dela e continua no ciclo.", dentro da descrição. O foco
  começa em "Manter no ciclo".
- Em 390 px o diálogo vai de x 16 a 374, com os dois botões empilhados.
- A lista de ciclos mostrou "1 tarefa" no ciclo concluído, e Novo ciclo ofereceu as três tarefas tiradas.
- O console do navegador só mostrou o aviso do Next sobre `scroll-behavior`; os logs da API e do app não tiveram 500.

Os prints ficam em `test/e2e/`, que o git ignora. Enviei 12 ao board.

## Qualidade visual (Impeccable)

Fiz a passada à mão, pelas dimensões de `audit` e em modo Operate, sobre as telas capturadas. Não rodei o launcher nem o
detector da skill.

| Dimensão | Nota | Base |
|----------|------|------|
| Acessibilidade | 3 | Nomes por tarefa, foco previsível, contraste acima de 4,5:1; falta retorno durante a requisição |
| Desempenho | não medido | O diff não cria animação |
| Temas | 4 | Claro e escuro pelos mesmos tokens, sem cor quebrada |
| Responsivo | 3 | Fila visível sem rolar; botões do diálogo com 32 px no celular |
| Integridade | 4 | Mesmos botão, tooltip, diálogo e tabela do restante do board |

Nenhum achado alto. Achados médios e baixos:

| Severidade | Tela e tema | Observação | Local provável |
|------------|-------------|------------|----------------|
| Baixo | Ciclo, ambos | Enquanto a mudança não responde, o clique em mover é ignorado sem sinal visual | `boards/(components)/CycleQueue.tsx:61` |
| Baixo | Diálogo em 390 px, ambos | Os botões têm 32 px de altura, o padrão do design system | `boards/(components)/RemoveCycleItemDialog.tsx` |
| Baixo | Ciclo em 390 px | Um login de 39 caracteres deixa a linha tirada alta (três linhas de selo) | `boards/(components)/CycleProgressTable.tsx:198` |

## Ambiente

- Primeira pilha: app 53300, API 53301 e emuladores de 53302 a 53307. `pnpm stack:down` liberou as oito portas.
- Segunda pilha, só para o diálogo no celular: portas 55359 a 55366, todas liberadas pelo `stack:down`.
- `pnpm stack:run` usou e liberou as próprias portas nos testes e no e2e.
- Nenhum dado fora do emulador foi criado.

## O que falta testar

- Safari, Firefox, aparelho com toque real e leitor de tela real. Medi só no Chromium com emulação.
- A busca do board com tarefa tirada não foi aberta em tela; `boardSearchItems.test.ts` cobre.
- A ordem de publicação (API antes do app) e a reversão da API com tarefa tirada em ciclo ativo dependem do ambiente
  publicado e continuam como pendências de infraestrutura.
