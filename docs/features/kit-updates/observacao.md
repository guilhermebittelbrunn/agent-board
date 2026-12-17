---

### Observação

Os repositórios importados para o board continuavam com o kit da primeira instalação. Quando a regra de trabalho dos agentes mudava, a etapa podia rodar com instruções que não batiam com as ferramentas do board, e a falha aparecia como etapa travada ou ferramenta inexistente, sem pista da causa.

Agora cada repositório guarda a versão do kit com que foi instalado. Se ela estiver atrás da atual, a Configuração do board mostra um aviso com as duas versões. Ao atualizar o kit e commitar a mudança, o aviso some ao recarregar a configuração. Um teste no CI impede que as cópias do kit deste repositório fiquem diferentes entre si.

⚠️ **Donos de repositórios já importados:** atualizem o kit em cada um e commitem o resultado; sem isso o aviso continua na Configuração. No primeiro caso, confiram que o aviso some depois do commit, porque esse caminho com um repositório real no GitHub não foi testado ponta a ponta.
