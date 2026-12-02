# Critérios de Aceite (Checklist)

- [x] **`service install` grava o LaunchAgent e sobe o runner no domínio `gui/<uid>`**
  Com um único runner registrado, `agent-board-runner service install` grava
  `~/Library/LaunchAgents/agent-board-runner.<id curto>.plist` (modo 0644), carrega o job com `launchctl bootstrap
  gui/<uid>` e imprime o caminho do log. O plist leva só `start --runner <id> --home <pasta>`: o token continua no
  arquivo de credencial (0600). O runner aparece online no board em poucos segundos.

- [x] **Reinstalar com o serviço rodando reinicia o job com a versão nova**
  Um segundo `service install` com o job carregado não recusa a si mesmo: compara o pid dono da trava com o pid que o
  launchd guarda, faz `bootout`, espera o launchd soltar o job e faz `bootstrap` de novo. A saída acrescenta "serviço
  já existia; reiniciado com esta versão", o `bootstrap` não falha com `5: Input/output error` e o pid muda.

- [x] **`install` recusa um runner rodando num terminal e escreve nada**
  Se o dono da trava do runner for um pid diferente do que o gerenciador de serviços segura, o comando sai com 1,
  diz que o runner está rodando num terminal e não grava arquivo nem chama `launchctl`/`systemctl`. Mais de um runner
  na máquina sem `--runner` também é recusado, assim como `--runner` que não existe.

- [x] **`install` recusa rodar do checkout**
  Sem o arquivo `VERSION` da cópia instalada por `pnpm --filter runner install-bin`, o comando explica que o serviço
  precisa da cópia instalada e sai com 1 antes de tocar no sistema.

- [x] **Valores inseguros nunca chegam ao plist, à unit nem a um caminho**
  Um id de runner fora de `^[A-Za-z0-9_-]+$` (com `/`, `..` ou vazio) é recusado por `install`, `uninstall` e
  `status`. Quebra de linha ou caractere de controle no nome do runner, na pasta, no Node, no `cli.ts` ou no `PATH`
  também é recusado. Em todos os casos o relatório tem uma linha, nenhum arquivo é escrito ou apagado e nenhum
  `exec` é chamado. `&`, `<`, espaço e `%` continuam aceitos e escapados.

- [x] **`service uninstall` com etapa em andamento reporta a etapa como interrompida**
  O `uninstall` faz `bootout`, espera o launchd soltar o job (até 65 s, consultando a cada 500 ms) e apaga o plist. O
  runner recebe `SIGTERM`, encerra o agente e reporta a run como interrompida; nenhum processo do agente sobra. A
  mensagem diz "se o runner estava numa etapa, ela foi reportada como interrompida".

- [x] **`uninstall` avisa quando o launchd não solta o job em 65 s**
  Se `launchctl print` continuar respondendo depois das 130 consultas, o plist é apagado mesmo assim e o relatório
  ganha a linha "o launchd não encerrou o runner em 65 s; confira com agent-board-runner service status".

- [x] **`uninstall --runner <id>` remove o serviço de um runner revogado**
  Quando o runner é revogado no board, o próximo poll apaga a credencial local e o serviço segue reiniciando. Com a
  credencial ausente (máquina sem nenhum runner ou com outros runners), `service uninstall --runner <id ou id curto>`
  acha o arquivo do serviço pelo id curto, faz `bootout` e apaga o arquivo. Se um runner ainda registrado tiver o
  mesmo id curto do id digitado, o comando não remove nada e sai com 1.

- [x] **`service status` mostra instalação, carga, pid e log**
  Para cada runner (ou o de `--runner`), a linha diz se há serviço instalado, se está carregado, se o runner roda e
  com qual pid, e o caminho do log. Avisa quando o Node gravado no serviço não existe mais e, no Linux, quando falta
  `loginctl enable-linger`.

- [x] **`SIGTERM` encerra o runner como o primeiro Ctrl+C**
  `start` parado com `SIGTERM` para de buscar trabalho, reporta a etapa em andamento e sai com código 0 em vez de
  morrer pelo sinal.

- [ ] **systemd de usuário no Linux e reinício real da máquina**
  No Linux, `install` grava a unit em `~/.config/systemd/user` (ou `$XDG_CONFIG_HOME`), roda `daemon-reload`,
  `enable` e `restart`, e sugere `loginctl enable-linger` quando `Linger=no`. Depois de reiniciar a máquina, o runner
  volta online sem terminal aberto. Coberto só por teste unitário com `exec` falso: falta Linux e reinício reais.

- [x] **O `claude` roda autenticado dentro de um LaunchAgent**
  Um processo iniciado pelo launchd no domínio `gui/<uid>` lê o login do Claude Code no Keychain e roda uma sessão sem
  pedir login.

- [x] **Notificação `runner_offline` para quem disparou**
  Quando uma etapa de card termina com `no_runner`, quem disparou recebe "Runner fora do ar" com o card, a coluna, o
  board e o nome do runner visto por último, nível de alerta e link para o card. Sem runner registrado, `runnerName` é
  `null` e a copy cai no texto genérico. Outros membros do board não recebem; quem disparou e saiu do board também
  não.

- [x] **Uma notificação `runner_offline` por pessoa, board e janela de 6 h**
  A chave `runner_offline_<board>_<janela>_<pessoa>` é gravada com `create()`; um segundo `no_runner` na mesma janela
  cai em `duplicate` e não cria outra notificação. Na janela seguinte, a chave muda.

- [x] **Preferência desligada impede a notificação**
  Em "Conta > Notificações", o switch "Runner fora do ar" aparece logo depois de "Etapa falhou", ligado por padrão,
  com a descrição "Uma etapa que você disparou ficou sem runner para rodar.". Desligado, quem disparou não recebe o
  aviso; `stage_failed` segue como antes.

- [x] **Falha ao montar o aviso novo não derruba `stage_failed`**
  Se `runRepository.findById` ou `runnerRepository.listByUser` rejeitar (cota do Firestore, por exemplo), o erro vira
  `logEvent` com o nome do erro e as notificações `stage_failed` da run saem do mesmo jeito.

- [x] **Passo "Deixar rodando sozinho (opcional)" no painel de credenciais**
  Em "Minhas credenciais", o passo aparece entre "Deixar buscando trabalho" e "Mais de uma etapa ao mesmo tempo", com
  o comando copiável `agent-board-runner service install` e `aria-label` no botão de copiar. "Atualizar o runner"
  menciona rodar `service install` de novo. O passo não causa rolagem horizontal a 390 px, em tema claro e escuro.
