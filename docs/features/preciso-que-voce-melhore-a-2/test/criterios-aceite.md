# Critérios de Aceite (Checklist)

O resultado de cada item está em [`report.md`](report.md).

- [ ] **Aba inicial segue o sistema de quem abre**
  Um user agent de Windows, Linux ou macOS abre a aba correspondente já no HTML do servidor, sem trocar depois de carregar nem gerar aviso de hidratação. Android, iPhone, iPad e user agent vazio abrem macOS.

- [ ] **Cada aba fala só do próprio sistema**
  Pré-requisitos, comandos, observações e problemas são os daquele sistema, e nenhum texto de uma aba explica outro. Os passos comuns aos três não citam sistema.

- [ ] **A instalação começa pelo clone**
  O primeiro comando do passo de instalar clona o agent-board e entra na pasta, e o segundo instala o runner. Os pré-requisitos vêm antes e trazem Node, pnpm, Claude Code e a credencial do GitHub. Logo depois de instalar o Claude Code, a tela manda pôr `~/.local/bin` no `PATH`, antes do login.

- [ ] **Trocar de aba preserva o código de registro**
  Com um código gerado, passar pelas três abas mantém o mesmo código e o mesmo prazo, tanto válido quanto vencido ou já usado. Nenhuma troca de aba chama a API, e cliques repetidos nas abas não geram código novo.

- [ ] **Linux cobre sandbox e serviço antes do login**
  A aba traz o comando que instala `bubblewrap` e `socat` e, no passo do serviço, o `loginctl enable-linger`. Ela diz que os comandos são para Ubuntu e Debian.

- [ ] **Windows começa pelo WSL2 e diz o terminal**
  O primeiro passo instala o WSL2, confere a versão 2 e abre o Ubuntu, tudo no PowerShell. Os passos seguintes rodam no Ubuntu, e cada bloco de comando, inclusive nos problemas comuns, mostra o nome do terminal. A aba avisa que o serviço só roda com o WSL aberto.

- [ ] **Com runner registrado, a instalação fica recolhida**
  Pré-requisitos e instalação aparecem fechados, e a numeração seguinte começa em 3 no macOS e no Linux e em 4 no Windows. Quem abre o bloco e troca de aba continua com ele aberto.

- [ ] **O instalador conclui sem pasta no `PATH`**
  Sem `~/.local/bin`, `~/bin` ou `$PNPM_HOME` no `PATH`, o comando vai para `~/.local/bin`, o código de saída é 0 e a saída traz a linha e o arquivo do shell em uso. Nenhum arquivo de shell muda. Depois de aplicar a linha, `agent-board-runner version` responde num terminal novo.

- [ ] **O instalador preserva o que já fazia**
  Com uma pasta conhecida no `PATH`, a saída não ganha o aviso. `--dir` continua valendo, um link antigo é trocado e um arquivo comum com o nome do comando é recusado sem ser apagado.

- [ ] **`service install` confere o systemd antes de gravar**
  Sem systemd em execução, sem bus do usuário ou com o systemd desligado no WSL, o comando sai com código 1 e uma mensagem própria de cada caso. Não sobra unit nem pasta criada por ele.

- [ ] **`doctor` avisa sem mudar o resultado**
  Falta de credencial do git, de ferramentas do sandbox e de systemd do usuário, além do Node do Windows no WSL, aparecem como aviso. O código de saída continua dependendo de Claude Code e login.

- [ ] **A checagem de credencial não expõe nem trava**
  A senha devolvida pelo git não aparece na saída. Não há pergunta no terminal nem janela de senha aberta pelo git, e um helper que não responde é encerrado em 5 segundos com aviso próprio, sem deixar processo vivo.

- [ ] **Windows nativo recusa sem deixar rastro**
  `install-bin`, `register`, `start`, `service`, `list` e `doctor` saem com código 1 e a mensagem que manda usar o WSL2. Nenhum arquivo ou pasta é criado, e `version` continua respondendo.

- [ ] **Problemas comuns completos e na aba certa**
  Os 7 problemas comuns aparecem nas três abas, os 4 do Linux só no Linux e os 6 do Windows só no Windows, com "fora do WSL" em primeiro. Cada um tem sintoma, causa e comando com botão de copiar; o código vencido manda usar "Gerar código".

