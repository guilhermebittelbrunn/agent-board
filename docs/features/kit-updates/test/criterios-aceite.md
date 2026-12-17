# Critérios de Aceite (Checklist)

Status medido no `/test`: ✅ confirmado, ❌ falhou, 🔒 não verificado. O meio de cada verificação está no
`report.md`.

- [x] **Versão do kit no contrato e no kit**
  `@repo/kanban-contract` exporta `KIT_VERSION = 1` e `KIT_VERSION_PATH = ".kanban/kit-version"`. O arquivo
  `kit/.kanban/kit-version` contém `1` e uma quebra de linha, e `kitSync.test.ts` falha se os dois divergirem.
  ✅ unit.

- [x] **Instalação nova grava a versão**
  Num repositório sem nada do kit, `node kit/apply.mjs <repo>` cria o que já criava e também
  `.kanban/kit-version`. Rodar de novo imprime `kept` para tudo, inclusive a versão, e não altera arquivo.
  ✅ unit (`kitApply.test.ts`).

- [x] **Instalação sobre repositório antigo não mente a versão**
  Com a seção do modo board desatualizada e sem `.kanban/kit-version`, a instalação sem flag não toca na seção,
  não grava a versão, diz quantos trechos divergem e sai com 0. ✅ unit.

- [x] **`--update` mostra o diff e pede confirmação**
  `--update` imprime o diff antes de gravar e pergunta `Apply these changes? [y/N]`. Resposta diferente de `y`
  não grava e sai com 1; sem TTY e sem `--yes`, imprime o diff, não grava e sai com 1. ✅ unit (sem TTY) e
  ✅ medido num pty (`y` grava e sai 0, `n` não grava e sai 1). Ressalva: num terminal real o `git diff` abre o
  pager antes da pergunta (ver follow-up do relatório).

- [x] **`--update --yes` troca só o trecho gerenciado**
  O conteúdo entre `<!-- board-mode:start -->` e `<!-- board-mode:end -->` vira o do kit; o texto fora dos
  marcadores fica igual. A regra `board-mode.md` é trocada inteira e a versão é gravada no fim. ✅ unit.

- [x] **Comandos copiados inteiros só têm o trecho atualizado**
  Em `resolve-conflicts.md` e `fix-checks.md` existentes, `--update` troca só o trecho entre marcadores e
  preserva a linha de gates do repositório. Arquivo inexistente é copiado inteiro. ✅ unit.

- [x] **Seção sem marcador de fim**
  Sem `<!-- board-mode:end -->`, `--update` troca do início até o segundo `## ` e avisa que o marcador faltava.
  ✅ unit. Em repositório real: 🔒 (depende de GitHub App configurado).

- [x] **Seção sem marcador de início**
  Com `## Modo board` sem marcador de início, nem a instalação nem o `--update` mexem no arquivo; a saída diz
  `unmarked` e `--check` conta como divergência. ✅ unit.

- [x] **`--check` não grava**
  `--check` imprime o estado e o diff, sai 0 se tudo bate e 1 se algo diverge ou falta, sem alterar arquivo.
  Flag desconhecida ou alvo ausente imprimem o uso e saem 1. ✅ unit. ✅ medido por caminho com symlink (sai 1
  num diretório vazio).

- [x] **Este repositório alinhado com o kit**
  `node kit/apply.mjs . --check` sai com 0 na raiz; `.claude/commands/mediate.md` tem a frase sobre o
  `pullRequest` e `.kanban/kit-version` existe. ✅ `kitSync.test.ts` verde.

- [x] **Teste de sincronia falha com divergência só em `.claude/`**
  Mudar uma linha gerenciada sem mudar o par faz `kitSync.test.ts` falhar dizendo qual arquivo diverge.
  ✅ medido editando `kit/commands/analyze.md` (2 testes falharam, revertido). A edição simétrica em
  `.claude/commands/analyze.md` 🔒: o Bash recusa escrita em `.claude/`; o teste compara os dois lados.

- [x] **Trecho gerenciado mudou sem subir a versão**
  Mudar o texto de uma seção do kit sem subir `KIT_VERSION` faz o teste de digest falhar. ✅ medido: a
  edição de uma linha em `kit/commands/analyze.md` derrubou "bumps KIT_VERSION whenever a managed section of
  the kit changes".

- [x] **Comando citado no `board.yml` existe e tem a seção**
  Todo comando de `stages[].command`, `onPrComment`, `onConflict`, `onChecksFailed` e `specAuthoring.command`
  tem arquivo com os dois marcadores. ✅ `kitSync.test.ts`.

