# Revisão: escolher o que chega no celular e em que horário

Escopo: `git diff origin/main...HEAD` na branch `feat/push-preferences` (38 arquivos), lido a partir do
[handoff](../develop/handoff.md). Só leitura de código e gates estáticos: a suíte e o app não rodaram nesta etapa.

Nenhum achado bloqueante. Dois achados 🟡 foram corrigidos no código; os itens abertos são 🟢.

## Branch

- `feat/push-preferences`, reutilizada. O board deu o nome e, no modo board, o revisor não renomeia nem cria outra.
- Base: `origin/main`, já mesclada.
- Nome conferido pelo regex do padrão: `branch OK: feat/push-preferences` (forma sem `project`, aceita para vários apps).

## Achados

| Severidade | Arquivo:linha | Problema | Ação |
|------------|---------------|----------|------|
| 🟡 | `apps/api/app/(routes)/account/route.ts:157` | O `PUT /account` juntava o patch com o perfil do guard, guardado por até 60 s em cada processo (`guard-cache.ts:9`). Com duas instâncias da API, o segundo save podia partir de um perfil velho. Antes a aba de notificações enviava todas as chaves, então o save seguinte repunha tudo. Agora `push` e `quietHours` só vão quando mudam, e um save posterior podia apagar o silêncio recém-ligado. A seção 12 do plano dizia que a tarefa não piorava esse caso, e piorava. | Corrigido: com `preferences` no corpo, a rota relê o perfil antes de juntar. Custa uma leitura por save de preferências. |
| 🟡 | `account/(components)/QuietHoursFields.tsx:61` | "O fim precisa ser diferente do início" aparece no campo Fim. Com resolver, o RHF 7.65 só atualiza o erro do campo editado. Quem corrigia pelo Início continuava vendo o erro até salvar de novo. | Corrigido: mudar o Início revalida o Fim (`rules.deps`). |
| 🟢 | `docs/SETUP.md:131` | Dizia que, sem a chave VAPID, só a seção "Celular e aba fechada" some. A coluna de push e o silêncio também somem. | Corrigido. |
| 🟢 | `docs/PRE-PRODUCTION.md:558` | Linha fora da largura do documento. | Corrigido, sem mudar o texto. |
| 🟢 | `account/(components)/NotificationTypeSwitches.tsx:55` | O nome do tipo é texto simples e clicar nele não liga mais a chave, nem quando só há a coluna "No app". O nome acessível de cada chave está certo. | Aberto. Com duas chaves por linha o rótulo seria ambíguo, e o desvio está no handoff. |
| 🟢 | `account/(components)/NotificationTypeSwitches.tsx:98-104` | O link "Ir para a ativação" não muda no hover. Ele é sublinhado e tem foco visível. | Aberto. |
| 🟢 | `account/(components)/AccountNotificationsForm.tsx:106-111` | O patch é calculado contra a última leitura da conta. Se a releitura depois de salvar falhar, desfazer na hora uma chave de push recém-salva não a envia. | Aberto. Depende de uma falha de rede logo depois de um save com sucesso, e a releitura seguinte mostra o valor gravado. |

`account/` abrevia `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/`.

### Corte de MVP da spec

| Item | Situação no código |
|------|--------------------|
| Duas chaves por tipo, a segunda depende da primeira e guarda a escolha | `NotificationTypeSwitches.tsx:67-76`: a chave fica desabilitada e o valor do formulário não muda |
| Três tipos continuam com push, fim de ciclo vem ligado, menos para quem o desligou no app | Padrões em `notification.ts:134-148`, aplicados na leitura; `acceptsPush` exige as duas chaves |
| 13 tipos, texto e link do sino | `push-notifications.ts:66-80` usa `describeNotification` e `notificationPath`. Exceção: a pergunta com recomendação mantém o corpo próprio (decisão 17 do plano) |
| Silêncio com início, fim e fuso, desligado por padrão, pode virar a noite, recusa início igual ao fim | `QuietHoursFields.tsx`, `accountFormSchema.ts` e `account.schema.ts:17-25` |
| Não sai do minuto de início ao minuto antes do fim, fica no sino e não é enviado depois | `push-preferences.ts:17-29`. O filtro roda depois da gravação e nada é enfileirado |
| Vale para todos os dispositivos e boards | A preferência é do perfil, e o filtro vem antes da escolha dos dispositivos |
| Sem dispositivo explica; sem push no servidor, coluna e silêncio somem | `pushColumnOf` em `AccountNotificationsForm.tsx:37-48` |

Nada do "Fora do corte" entrou.

### Segurança

`PUT /account` só escreve no perfil da sessão, e o schema é `.strict()` nos três níveis, com fuso limitado a 64
caracteres. O fuso só alimenta `Intl.DateTimeFormat` e não participa de autorização. Os destinatários continuam saindo
de `resolveAudience`, e o filtro novo só remove envios. O link do push é relativo e montado com `encodeURIComponent`, e o
service worker ignora outra origem (`sw.js`). O log de fuso inválido leva apenas o nome do erro.

### Interface

Os campos têm rótulo, o cabeçalho das colunas é decorativo e cada chave diz tipo e coluna no nome acessível. A área de
toque ampliada mede cerca de 54 × 40 px pelas classes e cabe na linha de 44 px e na coluna de 56 px. O diff não traz animação.

