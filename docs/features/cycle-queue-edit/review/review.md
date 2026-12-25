# Revisão: tirar e reordenar tarefas de um ciclo em andamento

Escopo: `git diff origin/main...HEAD` na branch `feat/cycle-queue-edit` (46 arquivos: `kanban-contract`, `sdk`, `api`,
`app`, `internationalization` e docs). Revisão por leitura e gates estáticos. O app não foi executado nesta etapa.

Caminhos abreviados: `API/` = `apps/api/(shared)/`, `B/` =
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## Branch

- `feat/cycle-queue-edit`, nomeada pelo board e reutilizada. Não é protegida.
- O regex de `.claude/rules/git-commits.md` passou: `branch OK: feat/cycle-queue-edit`.
- `origin/main` já está contida na branch, conferido depois de um `git fetch`.

## Achados

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

| Arquivo:linha | Problema | Ação |
|---------------|----------|------|
| `B/(components)/RemoveCycleItemDialog.tsx:53` | O aviso de dependentes ficava num `<p>` fora de `AlertDialogDescription`. O `aria-describedby` do diálogo não o alcançava, então o leitor de tela podia anunciar o diálogo sem dizer que outra tarefa depende da que sai. | Corrigido: o aviso entrou na descrição, com asserção no teste. |
| `B/(components)/CycleQueue.tsx:142` | Se a tarefa começasse com o diálogo aberto, a releitura de 15 s tirava os botões da linha. Ao cancelar, o foco ia para um botão fora do DOM e caía no `body`. | Corrigido: sem o botão, o foco vai para o título "Andamento". Teste novo. |
| `B/(components)/CycleProgressTable.tsx:198` | O selo não quebra linha, e "Tirada por <login>" pode ter até 39 caracteres de login. No celular o texto alarga a primeira coluna, que é fixa e foi pensada para 160 px, e empurra a coluna "Fila" para fora da tela. | Corrigido: abaixo de `md` o selo quebra linha. Falta medir no `/test`. |
| `B/(components)/CycleActivity.tsx:77` | O app novo lê `detail.queueChanges`, que a API antiga não devolve. Se o app subir antes da API, a tela de qualquer ciclo quebra até a API subir. | Não corrigido no código. É ordem de publicação, em "Pendências de infraestrutura". |

### 🟢 Sugestão / nit

| Arquivo:linha | Problema | Ação |
|---------------|----------|------|
| `API/repositories/cycle.repository.ts:339` | A atividade guarda as 20 mudanças mais recentes. Num ciclo de dez tarefas, levar a última ao topo da fila já gasta até oito. A partir da 21ª, a mais antiga some, embora a spec diga que a atividade registra cada mudança. | Mantido. É a decisão D7 do plano; quem tirou cada tarefa continua no próprio item. |

### ✅ OK

- **Transação.** `editQueue` lê ciclo e board antes de escrever, decide só com o documento lido ali e grava pelo mesmo
  `writeAdvance` do avanço. As duas transações leem e escrevem o mesmo documento do ciclo, então o Firestore as
  serializa. `decide` é pura, e disparo, aviso e próximo ciclo acontecem depois, em `finishAdvance`. Uma tarefa
  `removed` nunca é escolhida por `pickCycleStarts`.
- **Encerramento.** Tirar a última pendente passa por `advanceCycle` e `closeAdvance`, os mesmos do fim normal: aviso,
  mudanças de decisão e próximo ciclo. Vale para ciclo pausado, que também solta `pausedCycleId`. O card tirado não
  precisa ser liberado, porque só recebe `cycleId` quando a primeira etapa dispara.
- **`finishAdvance`.** Trocar o laço de `advance` por duas funções mantém a ordem e a condição de parada.
- **Guard e escopo.** A rota usa `requireBoardApi("trigger")`, valida o corpo com o schema do contrato e responde 404 a
  um ciclo de outro board, dentro da transação. O `userId` de quem tirou não sai no DTO.
