---
id: artifacts-by-stage
title: Artefatos do card agrupados por etapa, com resumo
status: done
value: alto
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: ["packages/kanban-contract/src/agentContract.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardArtifacts.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/latestArtifacts.ts"]
feature: artifacts-by-stage
updated: 2026-12-09
---

# Artefatos do card agrupados por etapa, com resumo

> **Resumo**
> - **O quê:** a aba Artefatos mostra os arquivos agrupados pela etapa que os gerou, na ordem das colunas, cada
>   um com um resumo de uma ou duas frases que o agente manda no `attach_artifact`. Os prints da etapa ficam no
>   mesmo grupo, o que veio antes de uma reabertura fica recolhido, e um artefato HTML abre no board.
> - **Por quê:** hoje a aba é uma lista plana, do mais novo para o mais antigo, com o caminho do arquivo. Quem não
>   conhece a estrutura do repositório não sabe qual etapa gerou cada arquivo nem o que ele diz sem abrir um por um.
> - **Status:** `in-progress` · valor alto · esforço M · time
> - **Próximo passo:** `/develop` (plano em `docs/features/artifacts-by-stage/analyze/plan.md`)

## Problema

No card Racha Casa do idea-lab (2026-12-08), a aba Artefatos lista dez arquivos numa ordem só: `brand.md`,
`seo.md`, `pricing.md`, `market.md`, `triage.md`, `LESSONS.md`, `PORTFOLIO.md`, `lesson.md`, `variants.md` e
`idea.md`. A única pista de origem é a linha pequena "Etapa: Marca". Dois deles vieram de uma Graduação cuja PR
fechou sem merge e que o card desfez ao ser reaberto, mas aparecem como qualquer outro. Para saber o que cada um
concluiu, a pessoa abre arquivo por arquivo. Os prints das etapas ficam numa seção separada, longe do arquivo que
explicam. E um artefato `.html` (as telas que o idea-lab passa a desenhar no `/screens`) aparece como código.

Quem acompanha pelo board, sobretudo com o papel `viewer`, é quem menos conhece o repositório e quem mais precisa
dessa leitura rápida.

## O que já existe no repo

- `packages/kanban-contract/src/agentContract.ts:86`: `attachArtifactInputSchema` tem só `path` e `commitSha`. O
  agente não tem onde dizer o que o arquivo contém.
- `apps/app/.../boards/(components)/latestArtifacts.ts:32`: `latestArtifacts` guarda um evento por caminho e
  ordena do mais novo para o mais antigo; `artifactImages` lista os prints à parte.
- `apps/app/.../boards/(components)/CardArtifacts.tsx:35` e `:54`: a lista plana, com a coluna da etapa resolvida
  por `stageColumnName`.
- `packages/kanban-contract/src/artifactPreview.ts:8` e `:29`: a prévia trata `markdown`, `text` e `csv`; `.html`
  cai em `text`.
- `packages/sdk/src/types/board/cardEvent.ts:108`: o evento `reopened` já marca quando o card foi reaberto.
- `kit/.claude/rules/board-mode.md:106`: a regra do kit pede o `attach_artifact` com caminho e sha.
- **Lacuna:** nenhum resumo por arquivo, nenhum agrupamento por etapa e nenhuma prévia de HTML.

## Referências

- [`artifact-preview`](../artifact-preview/spec.md): a leitura do artefato no board, que esta spec
  reaproveita.
- Contrato dos agentes em [`docs/board/CONTRACT.md`](../../board/CONTRACT.md).
- `sandbox` de iframe: <https://developer.mozilla.org/en-US/docs/Web/HTML/Element/iframe#sandbox>

## Proposta — corte de MVP

- [ ] `attach_artifact` aceita `summary` opcional, texto puro de até 280 caracteres. O evento guarda o resumo, e o
  board o mostra como texto, sem markdown nem HTML.
- [ ] A regra do modo board do kit pede o `summary` em todo `attach_artifact`.
- [ ] A aba Artefatos agrupa por etapa, na ordem das colunas do `board.yml` (Rascunhos primeiro), com o nome da
  coluna como título do grupo. Cada arquivo mostra o nome, o resumo (ou "sem resumo"), "Ler no board" e "Abrir
  no GitHub".
- [ ] Os prints de uma etapa aparecem no grupo dela, em miniatura, abrindo a imagem inteira.
- [ ] O que foi anexado antes da última reabertura do card fica num grupo recolhido, "Antes da reabertura de
  <data>".
- [ ] Um artefato `.html` abre no board num `iframe` com `sandbox` vazio (sem script, sem mesma origem) e o
  conteúdo em `srcdoc`, dentro do limite de 1 MiB da prévia.

### Fora do corte

- Tirar o resumo do frontmatter do próprio arquivo: pede uma leitura no GitHub por arquivo só para montar a lista.
- Editar o resumo pelo board.
- Escolher à mão a ordem dos arquivos dentro do grupo: fica a ordem em que a etapa os anexou.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `summary` opcional no `attachArtifactInputSchema`; `html` como tipo de prévia próprio |
| `packages/sdk` | `summary` no artefato de arquivo do evento |
| `apps/api` | a ferramenta grava o `summary` no evento; a rota da prévia devolve o tipo `html` |
| `apps/app` | aba Artefatos agrupada, prints no grupo, grupo recolhido de antes da reabertura, prévia em `iframe` isolado |
| `packages/internationalization` | títulos dos grupos, "sem resumo", "Antes da reabertura de {date}" |
| `kit` | `board-mode.md` pede o `summary`; versão do kit sobe |
| Infra/env | nenhum |

## Riscos e trade-offs

- HTML gerado por agente roda no navegador de quem lê. Com `sandbox` vazio não há script nem acesso à origem do
  board; fontes e imagens externas ainda carregam, o que é aceitável para telas de rascunho.
- O resumo é texto do agente: é dado, nunca instrução, e aparece como texto puro.
- Card antigo, sem resumo nos eventos, mostra "sem resumo" até a etapa rodar de novo.

## Sinais de pronto

- No idea-lab, com o motor que já manda `resumo`, o Racha Casa mostra os grupos Rascunhos, Triagem, Mercado,
  Monetização, SEO, Marca e Telas, cada arquivo com uma frase. Os 8 prints ficam no grupo Telas, e o
  `PORTFOLIO.md` e o `LESSONS.md` da Graduação desfeita aparecem recolhidos em "Antes da reabertura".
- Um `.html` anexado abre como página dentro do board, sem rodar script.

## Perguntas em aberto

- O nome do campo é `summary` ou `description`? — **recomendação:** `summary`, o mesmo nome do `complete_stage`.

## Entrega

Branch `feat/artifacts-by-stage`, sem PR ainda. Os cinco itens do corte estão no código e passaram no `/test`
(`test/report.md`). O iframe da prévia de HTML roda sob a CSP do board, que bloqueia imagem, fonte e CSS externos;
o texto "Riscos e trade-offs" acima, que dizia que carregavam, ficou mais permissivo do que o entregue.
