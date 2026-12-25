# QA: escolher o que chega no celular e em que horário

Aprovado. 26 critérios passaram, nenhum falhou e 1 ficou sem verificação por depender de um aparelho real
([lista](criterios-aceite.md)). Branch `feat/push-preferences`.

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test` (root, com emulador e JDK 21, sem cache) | 14 de 14 tasks |
| api | 208 arquivos, 2815 testes |
| api, emulador | 23 arquivos, 221 testes |
| app | 242 arquivos, 2189 testes |
| kanban-contract | 45 arquivos, 965 testes |
| sdk | 4 arquivos, 22 testes |
| internationalization | 4 arquivos, 33 testes |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 (nenhum `error.code` novo) |
| `pnpm check` | 1734 arquivos, nada a corrigir |
| `pnpm turbo run typecheck` | 13 de 13 |
| `pnpm stack:run pnpm e2e` | 25 de 25 |

A primeira tentativa do `e2e` rodou com a minha pilha do `stack:up` de pé no mesmo worktree e parou em
`config.webServer was not able to start`. Depois do `stack:down`, os 25 passaram. Não confirmei a causa; o provável é o
bloqueio do `next dev` na mesma pasta.

### Testes criados

| Arquivo | Caso | Falha sem a correção? |
|---------|------|-----------------------|
| `apps/api/__tests__/accountRoute.test.ts` | junta o patch no perfil relido, não no do guard | sim |
| mesmo arquivo | perfil sumido na releitura responde 404 sem gravar | sim |
| mesmo arquivo | início igual ao fim responde 400 sem gravar | não medi |
| `apps/app/__tests__/accountNotificationsForm.test.tsx` | mudar o Início limpa o erro do Fim | sim |
| mesmo arquivo | reler a conta não apaga edição não salva | sim |
| mesmo arquivo | primeiro dispositivo mostra a coluna e mantém a edição | não medi |

Nos quatro casos marcados com "sim", reverti a linha de produção, vi o teste falhar e restaurei.

Nenhum teste novo pede emulador: nada no diff depende de índice, regra ou serialização. As outras mudanças já tinham
cobertura do `/develop` (`pushPreferences`, `pushNotifications`, `boardNotifications`, `boardNotificationsReadBudget`,
`accountSchema`, `accountFormSchema`, `notificationPreferences` no SDK).

## Lista "Verificar no /test"

| # | Item | Veredito | O que medi |
|---|------|----------|------------|
| 1 | Mudar o Início corrige o erro do Fim | confirmado | `aria-invalid` e mensagem no Fim com 22:00 e 22:00; somem ao pôr o Início em 21:00, sem salvar |
| 2 | Um save não desfaz o anterior | confirmado | Silêncio salvo, depois uma chave do sino, recarga: 22:00 e 07:00 continuam. O perfil velho está no teste de rota |
| 3 | Envio real no emulador | confirmado | Ver a tabela de envios |
| 4 | 390 px, claro e escuro, três estados da coluna | confirmado | `scrollWidth` 390; cabeçalho "No celular ou navegador" em 80 × 32 px (duas linhas); 29 px entre o nome mais longo e a chave; desabilitada com opacidade 0,5 |
| 5 | Área de toque | confirmado | 54 × 40 px; entre as colunas (48 px) e entre linhas (25 px) o clique cai no `li`, sem alcançar a vizinha |
| 6 | "Ir para a ativação" | confirmado | Ativado por teclado; título a 549 px numa janela de 844 px (barra termina em 56 px); URL `?tab=notifications#push-devices` |
| 7 | Seletor de fuso | confirmado | 418 opções, abriu em 283 ms (dev); "Lisbon" filtrou, seta e Enter escolheram `Europe/Lisbon`, foco voltou ao campo |
| 8 | Primeiro dispositivo com edição pendente | confirmado | `PushManager.subscribe` simulado na página; a coluna apareceu sem recarga e a edição ficou |
| 9 | API sem push | confirmado | `publicKey: null`; sem coluna, silêncio e dispositivos; salvar o sino manteve `push` e `quietHours` idênticos |
| 10 | Salto do layout | confirmado, não incomoda | CLS 0,0013 no carregamento; o bloco entra abaixo da dobra no desktop |

### Envios no emulador

Usei um board importado do `sample-app`, o executor de teste e uma inscrição falsa em
`fcm.googleapis.com/fcm/send/qa-1`. O serviço responde que a inscrição não existe, então um envio aparece no log como
`[push] sent delivered=0 gone=1 failed=0` e apaga o dispositivo. Sem envio, o dispositivo fica.

