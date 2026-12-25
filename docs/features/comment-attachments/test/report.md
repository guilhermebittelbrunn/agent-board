# Relatório de QA: imagem no comentário e no pedido de refazer a etapa

Branch `feat/comment-attachments`, com `origin/main` já mesclado. Resultado: aprovado. Os 20 critérios passaram e não achei defeito de severidade alta. Há dois achados médios e dois baixos de interface, além de um problema da pilha de teste que não vem deste diff.

## Cobertura

Todos os comandos abaixo passaram.

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | antes dos testes novos: 243 arquivos, 2184 testes |
| `pnpm --filter api test` | antes dos testes novos: 208 arquivos, 2782 testes |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes |
| `pnpm --filter api test apiErrorCodes` | 2 testes |
| `pnpm --filter app typecheck` e `pnpm --filter api typecheck` | sem erro |
| `pnpm check` | 1744 arquivos, sem erro |
| `pnpm stack:run pnpm test` (raiz, sem `--force`, depois dos testes novos) | 14 de 14 tasks, 11 em cache; `api` 2801 e `app` 2189 executados de novo; `api:test:emulator` 223, sem cache; `kanban-contract` 972, `auth` 211, `runner` 466, `design-system` 176 |
| `pnpm stack:run pnpm e2e` | 1ª rodada: 24 passaram, 1 falhou; 2ª rodada: 25 de 25 |

A falha da 1ª rodada foi em `apps/e2e/tests/boardFlow.spec.ts:245`: `getByText(/^Nova tentativa em .+ s$/)` achou dois elementos na página do card (violação de modo estrito). O teste não toca nada deste diff e passou na rodada seguinte.

### Testes criados

- `apps/api/__tests__/commentAttachmentsStage.test.ts` (novo), com repositórios reais sobre Firestore falso: `enqueueOnCard` consome o upload, marca o card e grava tudo na transação; recusa para outra pessoa, outro board e arquivo em remoção, sem gravar nada; recusa de plano mantém o upload; `createDraft` consome o `pendingUpload` no caminho feliz; `findAttachment` ignora expirado; comentário antigo volta com `attachments: []`; `toCardDTO` não expõe `attachmentEventId`; `feedbackOf` leva as imagens para `retry` e resposta, sem links nem caminhos.
- `apps/api/__tests__/agentToolsRoutes.test.ts`: a busca da imagem usa o card da execução, nunca um que o agente nomeie.
- `apps/api/__tests__/cardRunsRoutes.test.ts`: imagens conferidas chegam ao `triggerStage`; arquivo de outra pessoa e PDF respondem 422; sem Storage responde 503; quatro imagens respondem 400.
- `apps/app/__tests__/cardCommentForm.test.tsx`: arraste e soltura, arraste de texto ou sem permissão ignorado e a fronteira de 3 MiB.

Os quatro arquivos entraram em commits de teste nesta etapa.

### Custo dos testes

Não criei teste novo de emulador nem de e2e. A transação de consumo, o `where` da limpeza e as regras de Storage já têm cobertura nos 223 testes de emulador, e o restante é regra de repositório ou de rota, que o mock prova. Para o `get_attachment` de comentário, o teste de rota mais o do repositório bastaram; o caminho HTTP e MCP de ponta a ponta eu conferi contra a pilha.

## Critérios de aceite

| # | Critério | Status | Meio |
|---|---|---|---|
| 1 | Anexar por três caminhos | PASS | e2e manual (botão; colar e arrastar por evento sintético), unit |
| 2 | Recusa ao lado do arquivo | PASS | e2e manual, unit |
| 3 | A API recusa o que não é imagem | PASS | rota |
| 4 | Comentário só com imagem | PASS | e2e manual, rota |
| 5 | Pedido só com imagem | PASS | e2e manual, contrato do agente |
| 6 | Disparo recusado não gasta a imagem | PASS | e2e manual, unit |
| 7 | Um arquivo, um lugar | PASS | unit, rota |
| 8 | `viewer` só com texto | PASS | e2e manual, API viva, rota |
| 9 | O agente recebe e lê | PASS | contrato HTTP e MCP contra a pilha, unit |
| 10 | Só do próprio card | PASS | contrato contra a pilha, unit |
| 11 | Miniatura e prévia | PASS | e2e manual, unit |
| 12 | Editar muda só o texto | PASS | e2e manual, rota |
| 13 | Apagar leva as imagens | PASS | e2e manual; bucket fora do ar por rota |
| 14 | Retenção sem capa | PASS | cron contra a pilha; `0` por unit |
| 15 | Arquivo solto some | PASS | cron contra a pilha, unit; o 422 posterior só por unit |
| 16 | A limpeza não toca no que está em uso | PASS | cron contra a pilha; corrida por unit e emulador |
| 17 | Documento órfão não apaga arquivo em uso | PASS | cron contra a pilha |
| 18 | Duplo clique e fechar no meio | PASS | unit (diálogo segura durante o envio); descarte ao cancelar, e2e manual |
| 19 | Documentos antigos e abas antigas | PASS | unit, rota, comentário sem `attachments` na API viva |
| 20 | Tema, celular e teclado | PASS | e2e manual, com os achados de interface abaixo |