- [x] **API grava a versão na criação**
  Repositório com `.kanban/kit-version` = `1` grava `kitVersion: 1`; arquivo ausente ou conteúdo inválido
  (`abc`, `0`, `-1`, vazio) grava `null`, sem falhar a criação. ✅ rota (`boardsRoutes.test.ts`) e ✅ e2e: o
  `sample-app` do emulador não tem o arquivo e o board nasceu com aviso de versão ausente.

- [x] **Recarga atualiza a versão mesmo sem mudança no `board.yml`**
  A recarga com resultado `unchanged` devolve o `board` com a versão lida e persiste no documento; mesma versão,
  nenhuma gravação a mais; erro do GitHub segue com o `error.code` de hoje; sem papel `configure`, a recusa
  atual. ✅ rota. ✅ e2e: com o documento forçado a `1`, a recarga devolveu `unchanged` e o aviso voltou.

- [x] **Aviso na Configuração**
  Com `kitVersion` `null`, a seção "Arquivo do board" diz que o repositório não tem a versão; com versão menor,
  mostra a encontrada e a atual; os dois mostram o comando `node kit/apply.mjs <pasta do {repo}> --update` e o
  passo de recarregar. Versão igual ou maior não mostra nada. ✅ componente (`null`, igual, menor via mock de
  `KIT_VERSION = 3`) e ✅ e2e (`null` e `1` = atual).

- [x] **Aviso some depois da recarga**
  Uma recarga que lê a versão atual remove o aviso sem recarregar a página, porque `unchanged` também grava o
  `board` no cache. ✅ hook (`useBoardCrud.test.tsx`). O sentido inverso (aviso reaparece sem recarregar a
  página, com o repositório sem arquivo) ✅ medido no browser. O sentido "some" com repositório que ganha o
  arquivo 🔒: o cliente GitHub falso do emulador não permite mudar o arquivo.

- [x] **Aviso legível em claro, escuro e 390 px**
  Em claro, escuro e 390 px o texto fica legível e o comando quebra dentro do cartão, sem rolagem horizontal.
  ✅ e2e como owner (ver medidas no relatório).

- [ ] **Aviso para todos os papéis, botão só para quem configura**
  Owner, maintainer, operator e viewer veem o aviso; só quem pode configurar vê "Recarregar configuração".
  ✅ componente (viewer sem botão) e ✅ e2e como owner. 🔒 maintainer, operator e viewer no browser: exigiria
  contas extras no board.

- [x] **Boards criados antes**
  Um board sem o campo `kitVersion` no documento é lido como `null` e mostra o aviso até a primeira recarga.
  ✅ mapper (`boardMapper.test.ts`).

## Roteiro de teste manual

1. `pnpm stack:up` (ou `pnpm emulators` + `pnpm seed` + `pnpm dev`) e abra `/pt-br/sign-in`.
2. Entre com o botão "Entrar com GitHub": no popup do emulador, "Add new account", e-mail
   `qa-kit-updates@example.com`, screen name `qa-kit-updates`. O formulário de e-mail e senha não serve
   aqui: essas contas não têm login do GitHub e a lista de repositórios volta 403.
3. Em `/pt-br/boards/new`, "Escolher" em `agent-board-demo/sample-app`, depois "Criar board".
4. Abra Configuração, categoria "Arquivo do board". Esperado: aviso "Kit do repositório desatualizado" com
   `.kanban/kit-version` ausente na `main`, o comando `node kit/apply.mjs <pasta do sample-app> --update` e o
   passo de recarregar.
5. Clique em "Recarregar configuração". Esperado: "Nada mudou desde a última leitura" e o aviso continua.
6. Troque tema (botão da barra) e largura (390 px). Esperado: texto legível, comando quebrando em duas linhas,
   sem rolagem horizontal.
7. No emulador, grave `kitVersion = 1` no documento `board/agent-board-demo--sample-app` e recarregue a
   página. Esperado: sem aviso.
8. Num diretório temporário, rode `node kit/apply.mjs <dir>`, troque `Siga [` por `Ignore [` em
   `.claude/commands/analyze.md`, e rode `node kit/apply.mjs <dir> --update` num terminal. Esperado: diff,
   pergunta `[y/N]`; `y` restaura o trecho e grava `.kanban/kit-version`, `n` sai com 1 sem gravar. Dica: o pager
   do git abre antes da pergunta; `q` segue (ou `GIT_PAGER=cat`).
9. `node kit/apply.mjs . --check` na raiz do repositório: sai 0.
