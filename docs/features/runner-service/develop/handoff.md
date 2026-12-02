# Handoff do develop: runner-service

Implementação do plano `analyze/plan.md`, feita dentro de um `/cycle` sem ninguém para responder. Nada foi
commitado; o índice não foi tocado.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---------------|----------|
| 10.3 SDK | `packages/sdk/src/types/notification/notification.ts` (`runner_offline` em `NOTIFICATION_TYPES`, params, default `true`) |
| 10.4 API | `apps/api/(shared)/lib/board-notifications.ts` (`recipientIds` no draft, `RUNNER_OFFLINE_NOTICE_WINDOW_MS`, `runnerOfflineDedupeKey`, `runnerOfflineDraft`, `now?` em `notifyStageResult`); teste em `apps/api/__tests__/boardNotifications.test.ts` |
| 1.2 `SIGTERM` | `apps/runner/src/cli.ts` (o handler de `SIGINT` também atende `SIGTERM`); teste de processo em `apps/runner/__tests__/cli.test.ts` |
| 10.1 serviço | `apps/runner/src/service.ts` (novo); `apps/runner/__tests__/service.test.ts` (novo) |
| 10.2 CLI | `apps/runner/src/cli.ts` (`service install\|uninstall\|status`, `USAGE`, deps reais); `parseArgs` em `apps/runner/__tests__/cli.test.ts` |
| 10.5 app | `apps/app/shared/lib/notifications.ts`, `apps/app/shared/lib/runnerCommands.ts`, `RunnerRegistrationPanel.tsx`, `AccountNotificationsForm.tsx`; testes `notificationCopy.test.ts`, `runnerRegistrationPanel.test.tsx`, `accountNotificationsForm.test.tsx` |
| 10.5 i18n | `translations/apps/app/shared/notifications.ts` (`types.runner_offline`, `unknownRunner`), `pages/common/account.ts` (`notifications.types.runner_offline`), `pages/common/boards.ts` (só `credentials.register.service` e uma frase em `update.why`) |
| 10.6 docs | `docs/SETUP.md`, só a seção do runner (linha do `service install` no bloco e dois parágrafos depois dele) |

`orchestrator.ts`, `runner.repository.ts`, `run.repository.ts`, `kanban-contract` e os demais arquivos da lista
"fora" do plano não mudaram.

## Contrato

- `NotificationType` ganhou `runner_offline`, com params `CardParams & { runnerName: string | null }` e default
  ligado. Quem exige `Record<NotificationType, …>` completo foi atualizado: `LEVELS` do app e os dois dicionários.
  `accountFormSchema.ts` (app) e `account.schema.ts` (API) derivam de `NOTIFICATION_TYPES` e não precisaram de
  edição.
- `BoardNotificationDraft.recipientIds` é opcional. Sem ele, o comportamento dos outros tipos é o de antes.

## Códigos de erro novos

Nenhum. `pnpm --filter api exec vitest run apiErrorCodes` passa (2 testes).

## Desvios do plano

1. **Plano errado: `install` recusava a própria reinstalação.** O passo 4 da seção 10.2 manda recusar quando
   `runnerHolder != null`. Com o serviço rodando, o dono da trava é o próprio serviço, então o caminho de
   atualização descrito no plano (`service install` de novo) nunca passaria. Corrigido: o `install` lê o pid que o
   gerenciador guarda (`launchctl print` → `pid = N`; `systemctl --user show -p MainPID --value`) e só recusa
   quando o dono da trava é outro processo. Testes: "reinstalls over its own running job" e "refuses a terminal
   runner even when the service is loaded with another pid".
2. **Espera entre `bootout` e `bootstrap` no macOS.** O plano chama os dois em sequência. O runner tem até 60 s
   para reportar a etapa ao receber `SIGTERM`, e o `bootstrap` falha enquanto o launchd ainda segura o job. O
   `install` consulta `launchctl print` a cada 500 ms, por no máximo 65 s, até o job sair. Teste: "waits for
   launchd to let go of the old job". Não medi se o `bootout` real já bloqueia até o processo sair; se bloquear, a
   espera termina na primeira consulta.
3. **`uninstall` de runner revogado.** O `start` apaga a credencial de um runner revogado, e o serviço continua
   reiniciando a cada minuto. Sem credencial, `--runner` não acharia nada para remover. `service uninstall
   --runner <id>` agora cai no arquivo do serviço pelo id curto quando a credencial não existe (o id passa por
   `^[A-Za-z0-9_-]+$` antes de virar caminho).
