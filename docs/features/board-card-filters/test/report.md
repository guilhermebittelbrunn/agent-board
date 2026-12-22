# Relatório de teste: filtros do quadro (`board-card-filters`)

Branch `feat/board-card-filters` (não protegida). Etapa rodada dentro de um ciclo, sem perguntas. Sem defeito da tarefa encontrado; três pontos de UX de severidade média e baixa estão em "Qualidade visual".

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 239 arquivos, 2138 testes, passam (2135 antes dos três testes novos) |
| `pnpm --filter @repo/kanban-contract test` | 44 arquivos, 936 testes, passam |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passam |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm turbo run test` (cache do turbo, sem `--force`) | 13 de 13 tarefas verdes (inclui `api`: 204 arquivos, 2748 testes) |
| `pnpm test` (raiz) | `api:test:emulator` recusou subir: já existe um `java` escutando em 127.0.0.1:8080 (PID 29249, fora desta pilha), e a suíte exige Firestore e Storage ambos de pé ou ambos parados. É ambiente, não regressão. As demais 12 tarefas passaram. O diff não toca regras do Firestore, repositório nem `BaseRepository`, então a suíte de emulador não tem o que provar aqui |
| `pnpm exec biome check apps/app/__tests__/` | limpo |
| `apiErrorCodes` | não rodado: o diff não cria `error.code` nem toca `apiErrors` |

Antes do `turbo`, exportei `JAVA_HOME` do `openjdk@21` para a pilha subir (`java -version` seguia no 17).

### Testes criados (faixa barata, todos em jsdom/Vitest)

- `apps/app/__tests__/filterGroupedBoard.test.ts`: `sourceIndexes` guarda o índice de cada card de Tarefas antes do recorte (índices 1 e 2). Fecha a lacuna da posição real.
- `apps/app/__tests__/boardCardFilters.test.tsx`: foco vai para o gatilho "Vez" ao clicar em "Limpar filtros"; ciclo conhecido sai com o rótulo "Ciclo de {data}". Fecha as lacunas do foco e do menu de ciclo.

### Decisões de custo

- Nenhum teste da faixa cara. O filtro não toca Firestore, rules, sessão nem API; o comportamento de infra aqui é só a integração `useSearchParams` ↔ `history.replaceState`, que não se prova em jsdom e foi medida no navegador (passo e2e).
- Rotas e módulos tocados sem teste novo: `cardFilter.ts` (já coberto por `cardFilter.test.ts`, 225 linhas), `boardCardFilterParams.ts` (`boardCardFilterParams.test.ts`), `boardColumnTitle.ts` e `BoardColumn`/`BoardListView` (`boardColumnsMove.test.tsx`, `boardListView.test.tsx`). `BoardClient.tsx` continua sem teste de montagem; o comportamento foi medido no e2e.

## Verificar no `/test`

| # | Afirmação | Veredito | Medição |
|---|-----------|----------|---------|
| 1 | `?vez=voce&estado=falhou` filtra quadro e lista; alternar visão mantém | confirmado | Aberto direto: só "Card que falhou" ("Revisando 1 de 1", demais colunas "0 de N"). Alternado para Lista: mesma URL, mesma seção com 1 card |
| 2 | Marcar dois valores grava a URL sem recarregar, sem histórico novo; recarregar mantém | confirmado | Falhou e PR aberta clicados em sequência: URL `?estado=falhou%2Cpr-aberta`, `history.length` 11 antes e 11 depois, os dois marcados. Recarga manteve "Estado, 2 selecionados" e "Aguardando PR 1 de 1". Voltar foi para a entrada anterior ao quadro |
| 3 | Overlay preserva o filtro | confirmado, com efeito colateral | Em janela: abrir faz `pushState` (`history.length` +1) e a URL perde a query; o quadro atrás aparece sem filtro (sem "N de M" nem "Limpar filtros"). Esc devolveu `?estado=falhou,pr-aberta` com "2 de 16 cards"; Voltar fez o mesmo. Em modo página, Voltar também restaurou a query |
| 4 | Ciclo inclui cards na fila do ciclo | confirmado | `?ciclo=qa-cycle-a` (ciclo em andamento com dois itens `pending`): "Tarefas 2 de 3 cards", resumo "2 de 16 cards" |
| 5 | Posição real da fila em Tarefas | confirmado | Mesmo filtro: `title` "Posição 2" com texto "2" e "Posição 3" com "3" |
| 6 | Zero resultado e foco | confirmado | `?vez=voce&estado=rodando`: resumo "Nenhum card corresponde aos filtros.", "Nenhum card neste filtro." nas colunas, sem a dica de backlog vazio. "Limpar filtros" com foco e Enter: URL sem query, foco em `button[aria-label="Vez"]` |
| 7 | Menu de Tarefas sem Subir/Descer com filtro | confirmado (menu) | Com filtro: Mover para Análise, Mover para Concluído, Descartar…. Sem filtro: Mover para o topo, Subir, Descer mais os três. Executar uma movimentação filtrada não foi feito (dispararia etapa no executor falso) |
| 8 | Token inválido e ciclo inexistente | confirmado | `?estado=xyz&vez=`: "Vez", "Estado" e "Ciclo" sem contagem, sem "Limpar filtros", "Tarefas 3 cards". `?ciclo=inexistente`: "Ciclo, 1 selecionado", "Tarefas 0 de 3 cards", "Limpar filtros" |
| 9 | Claro, escuro e 360 px | confirmado | 360 px nos dois temas: `scrollWidth` 345 = `clientWidth` 345; gatilhos 44x71, 44x120, 44x80 e "Limpar filtros" 44x102; menu de Estado abriu por clique e listou os quatro itens |
| 10 | Polling tira o card do recorte | confirmado | Com `?estado=aguardando` (1 card), troquei o `state` do card para `idle` no Firestore e subi a revisão do board; em 5 s o resumo trocou para "Nenhum card corresponde aos filtros." Sem subir a revisão o poll incremental não vê a mudança (artefato da semeadura direta, não do filtro) |
| 11 | Nenhuma chamada nova à API ao filtrar | confirmado com ressalva | No log da API, a sequência de `GET /cards?since=…` segue o ritmo fixo do poll de emulador (≈1 s) durante as marcações; nenhuma chamada fora desse ritmo apareceu. Não olhei a aba Network, só o log do servidor |
| 12 | "Sua vez" segue `cardTurn` | 🔒 não verificável | O board de teste tem um só membro. O rótulo "Sua vez" lê a vez do board (igual para todos os membros), o que só confunde com mais de uma pessoa; precisa de segundo usuário real |

## Critérios de aceite

Os 17 critérios estão em `test/criterios-aceite.md`.

| Critério | Status | Meio |
|----------|--------|------|
| Filtro por vez, estado e ciclo | PASS | e2e |
| E entre campos, OU no campo | PASS | e2e (`falhou,aguardando` = 2 cards; `vez=voce&estado=falhou` = 1) e unit do contrato |
| Quadro e lista | PASS | e2e |
| Query string, recarga, link colado | PASS | e2e |
| Valores inválidos ignorados | PASS | e2e |
| Ciclo inclui fila do ciclo | PASS | e2e |
| Posição real em Tarefas | PASS | e2e, unit (`sourceIndexes`) |
| Reordenar bloqueado, mover mantido | PASS (menu); soltar sobre outro card em Tarefas não exercitei | e2e (menu), unit |
| Contagem por coluna e resumo | PASS; faixa recolhida de Descartados não aberta no e2e | e2e |
| Zero resultado | PASS | e2e, unit |
| Limpar só com filtro; foco | PASS | e2e, unit |
| Detalhe preserva o filtro | PASS | e2e |
| Card sai do recorte | PASS | e2e |
| Tema claro e escuro | PASS | e2e; contraste estimado (ver abaixo) |
| Mobile 360 px | PASS | e2e |
| Função pura no contrato | PASS | unit (936 testes do pacote) |
| Autorização e papéis | PASS, sem superfície nova | revisão de diff |

## Evidências e2e

Pilha própria do `stack:up`: app `http://localhost:61803`, API `61804`, Auth `61805`, Firestore `61806`, Storage `61808`, mais as reservadas `61807`, `61809` e `61810`. Login com GitHub pelo popup do emulador, conta `qa-board-card-filters@example.com` (screen name `qa-card-filters`, sem senha). Também usei `user@example.com` do seed para entrar por senha (conta que o `docs/SETUP.md` publica); essa conta não tem perfil do GitHub e não conseguiu criar board.

