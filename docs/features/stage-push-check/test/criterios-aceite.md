# Critérios de Aceite (Checklist)

Status: ✅ passou, ❌ falhou, 🔒 não verificado. O meio de verificação vem depois do título. "CLI real" é o
`claude -p` 2.1.358 (haiku) aberto pelo runner, contra a `api` local com emuladores.

- [x] ✅ **`success` com commit fora do remoto é recusado** (unit, agente de teste, CLI real)
  Com commit local que não está em `origin/<branch>`, a chamada de `complete_stage` é negada antes de chegar à API. A
  mensagem diz quantos commits faltam, manda dar `git push -u origin <branch>` e mostra "recusa N de 3".

- [x] ✅ **Arquivo versionado mudado e arquivo novo também bloqueiam** (unit com git real, agente de teste, CLI real)
  Arquivo modificado, renomeado ou novo fora do `.gitignore` entra na contagem e na lista. Arquivo ignorado não conta.
  Diretório novo inteiro aparece como uma entrada só (`apps/`).

- [x] ✅ **Depois do push a etapa fecha sem aviso** (agente de teste, CLI real com sandbox)
  O agente recusado dá o push e a chamada seguinte passa. O relatório é gravado com `unpushedWork: null`. A branch
  existe no remoto com os commits.

- [x] ✅ **Etapa limpa fecha na primeira chamada** (unit, agente de teste)
  Sem sobra no worktree não há recusa nem aviso, e o agente não faz chamada extra. A segunda chamada que o runner manda
  ao fim de toda sessão já existia e é ignorada pela API.

- [x] ✅ **Fora de ciclo, a quarta tentativa passa com aviso** (unit, agente de teste, CLI real)
  Depois de três recusas na mesma execução, `success` é aceito e o relatório guarda commits, contagem e lista de
  arquivos. O card avança e o aviso fica no relatório da etapa.

- [x] ✅ **Em ciclo, a quarta tentativa vira `failed`** (unit, agente de teste, CLI real)
  O resumo começa com "O runner fechou esta etapa como falha: depois de três avisos, ...", só com números, e o veredito
  enviado pelo agente sai. O board repete a etapa até `maxStageRetries` e a etapa seguinte não ganha execução. No ciclo
  com `onFailure: skip`, o item seguinte rodou depois.

- [x] ✅ **Outros resultados não são recusados** (unit)
  `needs_input`, `needs_rework`, `failed` e `discarded` passam na primeira chamada, com o aviso anexado quando há sobra,
  dentro ou fora de ciclo.

- [x] ✅ **Sessão que termina sem `complete_stage` também leva o aviso** (agente de teste, CLI real)
  O runner fecha a etapa como `failed` e mede o worktree antes de apagá-lo. O card mostra o aviso nesse relatório.

- [x] ✅ **Conferência sem resposta não trava a etapa** (unit, agente de teste, tela)
  Se o git falha, estoura o tempo ou o diretório não é o clone do card, a etapa fecha com `unpushedWork:
  {"state":"unchecked"}`, mesmo em ciclo. O card mostra o título "Envio do trabalho não conferido" e não afirma perda.

- [x] ✅ **Contador ilegível não recusa para sempre** (unit)
  Se o arquivo de contagem não pode ser lido ou gravado, `success` passa com aviso, e em ciclo vira `failed`. Nesse
  caso o resumo não diz "depois de três avisos".

- [x] ✅ **HEAD solto ou em outra branch** (unit com git real)
  Commit feito fora da branch do card conta como não enviado. A recusa diz onde o `HEAD` está, ou que está solto.

- [x] ✅ **Merge da base não conta como trabalho pendente** (unit com git real)
  Os commits que vieram de `origin/<base>` ficam fora da contagem. Só o commit próprio do card aparece.

- [x] ✅ **Submódulo** (unit com git real)
  Mudança não commitada dentro do submódulo não conta, por decisão documentada. Ponteiro do submódulo movido conta como
  um arquivo.

- [x] ✅ **Limites de lista e de texto** (unit)
  No máximo 20 nomes de 200 caracteres, com a contagem total preservada ("e mais 4 arquivos"). O resumo da falha em
  ciclo não passa de 20.000 caracteres.

- [x] ✅ **Nome de arquivo é texto** (unit, tela)
  `**bold** <img src=x onerror=alert(1)>.md` e `[link](javascript:alert(1)).txt` aparecem literais. A caixa não cria
  `img`, `a` nem `strong`. Segredos no nome são mascarados e crases e caracteres invisíveis são removidos.

- [x] ✅ **Campo forjado pelo agente é descartado** (unit)
  Se o agente manda `unpushedWork` numa etapa limpa, o hook remove. Em etapa com sobra, o valor medido substitui o dele.

- [x] ✅ **Push funciona com o sandbox ligado** (CLI real, macOS)
  Com o `config` do clone só para leitura, `git push -u` atualiza `refs/remotes/origin/<branch>` e a conferência passa.
  O git imprime um erro sobre a configuração de upstream, sem afetar o envio.

- [x] ✅ **Recusa não vira "permissão negada"** (CLI real)
  Sessões com três recusas de `complete_stage` terminam sem a linha de permissões negadas na nota do runner.

- [x] ✅ **Só execução de card é conferida** (unit)
  Descoberta, auditoria e preparo de repositório não recebem o `matcher` de `complete_stage`.

- [x] ✅ **Relatórios antigos abrem sem aviso** (unit)
  Evento sem o campo, ou com campo malformado, é lido como `null` e a tela não mostra a caixa.

- [x] ✅ **Tema e largura** (tela)
  Claro, escuro e 390 px sem rolagem horizontal. Contraste medido de 15,38:1 no claro e 13,3:1 no escuro. Caminho
  longo quebra a linha dentro da caixa.

- [ ] 🔒 **Runner novo contra API antiga**
  Não há API anterior de pé para medir. A leitura do código indica que a chave é descartada e a recusa continua valendo.

- [ ] 🔒 **Sandbox em Linux**
  A máquina é macOS. Falta conferir se o bubblewrap deixa arquivo novo no worktree, o que viraria recusa em toda etapa.

# Roteiro de teste manual

Pré-requisitos: `pnpm stack:up`, um board importado de `agent-board-demo/sample-app`, um runner registrado com
`--home` temporário e um remoto bare local passado em `--repo-base`.

| # | Ação | Resultado esperado |
|---|------|--------------------|
| 1 | Rodar o runner com `--agent-command` apontando para `stub-agent.mjs` e `STUB_UNPUSHED=once`. Disparar a análise de um card pronto | A etapa conclui, a branch aparece no remoto e o relatório não tem aviso |
| 2 | Repetir com `STUB_UNPUSHED=always` em outro card, com um arquivo novo no worktree | A etapa conclui e o relatório mostra "Parte do trabalho não subiu para a branch", com commits e arquivos |
| 3 | Criar um ciclo com um card e `STUB_UNPUSHED=always` | Relatório "Falhou" com o aviso e a frase "depois de três avisos"; a execução é repetida e a etapa seguinte não começa |
| 4 | Fazer o `git status` falhar no `PATH` do agente (atalho que sai com 128 em `--porcelain=v1`) | A etapa conclui com "Envio do trabalho não conferido" |
| 5 | Abrir o card em tema claro, escuro e em 390 px | Caixa legível, sem rolagem horizontal, caminhos longos quebrados |
| 6 | Criar arquivo com nome contendo `<img>` ou `[x](javascript:...)` e repetir o passo 2 | O nome aparece literal, sem imagem nem link |
