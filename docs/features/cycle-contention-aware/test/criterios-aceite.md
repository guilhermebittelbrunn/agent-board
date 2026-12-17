# Critérios de Aceite (Checklist)

- [ ] **O parser lê `contends_on` e normaliza os caminhos**
  `parseSpecFrontmatter` devolve `contendsOn` com os caminhos da spec sem espaço nas pontas, sem `./` no
  início, sem `/` no fim e sem barra repetida. Sem o campo, com valor que não é lista ou com um item que
  não é texto, devolve `[]`. Caminhos repetidos depois da normalização aparecem uma vez e a lista para em
  20. Caso-limite: `/apps/x.ts` e `apps/x.ts` continuam diferentes (a barra inicial não é removida).

- [ ] **O card guarda `contends_on` da spec**
  Depois de "Sincronizar backlog", `spec.contendsOn` do card é igual ao frontmatter normalizado. Um card
  gravado antes da mudança, com o mesmo `sha`, é regravado no próximo sync e ganha o campo; um card sem
  `contends_on` não gera escrita nova. Aprovar um rascunho de spec grava o `contendsOn` do arquivo
  aprovado. Um documento de card sem o campo, ou com valor que não é lista de texto, é lido como `[]`.

- [ ] **O item do ciclo copia os arquivos do card na criação**
  Cada item guarda o `contendsOn` que o card tinha no momento da criação do ciclo, tanto no ciclo manual
  quanto no agendado (os dois passam por `createCycle`). Mudar a spec depois não altera o ciclo existente.
  Ciclo antigo, sem o campo nos itens, é lido como `[]` e roda como antes.

- [ ] **A vaga pula a spec que disputa arquivo**
  Com concorrência 2, ao abrir uma vaga o ciclo inicia o primeiro item pendente cujos arquivos não cruzam
  com os dos itens `running` nem com os que começam no mesmo avanço. Com A e B no mesmo arquivo e C livre,
  começam A e C; B começa quando A sai do ciclo por qualquer resultado (`done`, `failed`,
  `waiting_input`, `skipped`, `stopped`). Retomar um ciclo pausado aplica a mesma regra.

- [ ] **Sem candidata, a vaga espera e a leitura não escreve**
  Se todo item pendente cruza com algum `running`, nenhum começa e o ciclo não termina. Abrir ou recarregar
  a tela do ciclo nesse estado não dispara avanço nem escreve no Firestore: `board.revision` e o
  `updateTime` do documento do ciclo ficam como estavam (`reconcileCycle` devolve `false`).

- [ ] **Concorrência 1 não muda**
  Com uma vaga, os itens rodam na ordem do ciclo, um por vez, declarem ou não os mesmos arquivos. A tela
  não mostra linha de espera por arquivo; o item pendente aparece só como "Aguardando a vez".

- [ ] **Spec sem `contends_on` continua paralelizável**
  Item com `contendsOn` vazio nunca espera por contenção e nunca impede outro item, mesmo com a outra spec
  declarando arquivos.

- [ ] **A tela mostra com quem o item disputa arquivos**
  Na tabela "Andamento", o item pendente impedido por um item rodando mostra, abaixo do selo, "Espera por
  <título>: mexem nos mesmos arquivos.", com títulos separados por vírgula quando há mais de um. A linha
  usa o título da spec, nunca o caminho. Ela some quando o item impedido sai do estado pendente ou quando
  o item que o barrava sai do ciclo; não aparece em item rodando, item sem contenção ou item que já saiu.
  Com o ciclo pausado e o bloqueador ainda rodando, a linha continua.

- [ ] **A linha de espera é legível em tema claro, escuro e 390 px**
  O texto (12 px, `text-muted-foreground`) tem contraste de pelo menos 4,5:1 nos dois temas, quebra de
  linha dentro da célula sem empurrar as colunas e não gera rolagem horizontal da página em 390 px (a
  tabela rola dentro da própria caixa).

- [ ] **Sem `error.code` novo e sem texto solto**
  A frase vem de `cycles.detail.progress.contention` no dicionário, com `fillMessage`. `apiErrors` não
  muda e `apiErrorCodes` continua passando.

## Roteiro de teste manual

Ambiente: `pnpm emulators`, `pnpm seed`, `pnpm dev`, ou `pnpm stack:up` e as URLs que ele imprime. Entrar
com GitHub pelo popup do emulador (conta de QA, por exemplo `qa-contention@example.com`).

1. Importar `agent-board-demo/sample-app` em "Novo board" e clicar "Criar board". Esperado: o quadro abre
   com as colunas do `board.yml`.
2. Clicar "Sincronizar backlog". Esperado: `search-cards`, `keyboard-shortcuts` e `dark-theme` em Tarefas,
   prontos. No documento do card (emulador), `search-cards` e `keyboard-shortcuts` têm
   `spec.contendsOn = ["apps/app/board/Board.tsx"]` (o segundo declara `./apps/...` no arquivo);
   `dark-theme` tem `[]`.
3. Em Ciclos > Novo ciclo, escolher `search-cards`, `keyboard-shortcuts`, `dark-theme` nessa ordem,
   "Até 2" em "Tarefas ao mesmo tempo", e "Iniciar ciclo com 3 tarefas". Esperado: `search-cards` e
   `dark-theme` "Rodando"; `keyboard-shortcuts` "Aguardando a vez" com "Espera por Busca por texto nos
   cards: mexem nos mesmos arquivos."
4. Clicar "Pausar". Esperado: o selo vira "Pausado" e a linha de espera continua.
5. Anotar `board.revision` e o `updateTime` do ciclo no emulador, recarregar a tela três vezes e comparar.
   Esperado: nenhum dos dois muda.
6. Alternar para o tema claro e para o escuro; repetir em viewport de 390 px. Esperado: a linha aparece
   nos quatro casos, sem rolagem horizontal da página.
7. Abrir o card `search-cards` e parar a execução. Esperado: na tela do ciclo `search-cards` vira "Parada"
   e a linha de espera desaparece.
8. Clicar "Retomar". Esperado: `keyboard-shortcuts` passa a "Rodando".
9. Repetir 3 com "Uma por vez" em um board recém-sincronizado. Esperado: ordem 1, 2, 3, nenhuma linha de
   espera, `keyboard-shortcuts` só começa depois de `search-cards`.
