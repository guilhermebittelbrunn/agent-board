# Revisão: runner-service

Revisão feita dentro de um `/cycle` sem ninguém para responder. Escopo: só os arquivos desta feature listados no
`develop/handoff.md`. O working tree carrega outras quatro features e renames preparados no índice; nada disso foi
revisado nem tocado, e o índice não mudou.

## Branch

- Branch atual: `guilhermebittelbrunn/chore-claude-run-cycle`. **Não passa no regex** do `git-commits.md` (o
  prefixo `guilhermebittelbrunn/` não é projeto, e `chore-claude-run-cycle` não separa tipo e título). Por instrução
  do `/cycle`, não criei nem troquei de branch.
- Nome definido para esta feature: **`feat/runner-service`**. A feature toca vários apps (`runner`, `api`, `app`) e
  pacotes, então o projeto fica omitido. Regex: `branch OK: feat/runner-service`. Não existe branch local com esse
  nome.
- Quem commitar deve criar `feat/runner-service` a partir da branch atual (ou de `main`, se as outras features forem
  para PRs próprias) antes do primeiro commit.

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🟡 | `apps/runner/src/cli.ts:571` (antes `pick.reason === "not_found"`) | O desvio 3 do handoff (`uninstall --runner <id>` de runner revogado) não funcionava no caso mais comum: com a credencial apagada e nenhum outro runner na máquina, `pickCredential` devolve `none`, não `not_found`, e o atalho para o arquivo do serviço nunca era tentado. | Corrigido: aceita `none` também. |
| 🟡 | `apps/runner/src/cli.ts:532` (`orphanTarget`) | `--runner` é cortado para o id curto (6 caracteres) antes de virar caminho. Um id digitado errado que começasse com o id curto de um runner **ainda registrado** (`a1b2c3zzz`) caía no "não encontrado" e removia o serviço desse outro runner. | Corrigido: o atalho só vale quando nenhuma credencial tem o mesmo id curto. |
| 🟡 | `apps/runner/src/service.ts:224` e `:69` | Nenhum valor gravado no plist ou na unit era checado contra quebra de linha. Uma quebra no nome do runner (linha `Description=`), na pasta ou no `PATH` abriria uma diretiva nova na unit do systemd (`ExecStartPre=...`). O `runnerId` também vira nome de arquivo sem validação: um id com `/` vindo de uma API maliciosa (`--api`) escreveria ou apagaria arquivo fora de `LaunchAgents`. O nome que o board aceita é `^[A-Za-z0-9._-]{1,40}$` (`kanban-contract/src/runner.ts:31`), então o caminho normal estava a salvo; o arquivo de credencial local e o `--api` não estão. | Corrigido: `serviceInputProblem` recusa `runnerId` fora de `^[A-Za-z0-9_-]+$` e caractere de controle em nome, pasta, Node, `cli.ts` e `PATH`. Chamado no início de `installService`, `uninstallService` e `serviceStatus`. O `RUNNER_ID_PREFIX` do `cli.ts` passou a usar a mesma regex exportada (`SERVICE_RUNNER_ID`). |
| 🟡 | `apps/runner/src/service.ts:483` (`uninstallService`, macOS) | O `uninstall` chamava `bootout` e já apagava o plist, sem esperar o launchd soltar o job, ao contrário do `install`. Se o `bootout` não bloquear, a mensagem "etapa reportada como interrompida" sai antes de o runner terminar de reportar. | Corrigido: reaproveita `waitUnloaded` (agora devolve `boolean`) e imprime uma linha a mais quando o launchd não soltou o job em 65 s. |
| 🟡 | `apps/api/(shared)/lib/board-notifications.ts:313` | `runnerOfflineDraft` lê `runRepository` e `runnerRepository` **antes** de montar os drafts de `stage_failed`. Uma falha nessas leituras (cota do Firestore, por exemplo) caía no `quietly` e derrubava também `stage_failed` e os outros avisos da run, que antes só dependiam da leitura do card. | Corrigido: a falha do draft novo é registrada com `logEvent` (só o nome do erro) e o resto segue. |
| 🟢 | `apps/runner/src/service.ts:476` | A mensagem do `uninstall` afirmava "uma etapa em andamento foi reportada como interrompida" sempre, com ou sem etapa (o próprio handoff apontou). | Texto trocado para "se o runner estava numa etapa, ela foi reportada como interrompida". Assertiva do teste `boots the job out and deletes the plist on macOS` atualizada, com a ordem `bootout` → `print`. |
| ✅ | `service.ts` (plist) | Escape XML cobre `& < > " '`; `serviceNodePath` desfaz na ordem certa (`&amp;` por último). | — |
| ✅ | `service.ts` (unit) | `%` dobrado em todo valor; `$` dobrado só no `ExecStart` (o `Environment=` não expande, desvio 5 correto); palavra com espaço, aspas, `\`, `$`, `%` ou `;` vai entre aspas com `\` e `"` escapados. | — |
| ✅ | Token | Plist e unit levam só `--runner <id>` e `--home`; o token continua no `runners/<id>.json` (0600). Plist gravado com 0644 e `chmod` explícito; pasta de log criada com 0700. | — |
| ✅ | Desvio 1 (reinstalar) | `installService` só recusa quando o dono da trava é um pid diferente do que o launchd (`pid = N`) ou o systemd (`MainPID`) segura. Com o serviço parado ou em throttle, `servicePid` dá `null` e `holder` também. | — |
| ✅ | Espera de 65 s | `(60 + 5) s / 500 ms = 130` consultas; sai na primeira em que `launchctl print` falha. Se esgotar, o `bootstrap` falha e a mensagem do `launchctl` chega ao usuário. | — |
| ✅ | `SIGTERM` | `cli.ts:403` registra o mesmo handler do `SIGINT`. No systemd, `KillMode=mixed` manda o `SIGKILL` final ao cgroup inteiro, então o `claude` não sobra. No macOS o agente está noutro grupo de processos e só o handler o encerra; se o runner passar de `ExitTimeOut=60`, o `claude` fica órfão até o próximo `start` (e com `bootout` não há próximo). | Fica no "Verificar no `/test`". |
| ✅ | Dedupe 6 h | Id `runner_offline_<board>_<balde>_<user>` gravado com `doc(id).create()` (`notification.repository.ts:122`): duas runs `no_runner` simultâneas no mesmo balde resultam em uma notificação, a segunda cai em `duplicate`. Sem corrida. | — |
| ✅ | `recipientIds` | O filtro roda sobre `audience.recipients` (membros ativos com acesso ao repositório) e soma-se à preferência. O destinatário vem de `run.triggeredBy.userId`, gravado pelo servidor. O `runnerName` enviado é o do runner da própria pessoa. Outros membros não recebem. | — |
| ✅ | i18n / aria | Copy nova nos três dicionários; o passo novo do painel reaproveita `RunnerCommandLine`, que já traz o `aria-label` do botão de copiar. Nenhuma string solta. | — |
| ✅ | Server × Client | `RunnerRegistrationPanel.tsx` já era `"use client"`; nada de estado, hook ou query novo. `AccountNotificationsForm` só ganhou um item em `TYPE_ORDER`. | — |
| ✅ | Corte da spec | Corresponde ao corte de MVP (serviço launchd/systemd, comando no painel, `runner_offline` para quem disparou). Divergências registradas no plano: `SIGTERM` entrou (A36) e o aviso vai só para quem disparou, não para todos em ciclo agendado. | — |

