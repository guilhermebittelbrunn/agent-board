---
id: chat-webhook-notifications
title: Avisos do board num webhook do Slack ou Discord
status: proposed
value: médio
effort: M
audience: time
phase: 3
area: [apps/api, apps/app, packages/sdk, packages/internationalization]
depends_on: []
contends_on: ["apps/api/(shared)/lib/board-notifications.ts"]
feature: null
updated: 2026-12-20
---

# Avisos do board num webhook do Slack ou Discord

> **Resumo**
> - **O quê:** quem configura o board cadastra a URL de um webhook de canal e marca quais avisos do board viram mensagem nesse canal.
> - **Por quê:** hoje cada aviso chega a uma pessoa (sino e push no aparelho dela); o time não tem um lugar comum onde ver que um card espera resposta ou que uma PR abriu.
> - **Status:** `proposed` · valor médio · esforço M · time
> - **Próximo passo:** aguardando as respostas das perguntas em aberto

## Problema

O board gera avisos tipados (etapa falhou, card espera resposta, PR aberta, ciclo terminou e outros) e entrega cada um a cada membro, conforme as preferências dele. O push só chega a quem instalou o app e deu permissão no navegador. Num time que conversa no Slack ou no Discord, o card que espera resposta fica parado até alguém abrir o board ou o sino. Falta um destino do board, compartilhado, que não dependa de cada pessoa ter configurado o próprio aparelho.

## O que já existe no repo

- `apps/api/(shared)/lib/board-notifications.ts:130` (`emitBoardNotifications`): ponto único por onde passam os avisos do board. Recebe rascunhos com `type`, `dedupeKey`, card e parâmetros, resolve os membros e grava um aviso por pessoa. É aqui que um canal do board se encaixa, uma vez por rascunho e não uma vez por pessoa.
- `apps/api/(shared)/lib/board-notifications.ts:172` (`quietly`): aviso é efeito colateral; a falha é registrada em log e quem chamou segue.
- `apps/api/(shared)/lib/push-notifications.ts:84` (`pushMessageFor`): já monta título, corpo e caminho do card a partir de `globalTranslations` e dos parâmetros. O texto da mensagem do canal pode sair da mesma cópia.
- `apps/api/(shared)/lib/web-push/schedule-push.ts:7` (`schedulePush`): envio depois da resposta, sem segurar a requisição que gerou o aviso.
- `packages/sdk/src/types/notification/notification.ts:3`: os 13 tipos de aviso (`NOTIFICATION_TYPES`). `push.ts:4` mostra o recorte que vai por push (`waiting_input`, `stage_failed`, `pr_conflict`).
- `apps/api/(shared)/lib/credentials/secret-box.ts:12` e `credentials-key.ts`: AES-256-GCM com `aad` presa ao documento e a chave `CREDENTIALS_ENCRYPTION_KEY`, já usadas para as credenciais de execução.
- `apps/api/app/(routes)/boards/[id]/discovery-settings/route.ts:11`: molde de configuração do board, com `requireBoardApi("configure", ...)`, validação na borda e registro em `recordBoardActivity`.
- `apps/app/.../boards/(pages)/[id]/settings/BoardSettingsClient.tsx`: a tela de Configuração, onde a seção nova entra.
- `docs/features/web-push-notifications/`: canal individual já entregue.
- **Lacuna:** nenhum destino do board. Os avisos `runner_offline` e `base_checks_failed` vão para uma pessoa só (`recipientIds`), e não existe registro de "este aviso já foi ao canal" que impeça a mensagem repetida quando o produtor roda de novo.

## Referências