| Cenário | Sino | Log |
|---------|------|-----|
| Silêncio 22:00 às 07:00, às 04:41, pergunta do agente | `waiting_input` | nenhum `[push] sent` |
| Silêncio 13:00 às 14:00, mesma hora | `waiting_input` | `[push] sent` |
| "PR aberta" no app sim, no push não | `pr_opened` | nenhum `[push] sent` |
| Fuso gravado `Nowhere/Zone` | `waiting_input` | `quiet-hours-invalid reason=RangeError` e `[push] sent` |

Título, corpo e link cifrados não são legíveis nesse caminho. Quem prova os 13 tipos é o teste unitário.

## Lacunas herdadas

| Lacuna | Situação |
|--------|----------|
| Releitura da conta não apaga edição | fechada |
| Transição de "sem dispositivo" para "pronto" com edição pendente | fechada |
| `PUT` com perfil velho no cache do guard | fechada |
| `PUT` com perfil sumido entre guard e releitura | fechada |
| Mudar o Início limpa o erro do Fim | fechada |
| Review 🟢: clicar no nome do tipo não liga a chave | aberta, decisão do `/review` |
| Review 🟢: link "Ir para a ativação" sem mudança no hover | aberta; é sublinhado e tem foco visível |
| Review 🟢: patch calculado contra a última leitura quando a releitura falha | aberta; depende de falha de rede logo depois de um save e não reproduzi |

## Qualidade visual (Impeccable)

`audit` da tela de notificações: acessibilidade 3, performance 3, tema 4, responsivo 3, integridade 4. O `detect` rodou
só sobre o código dos três componentes, sem apontamentos; ele avisa que as regras de página renderizada não rodam nesse
modo. O contraste do texto secundário é coberto por `themeContrast.test.ts`, que passou.

Nenhum achado alto. Baixos:

| Tela e tema | Observado | Onde |
|-------------|-----------|------|
| Conta sem dispositivo, os dois temas | A descrição de "Celular e aba fechada" cita a coluna "No celular ou navegador", que só aparece depois da ativação | `packages/internationalization/translations/apps/app/pages/common/account.ts` (`push.description`) |
| 390 px, os dois temas | Área de toque de 40 px de altura, abaixo dos 44 px usuais e acima dos 24 px do WCAG 2.5.8 | `NotificationTypeSwitches.tsx:40` |
| Claro | Chave desabilitada e desligada fica bem apagada, ainda distinguível | token do design system |
| Seletor de fuso | Os nomes aparecem no formato IANA (`America/Sao_Paulo`) | `QuietHoursFields.tsx:48-61` |

## Evidências

Os prints ficam em `test/e2e/`, fora do git. O texto acima é a prova.

| Print | Conteúdo |
|-------|----------|
| `05-light-desktop-com-dispositivo`, `02-dark-desktop-com-dispositivo` | duas colunas |
| `06-light-390-com-dispositivo`, `07-dark-390-com-dispositivo` | duas colunas no celular |
| `08-light-390-desabilitadas`, `09-dark-390-desabilitadas` | push desabilitado, ligado e desligado |
| `11-light-390-sem-dispositivo`, `12-dark-390-sem-dispositivo` | sem dispositivo |
| `04-dark-silencio-erro-fim` | erro no Fim |
| `10-light-fuso-aberto` | seletor de fuso |
| `14-light-erro-dispositivos` | falha ao ler os dispositivos |
| `15-light-servidor-sem-push`, `16-dark-390-servidor-sem-push` | servidor sem push |

## Ambiente

- Primeira pilha: portas 64679 a 64686. Segunda, com a chave VAPID inválida: 50302 a 50309. O `stack:down` liberou as
  duas, e um `lsof` depois não achou nada escutando nelas.
- Para a segunda pilha, mudei `WEB_PUSH_VAPID_PRIVATE_KEY` em `apps/api/.env.example` só durante a subida e restaurei
  com `git checkout`.
- Contas criadas só no emulador, que já foi derrubado. Nada em projeto Firebase real.
- O popup de login do GitHub não concluiu no `agent-browser`. Entrei trocando um token do emulador pela sessão, pelos
  mesmos endpoints que a tela usa. O popup está coberto pelo `e2e`.

## O que falta

Só o aviso num aparelho real: chegada com o painel fechado e toque abrindo o endereço.
