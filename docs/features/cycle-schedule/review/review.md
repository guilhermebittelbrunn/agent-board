# Revisão: agenda de ciclos

Diff revisado: `git diff origin/main...HEAD` (62 arquivos, commits `dc4e0d1b` a `1851631c`) mais as correções desta
etapa, que estão no working tree.

## Branch

- `feat/cycle-schedule`, reutilizada. No modo board quem nomeia a branch é o board, então ela não foi renomeada
  nem substituída.
- Base: `origin/main`, já incorporada (`git log HEAD..origin/main` vazio).
- Validação do nome com o regex de `.claude/rules/git-commits.md`: `branch OK: feat/cycle-schedule`.

## Revisão: cycle-schedule

### 🔴 Bloqueante

Nenhum. Nada exige reimplementar.

### 🟡 Atenção

- `apps/app/.../boards/(components)/BoardCycleScheduleForm.tsx:163` — a linha "Horário de {fuso}" mostrava o fuso
  salvo na agenda, mas o envio grava o fuso de exibição de quem salva (`useDisplayTimeZone()`). Com o navegador
  num fuso diferente do salvo, a tela anunciava um fuso e o `PUT` gravava outro, e o mesmo "22:00" passava a
  valer em outro instante sem aviso. **Corrigido**: quem edita vê o fuso que vai ser gravado; quem só lê continua
  vendo o fuso salvo. O fallback do envio passou a ser `displayTimeZone ?? schedule.timeZone ?? Intl…`, igual ao
  da linha.
- `apps/api/(shared)/repositories/board.repository.ts:394` — `claimCycleScheduleSlot` não conferia `armedAt`
  dentro da transação. O horário vencido é calculado sobre o board lido antes; se alguém salvasse a agenda entre
  essa leitura e a reserva (mudando hora ou dias), a reserva aceitava um horário anterior ao save, contra a regra
  "horário anterior ao save não dispara". **Corrigido**: a transação recusa `slot < armedAt`.

### 🟢 Sugestão / nit

- `apps/app/.../BoardCycleScheduleForm.tsx:236` — o `FormLabel` "Dias" aponta (`htmlFor`) para a raiz do
  `ToggleGroup`, um `div` que não recebe rótulo, e o grupo ficava sem nome acessível. **Corrigido** com
  `aria-label={cycleCopy.days.label}` no grupo (`:239`), como em `FlowMetricsPeriodToggle.tsx`.
- `packages/kanban-contract/src/cycleSchedule.ts:95` — num horário que não existe por causa da troca de horário
  de verão (ex.: 02:30 em `America/New_York` no domingo da mudança), `zonedInstant` devolve 01:30 local, uma hora
  antes. No horário repetido do fim do verão, escolhe a primeira ocorrência. Nenhum fuso do Brasil tem horário de
  verão hoje. Sem ação.
- `apps/api/(shared)/lib/orchestrator/cycle-schedule.ts:129` — `ownerLost` lê os membros para escolher os
  destinatários e `notifyBoardQuietly` lê de novo para montar a audiência. É uma leitura a mais, só no caminho
  raro. Sem ação.
- `apps/api/app/(routes)/boards/[id]/cycle-schedule/route.ts:27` — o `?? ""` do `githubId` não é alcançável: o
  guard devolve 404 quando o perfil não tem `github`. Sem ação.
- Exceção entre a reserva e o registro (Firestore ou erro do GitHub que não é `GithubApiError`) deixa
  `lastRun.outcome = "pending"` até o próximo horário, e a seção mostra "começando". O plano aceita esse risco
  (horário perdido em vez de ciclo duplicado). Sem ação.

### ✅ OK

- **Autorização do `PUT /boards/:id/cycle-schedule`**: `requireBoardApi("editCycleSchedule")` resolve o papel
  efetivo (papel no board limitado pelo GitHub) e exige maintainer+ (`roles.ts`, `canEditCycleSchedule`). A UI
  espelha com o mesmo predicado (`BoardSettingsClient.tsx`, `canEditSchedule`) e mostra a seção só leitura para os
  outros papéis.
- **Dono da agenda**: salvar ligada faz de quem salvou o dono (`saveCycleSchedule`); salvar desligada mantém o
  dono anterior, mas desliga. Nenhum caminho deixa um maintainer mudar a agenda e continuar rodando com a
  credencial de outra pessoa.
