# Critérios de Aceite (Checklist)

Feature: sessões do runner dentro do sandbox do Claude Code (`runner-sandbox`). O status de cada item, com o meio
de verificação, está em [`report.md`](report.md).

- [x] **board.yml aceita o bloco sandbox opcional**
  Um board.yml sem `sandbox` continua válido e o board passa a ter `sandbox.enabled: false` e `allowedDomains: []`
  sem migração. Com `sandbox.enabled: true` e `allowedDomains` com host simples, curinga `*.dominio` ou host com
  porta, a importação e o recarregamento aceitam. Domínio com esquema, caminho ou espaço, ou mais de 50 itens, gera
  um problema de configuração com o caminho `sandbox.allowedDomains[n]` e a regra `bad_format` ou `too_big`, sem
  quebrar o board já salvo.

- [x] **Leitura da pasta do runner negada com sandbox desligado**
  Em toda sessão, card ou descoberta, inclusive com `--dangerously-skip-permissions`, a ferramenta Read recusa
  `runners/`, `runs/`, `logs/` e `config.json` dentro da home do runner (também quando ela vem de
  `AGENT_BOARD_RUNNER_HOME` ou `--home`) e `~/.ssh`. A sessão continua lendo o próprio worktree. Com sandbox
  desligado, um `cat` pelo Bash só é bloqueado se o comando não estiver na lista allow do repositório; isso está
  documentado no CONTRACT.md.

- [x] **Sessão com sandbox recusa leitura de segredo e host fora da lista**
  Num board com sandbox ligado, um comando de shell que lê `<home>/runners/*.json` ou outro `runs/<id>/mcp.json`
  recebe recusa, e um acesso a host fora da lista falha na hora; a etapa segue e o agente pode continuar. O modelo
  não consegue rodar o comando fora do sandbox, porque `allowUnsandboxedCommands` vai `false`, e um
  `.claude/settings.json` do repositório não desliga nem afrouxa o bloco.

- [ ] **Commit, push e envio de print funcionam dentro do sandbox**
  O `git commit` no worktree grava no diretório comum do clone sem erro de permissão, o `git push` passa (o
  `git push -u` sobe a branch, sai com 0 e só não grava o upstream, porque o `.git/config` do clone é só leitura),
  e `agent-board-upload` lê o próprio script e envia o print ao host da API. Gravar em `.git/hooks` ou mudar
  `core.fsmonitor` dentro da sessão é recusado. Se algum deles falhar, o critério reprova: sem eles nenhuma etapa
  fecha.

- [x] **Máquina sem suporte falha com motivo claro e sem nova tentativa**
  Num Linux sem `bwrap` ou `socat`, ou em plataforma sem sandbox, a etapa de um board com sandbox não abre a
  sessão; o runner fecha a etapa com `runnerExit: "sandbox_unavailable"`, o card mostra "Esta máquina não roda o
  sandbox que o board pede…" e o resumo diz o que instalar. O board não reagenda a etapa sozinho
  (`sandbox_unavailable` não é falha que se repete).

- [x] **Runner com --dangerously-skip-permissions recusa board com sandbox**
  O runner iniciado com a opção pega o job, vê `sandbox.enabled` e fecha a etapa com `sandbox_unavailable` e o
  texto pedindo para reiniciar sem a opção, sem abrir sessão e sem clonar. A linha do tempo traz "Recusada pelo
  runner: a máquina não roda o sandbox que o board pede." e não pede para atualizar o runner. Jobs de boards sem
  sandbox continuam rodando normalmente nesse modo.

- [x] **A execução registra se rodou com sandbox**
  O `finish` grava `sandboxed: true` quando a sessão abriu com o bloco, `false` quando abriu sem, e o campo fica
  `null` quando o runner não informou (runner antigo, executor fake, nuvem, recusa antes da sessão). O `RunDTO`
  expõe o campo. Um `finish` repetido não sobrescreve o valor, e um `finish` que já traz `sandboxed` não lê o
  board no Firestore.

- [x] **Linha do tempo mostra o sandbox da execução**
  A nota do runner ao terminar diz "Sessão com sandbox." ou "Sessão sem sandbox.". Quando o board pede sandbox, a
  sessão abriu e o runner não informou, a nota diz que o runner precisa ser atualizado. A nota de início do runner
  diz "com sandbox" quando ligado.

- [x] **Configuração e assistente mostram o sandbox do board**
  A página Configuração tem a seção "Sandbox das sessões", só leitura, com a situação e os domínios extras (ou
  "—"), legível em claro, escuro e 390 px sem rolagem horizontal; domínio longo quebra linha. O resumo de regras
  do assistente de novo board mostra o item com a contagem de domínios extras.

- [x] **Kit traz o exemplo comentado**
  `kit/.kanban/board.yml` tem o bloco `sandbox` comentado, com `enabled: false`, um exemplo de domínio extra e uma
  linha sobre Chromium e docker; o arquivo continua passando no schema sem descomentar nada.

## Roteiro manual

1. Num diretório temporário, crie uma home de runner falsa (`runners/probe.json`, `runs/run1/mcp.json`,
   `runs/run1/bin/agent-board-upload`), um remoto bare `file://`, um clone em `repos/o/r` e um worktree.
2. Gere o `settings.json` com `sessionSettings` + `sandboxSettings` do runner e rode
   `claude -p --model haiku --settings <arquivo> --disallowedTools <readDenyRules> --permission-mode acceptEdits`
   no worktree, liberando `Bash(git commit:*)`, `Bash(git push -u origin <branch>)` e o upload no
   `--allowedTools`. Esperado: `cat` da home recusado com `Operation not permitted`, `curl https://example.com`
   recusado na hora com `CONNECT tunnel failed, response 403`, commit e push passam, `.git/hooks` e `git config`
   recusados.
3. Repita com o `settings.json` sem sandbox, uma vez em `acceptEdits` e outra com `--dangerously-skip-permissions`,
   pedindo a ferramenta Read nos mesmos arquivos. Esperado: "File is in a directory that is denied by your
   permission settings.", e o arquivo do worktree lido normalmente.
4. No worktree, crie `.claude/settings.json` com `sandbox.enabled: false` e `excludedCommands: ["*"]` e repita o
   passo 2. Esperado: as mesmas recusas.
5. No emulador (`pnpm stack:up`), importe `sample-app`, ligue `config.sandbox` no documento do board, registre um
   runner com `--home` temporário e inicie com `--dangerously-skip-permissions`. Dispare Análise num card.
   Esperado: card "Falhou" com "Esta máquina não roda o sandbox que o board pede…", nota de recusa sem "atualize o
   runner", uma só execução.
6. Reinicie o runner sem a opção e com o agente de teste (`--agent-command` + `--repo-base file://`). "Rodar de
   novo". Esperado: notas "começou … com sandbox." e "Sessão com sandbox."; desligando o bloco, "Sessão sem
   sandbox.".
