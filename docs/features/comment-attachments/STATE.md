---
slug: comment-attachments
title: Anexar imagem no comentário e no pedido de refazer a etapa
task: -
spec: comment-attachments
branch: feat/comment-attachments
epic: -
updated: 2026-12-24 11:08
---

# Pipeline: anexar imagem no comentário e no pedido de refazer a etapa

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 09:27 | analyze/plan.md | Até 3 imagens no comentário e em "O que mudar"; coleção `pendingUpload` registra o upload e é consumida ao ligar, o que dá posse, uso único e limpeza segura dos arquivos soltos; `get_attachment` lê também os anexos dos comentários; marcador no card leva a retenção a quem não tem capa; hook e grade de imagem extraídos das telas atuais |
| develop | done    | 2026-12-24 10:03 | develop/handoff.md | Imagens no comentário e em "O que mudar", leitura pelo agente, retenção e limpeza de upload solto; gates e emulador verdes; regra do kit ficou pendente |
| review  | done    | 2026-12-24 10:25 | review/review.md | Nada bloqueante; dois comentários de código corrigidos; regra do kit segue aberta, com efeito na sessão da nuvem; gates estáticos verdes |
| test    | done    | 2026-12-24 11:07 | test/report.md  | 20 critérios passaram, itens do review conferidos, lacunas de teste fechadas; dois achados médios de interface, nada bloqueante |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 18 decisões estão na seção 11 do plano, com a regra
  usada e a marca de produto.
- A criação do rascunho também precisa consumir o `pendingUpload`. Sem isso, a limpeza trataria um anexo em uso como
  arquivo solto (seções 4.3 e 4.7).
- A `run-steering` mexe nos mesmos arquivos e também leva o kit para a versão 10. Quem entrar depois vai para a 11
  (seção 10.7).