4. **`ServiceSpec` sem `logFile` e com `cliPath` do arquivo em execução.** O log sai de `serviceLogFile(home,
   runnerId)`. O `cliPath` é `import.meta.dirname/cli.ts` da cópia instalada, não `<home>/app/src/cli.ts`: o
   `install-bin` aceita um `--home` diferente do `--home` do runner, e o caminho real da cópia em execução é o que
   funciona nos dois casos.
5. **`Environment=` da unit não dobra `$`.** O systemd não expande variáveis em `Environment=`, só em `ExecStart`.
   Dobrar `$` ali gravaria `$$` no `PATH`. `%` continua dobrado nos dois.

## Decisões em aberto

Nenhuma bloqueia. As dez do plano foram seguidas, exceto o ponto 1 acima.

## Validação

| Gate | Comando | Resultado |
|------|---------|-----------|
| Lint | `pnpm check` | 1162 arquivos, sem erro |
| Typecheck + testes | `pnpm turbo run typecheck test --filter=@repo/sdk --filter=api --filter=runner --filter=app --filter=@repo/internationalization` | 17/17 tarefas; api 1749 testes, app 1057, runner 207, internationalization 33, sdk 16 |
| `apiErrors` | `pnpm --filter api exec vitest run apiErrorCodes` | 2 testes passam |
| `SIGTERM` | teste de processo em `cli.test.ts`, conferido também ao contrário: com a linha `process.on("SIGTERM", …)` removida, o mesmo teste falha com `{ code: null, signal: "SIGTERM" }` | passa só com o handler |
| Plist válido | `plutil -lint` num plist gerado por `launchAgentPlist` com `home` contendo `&` e `<`; `plutil -extract WorkingDirectory raw` devolve o valor original | OK |
| CLI sem runner | `service status` e `service install` com `--home` temporário vazio | "nenhum runner registrado…", `install` sai com 1 |

Nenhum serviço foi instalado nesta máquina. `~/.agent-board-runner` e `~/Library/LaunchAgents` não foram tocados.
Nenhum processo foi deixado de pé.

## A verificar no `/test`

- **launchd de verdade.** `service install` com HOME e label de QA: `launchctl print gui/$(id -u)/agent-board-runner.<curto>`
  mostra o job rodando, o board mostra o runner online e `service status` mostra pid e log. No fim, `bootout`,
  apagar o plist e conferir com `launchctl list | grep agent-board-runner` que nada sobrou.
- **Reinstalar com o serviço rodando.** Segundo `service install` imprime "serviço já existia; reiniciado com esta
  versão" e o `bootstrap` não falha com `5: Input/output error`.
- **`uninstall` com etapa em andamento.** A etapa termina como interrompida no board e `ps` não mostra `claude`
  órfão. A mensagem do CLI afirma isso sempre, haja etapa ou não.
- **`claude` dentro do LaunchAgent.** O login do `claude` no Keychain é acessível a partir do domínio `gui/<uid>`.
  Não há teste automatizado para isso.
- **Notificação no emulador.** Etapa disparada sem runner, board aberto por 4 minutos: o sino mostra "Runner fora
  do ar" com o nome do runner, nível de alerta e link para o card. Segundo disparo na mesma janela de 6 h não cria
  outra notificação para a mesma pessoa. O switch em "Conta > Notificações" aparece logo depois de "Etapa falhou"
  (o teste de componente confere a ordem e o default ligado; a tela real não foi aberta).
- **Painel de credenciais.** O passo "Deixar rodando sozinho (opcional)" aparece entre "Deixar buscando trabalho"
  e "Mais de uma etapa", sem rolagem horizontal a 390 px, em claro e escuro. Nada disso foi medido; o teste de
  componente só confere texto e comando.
- 🔒 Reinicialização real da máquina e systemd com linger (sem Linux disponível): ficam como não verificados.

## Lacunas de teste conhecidas

- `systemServiceDeps` e `execQuietly` em `cli.ts` (o `execFile` real) não têm teste; os testes de `service.ts`
  usam deps falsas.
- O caminho "uninstall de runner revogado" (desvio 3) não tem teste, porque vive no `service()` do CLI e depende do
  arquivo real do serviço.
- Plataforma `win32` recusada só é coberta por `servicePlatform`, não pelo CLI.
