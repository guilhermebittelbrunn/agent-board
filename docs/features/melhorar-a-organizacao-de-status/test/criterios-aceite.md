# Critérios de Aceite (Checklist)

Escopo: status de spec traduzidos com selo, spec entregue indo para Concluído na sincronização, "Não prontas" agrupada por status e modo lista do board com preferência em cookie.
Legenda: ✅ verificado, ❌ falhou, 🔒 não verificado (o motivo está no item). O meio de verificação de cada item está em [`report.md`](report.md).

- [x] ✅ **Os sete status têm rótulo em português e tom próprio**
  `proposed`, `approved`, `in-progress`, `done`, `deferred`, `rejected` e `superseded` aparecem com rótulo do dicionário (vistos na tela: Proposta, Aprovada, Concluída e Adiada; os outros três só pelo teste de componente), cada um com cor de ponto e borda própria (tokens `--spec-*`, claro e escuro). Um status fora da lista aparece com o texto cru do arquivo, num selo neutro, sem quebrar a tela. O rótulo vem do dicionário, sem fonte monoespaçada.

- [x] ✅ **O mesmo selo aparece em "Não prontas", na prévia do board vazio, na página do card e na lista**
  Os quatro lugares usam `SpecStatusBadge`. Na prévia de colunas da criação do board (`BoardColumnsPreview`), o `readyStatus` continua cru ("Specs approved de specs/BACKLOG.md"), porque o corte da spec não a inclui; isso fica como follow-up de copy, não como falha.

- [x] ✅ **Spec com o status de entregue vira card em Concluído na sincronização**
  Com `backlog.deliveredStatus` (padrão `done`), uma spec nova com esse status entra em Concluído com `doneBySync: true`, e um card em Tarefas cuja spec passa a `done` é movido para lá. Card criado em Concluído grava `order: 0`. Se `deliveredStatus` não existir no `board.yml`, o default `done` vale e o arquivo antigo continua válido.

- [x] ✅ **Card em etapa, com ciclo ou com execução viva não muda de coluna na sincronização**
  Card em Análise, Executando, Revisando, Testando, Aguardando PR ou Rascunhos fica onde está, qualquer que seja o status da spec. A transação do `relocate` repete a checagem de raia, de `activeRunId` vivo, de `cycleId` e de exclusão, então uma corrida entre a leitura da sync e a gravação também pula o card.

- [x] ✅ **`rejected` e `superseded` ficam em "Não prontas", cada um no seu grupo**
  Os grupos seguem a ordem do ciclo de vida (Proposta, Em andamento, Adiada, Rejeitada, Substituída), com rótulo e contagem. Spec removida do repositório continua no grupo "Spec removida".

- [x] ✅ **Card entregue pela sincronização mostra "Entregue no repositório" e nenhum controle de execução**
  No quadro, o card em Concluído com `doneBySync` leva o selo "Entregue no repositório". Na página do card, o campo Estado traz o texto "A spec já estava entregue no repositório quando o backlog foi sincronizado. Nenhuma etapa rodou no board." no lugar do estado de execução e dos botões de rodar. O status da spec aparece como "Concluída".

- [x] ✅ **Card entregue pela sincronização volta a Tarefas só se foi a sync que o pôs em Concluído**
  Se o status deixa de ser o de entregue, o card volta para Tarefas apenas quando `doneBySync` é `true`. Card concluído pelo pipeline, pelo merge ou movido por uma pessoa (`move` e `planTrigger` zeram `doneBySync`) não volta. Na transação, a raia esperada `done` exige `doneBySync === true`; com o marcador `false` o card fica em Concluído.

- [x] ✅ **"Não prontas" mostra rótulo, grupo e contagem em português**
  Cada grupo tem título traduzido e contagem; cada linha leva o selo do status. O texto de abertura diz "Specs do backlog que ainda não têm o status Aprovada" usando o rótulo traduzido de `readyStatus`.

- [x] ✅ **Controle Kanban/Lista no topo do board, com preferência em cookie**
  O `radiogroup` "Modo de exibição do quadro" fica ao lado de "Nova spec". A escolha grava `x-board-view` (`kanban` ou `list`) e vale depois de recarregar e na volta pelo histórico. Sem cookie ou com valor inválido, abre em Kanban. Clicar no modo já ativo não troca nada. O cookie é um só para todos os boards; 🔒 abrir um segundo board não foi feito porque o ambiente só importa um repositório de exemplo.

