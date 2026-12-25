# Critérios de Aceite (Checklist)

Status: ✅ medido ou coberto por teste, ❌ falhou, 🔒 depende de algo que não existe nesta máquina ou ainda não
aconteceu.

- [x] ✅ **Spec fora do índice vira card**
  Uma spec em `specs/features/` ou em `docs/features/<slug>/spec.md`, sem link no `BACKLOG.md`, entra na
  sincronização. A aberta vai para o fim de Tarefas, depois das que o índice lista, e a que tem o status entregue vai
  para Concluído. Meio: unit (`readBacklog`), rota e API no emulador (`release-notes` na última posição de Tarefas).

- [x] ✅ **O índice continua dando a ordem**
  Cards novos entram na ordem do índice, e os de fora entram depois, com as entregues antes das abertas e cada grupo em
  ordem de caminho. A ordem que a pessoa montou no board não muda em outra sincronização. Meio: unit e rota.

- [x] ✅ **Spec que saiu do índice não vira órfã**
  Se o arquivo existe numa das pastas, o card segue ligado a ele. Card sem arquivo em lugar nenhum continua virando
  órfão, e card nascido no board continua protegido. Meio: unit, rota e medição com os arquivos deste repositório
  (nenhum órfão em 87 specs).

- [x] ✅ **Link velho de spec arquivada some do aviso**
  O índice aponta para `specs/features/<id>.md`, a spec está na pasta da feature, e `skipped` não a cita, mesmo quando
  a pasta tem nome diferente do `id`. O link de uma spec que não existe em pasta nenhuma continua como `not_found`.
  Meio: unit e API no emulador (aviso só com `legacy-export`).

- [x] ✅ **Dependência entregue desbloqueia sem a tabela**
  Uma spec com `depends_on` numa entregue que o índice não cita fica sem bloqueio. Dependência aberta segue como
  `dependency_pending` e a que não existe segue como `dependency_missing`. Meio: unit e API no emulador.

- [x] ✅ **Arquivo que não mudou não é lido**
  Com o mesmo sha e a versão atual do leitor, a sincronização usa o card, inclusive quando o arquivo mudou de pasta.
  Card com `spec.ref`, rascunho, status vazio ou versão antiga é relido. Meio: unit e medição neste repositório (91
  leituras na primeira passada, 4 na segunda, 91 de novo com os cards sem `specReadVersion`).

- [x] ✅ **Segunda sincronização não regrava card**
  Sem mudança no repositório, o resultado volta todo como `unchanged`. Meio: API no emulador (os 12 documentos de
  `card` mantiveram o `updateTime`) e medição neste repositório (0 escritas em 87).

- [x] ✅ **`specReadVersion` fica na API**
  O campo vai para o documento do Firestore com valor 1 e não sai em `cards/sync`, `GET cards` nem no detalhe do card.
  Card antigo, sem o campo, lê `null` e é relido. Meio: unit (mapper) e API no emulador.

- [x] ✅ **Card criado durante a leitura do GitHub sobrevive**
  Outra sincronização ou um disparo cria o card enquanto a árvore é lida, e o plano não o regrava por cima. A faixa, a
  etapa e o `activeRunId` continuam. Meio: rota (teste novo, que falha quando o plano volta a usar a lista antiga).

- [x] ✅ **O limite conta só leitura**
  Só os arquivos lidos contam para o teto de 200. Acima dele, o que sobra aparece como `limit`, o card existente mantém
  o sha antigo e a sincronização seguinte o relê. Meio: unit, com a árvore completa, cortada e ausente.

- [x] ✅ **Árvore cortada volta ao índice**
  Com `truncated` ou árvore ausente, nenhum card conhecido pela pasta vira órfão por falta de informação, e o link
  velho ainda acha a spec na pasta da feature. Card cujo arquivo foi procurado e não existe vira órfão. Meio: unit e
  medição neste repositório com a árvore marcada como cortada (87 specs, nenhum órfão).

- [x] ✅ **Erro do GitHub na árvore não grava nada**
  Limite de taxa ao ler a árvore responde 503 com `GITHUB_RATE_LIMITED`, mesmo com o índice legível. Nenhum card é
  criado e a sincronização não é registrada no board. Erro que não vem do GitHub não é engolido. Meio: rota e unit.

- [x] ✅ **Índice ausente continua sendo erro**
  A resposta é 422 com `BOARD_BACKLOG_INDEX_NOT_FOUND`, mesmo com specs nas pastas, e nada é gravado. Backlog manual
  segue em 409 com `BOARD_BACKLOG_SOURCE_MANUAL`. Meio: unit e rota.

