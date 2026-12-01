# Critérios de Aceite (Checklist)

- [ ] **Começar uma descoberta**
  Na página Descobertas, quem tem papel `operator` ou acima escolhe fontes, foco, contexto e quantidade e clica "Começar descoberta". A descoberta aparece no topo de "Descobertas deste board" como "Pesquisando", e a API cria o `run` com `kind: "discovery"`. Sem fonte marcada, o formulário mostra "Escolha ao menos uma fonte" e não envia. Sem runner, o botão fica desabilitado com o aviso e a API responde `RUN_EXECUTOR_UNAVAILABLE` 503 sem criar nada.

- [ ] **Uma descoberta por vez no board**
  Com uma descoberta na fila ou rodando, o botão fica desabilitado com o aviso "Já tem uma descoberta rodando neste board" e a API responde `DISCOVERY_ALREADY_RUNNING` 409. Quando ela termina (sucesso, falha, prazo ou falta de runner), outra pode começar.

- [ ] **A descoberta não escreve no repositório**
  O runner roda `/spec --board <id>` num worktree destacado da base, sem branch própria e com `git commit` e `git push` negados. O job de descoberta não posta nota em card. Se o agente sair sem fechar, o runner fecha com `complete_stage` usando o id da descoberta.

- [ ] **O runner executa o job de descoberta**
  O CLI do runner sobe, valida o job (`kind: "card" | "discovery"`, slug vazio só em descoberta) e libera `WebSearch`/`WebFetch` apenas quando a descoberta pesquisa a web. Qualquer caminho que importe em tempo de execução um valor de `@repo/kanban-contract` quebra o CLI, porque o pacote usa imports sem extensão que o Node não resolve.

- [ ] **Propostas com evidência**
  Cada `propose_spec` válido aparece na página da descoberta com título, resumo, evidências, valor, esforço e dependências. Proposta sem evidência é recusada com `VALIDATION_FAILED`; evidência `web` sem URL http/https também. Acima da quantidade pedida, a API responde `AGENT_PROPOSAL_LIMIT_REACHED`. O texto da proposta é renderizado como texto puro e links externos levam `rel="noopener noreferrer nofollow"`.

- [ ] **Aceitar cria o rascunho**
  "Aceitar" marca a proposta como aceita, cria um card em Rascunhos com o título da proposta e enfileira a escrita da spec com `refine = false`. A proposta passa para "Já decididas" como "Aceita · em Rascunhos". Sem runner nada muda e a resposta é `RUN_EXECUTOR_UNAVAILABLE`; slug indisponível devolve a proposta a "Para decidir" com `SPEC_DRAFT_SLUG_UNAVAILABLE`.

- [ ] **Aceitar e refinar**
  "Aceitar e refinar com perguntas" faz o mesmo com `refine = true`, e o `/spec` em modo board faz ao menos uma rodada de perguntas antes de gravar. Só um agente real exercita isso; o executor de teste grava a spec sem perguntar.

- [ ] **Descartar com motivo**
  "Descartar" abre um diálogo com foco no campo "Motivo" e exige de 1 a 300 caracteres; motivo vazio mostra "Escreva o motivo do descarte." sem chamar a API. A proposta vai para "Já decididas" com o motivo e o selo "Descartada". Uma segunda decisão sobre a mesma proposta responde `DISCOVERY_PROPOSAL_ALREADY_DECIDED` 409, inclusive com clique duplo.

- [ ] **Descartada não volta**
  `get_discovery` entrega ao agente as propostas decididas do board com o motivo, e `propose_spec` recusa com `AGENT_PROPOSAL_REPEATED` o slug ou título normalizado que repete uma decidida ou outra da mesma descoberta. Uma proposta ainda pendente de outra descoberta não bloqueia repetição (decisão registrada no plano).

- [ ] **Histórico do board**
  "Descobertas deste board" lista da mais nova para a mais antiga, com data, selo ("Pesquisando", "N para decidir" ou "Falhou") e a linha de contagem (propostas, aceitas, descartadas). A lista e o detalhe atualizam a cada 15 s só enquanto há descoberta ao vivo e param com a aba oculta. Descoberta ao vivo não tem link; a concluída leva ao detalhe.