- **Recheca a cada disparo** (`cycle-schedule.ts:80-115`): membro ativo por `githubId`, papel no GitHub pelo token
  de instalação e `canTriggerStages(effectiveRoleOf(...))`. Perdeu: desliga com `owner_lost`, notifica os
  maintainers e o owner. Falha do GitHub ou App sem configuração: `refused`, sem desligar. Segue a decisão 10 do
  plano.
- **`GET /cron/cycle-schedules`**: falha fechado. Sem `CRON_SECRET` responde `503 CRON_NOT_CONFIGURED` antes de
  ler qualquer coisa; com header errado, `401 CRON_UNAUTHORIZED`. A comparação usa `timingSafeEqual` depois de
  igualar tamanhos (`cron-secret.ts`); só o tamanho vaza, e o segredo tem pelo menos 32 caracteres (`env.ts`). A
  resposta traz só contagens. O `proxy.ts` não bloqueia GET sem `Origin` e não aplica rate limit a GET, o que é
  esperado aqui.
- **Idempotência**: `claimCycleScheduleSlot` grava `lastRun.slot` como `pending` numa transação antes de qualquer
  efeito; duas leituras simultâneas não iniciam dois ciclos. `recordCycleScheduleRun` só escreve se o horário
  gravado ainda é o reservado.
- **Vencimento**: puro e com relógio injetado. Só o último horário conta; até 3 h de atraso dispara, depois
  vira `missed`. `nextScheduleSlot` cobre uma semana mais um dia.
- **Ciclo rodando**: ciclo manual ativo faz o agendado nascer `queued` (trava do `createOnBoard`); agendado
  anterior ainda ativo vira `previous_active` e não empilha. As specs ocupadas por ciclos ativos ficam fora da
  escolha.
- **Credencial**: `createCycle` com `by = dono` passa pela mesma `checkCycle` do ciclo manual; recusa vira
  `refused` com o código e notifica o dono.
- **Limites de coluna**: o ciclo agendado entra por `createCycle` → `advance` → `triggerStage`, o mesmo caminho
  do manual. Não há atalho em volta do `wipLimit`.
- **Contrato**: tipos novos no `@repo/kanban-contract`; o SDK reexporta (`CycleScheduleInput`,
  `CycleScheduleOutcome`), sem schema paralelo. `updateCycleSchedule` em `BoardActions`, já registrado no
  `Client`.
- **Mapper**: `toCycleSchedule` revalida o mapa com o schema do contrato; agenda malformada ou anterior à feature
  lê como `null`. `Timestamp` → ISO no mapper.
- **i18n**: toda string nova vem do dicionário, incluindo os `aria-label` dos dias. `CRON_NOT_CONFIGURED` e
  `CRON_UNAUTHORIZED` estão no `apiErrors`.
- **App**: mutation com `setQueryData` do `BoardViewDTO` devolvido, toast e `onError`, como as outras seções da
  Configuração. `HookFormSwitch/Input/RadioGroup`, `Footer` com `sticky={false}` e `SettingsSection`.
- **Comentários**: nenhum aponta para artefato do fluxo.
- **Animação**: o diff não tem motion; a `review-animations` não se aplica.

### 👁 Verificar no `/test`

1. **Reserva concorrente no emulador** (handoff item 1; o teste existe e não rodou): `pnpm stack:run pnpm --filter
   api test:emulator` com JDK 21. Duas `claimCycleScheduleSlot` simultâneas, só uma vence;
   `recordCycleScheduleRun` ignora horário diferente; `where("cycleSchedule.enabled","==",true)` responde sem
   índice composto.
2. **Disparo pela leitura** (item 2): salvar agenda ligada com horário 1 a 2 min à frente, esperar, abrir o
   quadro. Em Ciclos, um ciclo com as primeiras specs prontas de Tarefas e "Iniciado pela agenda de @…".
3. **Disparo pela rota** (item 3): `curl -i -H "Authorization: Bearer $CRON_SECRET"
   <api>/cron/cycle-schedules` com horário vencido e ninguém lendo o board → `fired: 1`; segunda chamada →
   `fired: 0`; sem header → `401 CRON_UNAUTHORIZED`; sem a variável → `503 CRON_NOT_CONFIGURED`.