- [x] ✅ **Duplicada tem dono definido**
  Dois arquivos com o mesmo `id` geram um card só, e o perdedor aparece em `skipped` com `slug_duplicated` e o caminho.
  Vale a ordem do índice; fora dele, vence a entregue. Meio: unit, nos dois casos.

- [x] ✅ **Documento que não é spec fica de fora**
  README, TEMPLATE, o índice e arquivos sem frontmatter não viram card. Symlink (`120000`) não é descoberto pela pasta
  e continua lido quando o índice o cita. Meio: unit.

- [x] ✅ **Template de pasta é respeitado**
  Com `specAuthoring.path: specs/{slug}/spec.md`, cada arquivo quebrado ganha o slug da pasta, não `spec`. Um template
  com `{slug}` repetido e seguido de dígito continua casando. Meio: unit.

- [x] ✅ **Fechamento mexe só na spec**
  O commit do fechamento tem a spec movida e os documentos com link corrigido, sem `BACKLOG.md` nem `AUDIT.md`, e a
  evidência está em `## Entrega`. Meio: ensaio do §9 num clone descartável. O commit real desta spec ainda não existe.

- [x] ✅ **Duas specs fechadas em paralelo não conflitam em `specs/`**
  Duas branches fecham specs diferentes e entram uma depois da outra sem conflito. Um documento fora de `specs/` que
  cite as duas em linhas vizinhas ainda conflita, como o plano previu nos riscos. Meio: git real num clone.

- [x] ✅ **Só a auditoria completa escreve no índice**
  Nenhum comando, agent, skill ou trecho do kit manda editar `BACKLOG.md` ou `AUDIT.md` fora do `/spec --sync` sem
  slug, e o cabeçalho do `BACKLOG.md` diz a data da última auditoria. Meio: `grep`. Sobra uma frase em
  `.claude/cycle-policy.md:126-127`, que manda o `/cycle` registrar pendência no `AUDIT.md`; está no relatório.

- [x] ✅ **Kit antigo segue funcionando**
  Um repositório com kit 9 e índice em dia mantém os cards e a ordem. O `--update` troca só os trechos do `/spec` e do
  `/test` e grava `kit-version` 10. Meio: `apply.mjs` num clone, unit e a suíte do app (aviso de versão do kit).

- [x] ✅ **Permissão e contrato intactos**
  `viewer` recebe 403 `BOARD_ROLE_INSUFFICIENT`, quem não é membro recebe 404 `BOARD_NOT_FOUND`, quem não tem sessão
  recebe 401 e o operador sincroniza. O corpo da resposta não ganhou campo. Meio: rota e API no emulador.

- [x] ✅ **O sha da árvore é o do arquivo**
  `git/trees` e `contents` devolvem o mesmo sha, o que permite reaproveitar o card. Meio: quatro arquivos comparados no
  GitHub real.

- [ ] 🔒 **Os conflitos só em `specs/` caem**
  A medição da spec (32 de 46 merges com conflito só em `specs/`) precisa ser refeita cerca de duas semanas depois da
  entrega. Até lá não há dado.

## Roteiro de teste manual

Precisa de JDK 21 no `PATH` e da pilha própria (`pnpm stack:up`). Use só as URLs que o comando imprimir.

1. Entre no app com o GitHub do emulador, criando uma conta com screen name `octo`. Esperado: você chega à lista de
   boards.
2. Importe `agent-board-demo/sample-app`. Esperado: o board é criado.
3. Clique em sincronizar o backlog. Esperado: 12 cards, `release-notes` no fim de Tarefas como não pronta,
   `fork-cleanup` em Concluído e o aviso citando apenas `specs/features/legacy-export.md`.
4. Sincronize de novo. Esperado: 0 criadas, 0 atualizadas e o mesmo aviso.
5. Mude a ordem de duas tarefas prontas e sincronize. Esperado: a ordem escolhida se mantém.
6. Convide `qa-reader` como leitor e tente sincronizar com essa conta. Esperado: a ação é recusada.
7. Num repositório real já importado, feche uma spec pelo `/test` e faça o merge. Sincronize. Esperado: o card vai
   para Concluído, quem dependia dele sai do bloqueio e o `BACKLOG.md` não mudou.
8. `pnpm stack:down`. Esperado: o comando lista as portas liberadas.
