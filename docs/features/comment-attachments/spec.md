---
id: comment-attachments
title: Anexar imagem no comentário e no pedido de refazer a etapa
status: done
value: alto
effort: M
audience: time
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: [packages/kanban-contract/src/cardEvent.ts, "apps/api/(shared)/lib/agent-contract/agent-tools.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/TriggerStageDialog.tsx"]
feature: comment-attachments
updated: 2026-12-24
---

# Anexar imagem no comentário e no pedido de refazer a etapa

> **Resumo**
> - **O quê:** o comentário do card e o campo "O que mudar" aceitam até três imagens, e o agente da próxima execução consegue abri-las.
> - **Por quê:** defeito visual se explica com um print, e hoje a pessoa precisa descrevê-lo em texto.
> - **Status:** `done` · valor alto · esforço M · time
> - **Próximo passo:** entregue na branch `feat/comment-attachments`

## Problema

A pessoa abre o preview da PR no celular e vê um botão cortado. Tira um print e volta ao card para pedir a
correção, mas o campo só aceita texto. Ela descreve o problema por escrito, e o agente gasta a etapa tentando
achar de qual botão se trata. O caminho para anexos já existe, porém só na criação do rascunho, antes de haver
qualquer tela para mostrar.

## O que já existe no repo

- `packages/kanban-contract/src/cardEvent.ts:118`: o comentário leva só `markdown`, com pelo menos um caractere. O
  pedido da etapa, na linha 124, é uma string.
- `apps/api/app/(routes)/boards/[id]/attachments/route.ts:15`: rota de upload com limite de tipo e tamanho, usada
  pelo rascunho. Exige a permissão `trigger` e remove os metadados da imagem. Aceita também PDF e texto.
- `apps/api/(shared)/lib/spec-draft.ts:137`: confere se o arquivo enviado é de quem o liga ao card e se existe no
  bucket.
- `apps/api/(shared)/validation/spec-draft.schema.ts:14`: os anexos só são ligados a um card na criação do rascunho.
- `packages/kanban-contract/src/specAuthoring.ts:28`: limite atual de 3 MiB por arquivo.
- `apps/api/(shared)/lib/agent-contract/agent-tools.ts:207`: `get_attachment` procura apenas nos anexos do pedido
  original.
- `packages/kanban-contract/src/agentResults.ts:57`: cada item de `feedback` leva autor, data e texto.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:131`: o pedido de refazer só vira evento do card quando tem
  texto.
- `apps/api/app/(routes)/boards/[id]/cards/[slug]/events/[eventId]/route.ts:60` e `:88`: o autor edita e apaga o
  próprio comentário.
- `apps/api/(shared)/lib/artifact-retention.ts:79`: a rotina diária que expira os prints pula o card sem capa. Só
  print de etapa vira capa, então um card que tenha apenas imagem de comentário ficaria de fora.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ArtifactImageGallery.tsx:76` e `:106`:
  miniatura, aviso de print expirado e a prévia ampliada.
- **Lacuna:** o comentário e o pedido de refazer não têm anexo, e o agente não teria como lê-lo.

## Referências

