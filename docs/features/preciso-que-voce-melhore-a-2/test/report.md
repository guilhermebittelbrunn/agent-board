# Relatório de teste: instalação do runner por sistema operacional

**Resultado: sem defeito da tarefa.** Um teste da branch falhava sob carga e foi corrigido no próprio arquivo de teste. Nenhum código de produção mudou nesta etapa. Windows, WSL2, systemd de usuário real e AppArmor continuam sem prova.

Data: 2027-01-02. Base do código testado: `d621bd9b`, com `origin/main` mesclada.

## Testes

| Comando | Resultado |
|---------|-----------|
| `vitest related` em `apps/app`, contra os arquivos alterados | 14 arquivos, 173 passam |
| `vitest related` em `apps/runner`, contra os arquivos alterados | 6 arquivos, 162 passam |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 passam |
| `pnpm --filter app typecheck` e `pnpm --filter runner typecheck` | sem erro |
| `pnpm check` | 1916 arquivos, sem erro |

A cobertura do `apiErrors` não se aplica, porque nenhum `error.code` mudou. A suíte completa, `test:emulator` e o E2E ficam para o CI. O E2E não visita a seção de runners.

Na primeira rodada, `kills a helper that does not answer, not only git` falhou com `ENOENT`, com a máquina em carga média perto de 25. O limite de 500 ms vencia antes de o `git` falso gravar o PID do helper. Subi o limite do teste para 2000 ms.

Testes novos:

- `runnerGuide.test.ts`: a linha de `PATH` fica entre instalar o Claude Code e entrar, no pré-requisito e no problema comum, nos três sistemas;
- `machineNotices.test.ts`: o `doctor` ainda responde quando o grupo do git já não existe no limite de tempo.

Os dois são da faixa barata. Não criei teste com emulador: a branch não toca API, regras nem repositório.

### Lacunas herdadas da revisão

| Lacuna | Veredito |
|--------|----------|
| `isWsl` e `/run/systemd/system` ligados em `cli.ts` sem teste próprio | aberta. O contêiner mostrou as duas ligações funcionando: a mensagem muda com `WSL_DISTRO_NAME` e com a pasta `/run/systemd/system` |
| Nenhum teste exige a linha de `PATH` antes do login | fechada |
| Falha ao encerrar o grupo no limite de tempo | fechada |

## Verificar no `/test`

| # | Item | Veredito | O que foi medido |
|---|------|----------|------------------|
| 1 | Instalação num Ubuntu 24.04 limpo | confirmado, sem os logins | Ubuntu 24.04.5 em contêiner, usuário comum. Apt com saída 0; `nvm install 22` em terminal novo deu Node 22.24.0 e pnpm 10.34.11. Antes da linha de `PATH`, `claude: command not found`; depois, `2.1.358 (Claude Code)` no mesmo terminal. `pnpm install && pnpm --filter runner install-bin` saiu com 0 |
| 2 | Fallback do instalador | confirmado | Saída 0, linha para `~/.bashrc`, `.bashrc` intocado; em `bash` novo, `version` respondeu com saída 0 |
| 3 | Sem systemd | confirmado | Saída 1 e "o systemd não está rodando nesta máquina, então o serviço não foi instalado"; `~/.config/systemd/user` ausente. A mensagem de WSL e a de bus ausente (`Failed to connect to bus: No medium found`) também saíram sem criar a pasta |
| 4 | `doctor` pela cópia instalada | confirmado | Saída 1 na `main` e na branch, sem login do Claude Code. Senha falsa do helper: 0 ocorrências na saída. Helper lento: aviso após 5 s e nenhum `sleep` vivo. O caso de saída 0 é coberto por teste, não foi medido em máquina |
| 5 | `gh` 2.45.0 | confirmado, sem login real | `--git-protocol` aparece no `--help`; `gh auth setup-git` sai com 1 pedindo `gh auth login` |
| 6 | Largura a 390 px | confirmado | `scrollWidth` 390 de 390, com e sem runner, três abas, tudo aberto. Forçar `nowrap` no gatilho recolhido leva a 453 px, o que confirma a causa |
| 7 | Aba inicial | confirmado | HTML do servidor e navegador: Windows, Linux e macOS abrem a própria aba; Android, iPhone e vazio abrem macOS. Console sem erro de hidratação |
| 8 | Troca de aba | confirmado | Válido, vencido ("O código venceu. Gere outro.") e registrado: mesmo código e mesmo prazo, sem requisição nova |
| 9 | Temas | confirmado, com uma ressalva | Menor razão, claro e escuro: código no texto 5,36 e 6,46; sintoma e rótulo do terminal 6,00 e 7,08; link 5,86 e 7,18. Aba inativa no claro: 4,49 pelo axe (ver abaixo) |
| 10 | Teclado | confirmado | Setas trocam a aba, Enter abre o item, `:focus-visible` com anel em abas, blocos, botões e links; o anel não é cortado dentro do acordeão |

Não verificável aqui: systemd de usuário respondendo, linger, serviço depois de reiniciar, AppArmor, Windows, WSL2, o erro do PowerShell e os logins do Claude Code e do `gh`.

A recusa no Windows foi medida com a plataforma simulada: `register`, `start`, `service install`, `list`, `doctor` e `install-bin` saíram com 1, a pasta temporária ficou vazia e `version` respondeu. A linha de nvm do macOS rodou num `HOME` temporário e gravou as 3 linhas no `.zshrc`. O clone a partir do GitHub não foi executado, porque o contêiner usou uma cópia local da branch.