Dados semeados no Firestore do emulador: board `agent-board-demo--sample-app` (criado pela UI, backlog sincronizado pela UI) mais, por script no emulador, cinco cards (`qa-running`, `qa-waiting`, `qa-failed`, `qa-idle-cycle`, `qa-pr-open`) e dois ciclos (`qa-cycle-a` em andamento, `qa-cycle-b` encerrado). Os dados morreram com o emulador.

O clique do `agent-browser` não acionou alguns botões (submit do login, "Escolher", "Criar board", "Sincronizar backlog"); usei Enter e `element.click()` nesses casos. O app respondeu normalmente aos mesmos botões acionados por script, então não indica defeito do app.

Capturas (descartadas pelo `.gitignore`): `test/e2e/01` a `17`. Oito prints foram ao board com `agent-board-upload` (quadro sem filtro, menu Estado, lista filtrada, zero resultado, detalhe em janela, quadro claro, 360 px escuro e claro, menu Estado em 360 px claro). O primeiro envio do 360 px "claro" saiu com a tela ainda escura (o botão de tema fica no menu no celular); reenviei o correto.

## Qualidade visual (Impeccable)

Passada única do `agent-browser`, sem o `impeccable detect` nem o `sloplint`; critique e audit foram feitos lendo as capturas. Sem achado alto.

