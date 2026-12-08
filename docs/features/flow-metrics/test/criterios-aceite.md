# Critérios de Aceite (Checklist)

Legenda: ✅ verificado, ❌ falhou, 🔒 não verificado (o motivo está no critério). `[x]` marca os ✅.
Meios: unit (Vitest), rota (Vitest com repositório e guard mockados), emulador (Vitest contra o Firestore
emulado), e2e (app e API rodando, dirigidos com `agent-browser`), manual (roteiro no fim).

- [x] **Página Números acessível pela navegação do board** — ✅ e2e
  A entrada "Números" aparece no cabeçalho do board, entre Descobertas e Configuração, e no menu móvel de
  390 px. Ela leva a `/boards/<id>/metrics` e fica com `aria-current="page"` na própria página. O viewer vê a
  entrada e a página inteira, porque a página só lê. Testes de unit: `boardSectionNav.test.tsx` (6 seções).

- [x] **Autorização espelhada na API** — ✅ rota + e2e (401 sem sessão: 🔒 só no guard compartilhado)
  `GET /boards/:id/metrics` passa por `requireBoardApi("view")` (a rota pede a capacidade `view`, conferida no
  teste de rota). Quem não é membro recebe 404 `BOARD_NOT_FOUND`, e a tela mostra "Board não encontrado". No
  e2e, uma conta sem vínculo abriu a página e viu "Erro 404 — Board não encontrado". A resposta sem sessão
  (401) vem do guard compartilhado e não foi exercitada separadamente.

- [x] **Período de 7 ou 30 dias, guardado na URL** — ✅ e2e + rota
  A página abre em 7 dias sem `period`. Trocar para 30 dias muda a URL para `?period=30`, o resumo passa a
  "29 de 30" dias sem intervenção, e a escolha continua marcada depois de recarregar. `?period=14` abre em 7
  dias na tela. Direto na API, `period=14` responde 400 `VALIDATION_FAILED` (teste de rota).

- [x] **Dias de calendário no fuso de quem lê** — ✅ e2e + unit + rota
  A linha de contexto mostra "De 1 de dez. a 7 de dez. · calculado às 16:19" no fuso do navegador
  (America/Sao_Paulo). Sem o cookie `x-timezone`, o servidor calcula em UTC e o cliente refaz uma vez com
  `timeZone=America%2FSao_Paulo`: no Network apareceram 1 chamada do navegador (mais o preflight OPTIONS) além
  da do servidor. `timeZone` inválido ou com 65 caracteres responde 400 `VALIDATION_FAILED`; sem
  `timeZone`, a API usa UTC.

- [x] **Specs que chegaram a Aguardando PR** — ✅ unit + e2e; 🔒 rótulo de board sem etapa de PR
  Conta cards distintos com run terminada na etapa com `pullRequest`. Runs `pr_comment`, `pr_conflict`,
  `pr_checks`, `retry`, `usage_limit`, `rerun` e `answer` não contam como chegada, e duas runs do mesmo card
  contam uma vez (`flowMetrics.test.ts`, com o caso novo de `retry` sozinho). No e2e, três cards chegaram à
  etapa e o número mostrou 3. O rótulo "Chegaram à PR" com "—", para board sem etapa de PR, não foi visto na
  tela: o único board do emulador (sample-app) tem a etapa.

- [x] **Specs concluídas** — ✅ e2e pelo merge; 🔒 movimento manual até Concluído
  Conta os cards que entraram em Concluído no período, sem os `doneBySync` e sem os apagados. Fazer o merge da
  PR de um card pela tela do card passou "Concluídas" de 0 para 1; o card que a sincronização do backlog já
  trazia em Concluído ficou de fora. "Movimentos manuais" ficou em 0 depois do merge, porque merge não é
  movimento de pessoa. A UI não oferece mover um card de Aguardando PR direto para Concluído, então a conta
  "mover soma 1 em Concluídas e 1 em movimentos" ficou só no unit.

- [x] **Intervenções e o que fica à parte** — ✅ unit + e2e (3 tipos)
  Três disparos à mão deram "Etapas disparadas à mão = 3" e "Intervenções = 3". Responder a pergunta do agente
  somou 1 em "Respostas a perguntas" sem entrar em intervenções. Aprovações, descartes, paradas, rodar de novo,
  movimentos e ciclo iniciado à mão estão cobertos no unit do contrato (`flowMetrics.test.ts`, incluindo
  `personEventGroup`); a tabela mostrou todos os tipos, zeros inclusive. Pausar e retomar disparos não
  contam, e disparos automáticos não contam em nada.

- [x] **Dias sem intervenção** — ✅ e2e + unit
  O resumo mostra "6 de 7" com a nota "Conta o dia de hoje até agora." porque todas as intervenções do board
  de teste são de hoje. No período de 30 dias, "29 de 30". Dia só com respostas ou aprovações continua
  contando como dia sem intervenção (unit).

- [x] **Falhas por etapa e por motivo** — ✅ e2e + unit
  Um script do executor falso fez a Análise de um card falhar: a tabela por etapa mostrou 1 falha em Análise e
  a tabela de motivos, "Análise · Fechada pelo agente · 1". Run parada não é falha e `endReason` nulo vira
  "Fechada pelo agente" (unit). O texto "Nenhuma falha no período." não apareceu, porque o período teve falha.

- [x] **Novas tentativas que deram certo** — ✅ e2e + unit
  Depois da falha seguida de nova tentativa e sucesso, a Análise mostrou "1 de 1"; as outras etapas mostraram
  "0 de 0". "Rodar de novo" feito por pessoa entra em intervenções, não nesta coluna (unit). O "0 de 0" repetido
  em quatro linhas é ruído; ver Qualidade visual no relatório.

