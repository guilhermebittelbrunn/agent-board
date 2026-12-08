---
id: artifact-preview
title: Ler os artefatos da etapa no próprio board
status: in-progress
value: alto
effort: M
audience: time
phase: 3
area: [packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardArtifacts.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardEventItem.tsx"]
feature: artifact-preview
updated: 2026-12-08
---

# Ler os artefatos da etapa no próprio board

> **Resumo**
> - **O quê:** clicar num artefato do card abre o conteúdo dentro do board: markdown renderizado, texto e CSV
>   legíveis, na versão do commit que a etapa registrou. "Abrir no GitHub" continua ao lado.
> - **Por quê:** o resultado de cada etapa está num arquivo (`triage.md`, `plan.md`, `review.md`), e hoje o card
>   só tem um link para o GitHub. Quem acompanha o board sai dele para ler o que a etapa concluiu, e no celular ou
>   sem sessão no GitHub não lê.
> - **Status:** `in-progress` · valor alto · esforço M · time
> - **Próximo passo:** `/develop` (plano em `docs/features/artifact-preview/analyze/plan.md`)

## Problema

O board mostra que a etapa terminou e qual foi o resumo, mas o conteúdo fica no arquivo. No idea-lab, a nota, o
gate e os votos do conselho de cada ideia estão no `triage.md`; aqui, o plano está no `plan.md` e os achados no
`review.md`. Para ler, a pessoa clica em "Abrir no GitHub", cai na página do arquivo num commit, navega pelos links
relativos dentro do GitHub e volta ao board. Quem só acompanha (o papel `viewer` existe para isso) é quem menos
navega pelo repositório e quem mais precisa do texto.

A spec do card já é lida pelo board e mostrada renderizada. O artefato, que é o produto da etapa, não.

## O que já existe no repo

- `apps/api/app/(routes)/boards/[id]/cards/[slug]/spec/route.ts`: lê um arquivo do repositório com o token do
  GitHub App (`client.readFile`, `apps/api/(shared)/lib/github/github-client.ts:73`) e devolve o corpo, com o guard
  `requireBoardApi("view")`.
- `apps/app/.../boards/(components)/SpecMarkdown.tsx:341`: renderiza markdown a partir dos tokens do `marked`, sem
  HTML cru, e resolve links relativos ao repositório com `resolveRepoPath` do `@repo/kanban-contract`.
- `apps/app/.../boards/(components)/CardArtifacts.tsx:54` e `CardEventItem.tsx:306-317`: o artefato de arquivo é só
  o link "Abrir no GitHub". O print (`kind: "image"`) já tem prévia por link assinado.
- `apps/app/.../boards/(components)/latestArtifacts.ts:32`: o card já agrupa os artefatos pelo caminho e mostra a
  versão mais recente de cada um.
- `docs/board/ACCESS.md:50`: o papel efetivo nunca passa da permissão no repositório, então todo membro tem pelo
  menos `read` nele.
- **Lacuna:** nenhuma rota devolve o conteúdo de um artefato de arquivo, e o card não tem onde mostrá-lo.

## Referências

- `attach_artifact` (caminho e `commitSha`) em [`docs/board/CONTRACT.md`](../../docs/board/CONTRACT.md).
- Modelo de acesso em [`docs/board/ACCESS.md`](../../docs/board/ACCESS.md).

## Proposta — corte de MVP

- [ ] `GET .../cards/[slug]/artifacts/[eventId]` (papel `view`) lê o `path` no `commitSha` gravado no evento, com o
  token do App. A rota lê só o caminho que o evento registrou e nunca aceita um caminho vindo do cliente.
- [ ] Prévia no card: clicar no artefato abre o conteúdo no board, no mesmo padrão de painel ou modal que o detalhe
  do card usa, com "Abrir no GitHub" e "Copiar link" ao lado.
- [ ] `.md` renderizado com o `SpecMarkdown`; texto (`.txt`, `.json`, `.yml`, código) em bloco monoespaçado; `.csv`
  como tabela até 200 linhas; outros tipos mostram só o link.
- [ ] Teto de 1 MB por arquivo. Acima disso, um aviso e o link.
- [ ] Link relativo dentro do markdown (o `triage.md` cita `founder/board.md`) abre a prévia do outro arquivo no
  mesmo commit; o que não for do repositório abre fora.
- [ ] A prévia mostra o sha curto e a data do commit. Se um evento posterior trouxe versão mais nova do mesmo
  caminho, avisa e oferece a mais nova.

### Fora do corte

- Ver artefatos sem acesso ao repositório (convidado, link público). O papel efetivo é limitado pela permissão no
  GitHub, e abrir isso muda o modelo de acesso: precisa de spec própria.
- Diff entre versões do mesmo artefato.
- Imagem embutida no markdown apontando para o repositório. Ela precisaria de proxy; fica como link.
- Editar o arquivo pelo board.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | tipos de arquivo com prévia e o teto de tamanho, para API e app usarem o mesmo número |
| `packages/sdk` | `CardArtifactContentDTO` (caminho, sha, data, tipo, conteúdo ou motivo de não mostrar) e a ação que busca |
| `apps/api` | a rota nova, com cache curto por `commitSha` + `path` (o conteúdo de um commit não muda); códigos `ARTIFACT_NOT_FOUND`, `ARTIFACT_TOO_LARGE`, `ARTIFACT_TYPE_NOT_PREVIEWABLE` |
| `apps/app` | prévia no `CardArtifacts` e no evento da linha do tempo, navegação entre arquivos pelos links relativos |
| `packages/internationalization` | textos da prévia, dos avisos e dos erros |
| Infra/env | nenhuma |

## Riscos e trade-offs

- Uma leitura do GitHub por abertura. O cache por sha é seguro porque o conteúdo de um commit não muda, e a cota do
  App é por instalação.
- Conteúdo escrito por agente é dado. O `SpecMarkdown` já não renderiza HTML cru; a prévia não pode ganhar um
  atalho que renderize.
- Arquivo grande trava o painel: daí o teto.

## Sinais de pronto

- No idea-lab, abrir o `triage.md` de um card mostra nota, gate e conselho renderizados no board, no celular
  inclusive, e o link para `founder/board.md` abre a prévia desse arquivo.
- Um `viewer` lê o artefato; quem não é membro do board recebe 404.
- Um artefato de 2 MB mostra o aviso e o link, sem travar.

## Perguntas em aberto

- Painel lateral ou modal? — **recomendação:** o mesmo padrão que o detalhe do card adotar com a
  `preciso-que-voce-faca-melhorias`.
- Leitura por quem não tem acesso ao repositório, como um sócio que não usa GitHub? — **recomendação:** spec
  separada, depois desta, porque muda o `ACCESS.md`.
