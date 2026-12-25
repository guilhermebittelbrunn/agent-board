# Revisão: dividir um pedido grande em várias tarefas ligadas

Escopo: `git diff origin/main...HEAD` (13 commits, 70 arquivos). Etapa rodada em modo board, dentro de um ciclo.
Nada bloqueante.

`BOARDS` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`; `API` = `apps/api/(shared)`.

## Branch

`feat/request-split-into-specs`, nomeada pelo board e reutilizada. Base: `origin/main`. O nome passa no regex do
padrão (feature de vários apps, sem `project`).

## Achados

As linhas são as do commit `e3a97697`.

| Sev. | Arquivo:linha | Problema | Ação |
|---|---|---|---|
| 🟡 | `BOARDS/(pages)/[id]/cards/[slug]/CardDetailClient.tsx:426` | `openedPendingSplit` só era verdadeiro se a divisão já existisse quando o card abriu. Quem responde às perguntas e fica na página vê as partes chegarem depois, clica em criar e perde o foco. No sentido contrário, se outra pessoa criasse os rascunhos, o foco saía de onde a primeira estivesse, por exemplo de um comentário em digitação. | Corrigido |
| 🟡 | `BOARDS/(components)/SplitPartsPanel.tsx:151` | O aviso de dependência entrava na página já com o texto dentro do `role="status"`. Leitor de tela costuma ignorar uma região viva que nasce preenchida. | Corrigido |
| 🟡 | `BOARDS/(components)/SplitPartsPanel.tsx:109` | Título, resumo e "Depende de" ficavam numa coluna com `items-start`. Nesse layout `break-words` não encolhe o item, então um caminho ou URL longo no resumo passa da largura do card no celular. | Corrigido |
| 🟢 | `API/mappers/card.mapper.ts:354` | `dependsOn: ["a", "a"]` passa na validação. A mesma dependência apareceria duas vezes na tela e em `request.split.dependsOn`, com chave repetida no React. | Corrigido |
| 🟢 | `BOARDS/(components)/SplitPartsPanel.tsx:136` | Até seis botões com o mesmo nome acessível, "Ver pedido completo". | Corrigido |
| 🟢 | `packages/internationalization/translations/packages/shared/utils.ts:311` | O texto de `AGENT_SPEC_DRAFT_INVALID` não citava a falta de `depends_on`, motivo novo desse código. | Corrigido |
| 🟢 | `docs/board/CONTRACT.md:99` | O documento diz que, sem resposta do GitHub, a checagem fica para a aprovação. A de `depends_on` não se repete lá. | Corrigido no texto |
| 🟢 | `API/lib/split-dependencies.ts:18` | Se uma parte é dividida de novo, o card dela vai para Descartados e as irmãs deixam de ter essa dependência cobrada, sem ligação com as partes novas. O plano registra o risco. | Não alterado; sugestão de tarefa |

### Conferido, sem problema

- Transação de `splitDraft` (`API/repositories/card.repository.ts:772`): lê o original e as referências novas antes de
  escrever, repete `splitDraftsRefusal` com o documento lido e grava até oito documentos. Na corrida, a segunda chamada
  relê `decidedAt` e recebe `CARD_SPLIT_ALREADY_DECIDED`. Slug ocupado não grava nada e volta para nova escolha, até
  três vezes.
- Uma falha depois da transação (fila ou releitura) não desfaz os cards. Quem repete o clique recebe 409, e a tela relê
  o card. Rascunho sem execução oferece "Rodar de novo".
- Guard: `requireBoardApi("trigger")`, igual a `POST /drafts` e às sugestões. O card sai do slug dentro do board, e o
  corpo só traz `runId` e slugs, comparados com o documento.
- Card dividido não volta ao fluxo pela API: `reopen` usa `cardReopenRefusal` dentro da transação, `decideCardMove`
  responde `CARD_ALREADY_DISCARDED` e `discardTriggerRefusal` recusa disparo em Descartados.
- Aprovação: `canApproveSpec` e a transação de `approveDraft` recusam divisão pendente.
- `complete_stage`: HTTP e MCP validam com o mesmo schema, e o `inputSchema` do MCP é derivado dele. Com a run fechada,
  a repetição responde `ignored: true` antes de chegar à divisão. Só um fim com `success` na etapa `spec` mexe em
  `split`.
- Partes não marcadas ficam `dismissed` no original, e o título entra em `missing` de quem dependia delas.
- Kit: `kit/commands/spec.md` está contido em `.claude/commands/spec.md`, os dois `board-mode.md` são iguais e a
  versão é 10 nos dois arquivos.
- A aba "Tarefa" está visível quando o foco chega ao resultado: `CardContentTabs` é montado de novo na troca de layout e
  abre em `task`.
- Movimento: o único é o `Collapsible` do design system (200 ms ao abrir e 150 ms ao fechar, `ease-out`, desligado com
  `prefers-reduced-motion`).

### Segurança

Leitura do diff, sem executar nada. As fronteiras são o token da run (agente) e o papel no board (pessoa). O agente
propõe partes, mas não cria card: precisa de alguma pergunta respondida na etapa e do clique de quem tem `trigger`. A API
não confere se a resposta foi "sim" (decisão D4 do plano). O clique continua sendo a autorização. O texto das partes
aparece como texto puro no painel e segue para o próximo agente em `request.text`, como dado. Anexos são lidos pelo id
dentro do próprio card. Não encontrei violação de fronteira.

## Correções aplicadas

- `CardDetailClient.tsx` e `SpecDraftDetail.tsx`: o foco vai ao resultado quando a própria pessoa clica em criar.
  `SpecDraftDetail` ganhou `onSplit`, opcional.
- `SplitPartsPanel.tsx`: região `aria-live="polite"` sempre montada em volta do aviso; coluna sem `items-start`; rótulo
  sem a margem inferior padrão; nome do botão com o título da parte.
- `splitPartsPanel.test.tsx`: o teste do aviso procurava `role="status"` e passou a procurar o texto dentro da região
  viva.
- `card.mapper.ts`: `splitDocument` remove dependência repetida.
- `utils.ts` (`apiErrors`) e `docs/board/CONTRACT.md`: textos citados na tabela.

## Raio de impacto

- `packages/kanban-contract`: `split` é opcional em `completeStageInputSchema`, então run com kit 9 continua válida.
  `SpecDraftStatus` ganhou `split`, e os três `Record` que dependem dele estão completos. `AgentCardRequest.split` é
  obrigatório no tipo, e só `agentRequestOf` o monta. O runner não lê nenhum desses campos.
- `packages/sdk`: `split` é opcional em `CardDTO` e `CardRequestDTO`. O único consumidor de `createSplitDrafts` é
  `useSpecDraftCrud`.
- `newestFirst` passou a desempatar por `order`. Os outros rascunhos nascem com `order: 0`, e a ordem deles não muda.
- `get_card` faz uma leitura a mais por dependência, até cinco, só em rascunho nascido de divisão.

## Corte da spec

Os oito itens do MVP estão no código. Há um desvio do texto da spec: ela descreve criação parcial em caso de falha, e a
entrega cria tudo ou nada numa transação. O plano registra essa escolha (D6).

## Verificar no `/test`

1. Foco depois de criar. Abra o card com a pergunta pendente, responda, espere as partes sem recarregar e crie só com
   teclado. O foco deve ir para "O pedido virou estas tarefas". Repita no painel lateral e no modal, onde o foco preso
   do diálogo pode competir.
2. Duas sessões no mesmo card: uma digita um comentário enquanto a outra cria os rascunhos. O foco da primeira não pode
   sair do campo.
3. Aviso de dependência: desmarque a primeira parte e confira no DOM que a região `aria-live` já existia vazia e recebeu
   o texto. Desmarcar e marcar de novo não pode deixar espaço vazio visível acima do botão.
4. 390 px com seis partes, título perto de 140 caracteres e um caminho longo sem espaços no resumo:
   `document.documentElement.scrollWidth` não pode passar de `clientWidth`. Repita com o resultado e a origem, nos dois
   temas.
5. Card dividido sem "Reabrir" no card e no menu do quadro (colunas e lista), e `POST .../reopen` com 409
   `CARD_SPLIT_NOT_REOPENABLE`. Arrastar o card de Descartados para uma etapa não pode rodar nada.
6. Card dividido sem a linha da spec e sem "spec não encontrada".
7. Clique duplo real: duas chamadas simultâneas a `POST .../split` devolvem um 201 e um 409, com um só conjunto de cards.
8. Duração de `POST .../split` com seis partes, com um slug já ocupado: são até seis buscas de slug e seis disparos em
   sequência.
9. `depends_on` com slug final: ocupe o slug da primeira parte, crie duas e feche a escrita da segunda sem o `-2`.
   Espere 422 com `reason: "depends_on_missing"`. Descarte a primeira e repita: deve fechar.
10. Novo ciclo só com a segunda parte aprovada mostra o aviso de dependência não entregue.
11. Pedido de um assunto fecha sem pergunta de divisão, e pedido de três pergunta. Só dá para medir com `claude -p`
    real; sem agente, registre como não medido.
12. O resto do roteiro da seção 8.1 do plano.

## Lacunas de teste

| Lacuna | Veredito |
|---|---|
| `spec/approve` com divisão pendente e `reopen` com card dividido, na rota | aberta |
| `SpecDraftDetail` com `status: split`, `RequestPanel`, `SplitResultList` e `SplitOrigin` | aberta; inclua o foco do item 1 |
| `request.split` no `get_card`, com dependência descartada filtrada | aberta |
| `AGENT_SPLIT_NOT_ALLOWED` com `reason` `stage` e `unrefined_proposal` | aberta, nova; os testes cobrem `outcome` e `cycle` |
| `createSplitDrafts` tentando de novo depois de colisão na transação, e dois slugs iguais no mesmo lote | aberta, nova; o plano pedia `splitDrafts.test.ts` |
| `splitDocument` com dependência repetida | aberta, nova |

## Decisões tomadas

| Decisão | Regra | Produto |
|---|---|---|
| Ligar o foco ao clique da pessoa, no lugar do estado do card ao abrir | `least_impact` | não |
| Remover dependência repetida em silêncio, sem recusar a chamada do agente | `least_impact` | não |
| Não repetir na aprovação a checagem de `depends_on`: o plano deixa a pessoa editar a spec antes de aprovar. Só o documento mudou | `least_impact` | não |
| Deixar para outra tarefa a ligação de uma parte dividida de novo, que está fora do corte da spec | `spec` | sim |

Não há decisão em aberto.

## Gates

| Comando | Resultado |
|---|---|
| `pnpm check` | 1739 arquivos, sem correção |
| `pnpm turbo run lint typecheck` | 14 de 14 tasks |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes |
| `vitest run splitPartsPanel` (app) | 1 arquivo, 3 testes |
| `vitest run cardMapper` (api) | 1 arquivo, 44 testes |
| `pnpm turbo run lint typecheck test`, depois dos commits de correção | 27 de 27 tasks; app 2183 testes, api 2777, kanban-contract 985, runner 466 |

O kit não mudou nesta etapa, e o `kitSync` passou junto com o `kanban-contract`. A suíte do emulador não rodou aqui:
para ela valem os números do handoff.

## Plano de commits

1. `fix(api): drop repeated dependencies from split parts`
2. `fix(app): announce split warnings and keep long part texts inside the card`
3. `fix(app): move focus to the split result only for who created the drafts`
4. `fix(internationalization): mention missing dependencies in the draft header error`
5. `docs(board): say where split dependencies are checked`
6. `docs(features): request-split-into-specs review`

Commits realizados:

- `2dacac91` fix(api): drop repeated dependencies from split parts
- `526a3a19` fix(app): announce split warnings and keep long part texts inside the card
- `a87c0e54` fix(app): move focus to the split result only for who created the drafts
- `6a9d8e74` fix(internationalization): mention missing dependencies in the draft header error
- `87928ddf` docs(board): say where split dependencies are checked

Esta revisão entra num sexto commit, e os seis sobem juntos para `origin/feat/request-split-into-specs`.
