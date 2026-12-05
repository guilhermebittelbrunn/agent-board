---

### Observação

Hoje, quando um agente precisa de resposta, uma etapa falha ou um PR entra em conflito, o aviso só aparece para quem está com o painel aberto no computador. O card fica parado até alguém voltar ao painel.

Agora cada pessoa ativa o aviso no próprio celular ou navegador, na aba Notificações da conta. Ele chega mesmo com o navegador fechado, com o nome do card e a etapa, e tocar nele abre o card já na pergunta. Um card que pede resposta às 2h avisa no celular na hora, e não quando a pessoa abrir o painel de manhã.

⚠️ **Infra (CTO):** cadastrar `WEB_PUSH_VAPID_PRIVATE_KEY` na Vercel da API, em produção. Sem ela, o envio fica desligado sem erro visível. ⚠️ **QA:** testar num Android com Chrome e num iPhone com o board na Tela de Início, fechando o navegador e provocando uma pergunta de agente. O envio ainda não foi visto num aparelho real.
