---

### Observação

Depois do merge, uma entrega que dava problema continuava em Concluído, e o board só oferecia abrir um card de correção. Para desfazer a mudança era preciso reverter a PR direto no GitHub, e o card seguia dizendo que a entrega valia.

Agora, num card concluído, quem tem papel de operador ou acima vê "Reverter entrega". O board abre a PR de revert, mostra os checks dela e faz o merge ali mesmo, sem o card sair de Concluído. Depois do merge, o card ganha o selo "Revertida" e a linha do tempo registra quem pediu e quando. Por exemplo, a entrega "Busca por texto nos cards" passa a aparecer nos Números do fluxo marcada como revertida.

⚠️ **Quem administra o GitHub App:** no painel do App, confirmar a permissão de escrita em conteúdo e pull requests e testar um revert real num repositório de teste, incluindo um com conflito e outro que altere workflows. Isso ainda não foi testado no GitHub de verdade; a pendência está na lista de pré-produção.