4. **Fila e limite de coluna** (item 4): com um ciclo manual rodando, o agendado nasce `queued` e começa quando o
   manual termina; com `wipLimit` 1 na primeira etapa e concorrência 2, a segunda spec espera a vaga.
5. **Papéis** (item 5): operator abre a seção sem botão de salvar; `PUT` direto como operator → `403
   BOARD_ROLE_INSUFFICIENT`. Outro maintainer abre a agenda ligada por outra pessoa e vê o aviso de troca de dono.
6. **Dono perde o papel** (item 6): rebaixar o dono a viewer em Membros, vencer o horário e acionar a rota → agenda
   desligada com o aviso `owner_lost` na seção e notificação para os maintainers. Estados `refused`, `missed` e
   `no_specs` pela edição do documento no emulador ou com Tarefas vazia.
7. **Fuso da linha "Horário de"** (correção desta etapa): com uma agenda salva em `America/Sao_Paulo` e o
   navegador em outro fuso, a linha mostra o fuso do navegador para quem edita, e o `PUT` grava esse mesmo fuso.
   Para um operator, a linha mostra o fuso salvo.
8. **Visual** (item 7): tema claro, escuro e 390 px; os dias quebram sem rolagem horizontal; foco visível nos
   botões de dia; o leitor de tela anuncia o grupo "Dias" e cada dia pelo nome completo.
9. **Notificação** (item 8): `cycle_schedule_failed` aparece no sino com link para `/settings`; o switch do tipo
   novo aparece em Conta › Notificações.
10. **Janela de 3 h com o cron da Vercel** (item 9): só em produção; continua em `docs/PRE-PRODUCTION.md`.

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `apps/api/(shared)/repositories/board.repository.ts` | `claimCycleScheduleSlot` recusa horário anterior a `armedAt`; doc comment atualizado. |
| `apps/app/.../boards/(components)/BoardCycleScheduleForm.tsx` | A linha do fuso mostra, para quem edita, o fuso que o envio grava; fallback do envio inclui o fuso salvo; `aria-label` no `ToggleGroup` dos dias. |

Antes e depois da linha do fuso:

```ts
// antes
const timeZone = schedule?.timeZone ?? displayTimeZone;
// depois
const timeZone = canEdit
    ? (displayTimeZone ?? schedule?.timeZone)
    : (schedule?.timeZone ?? displayTimeZone);
```

## Raio de impacto

- `BoardDTO.cycleSchedule` e `CycleDTO.origin` são campos obrigatórios novos. Consumidores: `toBoardView`
  (espalha o board), `toCycleDTO`, a Configuração, `CycleSummary`, `boardActivityText` e as fixtures de teste
  que montam esses DTOs à mão (já ajustadas no develop).
- `NotificationType` ganhou `cycle_schedule_failed`. `LEVELS` em `apps/app/shared/lib/notifications.ts` é um
  `Record<NotificationType, …>`, então o typecheck cobre a exaustividade; as preferências usam
  `DEFAULT_NOTIFICATION_PREFERENCES`.
- `BoardActivityDetail` ganhou `cycle_schedule`; `describeBoardActivity` trata o caso.
- `tickSafely` agora roda a agenda em toda leitura de board que já fazia tick (cards, card, ciclo, descobertas,
  auditoria de backlog e fim de run do runner). Sem horário vencido, o custo é só cálculo, sem leitura.
- `createCycle` aceita `origin` opcional com padrão `manual`; o `POST /boards/:id/cycles` não muda.

## Segurança (`security-audit`, modo guidance)

Superfícies: guard e papel efetivo, segredo do cron, credencial de execução do dono. Nenhum achado confirmado.
O principal não autenticado só alcança a rota de cron, que recusa sem o segredo antes de ler dados. Um maintainer
não consegue fazer a agenda rodar com a credencial de outra pessoa: mudar a agenda ligada transfere a posse para
quem salvou. Uma leitura do board por um viewer pode disparar o ciclo, mas com a configuração e a credencial que o
dono ligou, e só no horário marcado.

## Lacunas de teste

Vereditos sobre as lacunas do handoff:

