# Critérios de Aceite (Checklist)

Status medido no `/test`: ✅ passou, ❌ falhou, 🔒 não verificado. O meio de cada medição está no `report.md`.

- [x] **Sem a opção, nada muda** ✅
  Num `board.yml` sem `requireChecks` (ou com `true`), uma PR aberta, pronta e sem nenhum check continua
  com "Fazer merge" desabilitado, e a rota responde 409 `PULL_REQUEST_CHECKS_NOT_PASSING`. O bloco Checks
  segue dizendo "Nenhum check concluído ainda" e o card não mostra "Sua vez". Medido no browser com o campo
  omitido e com `true`, e na rota com os dois valores.

- [x] **Merge liberado sem checks com `requireChecks: false`** ✅
  Com a opção desligada na etapa de PR, uma PR aberta, fora de rascunho, `mergeability` `clean` e nenhum
  check na cabeça pode ser mergeada pelo botão. O merge foi feito pelo diálogo de confirmação e o card foi
  para Concluído, com "Mergeada por @qa-merge-admin". O caso `behind` está só nos testes do contrato. O segundo
  clique bloqueado pelo `isPending` não foi exercitado no browser.

- [x] **Check rodando ou com falha continua bloqueando** ✅
  Com a opção desligada, a PR da branch `feat/qa-pr-checks-failing` mostra "Checks falhando", o botão fica
  desabilitado com "Os checks da PR ainda não passaram." e a rota responde 409 `PULL_REQUEST_CHECKS_NOT_PASSING`.
  Check em andamento está coberto por teste de ação e de contrato, não pelo browser.

- [x] **Rascunho, conflito e bloqueio continuam recusando** ✅
  Com a opção desligada e sem checks, a PR em rascunho mantém "Fazer merge" desabilitado (observado antes de
  "Marcar como pronta"). `conflict`, `unknown` e `blocked` seguem em `PULL_REQUEST_NOT_MERGEABLE` pelos testes do contrato e da ação.

- [x] **Mesma regra na rota, no botão e no "Sua vez"** ✅
  Para a mesma PR e a mesma config, a rota, o botão e o "Sua vez" concordaram. Com `false`: selo no
  cabeçalho, "Sua vez: a pull request está pronta. Revise e faça o merge.", borda e selo no quadro, selo na
  Lista. Com campo omitido ou `true`: nenhum dos três.

- [x] **Bloco Checks diz "Sem checks"** ✅
  Com a opção desligada e nenhum check, o bloco mostra "Sem checks". Com a opção ligada e lista vazia mostra
  "Nenhum check concluído ainda". Com um check falhando, a lista e o resumo aparecem como antes. Conferido em
  claro, escuro e mobile.

- [x] **Check de commit anterior não conta** ✅
  Coberto pelo teste do contrato (filtro por `headSha`). Não há como gravar check de cabeça antiga no GitHub
  falso pela UI, então não foi medido no browser.

- [ ] **PR de registro de descarte segue a mesma regra** 🔒
  Exige o `discard.via` configurado e um repositório real. O caminho é o mesmo `settlePullRequest` já
  existente; não foi exercitado.

- [x] **Validação do `board.yml`** ✅
  `requireChecks` aceita só booleano; os testes de `boardConfig` e `boardConfigYaml` cobrem o tipo errado.

- [ ] **Troca registrada na recarga** 🔒
  O `diffBoardStages` está provado por teste. A rota de recarga do GitHub falso responde "Nada mudou desde a
  última leitura" quando o sha da `main` não muda, e o sha é fixo no emulador. Não deu para provocar a troca.

- [x] **Papéis** ✅
  Teste de componente novo: `viewer` com a opção desligada vê "Sem checks" e nenhum botão de merge nem de
  "Marcar como pronta". A rota de merge continua em `requireBoardApi("trigger")` (testes de rota existentes).
  Não houve sessão de `viewer` no browser.

- [x] **Documentação** ✅
  `docs/board/IMPORT.md` e `kit/.kanban/board.yml` trazem a opção (conferido no diff e pela revisão).

## Roteiro manual

1. `pnpm emulators`, `pnpm seed`, `pnpm dev`. Entre com GitHub pelo popup do emulador (screen name livre).
2. Importe `agent-board-demo/sample-app`. Crie duas tarefas pelo "Nova tarefa" com os títulos
   `qa-pr-no-checks` e `qa-pr-checks-failing` (o título vira slug e a branch `feat/<slug>`). Aprove cada uma,
   mova para Análise e dispare; o executor falso leva até "Aguardando PR".
3. Opção padrão: abra `qa-pr-no-checks`, clique em "Marcar como pronta para review". Esperado: bloco
   "Nenhum check concluído ainda", "Fazer merge" desabilitado com "Os checks da PR ainda não passaram.", sem "Sua vez".
4. Grave `config.stages[<pr>].pullRequest.requireChecks = false` no documento do board (script
   `firebase-admin` apontado para o emulador) e recarregue o card. Esperado: "Sem checks", "Fazer merge"
   habilitado, "Sua vez" no cabeçalho, no quadro (borda e selo) e na Lista.
5. Em `qa-pr-checks-failing` com a opção desligada: "Checks falhando" e botão desabilitado.
6. Em `qa-pr-no-checks`, clique em "Fazer merge" e confirme. Esperado: "Mergeada", card em Concluído.
7. Repita 3 a 6 nos temas claro e escuro e com a janela em 390 px.
