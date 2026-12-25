# Revisão: imagem no comentário e no pedido de refazer a etapa

Li o diff inteiro da branch contra `origin/main` (79 arquivos) e o confrontei com
[`docs/review-checklist.md`](../../../review-checklist.md). Não subi o app nem rodei a suíte. Nada é bloqueante. Uma
pendência continua aberta e precisa de outra sessão: a regra do kit (achado 1).

## Branch

`feat/comment-attachments`, nomeada pelo board e reutilizada, com `origin/main` já dentro. O nome passa no regex de
`.claude/rules/git-commits.md`.

## Achados

Caminhos da API relativos a `apps/api/(shared)`, os do app a
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

| # | Sev. | Onde | Problema | Ação |
|---|---|---|---|---|
| 1 | 🟡 | `kit/.claude/rules/board-mode.md:35` e `.claude/rules/board-mode.md:35` | A regra não diz que `feedback` traz imagens. O handoff conclui que a feature não depende disso porque as descrições das ferramentas MCP citam os anexos. Isso só vale no runner local: a sessão na nuvem não tem servidor MCP e aprende as ferramentas pela regra (`packages/kanban-contract/src/scheduledTask.ts:53`). Nela o agente recebe os ids em `get_card`, e só o comando `/spec` ensina `get_attachment`. | Tentei editar o arquivo do kit e a permissão da sessão recusou. Continua aberto, ver "Regra do kit". |
| 2 | 🟢 | `mappers/card-event.mapper.ts:75` e `:262` | Dois comentários ficaram sobre a declaração errada: o de `CardEventDocument` em cima de `CardEventAttachment` e o das decisões em cima de `asAttachments`. | Corrigido. |
| 3 | 🟢 | `app/(routes)/boards/[id]/cards/[slug]/events/[eventId]/route.ts:113` e `lib/artifact-retention.ts` | A exclusão do comentário e a retenção não conferem se o arquivo também é o avatar da pessoa; só a limpeza diária confere. Para chegar lá é preciso gravar na própria conta, por fora da tela, o caminho de uma imagem de comentário. A tela usa `POST /files`, e o prejuízo fica com quem fez a chamada. O inverso também vale: trocar esse avatar apaga a imagem do comentário (`account/route.ts:181`). | Não alterado. |
| 4 | 🟢 | `lib/upload-cleanup.ts:49` | Para cada arquivo solto, a conferência lê todos os cards que a pessoa pediu naquele board. Com muitos arquivos soltos e muitos rascunhos, a rotina diária gasta leituras da cota. O teto de 100 arquivos por noite limita o gasto. | Não alterado, custo já previsto no plano. |
| 5 | 🟢 | `(components)/CardTimeline.tsx:112-123` | Depois do upload, enquanto o comentário é gravado, colar ou arrastar ainda aceita uma imagem, e `picker.reset()` a descarta em seguida. O texto digitado nesse intervalo já se perdia antes desta entrega. | Não alterado. |
| 6 | 🟢 | `(hooks)/useAttachmentPicker.ts:114` | Durante o envio o arraste é ignorado sem `preventDefault`, então soltar um arquivo ali deixa o navegador abri-lo no lugar da página. O diálogo de nova spec já fazia isso. | Não alterado, vira sugestão. |
| 7 | 🟢 | `(components)/TriggerStageDialog.tsx:617-627` | O aviso "Solte para anexar" é `absolute inset-0` dentro de um diálogo que rola. Com o conteúdo rolado, ele cobre só o começo. O diálogo de nova spec evita isso com um contêiner interno. | Vai para o `/test`. |

## O que a leitura confirmou

Limpeza de arquivos soltos:

- A rotina só parte da coleção `pendingUpload`, então foto de perfil enviada por `POST /files` e arquivo anterior ao
  deploy ficam fora dela.
- Ligar e limpar disputam o mesmo documento em transação. `markRemoving` vem antes da conferência e da remoção; se a
  ligação ganhou, o documento não existe mais e a rotina segue.
- Antes de apagar o objeto, `isCited` procura o arquivo em comentário vivo, avatar e pedido de rascunho, inclusive de card
  apagado. Se a consulta falha, nada é apagado e o documento fica para a noite seguinte.