- `CycleSummary` com `origin: "schedule"` e o texto de atividade `cycle_schedule`: **continua aberta**.
- `saveCycleSchedule` e `disableCycleSchedule` só com mock (dono mantido ao desligar sem teste de emulador):
  **continua aberta**.
- `claimCycleScheduleSlot` com mapa `cycleSchedule` malformado: **continua aberta**.

Lacunas novas:

- `claimCycleScheduleSlot` com `slot` anterior a `armedAt` deve devolver `null` (correção desta etapa). Cabe no
  `cycleSchedule.emulator.test.ts`.
- `BoardCycleScheduleForm`: a linha "Horário de" para quem edita e para quem só lê, com fuso salvo diferente do
  de exibição; nome acessível do grupo de dias.

## Corte de MVP da spec

O corte de `specs/features/cycle-schedule.md` foi entregue, com dois desvios registrados no plano:

- "com as opções padrão de ciclo do board": a agenda guarda as próprias opções (até onde, concorrência, falha),
  com os padrões do ciclo manual.
- "se já houver um ciclo rodando, espera": vale para ciclo manual (o agendado entra na fila). Se o ciclo agendado
  anterior ainda estiver ativo, o novo horário é pulado com `previous_active` em vez de empilhar.

A linha "Ciclo noturno" em Meus boards ficou fora, como o handoff registra.

## Decisões em aberto

Nenhuma. Decisões técnicas tomadas nesta etapa:

- Fuso da linha "Horário de": mostrar a quem edita o fuso que o envio grava, mantendo a decisão 2 do plano (fuso
  de quem salva).
- Recusar na transação o horário anterior a `armedAt`, a mesma regra que `dueScheduleSlot` já aplica fora dela.

## Gates

| Gate | Resultado |
|------|-----------|
| `pnpm turbo run typecheck --filter=api --filter=app --filter=@repo/kanban-contract --filter=@repo/sdk --filter=@repo/internationalization` | 5/5 sem erro |
| `pnpm check` | 1519 arquivos, sem erro |
| `pnpm --filter api test apiErrorCodes` | 2 passam |

Suítes Vitest não rodadas nesta etapa (são do `/test`). Números do develop: kanban-contract 760, sdk 16, api 2361,
app 1795.

## Plano de commits

1. `fix(api): refuse a cycle schedule slot older than the last save`
   - `apps/api/(shared)/repositories/board.repository.ts`