- [ ] **Pesquisa na web pela configuração**
  O `owner` liga ou desliga "Descobertas podem pesquisar na web" na seção Specs da Configuração e salva; o padrão é ligado. Desligada, "Pesquisa na web" fica desabilitada e fora da seleção no formulário com o aviso, a API recusa `web` com `DISCOVERY_WEB_SEARCH_DISABLED` 422 e `propose_spec` recusa evidência `web` com `AGENT_PROPOSAL_EVIDENCE_NOT_ALLOWED`. Quem não é `owner` vê o switch desabilitado e a API responde `BOARD_ROLE_INSUFFICIENT`.

- [ ] **Papéis**
  `viewer` vê a página, o histórico e as propostas, sem formulário nem botões de aceitar e descartar; a API recusa criar, aceitar e descartar com 403. Descartar exige `prioritize`; criar e aceitar exigem `trigger`. Com impersonação, os controles de escrita somem.

- [ ] **Ownership**
  Detalhe, aceite e descarte de uma descoberta de outro board respondem 404 (`DISCOVERY_NOT_FOUND`); proposta inexistente responde `DISCOVERY_PROPOSAL_NOT_FOUND`. Nada é gravado nesses casos.

- [ ] **Escopo do token**
  O token de uma descoberta só chama `get_discovery`, `propose_spec` e `complete_stage` daquela descoberta; outro id responde `AGENT_DISCOVERY_MISMATCH` e ferramentas de card respondem `AGENT_TOOL_NOT_AVAILABLE`. O token de um card chamando `propose_spec` também recebe `AGENT_TOOL_NOT_AVAILABLE`.

- [ ] **Fim da descoberta**
  `complete_stage` com `success` deixa a descoberta "concluída"; qualquer outro resultado, o prazo e a falta de runner deixam "Falhou". As propostas recebidas antes da falha continuam decidíveis e `activeRunCount` do board volta ao valor anterior.

- [ ] **Tema e responsivo**
  A página e o detalhe funcionam em dark, light e 390 px sem rolagem horizontal. A seleção dos grupos de opções é distinguível nos dois temas, e as abas do board rolam em tela estreita.

## Roteiro de teste manual

Com pilha local (`pnpm stack:up`), conta de emulador `user@example.com` (senha de seed do README do emulador) e um board criado a partir de `agent-board-demo/sample-app`. O repositório de exemplo só aparece depois de o usuário ter `github.login` no documento `user`; contas de e-mail e senha não têm.

1. Abra Descobertas pelo menu (entre "Ciclos" e "Membros"). Esperado: formulário com as três fontes ligadas, foco "Equilibrado", 5 propostas.
2. Desmarque as três fontes e clique "Começar descoberta". Esperado: mensagem de fonte obrigatória, nenhuma chamada à API.
3. Marque de novo e comece. Esperado: item "Agora · Pesquisando" no histórico, botão desabilitado e aviso de descoberta rodando.
4. Aguarde ~20 s. Esperado: "5 para decidir"; abra a descoberta.
5. Em uma proposta, "Descartar", deixe o motivo vazio e confirme. Esperado: erro de motivo. Preencha e confirme. Esperado: a proposta vai para "Já decididas" com motivo e "Descartada".
6. Em outra, "Aceitar". Esperado: "Aceita · em Rascunhos" e card em Rascunhos no quadro.
7. Em outra, clique duas vezes rápido em "Aceitar e refinar com perguntas". Esperado: um único card; a segunda chamada devolve 409.
8. Inicie uma segunda descoberta com 8. Esperado: nenhum título decidido reaparece.
9. Em Configuração > Specs, desligue a pesquisa na web e salve. Esperado: em Descobertas, "Pesquisa na web" desabilitada com aviso.
10. Entre como `viewer`. Esperado: sem formulário, sem botões de decisão, switch da configuração desabilitado.
11. Repita 1, 4 e 9 em dark, light e 390 px.

## Cross-check

Papéis no board (`viewer`, `operator`, `owner`), mobile × desktop e light × dark. Descoberta real com `claude -p` (web search, "aceitar e refinar" com perguntas) só com runner local e conta do Claude.
