# Critérios de Aceite (Checklist)

- [ ] **Artefatos agrupados por etapa, na ordem das colunas**
  A aba Artefatos do card mostra um grupo por etapa, com o nome da coluna do `board.yml` como título (`h3`), na
  ordem das colunas: Análise, Executando, Testando no card `search-cards` da fixture. Etapa que saiu do
  `board.yml` aparece depois das conhecidas, e artefato sem etapa vai para um grupo próprio, no máximo um por
  lista. Card sem artefato mantém o estado vazio de antes.

- [ ] **Um arquivo por caminho, o último anexo vence**
  Se o mesmo caminho foi anexado duas vezes, a aba mostra uma linha só, com o commit do último anexo. O
  `plan.md` reanexado depois das respostas aparece uma vez, em Análise, com o commit `9e8d7c6`, e não repete em
  Testando. Dentro do grupo, a ordem é a do anexo mais antigo para o mais novo.

- [ ] **Resumo do agente, em texto puro**
  Cada linha mostra o nome do arquivo, o commit curto e, abaixo, o resumo de até 280 caracteres. O resumo é um
  nó de texto: `**negrito**` e `<b>tags</b>` aparecem literais, sem elemento `<b>` no DOM e sem
  `dangerouslySetInnerHTML`. Quebra de linha do agente vira quebra na tela.

- [ ] **Linha sem resumo mostra "Sem resumo"**
  Evento antigo (sem o campo `summary`, lido como `null`) e evento com resumo vazio ou só com espaços mostram o
  texto discreto "Sem resumo" em itálico. Não há migração de dados e nenhuma linha fica sem o segundo texto.

- [ ] **Limite de 280 caracteres no `attach_artifact`**
  `summary` ausente passa, 280 caracteres passam, 281 voltam `400 VALIDATION_FAILED` pela HTTP e pelo MCP, e os
  espaços das pontas são aparados. Nenhum `error.code` novo; o texto do erro vem do `apiErrors` que já existe.
  O resumo não volta para os agentes no `get_card`, porque texto de um agente não vira instrução de outro.

- [ ] **Prints dentro do grupo da etapa**
  A miniatura de um print aparece no grupo da etapa em que foi anexada, e o título "Prints" deixou de existir.
  Grupo que só tem print continua aparecendo. Miniatura expirada mantém o aviso que a galeria já tinha.

- [ ] **Grupo "Antes da reabertura" recolhido na carga**
  O que foi anexado antes da última reabertura do card fica num `Collapsible` fechado
  (`aria-expanded="false"`) com o título "Antes da reabertura de {data}". Ao abrir, aparecem os grupos
  antigos (`h4`) com seus arquivos. Recarregar a página fecha de novo. Sem reabertura, o grupo não existe.

- [ ] **Prévia de `.html` em `iframe` isolado**
  `.html` e `.htm` abrem no diálogo de prévia como `iframe` com `sandbox=""` (sem `allow-*`),
  `referrerPolicy="no-referrer"` e conteúdo em `srcdoc`. Script não executa, formulário não envia, o botão não
  navega a página nem abre aba, e o conteúdo chega à tela como campo de um JSON, nunca como `text/html` da
  origem da API. Recurso externo (imagem, fonte, CSS) é bloqueado pela CSP da página.

- [ ] **Limite de 1 MiB para o HTML**
  Um `.html` acima de 1 MiB devolve `ARTIFACT_TOO_LARGE` na rota da prévia e o diálogo mostra a mensagem
  traduzida, como qualquer outro tipo. O limite é da leitura do GitHub, não do tipo do arquivo.

- [ ] **Resumo exposto ao leitor de tela**
  O botão de prévia e o link do GitHub da linha têm o nome "Ler {path} no board" / "Abrir {path} no GitHub" e,
  quando há resumo, `aria-describedby` apontando para o `id` do `<span>` do resumo. Linha sem resumo não tem
  `aria-describedby`. Títulos seguem `h1` (página), `h2` (seções do card), `h3` (grupos), `h4` (dentro do
  recolhido).

- [ ] **Tema claro e escuro**
  Resumo e "Sem resumo" usam `text-muted-foreground` com contraste AA nos dois temas (mínimo 4.5:1; medido
  5.76:1 no claro e 7.48:1 no escuro). O `iframe` fica com fundo branco nos dois temas, porque a página do
  agente foi escrita para fundo claro.

- [ ] **Celular (390 px)**
  A aba não tem rolagem horizontal, o resumo quebra em várias linhas e o diálogo da prévia mostra título,
  "Copiar link", "Abrir no GitHub" e o botão de fechar com o `iframe` ocupando `70dvh`.

- [ ] **Papel `viewer` e autorização**
  A rota da prévia não mudou: continua exigindo o papel efetivo no board antes de ler o arquivo, e quem
  consegue ver o card vê grupos, resumos e a prévia. Só o agente, com o token da execução, grava o resumo.
  Sem sessão a rota responde 401 e fora do board responde 404.

- [ ] **Kit na versão 6**
  `KIT_VERSION = 6`, `kit/.kanban/kit-version` e `.kanban/kit-version` coincidem, o `board-mode.md` do repositório
  é igual ao do kit e o digest do `kitSync.test.ts` está atualizado. Repositório importado mostra o aviso de
  kit desatualizado na Configuração até rodar `node kit/apply.mjs <repo> --update`.

## Roteiro de teste manual

Pré-requisito: `pnpm stack:up` (JDK 21 no `PATH`), `pnpm seed`, login de teste do emulador, board
`agent-board-demo/sample-app` importado e backlog sincronizado.

1. Rode `pnpm --filter api seed:timeline agent-board-demo--sample-app search-cards` com as variáveis de
   `.test-stack/env` e `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-next-boilerplate`.
2. Abra `/pt-br/boards/agent-board-demo--sample-app/cards/search-cards`, aba Artefatos.
   Esperado: grupos Análise, Executando, Testando; em Testando, `results.csv`, `home.html`, `trace.large.log`,
   `screens.zip`; os dois últimos com "Sem resumo".
3. Abra "Antes da reabertura de ...". Esperado: fechado na carga; ao abrir, grupo `legacy` com `PORTFOLIO.md`.
4. Abra `home.html`. Esperado: título verde "Home screen", "Script did not run.", imagem externa quebrada,
   botão "Send" que não navega. Nunca "SCRIPT RAN".
5. Alterne para o tema claro e repita 2 e 4. Reduza a janela a 390 px e repita 2 e 4.
6. Com um agente de verdade (ou `agent-token.mjs` numa execução viva), chame `attach_artifact` com um resumo
   de 281 caracteres. Esperado: `400 VALIDATION_FAILED`. Com `**x**` e `<b>y</b>`: texto literal na aba.
7. Entre como `viewer` e repita 2 e 4.
