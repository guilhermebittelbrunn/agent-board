---
id: chat-webhook-notifications
title: Avisos do board num webhook do Discord
status: in-progress
value: médio
effort: M
audience: time
phase: 3
area: [apps/api, apps/app, packages/sdk, packages/internationalization]
depends_on: []
contends_on: ["apps/api/(shared)/lib/board-notifications.ts"]
feature: chat-webhook-notifications
updated: 2026-12-23
---

# Avisos do board num webhook do Discord

> **Resumo**
> - **O quê:** quem configura o board cola a URL de um webhook de canal do Discord e marca quais avisos do board viram mensagem nesse canal.
> - **Por quê:** hoje cada aviso chega a uma pessoa (sino e push no aparelho dela); o time não tem um lugar comum onde ver que um card espera resposta ou que uma PR abriu.
> - **Status:** `in-progress` · valor médio · esforço M · time
> - **Próximo passo:** `/develop chat-webhook-notifications` (plano em `docs/features/chat-webhook-notifications/analyze/plan.md`)

## Problema

O board gera avisos tipados (etapa falhou, card espera resposta, PR aberta, ciclo terminou e outros) e entrega cada um a cada membro, conforme as preferências dele. O push só chega a quem instalou o app e deu permissão no navegador. Num time que conversa no Discord, o card que espera resposta fica parado até alguém abrir o board ou o sino. Falta um destino do board, compartilhado, que não dependa de cada pessoa ter configurado o próprio aparelho.

## O que já existe no repo

- `apps/api/(shared)/lib/board-notifications.ts:130` (`emitBoardNotifications`): ponto único por onde passam os avisos do board. Recebe rascunhos com `type`, `dedupeKey`, card e parâmetros, resolve os membros e grava um aviso por pessoa. O canal do board entra aqui, uma vez por rascunho e não uma vez por pessoa.
- `apps/api/(shared)/lib/board-notifications.ts:172` (`quietly`): aviso é efeito colateral; a falha vai para o log e quem chamou segue.
- `apps/api/(shared)/lib/push-notifications.ts:84` (`pushMessageFor`): monta título, corpo e caminho do card a partir de `globalTranslations` e dos parâmetros. O texto da mensagem do canal pode sair da mesma cópia.
- `apps/api/(shared)/lib/web-push/schedule-push.ts:7` (`schedulePush`): envio depois da resposta, sem segurar a requisição que gerou o aviso.
- `packages/sdk/src/types/notification/notification.ts:3`: os 13 tipos de aviso (`NOTIFICATION_TYPES`). `push.ts:4` tem o recorte que vai por push (`waiting_input`, `stage_failed`, `pr_conflict`).
- `apps/api/(shared)/lib/credentials/secret-box.ts:12` e `credentials-key.ts`: AES-256-GCM com `aad` presa ao documento e a chave `CREDENTIALS_ENCRYPTION_KEY`, já usadas para as credenciais de execução.
- `apps/api/app/(routes)/boards/[id]/discovery-settings/route.ts:11`: molde de configuração do board, com `requireBoardApi("configure", ...)`, validação na borda e registro em `recordBoardActivity`.
- `apps/api/(shared)/lib/pull-request/pull-request-open.ts:80`: já monta link absoluto para o app com `NEXT_PUBLIC_APP_URL`.
- `apps/app/.../boards/(pages)/[id]/settings/BoardSettingsClient.tsx`: a tela de Configuração, onde a seção nova entra.
- `docs/features/web-push-notifications/`: canal individual já entregue.
- **Lacuna:** nenhum destino do board. Os avisos `runner_offline` e `base_checks_failed` vão para uma pessoa só (`recipientIds`), e não existe registro de "este aviso já foi ao canal" que impeça a mensagem repetida quando o produtor roda de novo.

## Referências

