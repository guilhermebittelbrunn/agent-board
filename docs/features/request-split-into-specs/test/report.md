# QA: dividir um pedido grande em várias tarefas ligadas

Branch `feat/request-split-into-specs`, sobre o commit `1c702181`. Nenhum defeito bloqueante. 19 critérios passaram e um
(CA18) ficou 🔒 na parte que depende de um agente real. Checklist e roteiro em
[`criterios-aceite.md`](criterios-aceite.md).

## Testes

| Comando | Resultado |
|---|---|
| `pnpm stack:run pnpm test` (antes dos testes novos) | saída 0; api 2791, app 2189 (já com os do app), emulador 223 |
| `pnpm stack:run pnpm test` (com os testes novos) | 14 de 14 tasks, 12 do cache; api 2792, app 2189, emulador 223, kanban-contract 985, runner 466, internationalization 33, sdk 16 |
| `pnpm --filter api test` (depois do último teste) | 209 arquivos, 2793 testes |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 |
| `pnpm turbo run lint typecheck` | 14 de 14 |
| `pnpm check` | 1741 arquivos, sem correção |
| `pnpm stack:run pnpm e2e` | 25 de 25 (1,9 min) |

Testes criados, todos no nível barato:

| Arquivo | O que cobre |
|---|---|
| `apps/api/__tests__/splitDrafts.test.ts` (novo) | colisão na escrita e nova escolha de slug, dois slugs iguais no lote, três tentativas esgotadas, nenhum candidato livre, anexos, `discard.via`, fila recusada |
| `apps/api/__tests__/cardSplitRoutes.test.ts` | card de outro board (404), erro do GitHub e App ausente |
| `apps/api/__tests__/agentToolsRoutes.test.ts` | motivos `stage` e `unrefined_proposal`, 1 e 7 partes, `request.split` no `get_card` |
| `apps/api/__tests__/specApprovalRoutes.test.ts` | aprovar com divisão pendente (409) |
| `apps/api/__tests__/cardDiscardRoutes.test.ts` | reabrir card dividido (409) |
| `apps/api/__tests__/cardMapper.test.ts` | dependência repetida |
| `apps/app/__tests__/splitResultList.test.tsx` (novo) | links, "Dispensada", foco |
| `apps/app/__tests__/specDraftDetail.test.tsx` | painel no lugar da spec, viewer |
| `apps/app/__tests__/requestPanel.test.tsx` | origem, dependências e o que ficou fora |

Não criei teste de emulador. A transação de `splitDraft`, único comportamento que o repositório falso não prova, já
tinha corrida e id ocupado em `specDraftRepository.emulator.test.ts`.

## Lacunas herdadas do review

| Lacuna | Veredito |
|---|---|
| `spec/approve` com divisão pendente e `reopen` com card dividido, na rota | fechada |
| `SpecDraftDetail` com `status: split`, `RequestPanel`, `SplitResultList` e `SplitOrigin` | fechada (`SplitOrigin` é testado por `RequestPanel`); o foco de `CardPageBody` foi medido na pilha, sem teste automático |
| `request.split` no `get_card`, com dependência descartada filtrada | fechada |
| `AGENT_SPLIT_NOT_ALLOWED` com `stage` e `unrefined_proposal` | fechada |
| `createSplitDrafts` depois de colisão, e dois slugs iguais no lote | fechada |
| `splitDocument` com dependência repetida | fechada |

## Itens de "Verificar no `/test`"

