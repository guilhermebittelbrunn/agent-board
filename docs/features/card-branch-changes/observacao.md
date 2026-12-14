---

### Observação

Até agora, quem acompanhava um card no board não via o que o agente tinha alterado no código. Para decidir o merge, era preciso abrir o GitHub e contar os arquivos por lá.

Agora o detalhe do card tem uma seção "Mudanças", recolhida por padrão. Ao abri-la, aparecem as linhas acrescentadas e removidas (por exemplo, +42 −18), o número de arquivos e a lista de cada um com o tipo de mudança (novo, alterado ou removido) e seus próprios acréscimos e remoções. Clicar num arquivo leva direto ao GitHub. Quem tem papel de apenas visualizar também vê a seção.

⚠️ **QA:** no ambiente de teste não foi possível medir três pontos com o GitHub real. Confira, num card que já tenha branch enviada ao GitHub, se o link de cada arquivo abre no lugar certo, se a lista mostra o aviso ao passar de 300 arquivos e se reabrir a seção logo depois não gera nova consulta ao GitHub.
