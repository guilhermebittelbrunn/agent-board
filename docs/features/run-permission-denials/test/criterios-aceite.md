# Critérios de Aceite (Checklist)

- [ ] **Negação da sessão principal chega ao card**
  Uma chamada de Bash fora da lista `allow` gera um evento de negação no registro da sessão, com o nome da ferramenta e o comando (não a `description`). O evento aparece no bloco "Permissões negadas" e na linha do tempo, na posição em que aconteceu, sem abrir o terminal do runner. Se o `tool_use` não foi visto, o runner cai para o `tool_name` do evento de sistema.

- [ ] **Negação de subagente chega ao card**
  Uma negação dentro de um subagente aparece com a marca "subagente" no bloco e com o recuo de subagente na linha do tempo. A contagem da execução a inclui.

- [ ] **Sem duplicata entre o evento e o resultado final**
  Cada negação conta uma vez, mesmo aparecendo no evento `system/permission_denied` e no `permission_denials` do `result`. Uma negação que só aparece no `result`, cujo `tool_use` foi visto, entra uma vez. Um id do `result` que a execução não viu (sessão anterior retomada por `--resume`) não entra.

- [ ] **Contagem na lista de execuções**
  A linha mostra "N permissões negadas" (ou "1 permissão negada") em cor de aviso quando N passa de zero, e nada quando é zero. Durante a execução a contagem vem do heartbeat; depois do `finish` fica com o valor final. Execuções gravadas antes do campo mostram zero (campo ausente lido como `0`).

- [ ] **Regra sugerida com o comando exato**
  Bash simples gera `Bash(<comando exato>)`. Comando composto com `&&`, `||`, `;` ou `|` gera uma regra por subcomando, sem repetir a mesma regra duas vezes. Read/Edit dentro do worktree viram `./<caminho>`, sob a home `~/…`, fora dos dois `//<caminho>`. WebFetch vira `WebFetch(domain:<host>)`; ferramenta MCP e WebSearch levam o nome sozinho. Nenhuma regra ganha curinga que o comando não tinha.

- [ ] **Sem sugestão quando ela seria errada**
  Comando com substituição (`$(`, crase), heredoc, quebra de linha, aspas desbalanceadas, `&` isolado (inclui `2>&1`), parte com `*` ou com barra invertida, mais de 5 subcomandos, regra acima de 500 caracteres ou trecho alterado pela máscara: o item mostra "Sem regra sugerida…" e nenhum botão de copiar. O trecho continua visível.

- [ ] **Copiar a regra**
  "Copiar regra" põe a regra no clipboard e vira "Copiada", com anúncio por `aria-live`. Sem permissão de clipboard, o botão mostra a mensagem de falha e a regra continua selecionável. Clique repetido não quebra o estado. Em 390 px o botão vira só o ícone, mantendo o `aria-label` com a regra.

- [ ] **Regra copiada funciona**
  Colada em `permissions.allow`, a regra sugerida faz o mesmo comando passar na execução seguinte sem negação, inclusive regra com parênteses entre aspas. Medido com `claude -p --allowedTools '<regra>'`.

- [ ] **Bloqueio do runner**
  Leitura de `~/.ssh` e das pastas do runner, e as ferramentas que o runner nega por tipo de etapa, aparecem como "Bloqueio do runner", com a explicação e sem regra nem botão.

- [ ] **Bloqueio do repositório**
  Chamada que casa com `permissions.deny` do repositório aparece como "Bloqueio do repositório", sem regra de allow. Regra de deny em formato que o runner não sabe casar deixa o item como negação comum.

- [ ] **Negação por `deny` chega mesmo sem evento de sistema**
  Quando o CLI recusa por `deny` ele não emite `system/permission_denied`; a negação só vem no `permission_denials` do `result`. Ela precisa entrar uma vez, com o bloqueio certo.

- [ ] **Recusa de hook não vira sugestão inútil**
  Uma chamada recusada por hook PreToolUse (branch protegida, `gitleaks`) não deve sugerir uma regra de `allow` que já existe ou que não passa pelo hook. Critério reprovado nesta rodada, ver relatório.

