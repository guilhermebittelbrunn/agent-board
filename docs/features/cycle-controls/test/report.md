# Relatório de teste: cycle-controls

Resultado: aprovado, sem defeito de código. Critérios em [`criterios-aceite.md`](criterios-aceite.md): 20, nenhum reprovado. Alguns ficaram com ponto residual não medido (🔒), listado abaixo.

## Itens de "Verificar no /test"

| # | Item | Veredito |
|---|------|----------|
| 1 | Pausar com etapa rodando | Confirmado. O ciclo mostra "Pausado por qa-cycle em 7 de dez. de 2026, 14:45"; a run de Revisando ficou `queued`, `board.pausedCycleId` igual ao ciclo e a spec 2 sem run. Retomar iniciou a etapa. |
| 2 | Parar ciclo pausado | Confirmado. Ciclo `stopped`, run segurada `stopped`, `pausedCycleId` `null`. |
| 3 | Concordo e Mudar | Confirmado. No fim do ciclo 2 o card voltou de `pr` para `analyze` com run `trigger: answer`; o evento `answer` aponta para o `report` por `questionEventId`. 🔒 A leitura de `get_card.answers` na run seguinte exige token de agente. |
| 4 | Mudar com ciclo encerrado ou parado | Confirmado. Aparece "Não aplicada porque o ciclo foi parado. Use Mudar para aplicar agora."; depois o diálogo diz "agora" e aplica. |
| 5 | Card em Concluídas ou com run ativa | 🔒 Não medido no navegador; coberto por `cycleDecisions.test.ts`. |
| 6 | Pendências de infraestrutura | Confirmado com `infraPending` semeado: agrupado por spec, `<b>` e `[link]` saem como texto puro, estado vazio com "Nenhuma pendência de infraestrutura anotada.". |
| 7 | Dependência em Novo ciclo | Confirmado. O sample não tem spec pronta com `depends_on`, então o `spec.dependsOn` foi semeado no Firestore do emulador. Os três avisos apareceram ("ainda não está na main", "não está no board", "que está neste ciclo"). |
| 8 | Papéis | 403 coberto por teste de rota; botões do `viewer` por teste de componente. 🔒 No navegador não, porque não havia segunda conta. |
| 9 | Layout claro, escuro e 390 px | Confirmado, `scrollWidth` 390/390. |
| 10 | Pausar durante promoção | Observado por acaso: o Pausar chegou 0,85 s depois da criação da run de Executando, essa etapa terminou e a seguinte ficou `queued`. 🔒 A corrida real em paralelo não foi medida. |
| 11 | Clique duplo | Confirmado para Retomar (uma run só). Pausar duplo só por teste de rota. |
| 12 | `resume` em ciclo `queued` | Confirmado por teste novo; a API ao vivo não foi chamada. |
| 13 | `onFailure: stop` com outra spec rodando | 🔒 Ao vivo não medido; texto coberto por teste novo e a aplicação pelo teste de emulador. |
| 14 | Mover à mão um card de ciclo pausado | Derrubado como cenário de UI: o card com run segurada só oferece "Parar: <título>", sem "Mover para". |

## Testes

- `pnpm --filter app test`: 181 arquivos, 1540 testes, passou (antes dos testes novos).
- `pnpm --filter api test`: 155 arquivos, 2086 testes, passou (antes dos testes novos).
- `@repo/kanban-contract`: 543 testes. `@repo/internationalization`: 33. `apiErrorCodes`: 2. Tudo passou.
- Typecheck de app e api sem erro. `pnpm check`: 1380 arquivos, sem erro.
- `pnpm stack:run pnpm test` na raiz, com JDK 21, sem `--force`, 14 tarefas, nenhuma vinda do cache: app 183 arquivos / 1546 testes, api 156 / 2093, emulador 15 / 192. Tudo passou.

### Testes criados (13, todos com mock)

- `apps/api/__tests__/cycleReconcile.test.ts`: 6 testes de `reconcileCycle` com ciclo pausado, `stopped` com item rodando e item sem card.
- `apps/api/__tests__/boardCyclesRoutes.test.ts`: +1, `resume` em ciclo `queued` responde 409 `CYCLE_NOT_STARTED`.
- `apps/app/__tests__/changeDecisionDialog.test.tsx`: 3 testes (`returnLater` e `returnNow`).
- `apps/app/__tests__/cycleInfraPending.test.tsx`: 3 testes (vazio, vários specs agrupados, texto puro).

Decisão de nível: nenhum teste de emulador novo. Os 192 existentes já cobrem a infra (consultas, regras, serialização) e passaram; o comportamento novo se prova com mock.

### Lacunas herdadas da revisão

- `reconcileCycle`, `CycleInfraPending` com vários specs, `returnLater` e `resume` em ciclo `queued`: **fechadas** pelos testes acima.
- 404/409/422 de `decisions` pela rota: **fora de escopo**; o serviço e o emulador cobrem.
- Aviso `unknown`, corrida revisão × fim do ciclo, `writeAnswers` antes do `triggerStage` e corrida de Pausar em paralelo: **abertas**, ficam como follow-up porque a corrida exige concorrência real.

## Validação executável

Feita com `agent-browser` em tema claro, escuro e 390 px, com três ciclos no emulador. Login pelo popup do emulador, sem senha. Prints 01 a 18 em `test/e2e/` (descartados pelo git); 12 foram enviados ao board com `agent-board-upload` (01, 02, 03, 05, 06, 07, 08, 12, 14, 15, 16, 17).

Portas da pilha: app 52325, API 52326, Auth 52327, Firestore 52328, Storage 52330 (reserva 52325 a 52332). O `pnpm stack:down` saiu com 0 e liberou as oito portas, conferido com `lsof`. O `stack:run pnpm test` liberou as suas.

Estado de dev: emulador efêmero, nada persiste. Seed manual: `spec.dependsOn` de `slack-alerts` e `infraPending` num `report` do ciclo 2. Nenhuma conta em projeto Firebase real; nada vai para `docs/PRE-PRODUCTION.md`.

### Qualidade visual

`critique` e `audit` do Impeccable foram feitos só por leitura dos prints; `impeccable detect` e `sloplint` não rodaram. Notas do audit (0 a 4): acessibilidade 3, tema 4, responsivo 3, anti-padrões 3. Nenhum achado alto.

- Médio: Concordo/Mudar se repetem em toda decisão, inclusive as técnicas. Com 12 decisões vira uma coluna de botões iguais (`CycleDecisionReview.tsx`).
- Baixo: o "Mudar" da linha com revisão fica indentado diferente (x=51 contra x=41) (`CycleDecisionReview.tsx`).
- Baixo: o aviso "Dependências fora da main" não tem ícone nem tom de alerta e repete o título longo (`CycleDependencyWarnings.tsx`).
- Baixo: a tabela "Andamento" rola na horizontal no mobile sem pista visual.

## Cross-check

- Papéis: `viewer` coberto por teste de componente e rota (403); não visto no navegador.
- Mobile × desktop: 390 px sem rolagem horizontal da página.
- Claro × escuro: percorrido; a marca "Ciclo pausado" foi capturada só no tema claro.

## Follow-ups

- Decidir se Concordo/Mudar aparecem só nas decisões de produto.
- Ler `get_card.answers` com token de agente na run seguinte a uma mudança.
- Criar uma segunda conta no emulador para ver a tela como `viewer`.
- Reaplicar o kit nos repositórios importados para receberem a regra nova do modo board.
