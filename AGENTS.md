# AGENTS.md

## Contexto

Backend da rede social da CT Junior. Permite criar perfis e compartilhar publicações com imagens
e descrições em um feed. Escopo inicial com usuário, perfil, publicação e feed.

## Execução

### Código

- Respeite a direção de dependências: `infra -> application -> enterprise -> core`.
- Casos de uso obrigatoriamente usam `@Injectable()` de `@nestjs/common`.
- Erros de negócio esperados retornam `Either<Error, Success>`.
- Arquivos, classes e identificadores de código usam inglês; arquivos seguem `kebab-case`.

### Agentes

- Use um único agente por padrão. Além da revisão obrigatória, delegue apenas tarefas independentes e delimitadas.
- Evite subagentes em tarefas curtas, quando precisariam alterar o mesmo arquivo ou quando a delegação provavelmente custaria mais tokens do que o trabalho principal.
- Ao delegar, escolha entre os subagentes disponíveis em `.codex/agents`, conforme a responsabilidade adequada à tarefa.
- Ao concluir, registre na resposta os agentes usados e a justificativa, tentativas e retrabalho, e gates executados.

### Revisão e conclusão

- Após implementar, acione o Reviewer Agent configurado em `.codex/agents`. Essa revisão é obrigatória, inclusive em tarefas curtas.
- Corrija os apontamentos e solicite nova revisão até obter aprovação.
- Considere a alteração concluída somente após a aprovação do Reviewer Agent.
- Se algum apontamento depender de decisão do usuário, apresente o impedimento e mantenha a tarefa pendente.

## Segurança e autorização

- Nunca leia `.env`. Consulte nomes de variáveis em fontes sem segredos, como `.env.example`.
- Peça confirmação antes de adicionar ou substituir dependências de produção, mudar a arquitetura, apagar dados ou modificar bancos compartilhados.
- Faça commits, push e abertura de PR apenas quando solicitado.