- [x] **Tempo médio por etapa** — ✅ e2e + unit
  Cada etapa com sucesso mostrou o tempo médio no formato da aba Execuções ("3 s"; Revisando chegou a
  "1 min 13 s" depois do terceiro card). Run sem início ou sem fim fica fora da média, e etapa sem sucesso mostra
  "Sem dado" (unit de `flowMetricsRows`).

- [x] **Linhas de etapa** — ✅ e2e + unit
  A tabela por etapa listou Análise, Executando, Revisando, Testando e Aguardando PR, na ordem do `board.yml`.
  Etapa fora do arquivo vai ao fim com a chave como nome e a etapa de escrita de spec aparece como Rascunhos
  (unit). Runs de descoberta ficam fora de todos os números (unit).

- [x] **Teto de leitura** — ✅ rota + emulador; 🔒 aviso na tela
  A rota devolve `truncated: true` quando uma consulta chega ao teto (1000 runs, 1000 eventos, 500 cards) e
  `false` abaixo dele. As consultas reais rodaram no emulador: `limit` corta pelos mais recentes. O aviso de
  teto na tela não foi visto, porque forçá-lo exigiria mais de 500 cards ou um mock da resposta que a troca de
  período (navegação do servidor) não deixa interceptar.

- [x] **Sem leituras repetidas** — ✅ e2e (parcial)
  Abrir a página fez uma chamada do servidor e, só sem cookie de fuso, uma do navegador. Trocar de período
  navega e o servidor refaz o cálculo; não houve polling nas requisições capturadas. O `staleTime` de 5
  minutos e a volta ao período anterior vêm do hook, coberto em `useFindBoardFlowMetrics.test.tsx`.

- [x] **Índice ausente** — ✅ rota; 🔒 tela
  Com a consulta de runs falhando com `FAILED_PRECONDITION` (código 9), a rota responde 503
  `FLOW_METRICS_INDEX_MISSING`, e `apiErrorCodesTranslated` confirma a copy em `apiErrors`. O emulador não
  exige índice composto, então a tela de erro não foi produzida de verdade e o índice só se prova em produção
  (`docs/PRE-PRODUCTION.md`).

- [ ] **Estados da tela (carregando, vazio, erro)** — 🔒
  O cheio foi visto em light, dark e 390 px. O vazio ("Nada passou pelo board neste período.") tem unit de
  `isFlowMetricsEmpty`, agora com as condições `reachedPullRequest` e `retries`. O carregamento (skeleton) e o
  erro de carga não foram capturados: o emulador só comporta um board (sample-app) e ele já tem atividade, e a
  troca de período vai pelo servidor, então não há como forçar o estado sem alterar código.

- [x] **Tema e tamanho de tela** — ✅ e2e
  Light e dark legíveis em 1280 px e em 390 px; em 390 px o resumo fica em duas colunas, a página não tem
  rolagem horizontal (`scrollWidth` 390 = `innerWidth` 390) e a tabela "Por etapa" rola dentro da própria
  caixa. O contraste dos textos foi lido nos prints, não medido com ferramenta.

- [x] **Nada muda fora da página** — ✅ suíte
  `pnpm test` do root passou (14 de 14 tarefas, incluindo `test:emulator`), com os testes da aba Execuções e
  dos disparos inalterados. A mesma duração aparece no card depois de `runDurationMs` ir ao contrato (suíte do
  contrato e do app verdes).

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`, login com a conta de seed ou com a do GitHub no
emulador, board importado de `agent-board-demo/sample-app`. Dados de acesso do emulador estão em
`docs/SETUP.md`.

1. Abra o board e clique em "Números" no cabeçalho. Esperado: URL `/boards/<id>/metrics`, "Números" marcado,
   período 7 dias, resumo com seis cartões e três tabelas.
2. Dispare uma etapa de um card pelo menu ("Mover para Análise" e "Disparar Análise"). Volte a Números.
   Esperado: "Etapas disparadas à mão" e "Intervenções" +1.
3. Faça o card falhar uma vez (`pnpm --filter api fake-executor script <boardId> <slug> failed`) e libere a
   nova tentativa (`fake-executor due`). Esperado: 1 falha na etapa, "1 de 1" em novas tentativas e o motivo
   "Fechada pelo agente" em falhas por motivo.
4. Responda a uma pergunta do agente. Esperado: "Respostas a perguntas" +1 e "Intervenções" sem mudança.
5. Faça o merge da PR do card. Esperado: "Concluídas" +1.
6. Troque para 30 dias. Esperado: URL `?period=30`, "Dias sem intervenção" em "X de 30". Recarregue: a escolha
   fica. Abra `?period=14`: volta a 7 dias.
7. Apague o cookie `x-timezone`, recarregue e conte as chamadas a `/metrics` no Network. Esperado: uma do
   servidor e uma do navegador, esta com `timeZone=<fuso do navegador>`.
8. Repita a página em dark e a 390 px (ferramentas do navegador). Esperado: sem rolagem horizontal da página;
   a tabela "Por etapa" rola dentro da caixa.
9. Entre como viewer do board. Esperado: a página inteira, sem botões de ação no quadro. Entre com uma conta
   sem vínculo: "Board não encontrado" (404).
10. Em produção, depois de publicar os índices de `firestore.indexes.json`: abra Números. Esperado: números
    em vez de "Os números estão indisponíveis no momento."
