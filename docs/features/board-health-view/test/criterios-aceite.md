# Critérios de Aceite (Checklist)

Status: ✅ medido e aprovado, ❌ falhou, 🔒 não verificado por inteiro. Medição feita em 2026-12-23 numa pilha própria do emulador.

- [x] **Card sem evento há 3 dias aparece** ✅
  Um card em Rascunhos ou numa etapa parado há 72 h ou mais aparece com "há 3 dias" ou o número maior; com 72 h menos 1 ms, não aparece. No navegador, o card parado há 3 dias entrou com "há 3 dias" e o de 1,5 dia ficou fora do limite 3. A fronteira de 1 ms é coberta pelo teste do contrato.

- [x] **Escrita que não é movimento não esconde o card** ✅
  Um card em Aguardando PR parado há 6 dias, com `updatedAt` do momento da semeadura, continuou na lista como "há 6 dias". O efeito de um merge real na base sobre `behindBy` depende do GitHub e não foi exercitado.

- [ ] **Movimento de verdade tira o card da lista** 🔒
  Disparar, terminar ou parar uma execução, mover o card ou abrir a PR zera a contagem. O cálculo está coberto pelo teste do contrato. Ninguém disparou uma etapa com a página aberta para ver o card sair.

- [x] **Só trabalho em andamento** ✅
  Tarefas, Concluído e Descartados ficam fora, mesmo antigos: um card concluído há 30 dias não apareceu. Card na fila há 15 dias apareceu e card de etapa que saiu do `board.yml` apareceu como "Etapa removida". Descartados está coberto só pelo teste do contrato.

- [x] **Agrupado por estado** ✅
  Os grupos saíram na ordem Falhou, Aguardando você, PR aberta, Na fila, Rodando, Parado, sem grupo vazio. "Aguardando aprovação" e falha com PR aberta estão cobertos pelo teste de agrupamento; no navegador, o card de análise concluída ficou em "Parado", porque a etapa semeada não pedia aprovação. Execução que nenhum runner pegou, inclusive à espera do limite do Claude, saiu em "Na fila".

- [x] **O mais antigo primeiro** ✅
  Dentro do grupo, o card parado há mais tempo vem no topo (15 dias antes de 4; 4 antes de 3). Cada linha mostra título, coluna e há quantos dias.

- [x] **Limite configurável na tela** ✅
  O seletor oferece 1, 3, 7 e 14 dias e começa em 3. As contagens foram 9, 7, 2 e 1 cards. A troca não gerou pedido de métricas nem de página; só o polling incremental dos cards que já rodava por haver execução ativa.

- [x] **Limite na URL, junto do período** ✅ com ressalva
  `?stalled=7` abre em 7 dias; `?stalled=2`, `abc` e vazio viram 3; voltar para 3 remove o parâmetro. Trocar um de cada vez preserva o outro. Ressalva: ao trocar o período e, 30 ms depois, o limite, a troca de período se perde (a URL fica só com `?stalled=1` e o período segue em 7 dias).

- [x] **Atalho para o card** ✅
  O título abre `/boards/[id]/cards/[slug]`. Voltar devolveu `?period=30&stalled=7` com os dois seletores marcados.

- [x] **Carregando nunca parece vazio** ✅
  Com a leitura dos cards atrasada em 4 s, a seção mostrou "Carregando os cards…" e três esqueletos, sem o texto de vazio.

- [x] **Erro dos cards não derruba as métricas** ✅
  Com 500, houve duas tentativas e a mensagem apareceu só na seção, com "Intervenções por tipo" visível. `BOARD_NOT_FOUND` mostrou "Board não encontrado." e `FIRESTORE_QUOTA_EXCEEDED` levou a `/pt-br/unavailable`. Um código desconhecido aparece como "500 - Internal Server Error", comportamento do tratamento comum de erros. A releitura que falha e mantém a lista está coberta por teste de componente.

- [x] **Vazio** ✅
  Board sem nenhum card mostrou "Nenhum card sem movimento há 3 dias ou mais." e board com cards e nenhum parado há 14 dias mostrou a mesma frase com 14. A forma "há 1 dia ou mais" não foi vista no navegador.

- [ ] **Só leitura** 🔒
  A seção tem apenas o seletor e os links, sem botão de ação. A visão de quem tem papel de leitura não foi exercitada no navegador.

- [x] **Tema, tamanho e acessibilidade** ✅ com ressalva
  Em 360, 390, 640 e 1280 px não houve rolagem horizontal; o menor contraste medido foi 5,36:1. O seletor tem o nome "Mínimo de dias sem movimento", tem 40 px de altura até 640 px e responde a setas, Espaço e Enter. Ressalva: com um nome de coluna de 75 caracteres a 640 px, o título encolhe para 27 px de largura e quebra letra a letra. Com 35 caracteres o título fica com 260 px.

## Roteiro de teste manual

1. Suba a pilha com `pnpm stack:up`, entre com GitHub numa conta nova do emulador e importe `agent-board-demo/sample-app`. Abra Números: a seção mostra "Nenhum card sem movimento há 3 dias ou mais."
2. Clique em "Sincronizar backlog" no quadro. Os cards entram em Tarefas e a seção continua vazia.
3. Grave no Firestore do emulador cards em etapas com `movedAt` de 2, 4 e 15 dias, um com `state: "failed"`, um com `waiting_input`, um com PR aberta e um com `activeRun.phase: "waiting_runner"`. Recarregue Números: cada card aparece no grupo do seu estado, o mais antigo primeiro.
4. Clique em 1, 7 e 14 dias e volte para 3. A lista muda na hora e a URL ganha e perde `?stalled=`.
5. Abra `?stalled=2`, `?stalled=abc` e `?stalled=`: 3 dias marcado, sem erro.
6. Com `?period=30&stalled=7`, abra um card pelo título e volte. Os dois seletores continuam marcados.
7. Bloqueie `/boards/[id]/cards` com 500: a mensagem aparece só na seção.
8. Repita o passo 3 em tema escuro e em 360 px. Percorra o seletor com as setas e os links com Tab.
