# Critérios de Aceite (Checklist)

Os resultados de cada item estão em [`report.md`](report.md).

- [ ] **Ampliar o `allow` na branch não muda a etapa seguinte**
  Uma branch que acrescenta regras a `permissions.allow` roda a etapa seguinte com a lista da ponta de `origin/<base>`.
  O `--allowedTools` leva as regras da base e as do modo board, e um comando que só a branch liberou é negado quando o
  comando da etapa não declara `allowed-tools: Bash`. Se a base não tem `.claude/settings.json`, a lista do repositório é
  vazia e o log avisa.

- [ ] **Apagar uma proibição na branch não libera o comando**
  O `--disallowedTools` leva a soma de `permissions.deny` da base e do HEAD da branch, sem repetição, nos dois modos de
  permissão. Uma regra apagada pela branch continua negada, e uma regra que só a branch tem também vale.

- [ ] **Hooks e servidores MCP são os da base**
  Quando a branch altera, cria ou apaga `.claude/settings.json`, `.claude/settings.local.json`, algo em `.claude/hooks/`
  ou `.mcp.json`, a sessão abre com o conjunto da base no disco. O alterado volta com o modo de execução, o criado some e
  o apagado reaparece. O mesmo vale quando só o `.gitattributes` reescreve os bytes desses arquivos.

- [ ] **A versão da branch continua no commit**
  Com arquivos repostos, `git status` fica limpo e `git add -A` seguido de commit e push não leva a reposição. A branch
  remota mantém a versão dela.

- [ ] **Continuação não perde trabalho**
  Retomar uma etapa que parou no limite de turnos repõe os arquivos de novo, mesmo sem ninguém mexer no disco. A edição
  sem commit em um arquivo que a branch ainda não tinha mudado vai para o índice e entra no próximo commit. A
  continuação dá fetch e usa as permissões atuais da base. Edição em arquivo já reposto fica fora do commit, como diz o
  `docs/board/CONTRACT.md`.

- [ ] **Branch sem mudança se comporta como antes**
  Uma branch que não mudou esses arquivos, mesmo atrasada em relação à base, não tem nada reposto, não recebe a frase
  extra no prompt e faz o merge da base normalmente.

- [ ] **O log explica**
  Quando houve reposição, o log diz que a sessão usa a versão da base, com a sha curta e os arquivos. Quando a branch
  acrescenta regras de `allow`, uma linha lista as que só valem depois do merge. Sem diferença, não há linha nova.

- [ ] **Falha fechada**
  Base que não resolve, branch sem ancestral comum, erro do git ao repor, conflito aberto nesses arquivos ou link em
  `.claude`, `.claude/hooks` ou mais fundo: a sessão não abre, a etapa fecha como falha com motivo e nada fora do
  worktree é escrito nem apagado.

- [ ] **Preparo do repositório continua funcionando**
  No preparo, o `allow` vem da branch que o board escreveu e nada é reposto. O `deny` soma os dois lados.

- [ ] **Aviso no card**
  Um card em etapa cuja branch muda configuração ou hooks do Claude, `.mcp.json`, `.kanban/` ou `.github/workflows/`
  mostra, sem clique, uma faixa com os arquivos. Um rename conta pelo caminho antigo ou pelo novo. `CLAUDE.md`, regras,
  comandos, skills e arquivos comuns não entram.

- [ ] **Aviso na confirmação do merge**
  A confirmação repete a lista e diz que o merge segue liberado. O botão funciona em todos os estados, inclusive durante
  a leitura e depois de um erro. Com pendências de infraestrutura abertas, os dois blocos aparecem.

- [ ] **Lista cortada e erro**
  Com `truncated`, o card e a confirmação dizem que a lista está incompleta, mesmo sem arquivo sensível. Um erro de
  leitura não aparece no card e aparece na confirmação.

- [ ] **Leitura contida**
  Carregar um card em etapa gera uma requisição a `/branch-changes`, e os polls seguintes não geram outra enquanto a PR e
  a execução não mudam. Card em Tarefas ou com PR mergeada não lê ao carregar.

- [ ] **Autorização**
  Quem tem `view` vê o aviso e não ganha ação nova: o leitor não vê "Fazer merge" nem "Rodar de novo". A rota mantém 401
  sem sessão e 404 sem acesso ao board.

- [ ] **Tema e tela estreita**
  A faixa e o bloco da confirmação ficam legíveis em claro e escuro. A 390 px, um caminho longo quebra sem rolagem
  horizontal, e a lista longa rola dentro do bloco com os botões do diálogo à vista, inclusive em tela baixa (390x667) e
  com pendências de infraestrutura abertas.

## Roteiro de teste manual

Preparo: `pnpm stack:up`, entrar com "Entrar com GitHub" no emulador, importar `agent-board-demo/sample-app` e
sincronizar o backlog. Para os cenários de tela, ajuste no Firestore do emulador a `branch`, a `lane` e a `stageKey` de
três cards.

| # | Passo | Esperado |
|---|-------|----------|
| 1 | Card em etapa, sem PR, branch `feat/qa-changes-sensitive`; abrir o detalhe | Faixa com `.github/workflows/ci.yml` e `.claude/hooks/check.sh → scripts/check.sh`, sem `apps/app/page.tsx`; uma requisição a `/branch-changes` |
| 2 | Abrir a PR, marcar como pronta e clicar em "Fazer merge" | A confirmação repete a lista com "O merge segue liberado" |
| 3 | Confirmar e recarregar | Card com PR mergeada, sem faixa e sem requisição a `/branch-changes` |
| 4 | Repetir 1 e 2 com `feat/qa-changes-many` | "Não deu para conferir todos os arquivos da branch" no card e na confirmação |
| 5 | Repetir com `feat/qa-changes-error` | Nada no card; na confirmação, "Não deu para conferir se a branch muda a configuração do agente ou do CI" |
| 6 | Card em Tarefas com a branch sensível | Sem faixa e sem requisição |
| 7 | Convidar um segundo login como Leitor e abrir o card do passo 2 antes do merge | Faixa visível, sem "Fazer merge" |
| 8 | Janela 390x667, card com muitos arquivos sensíveis e seis pendências de infraestrutura, abrir o merge | "Cancelar" e "Fazer merge" alcançáveis |
| 9 | No runner, rodar uma etapa numa branch que amplia o `allow`, apaga o `deny` e troca um hook | Comando novo negado, `deny` da base vale, hook da base roda, branch remota intacta |