2. `fix(app): show the time zone the cycle schedule will be saved with`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCycleScheduleForm.tsx`
3. `docs(features): cycle-schedule review`
   - `docs/features/cycle-schedule/review/review.md`
   - `docs/features/cycle-schedule/STATE.md`

Commits realizados:

- `ee07012b` fix(api): refuse a cycle schedule slot older than the last save
- `cf6cb07b` fix(app): show the time zone the cycle schedule will be saved with
- `docs(features): cycle-schedule review`, com este arquivo e o `STATE.md`

Os três foram enviados para `origin/feat/cycle-schedule` no fim da etapa (modo board).

---

# Segunda revisão: retrabalho depois do `/test`

O `/test` bloqueou por dois defeitos: o dia marcado da agenda tinha contraste de cerca de 1,1:1 com o fundo, e
a seção dizia "1 hora" quando a janela de recuperação é de 3 h. Esta revisão cobre os commits do retrabalho
(`git diff 31ca3e2b..HEAD`: `4e0643ea`, `dc31f469`, `12cf4010`) e passou pelo diff completo
(`git diff origin/main...HEAD`, 67 arquivos) só para ver se o retrabalho afetou algo vizinho. Não afetou: as
duas mudanças de código são uma `className` e uma string.

## Branch

- `feat/cycle-schedule`, reutilizada. No modo board quem nomeia a branch é o board.
- Base: `origin/main` buscada de novo nesta etapa; `git log HEAD..origin/main` vazio.
- Regex de `.claude/rules/git-commits.md`: `branch OK: feat/cycle-schedule`.

## Os dois bloqueios do `/test`

**Contraste do dia marcado: resolvido no código.** `BoardCycleScheduleForm.tsx:254` passa a `ToggleGroupItem`
a classe `data-[state=on]:bg-primary data-[state=on]:text-primary-foreground`, com as variantes de hover
correspondentes. O `cn` do design system usa `tailwind-merge`, então essa classe substitui o
`data-[state=on]:bg-accent` de `toggleVariants` (`packages/design-system/components/ui/toggle.tsx:9`) em vez de
competir com ele. Os hovers com `data-[state=on]:hover:` têm especificidade maior que o `hover:bg-accent` da
variante `outline`, e o dia marcado não volta a ficar claro sob o cursor.

Nos tokens de `packages/design-system/styles/globals.css`, `--primary` é quase preto no tema claro (L 0,225) e
quase branco no escuro (L 0,955), sobre um `--card` branco (L 1) e escuro (L 0,195). O dia marcado vira um chip
invertido. A conta abaixo é estimativa feita a partir dos tokens, com a cor tratada como neutra, e não substitui
a medição:

| Caso | Chip × card | Texto × chip |
|------|-------------|--------------|
| claro, editável | ~17:1 | ~16:1 |
| escuro, editável | ~16:1 | ~16:1 |
| claro, só leitura (`disabled:opacity-50`) | ~3,3:1 | ~3,3:1 |
| escuro, só leitura | ~4,8:1 | ~4,8:1 |

O caso que motivou o bloqueio é o de quem só lê: o grupo fica `disabled`, e `toggleVariants` aplica
`opacity-50` ao botão inteiro. Pela estimativa, o chip marcado ainda passa dos 3:1 da WCAG 1.4.11 nos dois temas,
mas no claro fica perto do limite. Controle desabilitado é isento desse critério; o motivo de medir é o operator
precisar ler quais dias estão ligados. Vai para a lista do `/test`.

O padrão segue o que o app já faz com `ToggleGroupItem`: `BoardViewToggle.tsx:48`, `FlowMetricsPeriodToggle.tsx:47`
e `DetailModeSwitch.tsx:65` também sobrescrevem `data-[state=on]` por `className` com tokens do tema. Nenhuma cor
fixa entrou.

**Texto da janela: resolvido.** `packages/internationalization/translations/apps/app/pages/common/boards.ts:1810`
agora diz "Pode começar até 3 horas depois do horário.", o que bate com `CYCLE_SCHEDULE_CATCH_UP_MS = 3 * 60 * 60 * 1000`
(`packages/kanban-contract/src/cycleSchedule.ts:7`). O limite é inclusivo (`late > CYCLE_SCHEDULE_CATCH_UP_MS`
vira `missed`, `cycleSchedule.ts:180`), então "até 3 horas" está certo. A chave `late` só é usada em
`BoardCycleScheduleForm.tsx:91`. Uma busca por "1 hora", "uma hora" e "janela de 1" em
`packages/internationalization`, `apps/app`, `apps/api`, `docs/board`, `specs` e `docs/PRE-PRODUCTION.md` não
achou outro texto com a janela antiga, e nenhum teste fixa a string.

## Achados

### 🔴 Bloqueante

Nenhum. Nada exige reimplementar.

### 🟡 Atenção

Nenhum.

### 🟢 Sugestão / nit

- `packages/design-system/components/ui/toggle.tsx:9`: a base anima só `color` e `box-shadow`
  (`transition-[color,box-shadow]`). Com o chip invertido, ao marcar um dia o fundo troca na hora e o texto leva
  150 ms para clarear, então por um instante o texto escuro fica sobre o fundo escuro (e o contrário ao
  desmarcar). É o caso "propriedades coordenadas fora de sincronia" do `STANDARDS.md` da `review-animations`.
  O defeito já existia no primitivo e o retrabalho o deixou mais visível. Sem ação: corrigir no design system
  atinge todos os toggles do app e foge do escopo. Se o `/test` notar o piscar, a correção local é
  `transition-[color,background-color,box-shadow]` na `className` do item.
- `boards.ts:1810`: o "3 horas" está escrito à mão e pode divergir da constante de novo, como já aconteceu com o
  "1 hora". Uma alternativa seria `{hours}` preenchido a partir de `CYCLE_SCHEDULE_CATCH_UP_MS`, mas isso traz a
  questão do plural. Sem ação; fica como lacuna de teste abaixo.
- O `/test` citou `FlowMetricsPeriodToggle` com o mesmo estilo. Ele é um controle segmentado (trilha `bg-muted`,
  item marcado `bg-card` com sombra e texto `foreground` contra `muted-foreground`), não o `outline` com
  `bg-accent` da agenda, e está fora deste diff. Sem ação.

### ✅ OK

- Só tokens do tema (`primary`, `primary-foreground`), nenhuma cor fixa.
- O estado marcado continua exposto como `aria-pressed` pelo `ToggleGroup` do Radix; a diferença visual é de
  luminância, não só de matiz.
- Foco: o anel `focus-visible:ring-ring/50` não mudou. Sobre o chip escuro no tema claro, o anel `--ring`
  (L 0,52, matiz 272) aparece pela borda externa.
- Nenhum comentário novo no código.
- `web-design-guidelines` por leitura: nada novo além do contraste em só leitura, que vai para medição.

## Correções aplicadas

Nenhuma. O retrabalho resolve os dois bloqueios e não há problema claro para corrigir.

## Raio de impacto

- A `className` vale só para os sete `ToggleGroupItem` da agenda; o primitivo do design system não mudou.
- A chave `late` tem um consumidor (`BoardCycleScheduleForm.tsx:91`).

## Verificar no `/test`

1. **Contraste do dia marcado, editável.** Configuração do board como maintainer, agenda com segunda, quarta e
   sexta marcadas, temas claro e escuro. Medir chip × card e texto × chip; a estimativa é ~17:1 e ~16:1.
2. **Contraste em só leitura.** Mesma agenda aberta por um operator (grupo desabilitado, `opacity-50`), claro e
   escuro, desktop e 390 px. Medir chip marcado × card e chip marcado × chip desmarcado. A estimativa no claro é
   ~3,3:1, perto do limite; se ficar abaixo de 3:1, o defeito do relatório continua aberto.
3. **Hover sobre dia marcado.** Passar o cursor num dia marcado: o chip continua escuro (`bg-primary/90`) com
   texto claro, sem voltar ao `bg-accent`.
4. **Troca de estado.** Marcar e desmarcar um dia em velocidade reduzida (DevTools, animações a 10%): ver se o
   texto some por um instante durante a troca (nit da `review-animations` acima).
5. **Texto da janela.** Com a agenda ligada, a linha "Próximo ciclo" termina em "Pode começar até 3 horas depois
   do horário."

## Lacunas de teste

Vereditos sobre as lacunas que o `/test` deixou:

- `saveCycleSchedule` e `disableCycleSchedule` sem teste de emulador: **continua aberta**. O retrabalho não tocou
  esse caminho.
- Janela de 3 h com o cron da Vercel: **fora de escopo** (só em produção, segue em `docs/PRE-PRODUCTION.md`).

Lacuna nova:

- Nenhum teste liga o texto `late` à constante. Um teste no `@repo/internationalization` ou no
  `boardCycleScheduleForm.test` que confira o número de horas da copy contra
  `CYCLE_SCHEDULE_CATCH_UP_MS / 3_600_000` impediria a divergência de voltar.

## Decisões em aberto

Nenhuma. Decisões técnicas desta etapa:

- Não mexer na transição do `Toggle` no design system: o efeito é curto, pré-existente e atinge todos os toggles.
- Não trocar o "3 horas" por um placeholder: a lacuna de teste cobre a divergência com menos mudança.

## Gates

| Gate | Resultado |
|------|-----------|
| `pnpm --filter app typecheck` | sem erro |
| `pnpm check` | 1519 arquivos, sem erro |
| `pnpm --filter api test apiErrorCodes` | 2 passam |

Suítes Vitest não rodadas nesta etapa. O handoff do retrabalho registra `boardCycleScheduleForm.test` com 13
testes passando.

## Plano de commits

1. `docs(features): cycle-schedule review rework`
   - `docs/features/cycle-schedule/review/review.md`
   - `docs/features/cycle-schedule/STATE.md`

Commits realizados:

- `docs(features): cycle-schedule review rework`, o próprio commit desta revisão, com este arquivo e o `STATE.md`. Sem commit de código: a revisão não aplicou correção. Enviado ao remoto na branch `feat/cycle-schedule` pelo modo board.