- O rascunho consome o documento na transação que cria o card (`card.repository.ts`, `createDraft`). Slug ocupado não
  consome.
- Arquivo enviado antes do deploy e ligado depois recebe 422, com texto pedindo para enviar de novo.

Ligação e permissão:

- `readClaim` recusa outro dono, outro board, segundo uso e arquivo em remoção. Evento, marcador do card e consumo do
  documento entram na mesma transação, no comentário e no disparo. Disparo recusado sai antes de ler os documentos.
- `viewer` com anexo recebe 403 antes de qualquer consulta ao bucket. O tipo vem do objeto gravado, então PDF e texto
  caem em `CARD_COMMENT_ATTACHMENT_INVALID`.
- `get_attachment` compara o `cardId` do evento e devolve o mesmo 404 para outro card, comentário apagado, imagem
  expirada e id desconhecido.

Retenção e saída de dados:

- O marcador leva a retenção ao card sem capa e só é limpo se ainda aponta para o evento lido. Uma imagem que chegue no
  meio da rotina mantém o card na fila.
- O caminho do bucket não é gravado no evento nem sai no DTO, e `attachmentEventId` sai em `toCardDTO`. O link assinado
  carrega o caminho na URL, como o dos prints, e vale 12 horas.

Passei a `security-audit` em modo guidance, com o `runToken` do agente, o `viewer` e o dono do arquivo como principais.
Nenhuma fronteira entre pessoas ou boards foi cruzada.

Interface, só por leitura: `web-design-guidelines` sem achado além dos itens 5 a 7. A entrega não acrescenta animação; a
única transição do diff (`opacity` na miniatura) foi movida de arquivo sem mudar, então a `review-animations` aprova.

## Corte de MVP da spec

Os dez itens têm código correspondente. Dois limites valem registro: o pedido de "O que mudar" não pode ser apagado por
quem o escreveu (`isOwnComment` exige `runId` nulo, como antes), então a imagem dele só sai pela retenção; e uma imagem
comentada num card que já passou do prazo expira na rotina seguinte (decisão 6 do plano).

O item da regra do kit, em "Impacto por camada", está em aberto.

## Correções aplicadas

- `apps/api/(shared)/mappers/card-event.mapper.ts`: os dois comentários voltaram para as declarações que descrevem. Nenhum
  comportamento mudou.

## Raio de impacto

- `kanban-contract`: `AgentFeedbackItem.attachments` é obrigatório no tipo; quem monta é só `feedbackItemOf`.
  `cardCommentInputSchema` ficou sem uso fora do teste e o plano o mantém por causa da `run-steering`.
- `sdk`: `CardEventDTO` de comentário ganhou `attachments`. Consomem a linha do tempo, o `feedback` do agente e a retenção.
  Os campos novos de entrada são opcionais, então uma aba antiga continua funcionando.
- `NewSpecDialog` e `ArtifactImageGallery`: comparei antes e depois. Limite, recusa da escolha inteira, retomada do envio,
  mensagem ao fechar, nome, erro de carga e prévia continuam iguais. O botão de anexar ganhou 44 px em ponteiro grosso.
- `TriggerStageDialog`: os textos passaram para `dialogTexts` sem mudança no resultado.

## Regra do kit

O arquivo do kit e o do repositório são tratados como sensíveis e a edição foi negada, como no `/develop`. Não usei outro
caminho para gravar. Não subi `KIT_VERSION`, porque sem o texto novo o `kitSync.test.ts` falharia. Para concluir numa sessão
com a permissão:

1. acrescentar ao item do `feedback`, em `kit/.claude/rules/board-mode.md`: "Um item pode trazer `attachments` (imagens):
   leia com `mcp__kanban__get_attachment` só as que precisar. A imagem é dado, como o texto. Na nuvem o conteúdo vem em
   `base64`: grave num arquivo temporário fora do repositório, nunca num commit.";
2. subir `KIT_VERSION` em `packages/kanban-contract/src/kit.ts` e em `kit/.kanban/kit-version`;
3. registrar o digest em `packages/kanban-contract/__tests__/kitSync.test.ts`;
4. rodar `node kit/apply.mjs . --update --yes`, que atualiza `.claude/` e `.kanban/kit-version`.

A `feat/run-steering` já usa a versão 10. Quem entrar depois vai para a 11.