- [Copilot: criar e atualizar issues](https://docs.github.com/en/copilot/how-tos/copilot-on-github/copilot-for-github-tasks/use-copilot-to-create-or-update-issues)
  (consultado em 2026-12-23): o prompt aceita colar, arrastar ou anexar imagem.
- [`stage-rerun-feedback`](../../features/stage-rerun-feedback/spec.md): como o pedido e os comentários chegam
  ao agente.
- [`run-data-retention`](../../features/run-data-retention/spec.md): prazo e rotina que expiram os prints.

## Proposta — corte de MVP

- [ ] No comentário do card e no campo "O que mudar", a pessoa anexa até três imagens por botão, colando ou
      arrastando.
- [ ] Os limites de tamanho e os formatos de imagem (PNG, JPEG e WebP) são os do anexo do rascunho, e a recusa
      aparece ao lado do arquivo. A API recusa PDF ou texto ligado a um comentário, mesmo que a rota de upload os
      aceite para o rascunho.
- [ ] A linha do tempo mostra a miniatura, que abre na prévia de imagem já usada nos prints das etapas.
- [ ] O `get_card` lista os anexos junto de cada item de `feedback`, e `get_attachment` lê os do próprio card. O id
      de outro card continua respondendo 404.
- [ ] A imagem chega ao agente como dado, com a mesma regra do texto do comentário.
- [ ] Um comentário só com imagem é aceito. O pedido de refazer continua opcional, e um pedido só com imagem também
      fica gravado e chega ao agente.
- [ ] Apagar o comentário apaga as imagens dele, e `get_attachment` deixa de achá-las. Editar muda só o texto.
- [ ] Os arquivos expiram pela mesma regra dos prints: `retention.imageDays` contado da saída do card do fluxo
      (Concluído ou Descartados), inclusive em card sem capa. A linha do tempo mostra que a imagem expirou.
- [ ] Um arquivo enviado e nunca ligado a um card, vindo do comentário ou do rascunho, é apagado depois de um dia.
- [ ] Anexar exige a permissão de disparo, como o upload de hoje. O `viewer` continua comentando só com texto.

### Fora do corte

- Anexo na resposta a uma pergunta do agente.
- PDF ou outros arquivos no comentário: o caso desta spec é o print.
- Trocar as imagens de um comentário já publicado: a pessoa apaga e comenta de novo.
- Expirar os anexos do pedido original do card (`request.attachments`), que a `run-data-retention` deixou de fora.
- Marcar ou desenhar sobre a imagem no board.
- Imagens dos comentários feitos na PR do GitHub.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Anexos no comentário e no pedido da etapa, com limites; anexos em `feedback` |
| `packages/sdk` | Campos novos no comentário, no disparo e no evento da linha do tempo |
| `apps/api` | Ligar o arquivo enviado ao evento, conferir o dono do arquivo, ampliar `get_attachment`, a exclusão do comentário e a retenção |
| `apps/app` | Anexar no comentário e no diálogo, miniatura na linha do tempo |
| `packages/internationalization` | Textos do anexo e dos códigos de erro novos |
| `kit/` e `docs/board/` | Dizer na regra do modo board e no `CONTRACT.md` que `feedback` traz anexos e como lê-los |
| Infra/env | Usa o bucket e o cron diário que já existem |

## Riscos e trade-offs

- A `run-steering`, entregue na branch `feat/run-steering` e ainda fora da `main`, mexe no mesmo campo de
  comentário. O envio à sessão viva fica só com texto até as duas estarem na base.
- Um print pode mostrar dado de pessoa real. A imagem usa link curto e assinado, como os prints das etapas, e nunca
  vai para o repositório.
- A limpeza dos arquivos soltos lê o mesmo prefixo do bucket (`uploads/`) onde ficam os anexos dos rascunhos em uso
  e as fotos de perfil. Um erro na conferência apaga arquivo válido, então ela só pode remover o que nenhum registro
  cita.
- Cada imagem aberta ocupa contexto da sessão. O teto de três por comentário limita um item, mas vários comentários
  se somam; o agente abre só as que precisar.

## Sinais de pronto

- Colar um print em "O que mudar" e refazer a etapa: o relatório do agente cita o que a imagem mostra.
- Um `viewer` não vê o botão de anexar, e a API recusa o upload feito por fora.
- Num board com prazo curto de teste, um card concluído que só tem imagem de comentário perde a imagem depois do
  prazo.
- Depois de apagar o comentário, `get_attachment` com o id da imagem responde 404.

## Perguntas em aberto

Nenhuma. A spec veio de uma proposta aceita sem refinamento. A dúvida que ela trazia, de quando a retenção começa a
contar, seguiu a recomendação: da saída do card do fluxo, igual aos prints.
