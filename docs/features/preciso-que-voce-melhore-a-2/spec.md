---
id: preciso-que-voce-melhore-a-2
title: Instalação do runner por sistema operacional, com correções para Linux e Windows
status: done
value: alto
effort: M
audience: time
phase: 3
area: [apps/runner, apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerRegistrationPanel.tsx", apps/runner/scripts/install-bin.mjs, apps/runner/src/service.ts]
feature: preciso-que-voce-melhore-a-2
updated: 2027-01-02
---

# Instalação do runner por sistema operacional, com correções para Linux e Windows

> **Resumo**
> - **O quê:** o passo a passo de ligar um runner ganha abas macOS, Linux e Windows, cada uma só com os comandos daquele sistema. O instalador e o serviço deixam de falhar em Linux sem preparo, o Windows passa a ser atendido pelo WSL2 e a tela ganha uma seção de problemas comuns com a solução de cada um.
> - **Por quê:** a tela mostra um roteiro único, escrito para macOS. No Linux o primeiro comando pode falhar, e no Windows o runner não funciona, sem que nada avise.
> - **Status:** `done` · valor alto · esforço M · time
> - **Próximo passo:** nenhum; entrega registrada em `## Entrega`

## Problema

Quem liga um runner segue seis passos iguais para qualquer máquina. As diferenças entre sistemas cabem em duas frases dentro do passo do serviço. O passo de instalação pede "um clone do agent-board", mas não diz como clonar.

No Linux, o instalador para quando `~/.local/bin` não está no `PATH`. Mesmo instalado, o runner pode não conseguir clonar o repositório, porque o git não tem onde buscar a credencial do GitHub. No Windows, o comando instalado é um script de shell Unix e o runner depende de recursos que o Windows não tem. A pessoa descobre isso por um erro cru do terminal ou do Node. Já aconteceu com quem pediu esta spec: a instalação falhou no Windows, fora do WSL. A mensagem exata não foi registrada.

Cada falha dessas hoje se resolve lendo código ou o [`SETUP.md`](../../SETUP.md). A tela não ajuda.

## O que já existe no repo

**Tela**

- `RunnerRegistrationPanel.tsx:104`, em `boards/(components)/`: o passo a passo inteiro, usado na Configuração do board por `BoardRunnersSection.tsx:93`. Com um runner já registrado, os pré-requisitos e a instalação ficam recolhidos.
- `apps/app/shared/lib/runnerCommands.ts:6`: os comandos, iguais para todos os sistemas.
- `packages/internationalization/translations/apps/app/pages/common/boards.ts:2656-2705`: os textos do passo a passo.
- `RepositoryStepTabs.tsx` e `HelpClient.tsx`: abas e acordeão do design system já em uso no app.
- `apps/app/shared/lib/shortcutPlatform.ts:3`: reconhece só aparelhos da Apple pelo user agent.

**Linux**

- `apps/runner/scripts/install-bin.mjs:27-39`: procura `~/.local/bin`, `~/bin` e `$PNPM_HOME` no `PATH`. Se não acha nenhum, sai com código 1 sem instalar. Reproduzido em 2027-01-01 com um `PATH` de `/usr/bin:/bin`.
- `apps/runner/src/service.ts:448-452`: grava a unit antes de saber se o systemd responde. Numa simulação sem `systemctl`, a mensagem foi `systemctl --user daemon-reload falhou (código 1): spawn systemctl ENOENT`, e o arquivo da unit ficou no disco.
- `apps/runner/src/git.ts:82`: o git roda com `GIT_TERMINAL_PROMPT=0`, e o clone usa HTTPS (`cli.ts:127`). Sem credencial guardada, a etapa falha. Quem só usa chave SSH cai nesse caso.
- `apps/runner/src/sandbox.ts:85-93`: avisa quando faltam `bubblewrap` e `socat`, mas só ao abrir uma etapa de um board com sandbox ligado. O `doctor` não confere isso.

**Windows nativo** (leitura do código; nada foi executado em Windows)

- `runnerCommands.ts:7`: o comando de instalar encadeia com `&&`, que o PowerShell só aceita a partir da versão 7. No Windows PowerShell 5.1, a linha falha antes de chegar ao código do runner.
- `install-bin.mjs:113-114`: a cópia do runner é gravada antes do link. Por padrão, só administradores podem criar link simbólico no Windows. Sem essa permissão, a instalação falha no meio e deixa a cópia no disco.
- `apps/runner/bin/agent-board-runner`: script `#!/bin/sh`, ligado por link simbólico (`install-bin.mjs:91`). Mesmo com o link criado, o Windows não o executa.
- `cli.ts:672-676`: `service` responde "só existe no macOS e no Linux".
- `supervisor.ts:98-104` e `:209-218`: encerrar a etapa depende de matar o grupo de processos, o que o Windows não aceita. O plano B do código encerra só o processo principal, e as ferramentas abertas por ele podem continuar rodando.
- `run-job.ts:216` e `stage-gate.ts:59`: o setup e o `verify` do board rodam com `sh -c`.
- `sandbox.ts:119-131`: a regra que impede a sessão de ler o token do runner sai como `Read(/C:\Users\…/runners/**)`, fora do formato de caminho absoluto que o próprio arquivo documenta. Não há prova de que ela proteja o token no Windows.
- **Lacuna:** instruções por sistema, instalação que funcione em Linux recém-instalado, caminho definido para Windows e solução dos erros comuns na própria tela.

## Referências

Consultadas em 2027-01-01.

- [Instalação do Claude Code](https://code.claude.com/docs/en/setup): comandos por sistema e suporte a Windows nativo e WSL.
- [Sandbox do Claude Code](https://code.claude.com/docs/en/sandboxing): roda em macOS, Linux e WSL2. No Windows, a orientação é usar o WSL2.
- [Solução de problemas do sandbox](https://code.claude.com/docs/en/sandbox-troubleshooting): no Ubuntu, o AppArmor pode impedir o `bubblewrap` de iniciar.
- [Problemas de instalação do Claude Code](https://code.claude.com/docs/en/troubleshoot-install): `PATH` e Node do Windows usado por engano dentro do WSL.
- [systemd no WSL](https://learn.microsoft.com/en-us/windows/wsl/systemd): exige WSL 0.67.6 ou mais novo e `systemd=true` em `/etc/wsl.conf`; já vem ligado no Ubuntu atual. Serviços do systemd não mantêm a instância do WSL aberta.
- [`child_process`](https://nodejs.org/api/child_process.html) e [`process.kill`](https://nodejs.org/api/process.html) do Node: limites com arquivos `.cmd` e grupos de processos no Windows.
- [Encadeamento no PowerShell](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_pipeline_chain_operators): `&&` existe a partir do PowerShell 7.
- [Permissão para criar links simbólicos no Windows](https://learn.microsoft.com/en-us/windows/security/threat-protection/security-policy-settings/create-symbolic-links): por padrão, só do grupo de administradores.
- Specs entregues: [`runner-service`](../runner-service/spec.md), que deixou o Windows fora e o systemd sem medição, e [`runner-sandbox`](../runner-sandbox/spec.md).

## Proposta — corte de MVP

Decisões de quem pediu, em 2027-01-01: o Windows é atendido pelo WSL2, com recusa clara fora dele, e os problemas comuns ficam na tela de runners, filtrados pela aba aberta.

**1. Abas por sistema**

- [ ] O passo a passo tem as abas macOS, Linux e Windows. A aba inicial é a do sistema de quem abriu a tela; em celular ou sistema não reconhecido, macOS.
- [ ] Cada aba mostra só os pré-requisitos, comandos e observações daquele sistema. Nenhum texto de uma aba explica outro sistema.
- [ ] A instalação começa pelo comando que clona o agent-board, e os pré-requisitos trazem o comando de instalar o Claude Code e o de ligar o git ao GitHub.
- [ ] Trocar de aba não apaga o código de registro gerado nem reinicia o prazo dele.
- [ ] A aba Linux cobre o que o sandbox precisa e como o serviço sobe antes do login.
- [ ] A aba Windows começa pelo WSL2: o comando de instalar, o de conferir que a versão é a 2 e o de abrir o Ubuntu. Esse passo é o único que roda no PowerShell, e a aba diz isso. Os comandos seguintes rodam dentro do WSL, e cada bloco mostra em qual dos dois terminais colar. Ela avisa que o serviço só roda enquanto o WSL estiver aberto.

**2. Correções no Linux (valem também dentro do WSL2)**

- [ ] Sem pasta conhecida no `PATH`, o instalador usa `~/.local/bin`, conclui e imprime a linha exata que a pessoa precisa pôr no arquivo do shell dela.
- [ ] `service install` confere se o systemd do usuário responde antes de gravar qualquer arquivo. Se não responde, diz o motivo provável e o que fazer, com o texto próprio do WSL quando for o caso.
- [ ] `doctor` também informa: credencial do git para `https://github.com`, ferramentas do sandbox, systemd do usuário e Node vindo do Windows dentro do WSL. São avisos e não mudam o código de saída do comando.

**3. Windows nativo**

- [ ] `install-bin`, `register`, `start` e `service` param no início quando rodam direto no Windows, sem gravar nada, com uma mensagem que manda usar o WSL2. `doctor` diz a mesma coisa.
- [ ] A recusa não alcança o Windows PowerShell 5.1, que rejeita a linha com `&&` antes de rodar qualquer comando. Esse caso é coberto pela aba Windows e pelo primeiro item dos problemas comuns dela, com o sintoma do PowerShell e o da recusa.

**4. Problemas comuns**

- [ ] Abaixo dos passos, uma seção lista os problemas da aba aberta. Cada item traz a mensagem ou o sintoma como aparece na máquina, a causa em uma frase e o comando que resolve, com botão de copiar.
- [ ] A lista inicial cobre:

| Sistema | Problemas |
|---------|-----------|
| Todos | comando `agent-board-runner` não encontrado; git sem credencial para o GitHub; Claude Code ausente ou sem login; versão antiga do Node; código de registro vencido; runner já aberto num terminal ao instalar o serviço; serviço parado depois de trocar a versão do Node |
| Linux | systemd do usuário indisponível; serviço que para ao sair da sessão; `bubblewrap` ou `socat` ausentes; AppArmor do Ubuntu bloqueando o sandbox |
| Windows | comando rodado fora do WSL (PowerShell recusa o `&&`, ou o runner recusa o Windows), que abre a lista; WSL 1 em vez do WSL 2; systemd desligado no WSL; Node do Windows usado dentro do WSL; clone em `/mnt/c`, que fica lento; runner offline porque o WSL fechou |

- [ ] Os comandos citados no meio dos textos desta tela aparecem com formatação de código. Isso fecha o achado A41 do [`AUDIT.md`](../../../specs/reference/AUDIT.md).
- [ ] O `SETUP.md` descreve o caminho de cada sistema e diz que o Windows nativo não é suportado.

### Fora do corte

- Runner rodando direto no Windows: exige outro modo de encerrar processos, de instalar o comando, de rodar setup e `verify`, de proteger o token e de instalar o serviço. O Claude Code não tem sandbox nesse modo.
- Instalador de uma linha, pacote no npm, Homebrew ou `.deb`.
- Manter o WSL aberto pelo Agendador de Tarefas do Windows.
- Mostrar no board o sistema de cada runner ou os avisos novos do `doctor`: muda o contrato do runner e a API.
- Diagnóstico automático que escolhe o problema pela falha da etapa.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | nenhum |
| `packages/sdk` | nenhum |
| `apps/api` | nenhum |
| `apps/runner` | instalador, verificação do systemd, avisos do `doctor` e recusa no Windows nativo |
| `apps/app` | abas, comandos por sistema e seção de problemas comuns na Configuração do board |
| `packages/internationalization` | textos por sistema e dos problemas comuns |
| Infra/env | nenhum |

## Riscos e trade-offs

- **Verificação em Linux e WSL.** O desenvolvimento acontece num Mac. O Linux pode ser provado num contêiner Ubuntu, mas o systemd do usuário e o AppArmor pedem uma máquina ou VM. O WSL2 só se prova num Windows. O que não for medido deve sair do `/test` como não verificado.
- **Texto que envelhece.** Os comandos do Claude Code e do WSL mudam fora deste repositório. Onde houver página oficial, o item leva também o link.
- **`PATH` editado à mão.** O instalador imprime a linha e não altera o arquivo do shell. É um passo a mais para a pessoa, sem risco de estragar a configuração dela.
- **Tela mais longa.** Os problemas comuns ficam recolhidos, e com runner já registrado a instalação continua recolhida.

## Sinais de pronto

- Num Ubuntu sem `~/.local/bin` no `PATH`, o instalador termina com sucesso. Depois de aplicar a linha impressa, `agent-board-runner version` responde num terminal novo.
- Numa máquina sem systemd, `service install` explica o que fazer e não deixa arquivo de unit no disco.
- No Windows nativo, `install-bin`, `register`, `start` e `service` não deixam arquivo para trás, e a mensagem cita o WSL2. Um teste que simula a plataforma prova isso sem precisar de um Windows.
- Na aba Windows, o primeiro problema da lista é o comando rodado fora do WSL, e cada bloco de comando diz em qual terminal colar.
- Abrir a tela num user agent de Windows, Linux ou macOS seleciona a aba correspondente.
- Com um código gerado, trocar de aba mantém o mesmo código e o mesmo prazo.
- Cada problema da tabela aparece na aba certa, com sintoma, causa e solução.
- A 390 px, com e sem runner registrado, a tela não rola na horizontal. O achado A39 registrou 439 px de largura nesse caso e ainda não foi medido de novo.

## Perguntas em aberto

Nenhuma. Se a mensagem de erro vista no Windows aparecer num comentário do card, ela entra como sintoma no primeiro problema da aba Windows.

## Entrega

Conferida em 2027-01-02 na branch `feat/preciso-que-voce-melhore-a-2`.

| Item do corte | Evidência |
|---------------|-----------|
| Abas macOS, Linux e Windows, com a aba do sistema de quem abriu | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerRegistrationPanel.tsx:189-221`, `apps/app/shared/lib/machineSystem.ts:7-15` |
| Cada aba com os próprios pré-requisitos e comandos; clone, Claude Code e git | `apps/app/shared/lib/runnerGuide.ts:150-235` |
| Trocar de aba mantém o código e o prazo | `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerRegistrationPanel.tsx:206-219`, medido no `/test` |
| Linux: sandbox e serviço antes do login | `apps/app/shared/lib/runnerGuide.ts:98-122` e `:173-191` |
| Windows começa pelo WSL2 e diz o terminal de cada bloco | `apps/app/shared/lib/runnerGuide.ts:192-204`, `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/GuideCommands.tsx:36-40` |
| Instalador usa `~/.local/bin` e imprime a linha do `PATH` | `apps/runner/scripts/install-bin.mjs:64-67` |
| `service install` confere o systemd antes de gravar | `apps/runner/src/service.ts:427-471` |
| `doctor` informa credencial do git, sandbox, systemd e Node do Windows | `apps/runner/src/cli.ts:578-598`, `apps/runner/src/machineNotices.ts` |
| Recusa no Windows nativo | `apps/runner/src/cli.ts:754-758`, `apps/runner/scripts/install-bin.mjs:22-27` |
| Problemas comuns por aba, com o do Windows fora do WSL em primeiro | `apps/app/shared/lib/runnerGuide.ts:124-148` e `:205-233`, `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerProblems.tsx:23` |
| Comandos no meio do texto com formatação de código (A41) | `apps/app/shared/components/ui/TextWithCode.tsx` |
| `SETUP.md` por sistema, sem suporte a Windows nativo | `docs/SETUP.md:624-713` |

**Placar do `/test`:** 19 critérios aprovados, nenhum reprovado, 1 não verificado.

**Não verificado:** systemd de usuário real, linger, AppArmor, Windows, WSL2, a mensagem do PowerShell e os logins de `claude` e `gh`.

**Deriva:** o comando `list` do runner também é recusado no Windows nativo, além dos quatro citados no corte. A recusa vem antes de qualquer leitura de credencial.

**Ficou aberto:** a aba inativa no tema claro mede 4,49:1, cor do `TabsTrigger` do design system; os comandos dentro de listas saem em cinza.