| Item | Veredito | O que foi medido |
|---|---|---|
| 1. Foco depois de criar | confirmado | Enter no botão levou o foco ao `h2` "O pedido virou estas tarefas", aba "Tarefa" selecionada, na página, na janela e no painel lateral. As partes chegaram sem recarregar |
| 2. Foco de quem digita em outra sessão | confirmado | o texto e o foco ficaram no campo 20 s ou mais depois da criação. A página de um card sem execução viva não se atualiza sozinha, então a troca de layout só acontece quando ela relê |
| 3. Região `aria-live` | confirmado | existia vazia (altura 0), recebeu o texto e voltou a altura 0 ao remarcar |
| 4. 390 px com seis partes | confirmado | `scrollWidth` 390 igual a `clientWidth` no painel e no resultado, nos dois temas, e na origem |
| 5. Sem "Reabrir", 409, sem rodar nada | confirmado | ver CA13. O arraste em si não foi feito; a API recusa mover e disparar |
| 6. Sem linha da spec | confirmado | a lista de detalhes tem Coluna e Branch, sem "não encontrada" |
| 7. Duas chamadas simultâneas | confirmado | um `201`, um `409 CARD_SPLIT_ALREADY_DECIDED` |
| 8. Duração com seis partes e um slug ocupado | confirmado | 2,86 s em `next dev` contra emulador; não mede produção |
| 9. `depends_on` com slug final | confirmado | 422 com `convite-por-link-2`; fechou depois de descartar a dependência |
| 10. Aviso no Novo ciclo | confirmado | com `dependsOn` semeado no Firestore |
| 11. Julgamento do agente (três assuntos contra um) | 🔒 | exige `claude -p` real, não executado |
| 12. Resto da seção 8.1 | confirmado | percorrido, fora o item 11 |

Do handoff: os sete itens de "A verificar no `/test`" estão cobertos acima, com o mesmo veredito (o do agente real fica
🔒).

## Pilha e observações

Login por GitHub no emulador (contas `qa-split` e `qa-reader`, criadas ali e apagadas com o processo). As execuções dos
cards ficaram em `silent` e as etapas foram fechadas chamando `ask` e `complete_stage`, como o agente faria.

- Claro e escuro, 1280 px e 390 px: painel, aviso, resultado, origem e quadro legíveis.
- O clique numa aba desatualizada mostrou "Os rascunhos desta divisão já foram criados." com o código do erro.
- Uma aba em segundo plano (`visibilityState: hidden`) parou de atualizar durante a sessão. É o comportamento esperado
  do polling (`refetchIntervalInBackground: false`), não um defeito.

Prints locais em `test/e2e/` (descartados pelo git). Dez foram enviados ao card: quadro, painel, aviso em 390 px, card
original, rascunho criado e janela.

## Qualidade visual (Impeccable)

⚠️ DEGRADED: single-context (execução delegada). O `detect` rodou sobre `SplitPartsPanel`, `SplitResultList` e
`SplitOrigin` e não apontou nada. O axe rodou nas três telas, nos dois temas, sem violação.

| Dimensão | Nota |
|---|---|
| Acessibilidade | 3 |
| Performance | 4 |
| Theming | 4 |
| Responsivo | 3 |
| Integridade | 4 |
| Total | 18/20 |

Heurísticas: o custo do clique aparece antes do clique, o aviso de dependência não trava a escolha e o card original
continua mostrando o destino de cada parte. Nenhum achado alto ou médio.

Achados baixos:

- Com nenhuma parte marcada, o botão desligado diz "Criar 0 rascunhos"
  (`boards/(components)/SplitPartsPanel.tsx:193`). Um rótulo fixo para zero leria melhor.
- "Ver pedido completo" e as caixas têm 16 px de altura em 390 px (`SplitPartsPanel.tsx:138`). Passam no critério de
  alvo do WCAG 2.2 pelo espaçamento, mas são pequenos para o dedo.
- A visão Lista não mostra "Parte X de Y"; só a ordem. Nenhum rascunho mostra origem ali hoje.

## Ambiente

`pnpm stack:up` com JDK 21 (a primeira tentativa, com o Java 17 do `PATH`, falhou nas três voltas). App em 63325, API
em 63326, emuladores em 63327, 63328 e 63330. `pnpm stack:down` saiu com 0 e informou 63325 a 63332 liberadas;
`lsof` não achou ninguém escutando. `stack:run` liberou as próprias portas nas suítes. Nada foi criado em projeto
Firebase real.

## O que falta

- Julgamento do agente sobre quando dividir, com `claude -p` real (CA18 e item 11).
- Falha real de fila vista pela tela (CA10 está provado por unit, rota e hook).
- Publicar a API antes de outro repositório atualizar para o kit 10 (plano, seção 10.6).