- **`error.code`.** Os quatro códigos novos têm texto em `apiErrors`.
- **UI.** Nenhuma string solta. A recusa mostra o texto e relê o board. A confirmação bloqueia enquanto a requisição
  corre. Os botões têm nome com o título da tarefa. No toque, cada alvo tem 40 px e os três não se cruzam pelas classes.
- **Animação.** O diff não cria nenhuma. Diálogo, tooltip e botão usam as do design system.
- **`security-audit` em modo guidance.** Nenhum achado. Corpo e slugs são validados, e título e login são renderizados
  como texto pelo React.
- **Spec.** O código cobre os oito itens do corte de MVP, por leitura.

## Raio de impacto

Consumidores de `cycle.items`, do estado do item ou das slugs ocupadas que o diff **não** tocou:

| Consumidor | Com `removed` |
|------------|---------------|
| `stopCycleItems`, `cycleContentions`, `holdsCycleLock` (contrato) | Só olham `pending` e `running` |
| `cycleForecast` (`stageEstimate.ts`) | Ignora o que não é `pending` nem `running` |
| `reconcileCycle` e `hasIdleSlot` (`API/lib/orchestrator/cycle.ts`) | Só reconciliam `running` |
| `onCycleItemSettled` | Só fecha item `running`; um relatório do card noutro ciclo chega com o id do outro ciclo |
| `applyDecisionChanges` e `reviewCycleDecision` | Partem dos eventos do ciclo; a tarefa tirada não rodou nele |
| `flow-metrics.ts` | Conta ciclos iniciados, não itens |
| `cardCycleMark.ts` | O selo só vale para `pending`, então aponta para o ciclo novo |
| `cyclePauseState`, `cycleCounters`, `ChangeDecisionDialog` | Recebem `detail.cards`, que já vem sem a tirada |
| `CycleInfraPending`, `CycleDecisions` | Usam os itens só para o título |
| `apps/runner`, `apps/e2e`, `kit/` | Não leem itens de ciclo |

## Correções aplicadas

- `B/(components)/RemoveCycleItemDialog.tsx`: aviso de dependentes dentro da descrição do diálogo. No celular ele passa a
  ficar centralizado, como o resto do cabeçalho.
- `B/(components)/CycleQueue.tsx`: foco no título quando o botão que abriu o diálogo não existe mais.
- `B/(components)/CycleProgressTable.tsx`: selo quebra linha abaixo de `md`.
- `apps/app/__tests__/cycleDetailClient.test.tsx`: uma asserção e um teste. Os dois falham sem as correções.

## Verificar no `/test`

1. **Selo longo em 390 px e em 360 px** (correção desta etapa). Gravar no emulador um `removedBy.login` de 39 caracteres.
   A primeira coluna fica em 160 px, o selo quebra linha e os três botões de "Fila" aparecem sem rolar.
2. **Edição e avanço ao mesmo tempo.** Com o emulador, disparar em paralelo `POST …/queue` tirando a próxima pendente e a
   leitura do ciclo que conclui a tarefa rodando. Ou a tarefa sai e não ganha execução, ou a resposta é 409
   `CYCLE_ITEM_STARTED`. Repetir algumas vezes.
3. **Última pendente com ciclo pausado.** Fluxo F5 do plano: "Concluído", um aviso com o total sem as tiradas e o próximo
   ciclo da fila rodando.
4. **Card tirado noutro ciclo.** Tirar a tarefa do ciclo A, criar o ciclo B com ela e deixar rodar. Na tela de A, a linha
   segue "Tirada por", sem etapa, contador, decisão nem atividade de B; o selo do card leva a B.
5. **Foco ao mover.** Subir e descer pelo teclado, no Chromium: o foco fica no botão da mesma tarefa, inclusive quando
   ela chega à ponta. Ao descer, o React move o nó no DOM, e o jsdom não prova a volta do foco.