- [Sending messages using incoming webhooks, Slack](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/) (consultado em 2026-12-19, na descoberta que propôs esta spec): `POST` com JSON `{"text": ...}` na URL do webhook; a URL é um segredo.
- [Execute Webhook, Discord](https://discord.com/developers/docs/resources/webhook#execute-webhook) (não consultado nesta rodada; o `/analyze` confere): o corpo usa `content`, não `text`, e há uma variante compatível com o Slack terminada em `/slack`. A recomendação da proposta original ("o `text` basta para os dois") não se sustenta sem essa conferência.
- Regra 15 do `CLAUDE.md`: segredos nunca saem da API.

## Proposta — corte de MVP

- [ ] Seção na Configuração do board, para quem tem a permissão `configure`: colar a URL do webhook, marcar os eventos, salvar e remover. Depois de salva, a tela mostra só que há um webhook (e o provedor), nunca a URL. *(depende de P1 e P2)*
- [ ] A URL fica cifrada na API com a chave das credenciais, presa ao board, e nenhuma resposta da API a devolve.
- [ ] A API só aceita URL HTTPS de host conhecido do provedor, para que o servidor não faça `POST` para endereço arbitrário. *(depende de P1)*
- [ ] Cada aviso do board de um tipo marcado gera **uma** mensagem no canal, com o nome do board, o título do card (quando houver), o que aconteceu e o link absoluto para o card no app.
- [ ] O mesmo aviso não vai duas vezes ao canal, mesmo que o produtor rode de novo (mesma `dedupeKey`).
- [ ] O envio acontece depois da resposta, com tempo limite curto. Falha do webhook vira log e não bloqueia o aviso das pessoas, a etapa nem o webhook do GitHub.
- [ ] A tela avisa que o título dos cards vai para o canal.
- [ ] Botão "Enviar teste" que manda uma mensagem fixa e mostra se o canal aceitou. *(depende de P3)*
- [ ] Data e código do último erro de entrega na seção. *(depende de P4)*
- [ ] Salvar, trocar e remover o webhook entram na linha de atividade do board, sem a URL.

### Fora do corte

- Responder perguntas pelo chat (botões interativos exigem um app do Slack, não um webhook).
- Mais de um webhook por board, ou um webhook por tipo de evento.
- Microsoft Teams, Google Chat, Mattermost e URL genérica, se P1 ficar com Slack e Discord.
- Mensagem rica (blocos do Slack, embeds do Discord). O MVP manda texto com link.
- Desligar o webhook sozinho depois de N falhas.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | nenhum previsto: os tipos de aviso vivem no `@repo/sdk`. Se o `/analyze` decidir que a configuração do canal é domínio do board, o schema vai para cá. |
| `packages/sdk` | tipo da configuração (provedor, eventos marcados, se há webhook, último erro) e as ações de salvar, remover e testar. |
| `apps/api` | rotas sob `boards/[id]` com `configure`, validação Zod e cifragem; segundo canal em `emitBoardNotifications`; registro de envio por board e `dedupeKey`; códigos de erro novos. |
| `apps/app` | seção na Configuração, com `HookForm*` e o aviso de privacidade. |
| `packages/internationalization` | textos da seção, das mensagens do canal e dos `apiErrors` novos. |
| Infra/env | `CREDENTIALS_ENCRYPTION_KEY` já existe. O link absoluto precisa de `NEXT_PUBLIC_APP_URL` na API (hoje opcional); sem ela, a mensagem sai sem link. |

## Riscos e trade-offs

- O canal recebe o título dos cards e o nome do board. Quem cola a URL decide quem lê; a tela precisa dizer isso antes de salvar.
- A URL do webhook é uma credencial: quem a tem posta no canal. Por isso ela é cifrada, nunca volta ao cliente e não aparece em log nem na atividade.
- Servidor que faz `POST` para URL informada pelo usuário é vetor de SSRF. A lista de hosts resolve, ao custo de deixar outros provedores de fora.
- Um board com muitos cards e todos os eventos marcados vira ruído no canal. Os padrões de P2 controlam isso.
- O registro de envio por aviso custa uma escrita no Firestore por mensagem; o volume é o mesmo dos avisos, só que sem multiplicar por membro.

## Sinais de pronto

- Um card que passa a esperar resposta, com `waiting_input` marcado, gera uma mensagem no canal de teste com o título do card e um link que abre o card.
- Reprocessar a mesma conclusão de etapa não gera segunda mensagem.
- `GET` do board e a resposta de salvar não trazem a URL; o documento no Firestore guarda só o valor cifrado.
- Webhook revogado (o Slack responde 404 ou 410) não faz falhar a etapa nem o aviso das pessoas.

## Perguntas em aberto

- **P1. Quais provedores entram?** Recomendação: Slack e Discord, aceitando só os hosts deles, com o formato do corpo escolhido pelo host. Define a validação da URL, o formato da mensagem e o "Fora do corte".
- **P2. Quais eventos vêm marcados ao cadastrar?** Recomendação: os três que já vão por push (`waiting_input`, `stage_failed`, `pr_conflict`) mais `pr_opened` e `pr_merged`. Define a seção da Configuração e o volume no canal.
- **P3. O botão "Enviar teste" entra no corte?** Recomendação: sim; é o jeito de saber na hora se a URL está certa. Define um item do corte e uma rota.
- **P4. A seção mostra o último erro de entrega?** Recomendação: sim, data e código HTTP; sem isso, um webhook revogado falha em silêncio. Define um item do corte e o que a API guarda depois de cada envio.

Decisões técnicas já tomadas nesta spec: o aviso `runner_offline` não vai ao canal (fala da máquina de uma pessoa, e só ela recebe); `base_checks_failed` pode ser marcado, porque a base quebrada afeta o time todo; a configuração segue o molde da `discovery-settings` (permissão `configure` e registro na atividade).
