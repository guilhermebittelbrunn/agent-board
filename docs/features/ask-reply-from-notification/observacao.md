---

### Observação

Quando o agente fazia uma pergunta com resposta recomendada, o aviso no celular só abria o card. Aceitar a sugestão exigia abrir o board, ler a pergunta e clicar de novo.

Agora o aviso traz a pergunta, a opção recomendada e o botão "Aceitar recomendação". Ao clicar, a resposta entra no card com o nome de quem respondeu e a etapa volta a rodar. Se a pergunta já foi respondida, o link de 24 horas venceu ou a pessoa perdeu o acesso ao board, o toque abre o card. Perguntas de ciclo ou com mais de uma pergunta seguem como antes.

⚠️ **Quem faz o deploy:** rodar `firebase deploy --only firestore:indexes` para publicar a limpeza automática dos links vencidos, confirmar `NEXT_PUBLIC_API_URL` no app de produção (sem ela o botão não responde) e conferir se `ARCJET_KEY` está ativa, porque sem ela um abuso no endpoint pode bloquear os cliques legítimos.
