---

### Observação

Quando o CI quebrava, o card mostrava o nome de cada verificação da PR e o resultado, mas não havia caminho até o motivo da falha. Quem queria entender o erro precisava sair do board, achar a PR no GitHub e procurar a verificação na lista. No celular, isso era ainda mais difícil.

Agora o nome de cada verificação é um link que abre, em nova aba, a página onde o erro aparece. Um deploy, como o da Vercel, leva à página do próprio deploy. Ao passar o mouse, a pessoa vê o domínio de destino antes de clicar. Só endereços seguros viram link; os demais continuam como texto. Verificações que chegaram antes desta mudança ganham o link na próxima atualização da PR, e o relatório que a correção automática deixa na linha do tempo também traz o link quando a falha não tem conserto automático.