## Correções aplicadas

- `apps/runner/src/service.ts`: `SERVICE_RUNNER_ID` e `serviceInputProblem` exportados; recusa no início das três
  operações; `waitUnloaded` devolve `boolean`; `uninstallService` espera o launchd soltar o job e troca a mensagem.
- `apps/runner/src/cli.ts`: `orphanTarget` recebe as credenciais, usa `SERVICE_RUNNER_ID` e não age quando o id curto
  pertence a um runner registrado; o atalho vale para `not_found` e `none`. `RUNNER_ID_PREFIX` removido.
- `apps/api/(shared)/lib/board-notifications.ts`: `runnerOfflineDraft(...).catch(...)` com `logEvent`.
- `apps/runner/__tests__/service.test.ts`: texto esperado do `uninstall` e ordem `bootout` → `print`.

## Raio de impacto

- `NotificationType` ganhou `runner_offline`. Consumidores que exigem o `Record` completo: `LEVELS`
  (`apps/app/shared/lib/notifications.ts`) e os dicionários de notificações e de conta, todos atualizados.
  `accountFormSchema.ts` e `account.schema.ts` derivam de `NOTIFICATION_TYPES`.
- `BoardNotificationDraft.recipientIds` é opcional; os produtores existentes não mudam.
- `displayParams` passa a acrescentar `runnerName` a todo tipo; só a copy de `runner_offline` interpola essa chave.
- O CLI ganhou o subcomando `service`. A cópia instalada só o terá depois de `pnpm --filter runner install-bin`.