## Verificar no `/test`

| Item do review | Veredito | O que medi |
|---|---|---|
| 1. `get_card` e `get_attachment` | confirmado | HTTP e MCP devolveram os mesmos bytes, com SHA-256 igual ao do objeto no emulador; MCP respondeu `type: image`. `get_card` não traz `path`, URL nem marcador. Outro card, comentário apagado, id desconhecido e imagem expirada: `404 AGENT_ATTACHMENT_NOT_FOUND` por HTTP e `isError` com o mesmo código por MCP. |
| 2. Cron com arquivo solto e arquivos citados | confirmado | Recuei `removeAfter`: só o arquivo solto saiu (`uploads.removed: 1`). Recriei à mão documentos vencidos para avatar, anexo de rascunho e imagem de comentário: a rodada seguinte removeu os três documentos, manteve os três objetos (`removed: 0`) e registrou `upload_cleanup_cited` três vezes. |
| 3. Rascunho com anexo | confirmado | Criei pela tela "Nova tarefa". Depois do cron o objeto continuava no bucket e a aba "Pedido" listava `print-novo.png`. |
| 4. Retenção sem capa | confirmado | Card em Concluído sem print, `imageDays: 1`, `movedAt` três dias atrás: o cron respondeu `cards: 2, images: 6, failed: 0`, os seis objetos saíram e a tela mostrou seis "Imagem expirada", com o botão desligado e o texto dos comentários intacto. |
| 5. Disparo recusado | confirmado | Dois uploads e `409` na confirmação; texto e imagens ficaram. Depois de parar a execução, `201` sem novo `POST /attachments` (seis antes e seis depois). |
| 6. Herança por `retry` e resposta | confirmado | As execuções novas traziam o pedido com as imagens. |
| 7. Apagar comentário com imagem | confirmado | As três URLs respondiam 200 antes e 404 depois. |
| 8. Colar, arrastar e botão | confirmado | Nos dois lugares. Colar texto com imagem na área de transferência não foi interceptado. Colar e arrastar foram simulados com eventos do navegador; a área de transferência do sistema não foi usada. |
| 9. Diálogo a 390 px rolado | derrubado em parte | O aviso "Solte para anexar" continua visível, mas a área destacada não acompanha a rolagem: diálogo de 16 a 828 px, destaque de -293 a 517 px. Soltar no rodapé, fora do destaque, anexa o arquivo. |
| 10. Claro, escuro, 390 px, foco e toque | confirmado com ressalvas | Sem rolagem horizontal. Contraste da dica 6,00:1 no claro e 7,08:1 no escuro. O foco chega ao botão por `Tab`, com anel visível. Botão com `pointer-coarse:min-h-11` (44 px); o "x" tem 24 px, 36 px com a área estendida de toque. Ao fechar a prévia, o foco vai para o `body`. |
| 11. Miniatura com a CSP | confirmado | Carrega depois de informar o host do Storage emulado ao app (ver "Ambiente"). |
| 12. `viewer` | confirmado | Sem botão, sem menu no comentário alheio, colar e arrastar inertes. Upload, comentário com `attachments` e disparo com `feedbackAttachments` responderam `403 BOARD_ROLE_INSUFFICIENT`; comentário só com texto, 201. |

## Lacunas de teste herdadas

| Lacuna | Situação |
|---|---|
| `get_attachment` de comentário pelas rotas do agente e MCP | fechada: teste de rota novo e conferência HTTP e MCP na pilha |
| `runs` com `feedbackAttachments` e `enqueueOnCard` consumindo o arquivo | fechada |
| `feedbackOf` com anexos, herança e item só com imagens expiradas | fechada |
| `createDraft` consumindo o `pendingUpload` | fechada |
| `card.mapper` sem vazar `attachmentEventId` | fechada |
| Evento antigo sem os campos novos | fechada |

Continua sem verificação, por depender de infraestrutura externa ou de aparelho:

- URL assinada e CSP do Storage real (só o emulador).
- Colar da área de transferência do sistema e arrastar um arquivo do sistema operacional.
- Toque em aparelho físico: o navegador usado não emula ponteiro grosso, então medi o alvo pela regra CSS.

Fora do escopo desta feature:

- A regra do kit (`kit/.claude/rules/board-mode.md:35` e `.claude/rules/board-mode.md:35`) não diz que o `feedback` traz imagens, e o `KIT_VERSION` não subiu. A edição foi negada por permissão; sessões da nuvem sentem o efeito. Continua aberta.
- Card com `deletedAt` não passa pela retenção, e foto enviada por `POST /files` e nunca salva não entra na limpeza.

## Achados de interface e observações

- Médio: ao fechar a prévia com `Escape`, o foco não volta à miniatura (`ImagePreviewGrid.tsx:86`, diálogo controlado sem gatilho). A galeria de prints já se comportava assim.
- Médio: no celular, o destaque de soltura não acompanha a rolagem do diálogo (`TriggerStageDialog.tsx:625`).
- Baixo: o "x" da lista de anexos tem 36 px de área de toque (`DraftAttachmentList.tsx:99`).
- Baixo, lido no código e não medido: durante o envio, soltar um arquivo não é interceptado, e o navegador pode abri-lo (`useAttachmentPicker.ts:114`, achado 6 do review).
- Observação: o log do app registrou uma vez um erro de hidratação do Next na página de card. O diff não altera a página nem o `loading`, e não reproduzi o erro ao recarregar outros cards. Não atribuí a causa.

## Qualidade visual (Impeccable)

Avaliei pelos critérios de `audit` na mesma passada do navegador. O detector `impeccable detect` e o `sloplint` não foram rodados.

| Dimensão | Nota | Motivo |
|---|---|---|
| Acessibilidade | 3 | nomes acessíveis e foco visível; o foco não volta da prévia |
| Performance | 3 | miniatura usa `next/image` com `unoptimized`, então baixa o arquivo inteiro, de até 3 MB |
| Theming | 4 | só tokens; claro e escuro legíveis |
| Responsivo | 3 | sem estouro a 390 px; destaque de soltura parcial |
| Integridade da implementação | 4 | reusa a lista de anexos e a prévia que já existiam |

Total: 17 de 20.

## Evidências

Os prints estão em `docs/features/comment-attachments/test/e2e/` (descartados pelo git). Dez foram enviados ao board: formulário com recusa, linha do tempo, prévia, diálogo de rodar de novo, imagem expirada e as versões de 390 px, em claro e escuro.

No tema claro, o formulário lista duas imagens e um PDF com borda vermelha e a frase "nota.pdf não é PNG, JPEG nem WebP.". A linha do tempo mostra as miniaturas lado a lado com o nome embaixo. A prévia traz o nome do arquivo e "Anexada por qa-anexos". No diálogo de 390 px o campo "O que mudar", a lista, o botão e a dica ficam em coluna, e os botões de confirmação ocupam a largura toda. Para as capturas escuras do diálogo e do celular, troquei a classe do tema pelo console.

## Ambiente do e2e

- Pilhas próprias, sem reusar porta: 57605 a 57612, 57685 a 57692 e 57988 a 57995. As três foram derrubadas com confirmação de portas liberadas; a última, pelo `pnpm stack:down`. As pilhas do `stack:run` liberaram as suas no fim.
- A pilha de teste não informa `NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_HOST` (`apps/e2e/support/stackEnv.ts:34`). A CSP do app fica com a porta padrão `9199`, o Storage sobe em porta aleatória e toda imagem é bloqueada com a frase de link expirado. É anterior a este diff.
- A pilha sobe com `CRON_SECRET` vazio.
- Para contornar os dois, editei temporariamente `stackEnv.ts` e `apps/api/.env.example` e desfiz com `git checkout` antes de rodar os gates finais.
- Dados criados só no emulador, que morre com o processo: contas com login `qa-anexos` e `qa-anexos-viewer`, um board, um rascunho, comentários e alterações manuais em `lane`, `movedAt`, `retention.imageDays` e avatar. Nenhum projeto real foi usado.

## Trabalho sugerido fora do escopo

1. Informar o host do Storage emulado ao app na pilha de teste (`apps/e2e/support/stackEnv.ts:34`).
2. Tornar estável o seletor de `apps/e2e/tests/boardFlow.spec.ts:245`.
3. Devolver o foco à miniatura ao fechar a prévia (`ImagePreviewGrid.tsx:86`).