- [ ] **Comandos no meio do texto têm formatação de código**
  No passo a passo, nos problemas comuns e nas mensagens de saúde da lista de runners, nenhuma crase aparece crua. Os trechos de código levam `translate="no"`.

- [ ] **Sem rolagem horizontal a 390 px**
  A largura do documento fica em 390 px com e sem runner, nas três abas, com o bloco de instalação e todos os problemas abertos. Comandos longos rolam dentro do próprio bloco.

- [ ] **Legível em tema claro e escuro**
  Código no meio do texto, sintoma, rótulo do terminal, link oficial e texto explicativo ficam em 4,5:1 ou mais nos dois temas, a 1280 e a 390 px.

- [ ] **Operável por teclado**
  As setas trocam de aba, Enter abre o problema e o foco fica visível nas abas, nos blocos de comando, nos botões de copiar e nos links, inclusive dentro do conteúdo aberto.

- [ ] **Documentação por sistema**
  O `docs/SETUP.md` descreve macOS, Linux e Windows pelo WSL2, diz que o Windows nativo não é suportado e traz os mesmos comandos da tela.

- [ ] **Comportamento em máquina real**
  systemd de usuário respondendo, linger e serviço depois de reiniciar, AppArmor do Ubuntu, todos os passos em Windows e WSL2, o erro do PowerShell 5.1 e os logins do Claude Code e do `gh` só se provam fora deste ambiente.

## Roteiro de teste manual

Use uma máquina ou um `HOME` que possa ser descartado.

### Tela (Configuração do board, Runners)

| # | Entrada | Resultado esperado |
|---|---------|--------------------|
| 1 | Abrir a seção num navegador de Windows, depois de Linux e de macOS | A aba do sistema já vem selecionada |
| 2 | Abrir no celular | Aba macOS, sem rolagem horizontal |
| 3 | Sem runner, ler as três abas | macOS e Linux têm 6 passos; Windows tem 7, o primeiro no PowerShell |
| 4 | Clicar em "Gerar código" e alternar entre as abas | Mesmo comando `register` e mesmo "Vale até" nas três |
| 5 | Esperar 10 minutos e alternar de novo | "O código venceu. Gere outro." nas três |
| 6 | Gerar outro, rodar o comando numa máquina e depois `agent-board-runner start` | A tela diz que o runner foi registrado, e ele aparece na lista |
| 7 | Recarregar a página | "Registrar outro runner", instalação recolhida, numeração a partir de 3 (4 no Windows) |
| 8 | Abrir "Primeira vez nesta máquina?" e trocar de aba | O bloco continua aberto |
| 9 | Abrir cada item de "Problemas comuns" nas três abas | 7 no macOS, 11 no Linux, 13 no Windows, cada um com causa e solução |
| 10 | Usar só o teclado: setas nas abas, Tab, Enter num problema | Foco sempre visível |
| 11 | Repetir 1 a 9 nos dois temas, a 1280 e 390 px | Texto legível, sem rolagem horizontal |

### Runner

| # | Entrada | Resultado esperado |
|---|---------|--------------------|
| 1 | `install-bin` sem `~/.local/bin` no `PATH` | Sai com 0 e imprime a linha do arquivo do shell |
| 2 | Aplicar a linha, abrir terminal novo, `agent-board-runner version` | Mostra a versão |
| 3 | Linux sem systemd: `agent-board-runner service install` | Sai com 1, explica, não cria `~/.config/systemd/user` |
| 4 | Sessão aberta com `su`: o mesmo comando | Mensagem de que o systemd do usuário não respondeu |
| 5 | `agent-board-runner doctor` sem credencial do git | Linha `aviso: git sem credencial`, e o código de saída continua o de Claude Code e login |
| 6 | Windows nativo, Node 22: `pnpm --filter runner install-bin` | Recusa citando o WSL2, sem criar arquivo |
| 7 | Windows PowerShell 5.1: colar uma linha com `&&` | O PowerShell recusa; conferir se o texto bate com o primeiro problema da aba Windows |
| 8 | Windows com WSL2: seguir a aba Windows inteira | Runner online no board enquanto o WSL estiver aberto |