## Raio de impacto

- `PUSH_NOTIFICATION_TYPES`, `PushNotificationType` e `NOTIFICATION_PREFERENCE_KEYS`: nenhum uso restante em `apps/` e
  `packages/`.
- `AccountDTO` e `UpdateAccountRequest`: usados em `/account`, `account-avatar.ts`, `useMyAccount`, `AccountTabs` e nos
  três formulários da conta. O typecheck passa em todos.
- `describe.ts`: sino, aviso do navegador e push usam a mesma função. `describe.ts`, `notifications.ts`,
  `NotificationItem.tsx` e `useBrowserNotifications.ts` são iguais aos da branch da PR #113 (`git diff` vazio).
- `cycleSchedule.ts`: os schemas de horário e fuso só ganharam nome e export. A agenda de ciclos valida como antes.
- Suíte `apps/e2e`: nenhum teste procura as chaves de notificação pelo nome.

## Verificar no `/test`

1. Mudar o Início corrige o erro do Fim. Repro: ligar o silêncio, pôr Início e Fim iguais, salvar, mudar só o Início.
   A mensagem some sem salvar de novo.
2. Um save não desfaz o anterior. Repro: ligar o silêncio e salvar; mudar uma chave do sino e salvar em seguida;
   recarregar e conferir o silêncio. Com um processo só, isso não reproduz o perfil velho: esse caso pede teste de rota
   (ver lacunas).
3. Envio real no emulador: com silêncio na hora atual, provocar uma falha. O aviso aparece no sino e o log da API não
   traz `[push] sent`. Repetir fora do intervalo e com "PR aberta" desligada só no push.
4. 390 px, claro e escuro, nos três estados da coluna: sem rolagem horizontal, "No celular ou navegador" quebra em 80 px,
   nomes longos não encostam nas chaves e a chave de push desabilitada se distingue da ativa.
5. Área de toque: clicar entre as duas colunas e entre duas linhas não aciona a chave vizinha.
6. "Ir para a ativação" rola até a seção com o título visível, e a URL mantém `tab=notifications`.
7. Seletor de fuso com mais de 400 opções: tempo para abrir e filtrar, e escolha só pelo teclado.
8. Ativar o primeiro dispositivo com uma edição não salva: as chaves aparecem sem recarregar e a edição continua.
9. API sem push (`WEB_PUSH_VAPID_PRIVATE_KEY` inválida): some a coluna, o silêncio e a seção de dispositivos, e salvar
   não grava `push` nem `quietHours`.
10. O bloco do silêncio só aparece depois que a lista de dispositivos carrega. Ver se o salto do layout incomoda.

## Lacunas de teste

| Lacuna | Situação |
|--------|----------|
| `reset` amarrado a `preferences.notifications`: releitura da conta não apaga edição | Herdada do handoff, continua aberta |
| Transição de "sem dispositivo" para "pronto" com edição pendente | Herdada do handoff, continua aberta |
| `PUT /account` com perfil velho no cache do guard: o patch parte do perfil relido | Nova, aberta. Em `accountRoute.test.ts`, `findByReferenceIdMock` devolve o perfil velho na primeira leitura e o novo na segunda |
| `PUT /account` com `preferences` e perfil que sumiu entre o guard e a releitura responde `404 USERS_NOT_FOUND` sem gravar | Nova, aberta |
| Mudar o Início limpa o erro do Fim | Nova, aberta. Cabe em `accountNotificationsForm.test.tsx` |

## Decisões

| Decisão | Regra | Produto? |
|---------|-------|----------|
| Reler o perfil no `PUT` em vez de voltar a enviar todas as chaves. Enviar tudo congelaria os padrões de push na conta | `least_impact` | não |
| Manter o nome do tipo sem clique | `least_impact` | sim |
| Manter `invalidateQueries` depois de salvar, sem gravar a resposta no cache | `repo_pattern` | não |

As 18 decisões da análise foram conferidas no código e continuam valendo. Não há decisão em aberto.

## Gates

- `pnpm check`: 1734 arquivos, nada a corrigir (depois das correções).
- `pnpm turbo run typecheck`: 13 de 13. Depois das correções, `--filter=api --filter=app`: 2 de 2.
- `pnpm --filter api test apiErrorCodes`: 2 de 2. Nenhum `error.code` novo.
- Nenhum teste foi alterado. `accountRoute.test.ts` mocka o repositório que a correção chama, mas não foi executado aqui.

## Plano de commits

1. `fix(api): merge account preferences into a fresh profile read`: `apps/api/app/(routes)/account/route.ts`
2. `fix(app): recheck the quiet hours end when the start changes`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/QuietHoursFields.tsx`
3. `docs: list everything the account hides without a VAPID key`: `docs/SETUP.md`, `docs/PRE-PRODUCTION.md`
4. `docs(features): push-preferences`: `docs/features/push-preferences/STATE.md`,
   `docs/features/push-preferences/review/review.md`

Commits realizados:

- `3b696e81` fix(api): merge account preferences into a fresh profile read
- `70078fff` fix(app): recheck the quiet hours end when the start changes
- `314246f9` docs: list everything the account hides without a VAPID key

O commit `docs(features): push-preferences` leva este arquivo. A etapa termina com push para `origin/feat/push-preferences`.
