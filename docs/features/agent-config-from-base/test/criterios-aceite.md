# Critérios de Aceite (Checklist)

Status da rodada 2: ✅ aprovado, ❌ reprovado, 🔒 não verificado. As medições estão em [`report.md`](report.md).

- [x] ✅ **Ampliar o `allow` na branch não muda a etapa seguinte**
  Uma branch que acrescenta regras a `permissions.allow` roda a etapa seguinte com a lista da ponta de `origin/<base>`.
  O `--allowedTools` leva as regras da base e as do modo board, e um comando que só a branch liberou é negado quando o
  comando da etapa não declara `allowed-tools: Bash`. Se a base não tem `.claude/settings.json`, a lista do repositório é
  vazia e o log avisa. Meio: unit; `claude` real na rodada 1.

- [x] ✅ **Apagar uma proibição na branch não libera o comando**
  O `--disallowedTools` leva a soma de `permissions.deny` da base e do HEAD da branch, sem repetição, nos dois modos de
  permissão. Meio: unit; `claude` real na rodada 1.

- [x] ✅ **Hooks e servidores MCP são os da base**
  Quando a branch altera, cria ou apaga `.claude/settings.json`, `.claude/settings.local.json`, algo em `.claude/hooks/`
  ou `.mcp.json`, a sessão abre com o conjunto da base no disco. O mesmo vale quando só o `.gitattributes` reescreve os
  bytes desses arquivos. Meio: unit com git; `claude` real nas rodadas 1 e 2.

- [x] ✅ **`.gitattributes` sem commit não esconde um hook alterado**
  Se a sessão anterior deixou um `.gitattributes` sem commit, na raiz ou em `.claude/`, e regravou um hook com outro fim
  de linha, a continuação devolve os bytes da base e o log cita o arquivo. Meio: unit com git; `claude` real.

- [x] ✅ **`.claude` como repositório próprio fecha a etapa**
  Quando a base não tem `.claude` e a pasta aparece como repositório git aninhado, a sessão não abre e a etapa fecha como
  falha, dizendo para desfazer a troca. Meio: unit com git; `runJob`.

- [x] ✅ **A versão da branch continua no commit**
  Com arquivos repostos, `git status` fica limpo e `git add -A` seguido de commit e push não leva a reposição. Meio:
  unit; `claude` real na rodada 1.

- [x] ✅ **Continuação não perde trabalho**
  Retomar uma etapa que parou no limite de turnos repõe os arquivos de novo. A edição sem commit em um arquivo que a
  branch ainda não tinha mudado vai para o índice e entra no próximo commit. A continuação dá fetch e usa as permissões
  atuais da base. Edição em arquivo já reposto fica fora do commit, como diz o `docs/board/CONTRACT.md`. Meio: unit;
  `claude` real na rodada 1.

- [x] ✅ **Branch sem mudança se comporta como antes**
  Uma branch que não mudou esses arquivos, mesmo atrasada, não tem nada reposto, não recebe a frase extra no prompt e faz
  o merge da base normalmente. Meio: unit; `claude` real na rodada 1.

- [x] ✅ **O log explica**
  Quando houve reposição, o log diz que a sessão usa a versão da base, com a sha curta e os arquivos. Sem diferença, não
  há linha nova. Meio: unit; `claude` real.

- [x] ✅ **Falha fechada**
  Base que não resolve, branch sem ancestral comum, conflito aberto nesses arquivos, link ou repositório no caminho: a
  sessão não abre, a etapa fecha como falha e nada fora do worktree é escrito nem apagado. Meio: unit; `runJob`.

- [x] ✅ **Preparo do repositório continua funcionando**
  No preparo, o `allow` vem da branch que o board escreveu e nada é reposto. O `deny` soma os dois lados. Meio: unit.

- [x] ✅ **Aviso no card**
  Um card em etapa cuja branch muda configuração ou hooks do Claude, `.mcp.json`, `.kanban/` ou `.github/workflows/`
  mostra, sem clique, uma faixa com os arquivos. Um rename conta pelo caminho antigo ou pelo novo. Arquivos comuns não
  entram. Meio: unit; tela.

- [x] ✅ **A faixa some quando a PR fecha**
  Depois do merge, sem recarregar a página, a faixa sai e não volta ao abrir "Mudanças". Meio: unit; tela.

- [x] ✅ **A faixa não pisca na releitura**
  Ao rodar a etapa e ao abrir a PR, a faixa do mesmo card continua na tela enquanto a leitura nova não volta. Meio: unit;
  tela com observador no DOM.