- [Execute Webhook, Discord](https://discord.com/developers/docs/resources/webhook#execute-webhook). Não consultado nesta rodada: o ambiente da etapa não tinha acesso à web. Os pontos abaixo vêm da documentação conhecida do Discord e o `/analyze` confere cada um antes de fixar o desenho:
  - a URL tem a forma `https://discord.com/api/webhooks/<id>/<token>`, e URLs antigas usam o host `discordapp.com` (há também `ptb.` e `canary.`);
  - a mensagem de texto vai no campo `content`, com limite de 2000 caracteres;
  - sem `?wait=true`, o envio aceito responde 204; webhook apagado responde 404; excesso de envios responde 429 com `retry_after`;
  - o campo `allowed_mentions` controla quem a mensagem menciona; com `parse: []`, um `@everyone` no texto não notifica ninguém.
- [Sending messages using incoming webhooks, Slack](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/) (consultado em 2026-12-19, na descoberta que propôs esta spec): fica como referência para quando o Slack entrar; não faz parte do corte.
- Regra 15 do `CLAUDE.md`: segredos nunca saem da API.

## Proposta — corte de MVP

- [ ] Seção na Configuração do board, para quem tem a permissão `configure`: colar a URL do webhook do Discord, marcar os eventos, salvar e remover. Depois de salva, a tela mostra só que há um webhook configurado, nunca a URL.
- [ ] Ao cadastrar, vêm marcados `waiting_input`, `stage_failed`, `pr_conflict`, `pr_opened` e `pr_merged`. Os outros tipos podem ser marcados depois, exceto `runner_offline`.
- [ ] A URL fica cifrada na API com a chave das credenciais, presa ao board, e nenhuma resposta da API a devolve.
- [ ] A API só aceita URL HTTPS de webhook do Discord (hosts e caminho conferidos no `/analyze`), e o envio não segue redirecionamento, para que o servidor não faça `POST` para endereço arbitrário.
- [ ] Cada aviso do board de um tipo marcado gera **uma** mensagem no canal, com o nome do board, o título do card (quando houver), o que aconteceu e o link absoluto para o card no app.
- [ ] A mensagem não menciona ninguém: um `@everyone` ou `@here` no título de um card chega ao canal como texto, sem notificar o servidor.
- [ ] O mesmo aviso não vai duas vezes ao canal, mesmo que o produtor rode de novo (mesma `dedupeKey`).
- [ ] O envio acontece depois da resposta, com tempo limite curto. Falha do webhook vira log e não bloqueia o aviso das pessoas, a etapa nem o webhook do GitHub.
- [ ] A tela avisa, antes de salvar, que o nome do board e o título dos cards vão para o canal.
- [ ] Botão "Enviar teste" que manda uma mensagem fixa e mostra se o canal aceitou.
- [ ] A seção mostra a data e o código HTTP do último erro de entrega; um envio aceito depois do erro limpa o aviso.
- [ ] Salvar, trocar e remover o webhook entram na linha de atividade do board, sem a URL.

### Fora do corte

- Slack, Microsoft Teams, Google Chat, Mattermost e URL genérica. Entrar com outro provedor muda a validação da URL e o formato do corpo.
- Responder perguntas pelo chat (botões interativos exigem um bot, não um webhook).
- Mais de um webhook por board, ou um webhook por tipo de evento.
- Mensagem rica (embeds do Discord). O MVP manda texto com link.
- Desligar o webhook sozinho depois de N falhas.
- Fila com nova tentativa quando o Discord responde 429. O MVP registra o erro e segue.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | nenhum previsto: os tipos de aviso vivem no `@repo/sdk`. Se o `/analyze` decidir que a configuração do canal é domínio do board, o schema vai para cá. |
| `packages/sdk` | tipo da configuração (eventos marcados, se há webhook, último erro) e as ações de salvar, remover e testar. |
| `apps/api` | rotas sob `boards/[id]` com `configure`, validação Zod da URL e cifragem; segundo canal em `emitBoardNotifications`; registro de envio por board e `dedupeKey`; último erro gravado depois de cada envio; códigos de erro novos. |
| `apps/app` | seção na Configuração, com `HookForm*`, o aviso de privacidade, o botão de teste e o último erro. |
| `packages/internationalization` | textos da seção, das mensagens do canal e dos `apiErrors` novos. |
| Infra/env | `CREDENTIALS_ENCRYPTION_KEY` já existe. O link absoluto precisa de `NEXT_PUBLIC_APP_URL` na API (hoje opcional); sem ela, a mensagem sai sem link. |

## Riscos e trade-offs

- O canal recebe o título dos cards e o nome do board. Quem cola a URL decide quem lê; a tela diz isso antes de salvar.
- A URL do webhook é uma credencial: quem a tem posta no canal. Por isso ela é cifrada, nunca volta ao cliente e não aparece em log nem na atividade.
- Servidor que faz `POST` para URL informada pelo usuário é vetor de SSRF. Aceitar só o Discord resolve, ao custo de deixar os outros provedores de fora.
- Título de card é texto livre de quem cria o card. Sem desligar as menções, ele notificaria o servidor inteiro do Discord.
- Um board com muitos cards e todos os eventos marcados vira ruído no canal. Os cinco eventos padrão limitam isso.
- O registro de envio por aviso custa uma escrita no Firestore por mensagem; o volume é o dos avisos, sem multiplicar por membro.

## Sinais de pronto

- Um card que passa a esperar resposta, com `waiting_input` marcado, gera uma mensagem no canal de teste com o título do card e um link que abre o card.
- Reprocessar a mesma conclusão de etapa não gera segunda mensagem.
- Um card com `@everyone` no título gera mensagem sem notificar o servidor.
- `GET` do board e a resposta de salvar não trazem a URL; o documento no Firestore guarda só o valor cifrado.
- URL de outro host (inclusive `https://exemplo.com/api/webhooks/...`) é recusada com código de erro na API.
- "Enviar teste" com um webhook apagado mostra o erro na hora; um aviso real com o mesmo webhook não faz falhar a etapa nem o aviso das pessoas, e a seção passa a mostrar a data e o código do erro.

## Decisões

Respondidas pelo dono do board em 2026-12-20:

- Provedor: só Discord.
- Eventos marcados ao cadastrar: os três do push (`waiting_input`, `stage_failed`, `pr_conflict`) mais `pr_opened` e `pr_merged`.
- "Enviar teste" entra no corte.
- A seção mostra data e código HTTP do último erro de entrega.

Decisões técnicas desta spec: o aviso `runner_offline` não vai ao canal (fala da máquina de uma pessoa, e só ela recebe); `base_checks_failed` pode ser marcado, porque a base quebrada afeta o time todo; a configuração segue o molde da `discovery-settings` (permissão `configure` e registro na atividade); a mensagem sai com as menções desligadas.

## Perguntas em aberto

Nenhuma de produto. O `/analyze` confere na documentação do Discord os pontos listados em Referências.