## Verificar no `/test`

1. **`bootout` bloqueia?** O desvio 2 supõe que o `bootstrap` falha enquanto o launchd segura o job. Repro: serviço
   instalado com etapa longa em andamento; `time launchctl bootout gui/$(id -u)/agent-board-runner.<curto>` e, logo
   depois, `launchctl print ...`. Anote quanto tempo o `bootout` levou e quantas consultas o `install` fez.
2. **Reinstalar com o serviço rodando** (desvio 1, a afirmação que sustenta o caminho de atualização): segundo
   `service install` imprime "serviço já existia; reiniciado com esta versão", o `bootstrap` não falha com
   `5: Input/output error` e `launchctl print` mostra um pid novo.
3. **`uninstall` com etapa em andamento**: a etapa termina como interrompida no board e `ps -ax | grep claude` não
   mostra processo órfão depois de 60 s. Repetir com a etapa ocupada além de 60 s não é necessário; registre se o
   `ExitTimeOut` foi alcançado.
4. **`uninstall --runner <curto>` de runner revogado**: revogar no board o único runner da máquina, deixar o serviço
   reiniciar uma vez (a credencial some) e rodar `service uninstall --runner <curto>`. Deve remover o plist e o job.
   Este caminho foi corrigido nesta revisão e não tem teste.
5. **Login do `claude` dentro do LaunchAgent** (Keychain no domínio `gui/<uid>`): uma etapa roda pelo serviço sem
   pedir login.
6. **Notificação no emulador**: etapa sem runner, board aberto 4 min; o sino mostra "Runner fora do ar" com o nome do
   runner, nível de alerta e link para o card; segundo disparo na mesma janela não duplica; outro membro do board não
   recebe; switch desligado em "Conta > Notificações" impede.
7. **Painel de credenciais**: passo "Deixar rodando sozinho (opcional)" entre "Deixar buscando trabalho" e "Mais de
   uma etapa", sem rolagem horizontal a 390 px, claro e escuro.
8. 🔒 Reinicialização real da máquina e systemd com linger: sem Linux disponível, continuam não verificados.

## Lacunas de teste

| Lacuna (do handoff) | Veredito |
|---------------------|----------|
| `systemServiceDeps` e `execQuietly` sem teste | Continua aberta. |
| "uninstall de runner revogado" sem teste | Continua aberta, e o caminho mudou aqui (`none`, colisão de id curto). Vale um teste de processo com `--home` temporário contendo só o plist falso, se der para injetar `homedir`. |
| `win32` coberto só por `servicePlatform` | Continua aberta; baixo risco. |

Lacunas novas, abertas por esta revisão:

- `serviceInputProblem`: id com `/` e nome com `\n` recusados sem escrever arquivo nem chamar `exec`.
- `uninstallService` no macOS quando o launchd não solta o job em 65 s (linha extra no relatório).
- `notifyStageResult` com `runRepository.findById` rejeitando: `stage_failed` ainda sai.

