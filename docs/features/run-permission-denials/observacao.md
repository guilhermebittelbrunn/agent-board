---

### Observação

Quando o agente tentava uma ação que a política de permissões recusava, como rodar um comando não liberado, a recusa passava em silêncio. O agente contornava o passo ou desistia, e quem acompanhava o card não via o motivo. Era preciso achar o log na máquina onde a etapa rodou.

Agora cada execução mostra quantas ações foram negadas e, num bloco próprio, quais foram, com a regra pronta para copiar. Se uma análise tentou rodar `pnpm e2e` e foi recusada, o card mostra o comando e um botão para copiar a regra. Recusas por bloqueio do runner ou do repositório são sinalizadas sem sugestão de cópia. Recusas de hook ainda contam como negação e podem sugerir uma regra que já existe.

⚠️ **Quem publica a versão:** subir a API antes de atualizar o runner nas máquinas (`pnpm --filter runner install-bin`). Um runner novo com API antiga perde o lote de negações.