Notas do audit: acessibilidade 3/4 (foco por teclado visto só no fluxo do "Limpar"; não medi o anel de foco), tema 4/4, responsivo 4/4, anti-padrões 4/4.

Contraste (estimado pela luminosidade `L*` das cores computadas em `lab()`): resumo de 12 px ≈ 5,7:1 no claro e ≈ 7,5:1 no escuro; acima de 4,5:1.

Achados médios e baixos:

- Médio: o rótulo "Sua vez" no filtro Vez lê como "a minha vez", mas segue `cardTurn`, que vale para todos os membros do board. Com mais de uma pessoa o filtro mostra os mesmos cards para todas. `packages/internationalization/translations/apps/app/pages/common/boards.ts` (bloco `board.filters`); a decisão é de produto (D3 do plano).
- Baixo: o selo usa "0 de 1 cards" e "1 de 1 cards"; o singular não é tratado (`boardColumnTitle.ts`, `columnCountText`).
- Baixo: na lista com filtro, as seções sem resultado repetem "Nenhum card neste filtro." em cada uma (cinco a oito faixas vazias antes do primeiro card), o que empurra o resultado para baixo (`BoardListView.tsx`).
- Baixo: com o detalhe aberto em janela ou painel, o quadro ao fundo perde o filtro (a URL do card não leva a query) e reaparece ao fechar. Hoje é efeito do `BoardDetailOverlayProvider.tsx:56`.
- Baixo: quando o id de ciclo só existe na URL, o menu repete o rótulo "Ciclo encerrado" para dois ids desconhecidos (já registrado no review; `cardFilterCycles.ts:45`).

## Lacunas do review e do handoff

| Lacuna | Veredito |
|--------|----------|
| Nenhum teste monta `BoardClient` com `useSearchParams` real | Fechada no navegador (itens 2, 3 e 11); continua sem teste automatizado, e pelo custo (precisa do roteador do Next) não criei |
| Menu de ciclo com ciclos conhecidos sem teste de componente | Fechada: teste novo + medido no e2e ("Ciclo de 20 de dez. de 2026, 11:42") |
| Posição em Tarefas com filtro sem teste | Fechada: teste de `sourceIndexes` + medido no e2e. O teste de render da posição em `boardColumnsMove.test.tsx` não foi escrito |
| Foco depois de "Limpar filtros" sem teste | Fechada: teste novo + medido no e2e |
| Faixa recolhida de Descartados sem "de M" | Continua aberta (não abri a faixa); nit do review |
| Cursor de soltar enganoso sobre card de Tarefas com filtro | Continua aberta; não exercitei o arraste |
| Rótulo repetido para ciclo desconhecido | Continua aberta, fora de escopo |
| Item 12 (multi-membro) | Continua aberta; precisa de segundo usuário |

## Ambiente do e2e

Portas do `stack:up`: 61803 a 61810. `pnpm stack:down` confirmou "pilha derrubada; portas 61803, 61804, 61805, 61806, 61807, 61808, 61809, 61810 liberadas". Nenhum processo fora da pilha foi encerrado; o `java` em 8080 não é meu e ficou como estava.

## Estado de dev alterado

Só o emulador da pilha própria (já descartado). Nenhuma conta em projeto Firebase real, nada a acrescentar em `docs/PRE-PRODUCTION.md`. Arquivos de teste alterados no working tree, sem commit: `apps/app/__tests__/filterGroupedBoard.test.ts` e `apps/app/__tests__/boardCardFilters.test.tsx`.