6. **Foco ao tirar e ao cancelar**, na página e no painel sobreposto, e se o tooltip abre quando o foco volta ao botão.
7. **Cancelar depois que a tarefa começou.** Abrir o diálogo, fazer a tarefa começar por outra aba, esperar a releitura
   e cancelar: foco em "Andamento".
8. **Tela velha.** Duas abas, reordenar numa e clicar na outra: texto de `CYCLE_ORDER_CHANGED` e tabela atualizada.
9. **Alvos de toque em 390 px.** Medir os três retângulos com ponteiro `coarse`; não podem se cruzar.
10. **Contraste** do título e do selo da linha tirada, claro e escuro.
11. **Cliques seguidos em "Subir".** Nenhuma recusa. O clique durante a requisição é ignorado, sem sinal visual.
12. **Atividade.** A mudança aparece na hora certa entre as entradas dos agentes.
13. **Papel.** `viewer` não vê a coluna e recebe 403 `BOARD_FORBIDDEN` no `POST` direto.

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| Edição e avanço em paralelo (do handoff) | Aberta. Precisa do emulador, porque o que se prova é a transação |
| Recusas de `editQueue` no repositório real (do handoff) | Aberta. O repositório em memória repete a regra; o emulador cobre só o caminho feliz |
| Ciclo de outro board em `POST …/queue` | Aberta. O teste de rota cobre id inexistente, não um ciclo de outro board |
| Corte em `MAX_CYCLE_QUEUE_CHANGES` | Aberta. Nenhum teste passa de 20 mudanças |
| Clique em mover com a edição anterior em voo | Aberta. O mock de `cycleDetailClient.test.tsx` fixa `isPending: false` |
| Foco ao cancelar sem o botão de origem | Fechada aqui |

## Decisões

| Decisão | Regra | Produto |
|---------|-------|---------|
| A ordem de publicação (API antes do app) fica como pendência, sem tolerância a `queueChanges` ausente no app | `least_impact` | não |
| O teto de 20 mudanças na atividade fica como está | `least_impact` | sim |
| O aviso de dependentes vai para a descrição do diálogo, pelo padrão de `ArtifactPreviewDialog.tsx` | `repo_pattern` | não |
| O selo quebra linha no celular em vez de cortar o login | `spec` | não |

## Pendências de infraestrutura

- Publicar a API antes do app nesta entrega.
- Antes de reverter a API, parar os ciclos ativos com tarefa tirada: a versão antiga lê `removed` como `pending` e pode
  iniciar a tarefa.

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm check` | `Checked 1733 files in 907ms. No fixes applied.` |
| `pnpm --filter <workspace> typecheck` | Sem erro em `api`, `app`, `sdk`, `kanban-contract`, `internationalization` e `runner` |
| `pnpm --filter api test apiErrorCodes` | 2 passando |
| `pnpm --filter app test cycleDetailClient` | 34 passando |

A suíte inteira não rodou nesta etapa.

## Plano de commits

1. `fix(app): keep focus and announce dependents when removing a cycle item`
   - `B/(components)/CycleQueue.tsx`
   - `B/(components)/RemoveCycleItemDialog.tsx`
   - `apps/app/__tests__/cycleDetailClient.test.tsx`
2. `fix(app): wrap long cycle item badges on mobile`
   - `B/(components)/CycleProgressTable.tsx`
3. `docs(features): cycle-queue-edit`
   - `docs/features/cycle-queue-edit/STATE.md`
   - `docs/features/cycle-queue-edit/review/review.md`

## Commits realizados

- `71abee88` `fix(app): keep focus and announce dependents when removing a cycle item`
- `9f62d5f1` `fix(app): wrap long cycle item badges on mobile`
- O terceiro commit é este arquivo com o `STATE.md`. Os três vão para `origin/feat/cycle-queue-edit` no fim da etapa.