- [ ] **Segredo mascarado**
  Um token no comando negado aparece como `***` no trecho. O valor original não aparece no documento `runSession`, na resposta de `GET .../session` nem em regra sugerida. A pasta do usuário aparece como `~`.

- [ ] **Negações fora do registro**
  Quando o total da execução passa dos eventos `denial` presentes (registro cortado em 600 eventos ou 700 KB), a tela diz quantas saíram do registro. Durante uma execução viva, a diferença pode ser só lote que ainda não chegou, e a frase não deve afirmar corte nesse caso.

- [ ] **Execução sem negações**
  Sem negações, a linha não mostra contagem, o registro não mostra o bloco "Permissões negadas" e a nota de `finish` fica igual à de antes.

- [ ] **Nota de `finish` e relatório de falha**
  A nota de `finish` na linha do tempo cita "N permissões negadas nesta execução" quando N > 0. O relatório de falha do runner (`failureSummary`) cita a contagem em Pendências.

- [ ] **Compatibilidade de versões**
  Runner antigo contra API nova não manda `permissionDenials` e a execução fica com `0`. Valor inválido no heartbeat ou no `finish` é ignorado sem recusar o corpo (`.catch(undefined)`). App contra API antiga lê `undefined` como "sem negações". Nenhum `error.code` novo.

- [ ] **Autorização**
  A leitura segue as rotas existentes (`GET .../runs`, `GET .../runs/<runId>/session`) com capacidade `view`; `viewer` vê contagem e bloco. A escrita só passa pelo `requireRunnerApi` e pela checagem `run.runnerId`. Sem sessão, 401; card de outro board, 404.

- [ ] **Tema e responsivo**
  Claro, escuro e 390 px sem rolagem horizontal da página. O texto de aviso tem contraste de pelo menos 4,5:1 nos dois temas. Regra longa rola na horizontal pelo teclado (`code` com `tabindex=0`). A hierarquia de títulos fica `h3` do item do acordeão e `h4` do bloco.

## Roteiro de teste manual

1. Suba a pilha (`pnpm stack:up`), entre com a conta do emulador e importe o `agent-board-demo/sample-app`.
2. Dispare a análise de um card. Para ter negações reais, rode o runner local com `STUB_DENIALS=1` apontando para `apps/runner/scripts/stub-agent.mjs`. Resultado esperado: a execução termina e a linha mostra "5 permissões negadas".
3. Abra o card, aba Execuções, e expanda a execução. Esperado: bloco "Permissões negadas" com cinco itens. O segundo traz "subagente". O terceiro (`~/.ssh/id_ed25519`) mostra "Bloqueio do runner" sem botão. O quarto mostra `GITHUB_TOKEN=***` e "Sem regra sugerida". O quinto mostra `Bash(cd apps/app)` e `Bash(pnpm e2e)`.
4. Com o teclado, foque "Copiar regra" do primeiro item e aperte Enter. Esperado: o botão vira "Copiada" e o clipboard contém `Bash(pnpm --filter app e2e)`. Aperte de novo rápido: o estado não quebra.
5. Alterne para o tema claro e redimensione para 390 px. Esperado: sem rolagem lateral da página, contagem legível, regra longa rola só dentro da caixa.
6. Abra uma execução sem negações. Esperado: nenhuma contagem na linha e nenhum bloco.
7. Rode com `STUB_HANG=1`: a contagem aparece na linha em até 30 s (heartbeat). Anote se a frase "negações mais antigas saíram do registro" aparece antes do fim.
8. Rode com `STUB_OUTCOME=none` e confira que o relatório de falha cita a contagem em Pendências.
9. Entre como `viewer` do board e confirme que contagem e bloco aparecem.
10. Com `claude -p` real: `claude -p "rode ls /" --output-format stream-json --verbose --allowedTools Read`, passe o stream por `createSessionLog` e confira `denialCount() === 1`. Repita com a regra sugerida em `--allowedTools`: sem negação.