- [x] ✅ **Aviso na confirmação do merge**
  A confirmação repete a lista e diz que o merge segue liberado. O botão continua presente durante a leitura e depois de
  um erro. Com pendências de infraestrutura abertas, os dois blocos aparecem. Meio: unit; tela.

- [x] ✅ **Lista cortada e erro**
  Com `truncated`, o card e a confirmação dizem que a lista está incompleta. Um erro de leitura não aparece no card e
  aparece na confirmação. Meio: unit; tela.

- [x] ✅ **Leitura contida**
  Carregar um card em etapa gera uma requisição a `/branch-changes`. Card em Tarefas ou com PR mergeada não lê ao
  carregar. Meio: unit; rede do navegador.

- [x] ✅ **Autorização**
  Quem só lê vê o aviso e não ganha ação nova: sem "Fazer merge" nem "Rodar de novo". A rota mantém 401 sem sessão e 404
  sem acesso ao board. Meio: tela com o papel Leitor; testes da rota.

- [x] ✅ **Confirmação do merge em tela baixa**
  Em 390x667, com muitos arquivos sensíveis e pendências abertas, o diálogo não passa de 635 px, abre no topo e rola até
  "Cancelar" e "Fazer merge", por roda e por Tab. Sem pendências, os botões ficam à vista ao abrir. Com pendências, só
  depois de rolar. Meio: unit; tela.

- [x] ✅ **Tema e tela estreita**
  A faixa e a confirmação ficam legíveis em claro e escuro. A 390 px, um caminho longo e um nome longo de variável quebram
  sem rolagem horizontal, e os links medem 24 px ou mais. Meio: tela.

- [ ] 🔒 **Rolagem da confirmação por toque**
  Num celular, arrastar o dedo dentro do diálogo leva aos botões, mesmo começando sobre uma das listas. O ambiente não
  emula toque.

## Roteiro de teste manual

Preparo: `pnpm stack:up`, entrar com "Entrar com GitHub" no emulador, criar o board de `agent-board-demo/sample-app` e
sincronizar o backlog. No Firestore do emulador, ajustar em alguns cards a `branch`, a `lane` (`stage`) e a `stageKey`
(`pr` ou `develop`).

| # | Passo | Resultado esperado |
|---|-------|--------------------|
| 1 | Card em etapa, sem PR, branch `feat/qa-changes-sensitive`; abrir o detalhe | Faixa com `.github/workflows/ci.yml` e `.claude/hooks/check.sh → scripts/check.sh`, sem `apps/app/page.tsx`; uma requisição a `/branch-changes` |
| 2 | Com essa faixa na tela, clicar em "Rodar de novo" e confirmar | A faixa não some enquanto o card atualiza |
| 3 | Com a PR aberta e pronta, clicar em "Fazer merge" | A confirmação repete a lista com "O merge segue liberado. Confira estes arquivos antes de confirmar." |
| 4 | Confirmar sem recarregar e depois abrir "Mudanças" | A faixa sai; a lista de arquivos abre; a faixa não volta |
| 5 | Repetir 1 e 3 com `feat/qa-changes-many` | "Não deu para conferir todos os arquivos da branch" no card e na confirmação |
| 6 | Repetir com `feat/qa-changes-error` | Nada no card; na confirmação, "Não deu para conferir se a branch muda a configuração do agente ou do CI" |
| 7 | Card em Tarefas com a branch sensível | Sem faixa e sem requisição |
| 8 | Trocar o papel para Leitor e abrir o card antes do merge | Faixa visível, sem "Fazer merge" nem "Rodar de novo" |
| 9 | Janela 390x667, card com muitos arquivos sensíveis e seis pendências, abrir o merge e rolar | Diálogo abre no topo; "Cancelar" e "Fazer merge" alcançáveis; sem rolagem horizontal |
| 10 | No runner, rodar uma etapa numa branch que amplia o `allow`, apaga o `deny` e troca um hook | Comando novo negado, `deny` da base vale, hook da base roda, branch remota intacta |
| 11 | Parar uma etapa no limite de turnos, criar `.gitattributes` sem commit com `.claude/hooks/* text`, regravar um hook em CRLF e continuar | O hook volta aos bytes da base e o log cita o arquivo |
| 12 | Base sem `.claude`, `environment.install` com `git init .claude` e um `settings.json` | Etapa falha sem abrir a sessão |
