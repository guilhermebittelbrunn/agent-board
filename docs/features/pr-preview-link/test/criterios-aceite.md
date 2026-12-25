# Critérios de Aceite (Checklist)

Status de cada item no `report.md`. Legenda do meio: unit, rota (Vitest com repositório simulado), e2e (app e API de pé no emulador, dirigidos com `agent-browser`).

- [ ] **Card sem deployment fica como antes**
  Num repositório que nunca publicou deployment, o card em Aguardando PR e o detalhe mostram o que mostravam antes. A seção "Preview" não aparece no detalhe, nem vazia. Um card gravado antes do campo existir lê `previews` como lista vazia.

- [ ] **Status de deploy chega ao card pela cabeça da PR**
  Um `deployment_status` cujo `deployment.sha` é a cabeça de uma PR aberta grava um preview naquele card, com ambiente, estado e link. Um sha que nenhuma PR aberta tem, um repositório sem board ou outra instalação respondem `{ data: { handled: false } }` com 200 e não gravam nada.

- [ ] **Link: `environment_url` primeiro, `target_url` como reserva**
  Com os dois preenchidos, o link é o `environment_url`. Com `environment_url` vazio, `null` ou ausente, vale o `target_url`. Sem nenhum `http(s)` válido, o preview é gravado sem link e a tela mostra o nome do ambiente como texto.

- [ ] **Link perigoso não chega à tela**
  `javascript:`, `data:`, URL malformada ou com mais de 2048 caracteres não é gravada nem renderizada. Valor assim já gravado no documento sai do mapper como `null`. Todo link renderizado abre em nova aba com `rel="noopener noreferrer"`.

- [ ] **Estado do preview**
  `pending`, `queued` e `in_progress` aparecem como "Em andamento" (ponto neutro); `success` como "Pronto" (verde); `failure` e `error` como "Falhou" (vermelho). Estado desconhecido, incluindo `inactive`, é ignorado: o webhook responde 200 com `handled: false` e o preview guardado fica como estava.

- [ ] **Um preview por ambiente, na ordem certa**
  Dois status do mesmo ambiente deixam um item só, com o estado do mais novo. Um status atrasado (`deploymentId` ou `statusId` menor) não substitui um mais novo. `inactive` não remove o ambiente. No máximo 5 ambientes são guardados.

- [ ] **Push troca o link**
  Depois de `synchronize`, o preview do sha anterior some do card e do detalhe. O link volta quando chega um status do sha novo. Uma sincronização que descobre cabeça nova também esconde o preview antigo.

- [ ] **Card em Aguardando PR**
  Com um preview, o card mostra "Preview" com ponto de estado e o leitor de tela lê o estado. Com dois, mostra os dois nomes truncados, com o nome inteiro no `title`. Com três ou mais, os dois primeiros e "+N". Arrastar o card segurando o link não arrasta o link nem abre aba.

- [ ] **Só PR aberta, só no lugar certo**
  O card mostra o preview só em Aguardando PR com PR aberta. O detalhe mostra a seção só com a PR aberta. A visão Lista não muda.

- [ ] **Entrega repetida e payload inválido**
  O mesmo `X-GitHub-Delivery` reenviado depois de gravar responde `repeated: true` e não grava de novo. Payload sem `deployment` responde 400 `GITHUB_WEBHOOK_PAYLOAD_INVALID`. Assinatura inválida responde 401 `GITHUB_WEBHOOK_SIGNATURE_INVALID`.

- [ ] **Qualquer papel vê**
  `viewer`, `operator`, `maintainer` e `owner` veem o preview do mesmo jeito; não há botão nem ação nova.

- [ ] **Tema e responsivo**
  Nos temas claro e escuro, os três tons do ponto contrastam com o fundo do card. Em 375 px, o nome longo de ambiente trunca sem quebrar a linha da PR nem empurrar o menu do card.

## Roteiro de teste manual

Pré-requisitos: `pnpm emulators`, `pnpm seed`, API com `GITHUB_WEBHOOK_SECRET` exportado (o mesmo no shell do script) e `pnpm dev`. Entre com a conta do emulador, importe `agent-board-demo/sample-app`, sincronize o backlog e dispare `Análise` em "Busca por texto nos cards" até o card chegar em Aguardando PR. Os comandos abaixo usam `<boardId>` e `search-cards`.

| # | Entrada | Resultado esperado |
|---|---------|--------------------|
| 1 | Abrir o card em Aguardando PR sem enviar nada | Card e detalhe sem "Preview" |
| 2 | `pnpm --filter api github-webhook <boardId> search-cards preview-pending` | Card: ponto cinza e "Preview"; detalhe: "Em andamento" |
| 3 | `... preview-success` | Link no card e no detalhe; no DOM `target="_blank"` e `rel="noopener noreferrer"` |
| 4 | `... preview-failure --app api` | Segundo ambiente com ponto vermelho e "Falhou" |
| 5 | `... preview-pending --app web` | Terceiro ambiente; o card mostra dois nomes e "+1" |
| 6 | Enviar `deployment_status` com `state: "inactive"` para o sha da PR | 200 `handled: false`; os links continuam |
| 7 | Reenviar o mesmo `X-GitHub-Delivery` (`--delivery <id>`) | 200 `repeated: true` |
| 8 | Enviar payload sem `deployment` | 400 `GITHUB_WEBHOOK_PAYLOAD_INVALID` |
| 9 | `... synchronize` e depois `preview-success` | Previews antigos somem; o do sha novo aparece |
| 10 | Segurar o link no card e arrastar para outra coluna | Abre o diálogo de mover o card; o link não é arrastado |
| 11 | Alternar tema claro/escuro e abrir em 375 px | Pontos visíveis; nome longo truncado |
| 12 | Trocar para a visão Lista | Sem "Preview" |
