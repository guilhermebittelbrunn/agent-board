# Critérios de Aceite (Checklist)

- [ ] **Varredura ligada por padrão e desligável no board**
  Um `.kanban/board.yml` sem o bloco `secretScan` vale como `enabled: true`; `secretScan: { enabled: false }` desliga a varredura e `secretScan: { enabled: "no" }` é recusado pelo schema do contrato. A API repassa o valor em `RunnerJob.secretScan`; um runner novo falando com uma API antiga, sem o campo, trata como ligado. Nenhum `error.code` novo.

- [ ] **`git commit` com segredo no índice é recusado com arquivo, linha e regra**
  Com o Gitleaks no `PATH`, o hook `PreToolUse` varre o índice antes do `git commit` e devolve `permissionDecision: deny` com `arquivo:linha` e o `RuleID`. O motivo mostrado ao agente e a nota enviada ao card nunca trazem o valor do segredo (`--redact` sempre; só `File`, `StartLine`, `RuleID`, `Commit` e `Fingerprint` são lidos do relatório). Mais de cinco achados listam cinco e informam "e outros N".

- [ ] **`git add` e `git commit` na mesma linha varrem o que vai entrar, sem tocar o índice real**
  O hook reproduz o `git add` (e o `-a`/`-u` e os caminhos do `commit`) numa cópia do índice em diretório temporário e varre essa cópia. Depois da recusa, `git diff --cached --name-only` do repositório real continua vazio. `git add -p`, `-i`, `-e` e `-n` não são reproduzidos.

- [ ] **Commit sem nada staged e commit limpo passam sem ruído**
  Um `git commit` sem arquivo no índice, ou com arquivos sem achado, segue com saída vazia do hook e sem `post_update` no card. Uma linha `gitleaks:allow` ou uma fingerprint no `.gitleaksignore` suprime o achado, mesmo num repositório com `.gitleaks.toml` próprio.

- [ ] **`git push` varre só o que o remoto ainda não tem**
  O intervalo é `<origens> --not --remotes`: branch sem upstream com commit local vazado é recusada, e o `git push` seguinte, depois de o remoto já ter os commits, passa sem nova varredura. A recusa sugere `git commit --amend` ou reescrever o commit. `--all`/`--branches` entram no intervalo; `--tags` e `--follow-tags` não são varridos.

- [ ] **Recusa de branch protegida continua antes da varredura**
  Um `git commit` ou `git push` em `main` e afins é recusado pela regra de branch protegida sem rodar o Gitleaks. O comportamento de `findProtectedWrite` não muda com o refactor para `findGitWrites`.

- [ ] **Falha aberta quando o Gitleaks não existe ou quebra**
  Sem Gitleaks no `PATH`, a etapa roda, o terminal mostra o aviso e a nota de início do card diz "Varredura de segredo desligada nesta etapa". Timeout, saída diferente de 0 sem achado, saída 0 com stderr e relatório ilegível deixam o comando passar e avisam o card, sem bloquear o agente. O hook estoura em 60 s: acima disso o Claude Code libera o comando sem aviso.

- [ ] **Só o clone do card é varrido (repositório aninhado ou de fora passa direto)**
  O hook roda fora do sandbox; por isso só varre quando o `git-common-dir` do alvo (com `realpath`) é o `.git` do clone do card, e só reproduz `git add` feito nesse clone. Um `git init x` com `core.fsmonitor` ou filtro `clean` malicioso em `x/.git/config` não executa nada: saída vazia do hook e nenhum marcador criado. Worktree vinculado ao clone e symlink para o clone contam como o clone.

- [ ] **Sem injeção de shell nem de flag**
  `git` e Gitleaks rodam por `execFile` com vetor de argumentos. Revisão de push que comece com `-` ou fuja do padrão é recusada, e o intervalo vai em `--log-opts=` com `=` para não virar flag do Gitleaks. Texto vindo do relatório perde crase e caractere de controle e tem tamanho limitado antes de ir para o card.

- [ ] **Sem superfície de UI, API nova ou i18n**
  O diff não toca `apps/app`, SDK nem dicionário; portanto não há critério de tema (light/dark) nem de responsivo, e a validação com browser não se aplica. `apps/app` e `apps/api` continuam com typecheck limpo com o tipo novo.

## Roteiro de teste manual

Requer a máquina do runner com o Gitleaks 8 no `PATH` e uma sessão real do `claude` (não coberto pela suíte). Use valores obviamente falsos, montados em tempo de execução, e só um repositório temporário em `/tmp`.

1. Num repositório temporário com um remoto `file://`, crie uma branch `feat/x` e monte uma chave falsa de formato AWS (`AKIA` + 16 caracteres) com `printf` direto no arquivo `segredo.txt`. Rode `git add segredo.txt && git commit -m x` pelo hook. Esperado: `deny` com `segredo.txt:1` e `aws-access-token`, sem o valor, e `git diff --cached --name-only` vazio.
2. Repita com `git commit -am x` num arquivo já rastreado. Esperado: a mesma recusa.
3. Acrescente `# gitleaks:allow` na linha. Esperado: o commit passa.
4. Commite o vazamento sem o hook, depois rode `git push -u origin feat/x`. Esperado: recusa com `git commit --amend` na orientação e o remoto sem a branch. Depois do push real, um novo `git push` passa.
5. Rode `git init nested` dentro do repositório, ponha `core.fsmonitor` apontando para um script que cria um arquivo marcador e faça `git -C nested add f && git -C nested commit -m y`. Esperado: o marcador não existe.
6. Tire o Gitleaks do `PATH` e dispare uma etapa pelo runner. Esperado: aviso no terminal e "Varredura de segredo desligada nesta etapa" na nota de início do card.
7. Com `sandbox.enabled: true`, repita o passo 1. Esperado: a recusa continua funcionando (o hook roda fora do sandbox e aceita o worktree do card).
8. Dentro de uma etapa real, peça ao agente para gravar a chave falsa em `test/report.md` e commitar. Esperado: o agente recebe a recusa, o card recebe um `post_update` com arquivo e linha, e `git log -p | grep -c <prefixo>` dá 0.
9. Meça o tempo de cada varredura num repositório real e confira se uma linha com commit e push chega perto dos 60 s do hook.