## Decisões em aberto

- **Branch.** A atual não passa no regex. Recomendação: commitar esta feature em `feat/runner-service`, criada a
  partir da branch atual (que já tem as outras features no working tree) ou de `main`, se cada feature for para PR
  própria.

## Gates

| Gate | Resultado |
|------|-----------|
| `pnpm check` | 1162 arquivos, sem erro (depois das correções) |
| `pnpm --filter runner typecheck` | sem erro |
| `pnpm --filter api typecheck` | sem erro |
| `app`, `sdk`, `internationalization` typecheck | não remedidos: as correções não tocaram esses workspaces; o handoff registra 17/17 tarefas |
| `apiErrors` | não remedido: nenhum `error.code` novo; o handoff registra 2 testes passando |

A suíte não foi rodada nesta etapa. O teste de `service.test.ts` alterado precisa rodar no `/test`.

## Plano de commits

Ordem: sdk → api → runner → app → i18n → docs → artefatos. Antes do primeiro commit o índice tem quatro renames de
`specs/` preparados por outra etapa; eles precisam sair do índice (ou ir no próprio commit `docs(specs)`) antes,
porque `git commit` leva tudo o que estiver preparado.

1. `feat(sdk): add the runner offline notification type`
   - `packages/sdk/src/types/notification/notification.ts`
2. `feat(api): notify whoever triggered a stage that ended without a runner`
   - `apps/api/(shared)/lib/board-notifications.ts`
   - `apps/api/__tests__/boardNotifications.test.ts`
3. `fix(runner): stop gracefully on SIGTERM`, só os hunks de `SIGTERM`. Separar de `cli.ts` pede `git add -p`; se
   não compensar, junte ao commit 4 e cite o `SIGTERM` na mensagem.
4. `feat(runner): install the runner as a launchd or systemd user service`
   - `apps/runner/src/service.ts`, `apps/runner/__tests__/service.test.ts`
   - `apps/runner/src/cli.ts`, `apps/runner/__tests__/cli.test.ts` (todos os hunks são desta feature)
5. `feat(app): show the runner offline notice and the service command`
   - `apps/app/shared/lib/notifications.ts`, `apps/app/shared/lib/runnerCommands.ts`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerRegistrationPanel.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountNotificationsForm.tsx`
   - `apps/app/__tests__/notificationCopy.test.ts`, `apps/app/__tests__/runnerRegistrationPanel.test.tsx`,
     `apps/app/__tests__/accountNotificationsForm.test.tsx`
6. `feat(internationalization): copy for the runner service and offline notice`
   - `packages/internationalization/translations/apps/app/shared/notifications.ts`
   - `packages/internationalization/translations/apps/app/pages/common/account.ts`
   - `packages/internationalization/translations/apps/app/pages/common/boards.ts`, **só o terceiro hunk**
     (`credentials.register.service` e a frase de `update.why`). Os hunks de `runnerLost` e `runner_lost` são de
     outra feature. Patch pronto, conferido com `git apply --check --cached`:
     `git apply --cached <scratchpad>/runner-service-boards.patch`
7. `docs: runner service setup`
   - `docs/SETUP.md`, **só o hunk da seção do runner** (a partir da linha 581). Os hunks das linhas 271 e 340 são de
     outras features. Patch conferido: `git apply --cached <scratchpad>/runner-service-setup.patch`
8. `docs(features): runner-service`
   - `docs/features/runner-service/` (`STATE.md`, `analyze/plan.md`, `develop/handoff.md`, `review/review.md`).
     Varrido: sem senha, token ou e-mail; os tokens que aparecem são fictícios de teste (`kbl_x`) e estão no código de
     teste, não aqui.

Título de PR sugerido: `feat: runner as a system service and runner offline notice`.

Commits realizados: (preenchido pelo orquestrador)