## Critérios de aceite

Marcado significa aprovado. O texto completo está em [`criterios-aceite.md`](criterios-aceite.md).

| Critério | Status | Meio |
|----------|--------|------|
| Aba inicial segue o sistema | PASS | HTML do servidor, browser, unit |
| Cada aba fala só do próprio sistema | PASS | leitura do dicionário, browser, unit |
| A instalação começa pelo clone | PASS | browser, contêiner, unit |
| Trocar de aba preserva o código | PASS | browser, unit |
| Linux cobre sandbox e serviço antes do login | PASS | browser, contêiner |
| Windows começa pelo WSL2 e diz o terminal | PASS (só a tela) | browser, unit |
| Instalação recolhida com runner | PASS | browser, unit |
| Instalador conclui sem pasta no `PATH` | PASS | contêiner, macOS com `HOME` temporário, unit |
| Instalador preserva o que fazia | PASS | unit, contêiner (sem aviso com a pasta no `PATH`) |
| `service install` confere o systemd | PASS | contêiner, unit |
| `doctor` avisa sem mudar o resultado | PASS | contêiner, macOS, unit |
| Credencial não expõe nem trava | PASS | contêiner, macOS, unit |
| Windows nativo recusa sem rastro | PASS (plataforma simulada) | macOS, unit |
| Problemas comuns completos | PASS | browser (7, 11 e 13), unit |
| Comandos com formatação de código | PASS | browser, unit |
| Sem rolagem horizontal a 390 px | PASS | browser |
| Legível nos dois temas | PASS | contraste medido no browser |
| Operável por teclado | PASS | browser |
| Documentação por sistema | PASS | leitura |
| Comportamento em máquina real | não coberto | pede VM Linux e Windows |

## Evidências na tela

A passada usou o login de GitHub emulado, o repositório de exemplo importado e um runner registrado com `HOME` temporário, que apareceu "Online" e "Não pronto", com "Claude Code não encontrado no PATH do runner.". Sem runner, as abas mostram 7, 11 e 13 problemas. Com runner, a numeração começa em 3, e em 4 no Windows.

Enviei 6 prints ao card: macOS sem runner (claro, 1280), Linux (escuro, 1280), Windows a 390 px (claro e escuro) e a tela com runner (claro a 390 e escuro a 390). Os arquivos em `test/e2e/` são descartados pelo `.gitignore`.

O login emulado foi feito com o Playwright que o repositório já tem, porque o popup do emulador não devolvia a sessão no `agent-browser`. Toda a passada seguinte usou o `agent-browser`.

## Qualidade visual (Impeccable)

| Dimensão | Nota (0 a 4) |
|----------|--------------|
| Acessibilidade | 3 |
| Performance | 4 |
| Theming | 3 |
| Responsivo | 3 |
| Integridade da implementação | 4 |

O detector rodou só por regex nos 5 arquivos `.tsx` e não apontou nada, o que não cobre contraste nem tamanho de texto. Não fiz a pontuação heurística completa do `critique`.

Nenhum achado alto introduzido pela tarefa.

- **Médio.** Comandos dentro de listas (pré-requisitos e passo do WSL2) saem em cinza, e os demais blocos saem na cor do texto. No escuro, a luminosidade é 66 contra 95. O bloco herda `text-muted-foreground` do `ul` em `GuideCommands.tsx:102`. Os dois temas, todas as abas.
- **Baixo.** A aba inativa no tema claro mede 4,49:1 pelo axe, 0,01 abaixo de 4,5. A cor vem do `TabsTrigger` do design system, usado em outras cinco telas, e a tarefa não a alterou. Classifiquei como defeito anterior do componente; pela régua estrita de contraste, ele contaria como alto.
- **Baixo.** O nome acessível do botão de copiar inclui o comando inteiro (161 caracteres no maior da aba medida).
- **Baixo.** Os links se chamam todos "Página oficial", com destinos diferentes.
- **Baixo.** Comandos longos rolam dentro do bloco sem indicação visual, a 1280 e a 390 px.

## Fora do escopo

- No celular, o seletor "Categoria" da Configuração não tem nome acessível (`button-name`, crítico no axe). É anterior à tarefa, em `SectionMenuLayout`.
- O `TabsTrigger` inativo no claro, descrito acima.
- `install-bin` fora de um repositório git deixa o `fatal: not a git repository` do git aparecer no terminal antes da saída normal.
- Crases cruas em outras telas (`boards.ts:696` e `:1371`), já anotadas no handoff.

## Ambiente

Pilha própria via `pnpm stack:up`: app em 62266, API em 62267 e emuladores nas portas seguintes até 62273. O `pnpm stack:down` informou 62266 a 62273 liberadas, e o `lsof` não achou nada escutando nas que conferi. O contêiner `ubuntu:24.04` foi removido ao terminar; a imagem ficou na máquina.

A pasta `~/.agent-board-runner` real não foi usada, nenhum serviço foi instalado e o link `~/.local/bin/agent-board-runner` não mudou. Os dados de QA viviam só no emulador. O `next dev` acrescentou um bloco em `apps/app/AGENTS.md` e `apps/api/AGENTS.md`, que desfiz.

## O que falta testar

Os itens 3, 4, 7 e 8 do roteiro de runner: systemd real, sessão com `su` num Linux com systemd, PowerShell 5.1 e o caminho inteiro no WSL2.