- [x] ✅ **A lista abre no modo salvo sem passar pelas colunas**
  Com o cookie em `list`, o HTML devolvido pelo servidor já traz as seções da lista (8 seções com `aria-labelledby`) e o controle com Lista marcada. O `loading.tsx` lê o mesmo cookie e mostra o esqueleto de lista; a aparência desse esqueleto 🔒 não foi capturada porque o dev server compila na hora e o quadro carrega rápido demais para fotografar.

- [x] ✅ **Modo lista: seções na ordem do kanban, contagem visível recolhidas, Concluído recolhida**
  Cada raia é uma `section` com título (`h2`) que contém o botão do `Collapsible` (`aria-expanded`). Concluído começa recolhida com a contagem. Abre e fecha por clique e por teclado (foco no título + Enter). Tarefas mostra a posição numerada.

- [x] ✅ **No modo lista, o menu do card move, reordena e dispara; foco volta ao menu**
  Para um card de Tarefas o menu mostra Descer, Mover para Análise e as demais etapas. Depois de "Descer", a ordem mudou e o foco ficou em "Ações de <card>". Rodar de novo, Parar e Aprovar não existem na lista, por decisão do plano. 🔒 Viewer sem `prioritize` (lista sem menu): coberto só por teste de componente, porque exigiria um segundo usuário com papel de leitura no board.

- [x] ✅ **Light, dark e mobile sem regressão e com contraste AA**
  Kanban e lista conferidos em claro e escuro a 1440 px; em 390 px, em claro (o escuro a 390 px 🔒 não foi fotografado; os tokens são os mesmos do desktop). A 390 px a linha da lista quebra em duas, selos legíveis, Concluído e "Não prontas" cabem na largura). O texto dos sete selos fica em `foreground` sobre 15% do tom, e a razão de contraste medida está entre 14,5 e 16,6 nos dois temas, acima de 4,5.

- [x] ✅ **A transação do `relocate` funciona contra o Firestore real**
  Seis casos no emulador: move card na raia lida, pula card que saiu da raia, pula card com execução viva ou ciclo, não devolve a Tarefas card em `done` com `doneBySync: false`, devolve a Tarefas o que a sync pôs, e `move` zera o marcador.

- [x] ✅ **Documento antigo sem `doneBySync` lê como `false`**
  O mapper normaliza para booleano (`record.doneBySync === true`), então cards criados antes da mudança não ganham o selo de entregue e não voltam sozinhos para Tarefas.

- [x] ✅ **Sem `error.code` novo**
  A mudança não adiciona código de erro; `apiErrorCodesTranslated` segue verde.

## Roteiro de teste manual

Ambiente: `pnpm emulators` (JDK 21), `pnpm seed`, `pnpm dev`. Entre com GitHub pelo popup do emulador (conta nova, screen name `qa-<algo>`).

1. Em `/pt-br/boards/new`, escolha `agent-board-demo/sample-app` e clique em "Criar board". Esperado: o board abre com "Backlog ainda não sincronizado".
2. Clique em "Sincronizar backlog". Esperado: aviso "6 criados, 0 atualizados, 0 órfãos"; Tarefas com 3 cards (Busca por texto nos cards, Atalhos de teclado no quadro, Tema escuro), Concluído com 1 (Enxugar o fork do boilerplate) e "Não prontas 2 specs".
3. Abra "Não prontas". Esperado: grupos Proposta (Avisos no Slack...) e Adiada (Modo offline), cada linha com selo na cor do grupo.
4. Clique em "Lista". Esperado: o quadro vira seções; Concluído recolhida com "1"; `document.cookie` traz `x-board-view=list`.
5. Recarregue. Esperado: abre em Lista, com o controle marcado.
6. Abra um card de Tarefas e volte pelo botão do navegador. Esperado: continua em Lista.
7. Na lista, abra o menu de "Busca por texto nos cards" e escolha "Descer". Esperado: a ordem muda e o foco fica no botão de ações do mesmo card.
8. Focalize o título "Concluído" e aperte Enter. Esperado: a seção abre e mostra "Enxugar o fork do boilerplate" com os selos "Concluída" e "Entregue no repositório".
9. Abra "Enxugar o fork do boilerplate". Esperado: coluna Concluído, texto de entregue no campo Estado, sem botão de rodar, spec com selo "Concluída".
10. Alterne o tema e repita os passos 2 a 4 em 390 px de largura. Esperado: sem corte horizontal, selos legíveis.
11. Clique em "Kanban" duas vezes. Esperado: volta ao kanban na primeira; a segunda não muda nada.
12. Clique em "Sincronizar backlog" de novo. Esperado: nenhum card muda de coluna.