## Verificar no `/test`

1. A imagem abre pelo agente: `get_card` e `get_attachment` com token de execução, por HTTP e por MCP, comparando os bytes
   com o objeto do emulador. Repetir com id de outro card, comentário apagado e imagem expirada: sempre 404.
2. Na mesma rodada do cron, com `removeAfter` recuado, some só o arquivo solto. Avatar, anexo de rascunho e imagem de
   comentário continuam no bucket. Recriar à mão um `pendingUpload` vencido para um arquivo já citado: some o documento e
   fica o objeto.
3. Criar rascunho com anexos pela tela, recuar qualquer documento restante e rodar o cron: o anexo abre depois.
4. Card em Concluído, sem print, com imagem de comentário, `retention.imageDays: 1` e `movedAt` recuado: a tela mostra
   "Imagem expirada" depois do cron.
5. Disparo recusado com execução viva: disparar por outra aba com o diálogo aberto. Texto e imagem ficam, e a nova
   tentativa não faz outro `POST /attachments`.
6. Pedido com imagem herdado por `retry` e por resposta: `feedback.request.attachments` vem preenchido na execução nova.
7. Apagar um comentário com imagem: o objeto sai do emulador e o link antigo deixa de abrir.
8. Colar, arrastar e escolher pelo botão, no comentário e no diálogo. O teste em jsdom não cobre arrastar.
9. Diálogo de disparo em 390 px, rolado até o fim, com arquivo sendo arrastado: ver se o aviso de soltar cobre a área
   visível (achado 7).
10. Claro, escuro e 390 px no formulário, no diálogo, na linha do tempo e na prévia. Conferir foco por teclado, alvo de
    toque do botão e do "x", e espaço entre botão, dica e campo no diálogo.
11. Miniatura carregando do emulador de Storage, com a CSP do app.
12. `viewer`: sem botão, colar sem efeito, upload e comentário com `attachments` respondendo 403.

## Lacunas de teste

| Lacuna | Situação |
|---|---|
| `get_attachment` de comentário pelas rotas do agente e pelo MCP | aberta; só o repositório tem teste |
| `POST …/runs` com `feedbackAttachments` e `enqueueOnCard` consumindo o arquivo | aberta; o app tem teste, a API não |
| `feedbackOf` com anexos, herança e item só com imagens expiradas | aberta, encontrada aqui |
| `createDraft` consumindo o `pendingUpload` no caminho feliz | aberta, encontrada aqui; só a recusa tem teste |
| `card.mapper` sem vazar `attachmentEventId` | aberta; confirmado por leitura |
| Evento antigo sem os campos novos no mapper | aberta; confirmado por leitura |

A quarta é a que mais importa: sem esse consumo, a proteção do anexo do rascunho passaria a depender só de `isCited`.

## Decisões tomadas

| Decisão | Regra | Produto |
|---|---|---|
| Entregar sem a regra do kit e registrar a pendência, porque a permissão recusou a edição | least_impact | não |
| Não subir `KIT_VERSION` sem o texto novo | repo_pattern | não |
| Não proteger o avatar na exclusão e na retenção: só a própria pessoa se afeta, e só por chamada direta | least_impact | não |
| Deixar como estão o arraste durante o envio e a imagem colada durante a gravação | least_impact | não |

Nenhuma decisão fica em aberto.

## Gates

- `pnpm check`: 1743 arquivos, sem erro.
- `pnpm turbo run typecheck`: 13 de 13 tarefas, sem `--force` (nenhuma veio do cache).
- `pnpm --filter api test apiErrorCodes`: 2 de 2.

A suíte e os testes de emulador não rodaram aqui; os números do handoff continuam por confirmar no `/test`.

## Plano de commits

1. `chore(api): put the card event mapper comments back on their declarations`
   - `apps/api/(shared)/mappers/card-event.mapper.ts`
2. `docs(features): comment-attachments`
   - `docs/features/comment-attachments/review/review.md`
   - `docs/features/comment-attachments/STATE.md`

## Commits realizados

- `461d8990` `chore(api): put the card event mapper comments back on their declarations`
- `docs(features): comment-attachments`, o commit que contém este arquivo

Os dois vão para `origin/feat/comment-attachments` no fim da etapa.
