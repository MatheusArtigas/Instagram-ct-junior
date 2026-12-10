# Regras e restrições das entidades

Este documento acompanha as regras acordadas para `User` e `Profile` e os fluxos
que dependem delas. As entidades e o caso de uso `RegisterUser` estão implementados.
O cadastro foi verificado com dependências em memória; API, hash real e garantias
no banco continuam pendentes.

## Como acompanhar

- `[x]`: comportamento implementado e verificado no escopo indicado.
- `[ ]`: pendente ou parcialmente implementado; consulte as notas e evidências.
- Atualize este documento junto com cada implementação. Um teste em memória não
  comprova transações nem restrições de unicidade em um banco real.

## User — conta e acesso

| Campo | Regra acordada |
| --- | --- |
| `id` | Único, gerado pelo sistema e imutável. |
| `email` | Obrigatório e único; remover espaços nas extremidades e normalizar para minúsculas. Formato simples: parte antes e depois de um único `@`, sem espaços internos. |
| `passwordHash` | Armazena somente o hash da senha; nunca exposto pela API. |
| `createdAt` | Data de criação gerada pelo sistema. |
| `updatedAt` | Data da última alteração dos dados da conta. |

- [x] Gerar um `id` único e impedir sua alteração.
- [x] Exigir um e-mail e aplicar a normalização definida.
- [x] Validar o formato simples do e-mail na criação e reconstrução de `User`.
  Aceitar `nome@dominio`, sem exigir ponto no domínio ou um provedor específico.
  Rejeitar partes vazias, múltiplos `@` e espaços internos.
- [x] Consultar a disponibilidade do e-mail normalizado no fluxo de cadastro.
- [x] Armazenar somente `passwordHash`, sem senha em texto puro no estado da entidade.
- [x] Gerar `createdAt` e preservar seu valor nas alterações.
- [ ] Gerar `updatedAt` na criação e atualizá-lo quando os dados da conta mudarem.

### Senha recebida no cadastro

`password` é um dado de entrada, não um campo persistido de `User`.

- [x] Exigir senha de 12 a 60 pontos de código Unicode, inclusive.
- [x] Permitir espaços na senha, sem remover ou alterar caracteres silenciosamente.
- [x] Solicitar o hash completo da senha por `PasswordHasher` antes da persistência.
- [ ] Implementar e conectar um adaptador real de hash de senha.
- [ ] Excluir senha e hash das respostas da API.

## Profile — identidade pública

| Campo | Regra acordada |
| --- | --- |
| `id` | Único, gerado pelo sistema e imutável. |
| `userId` | Obrigatório, único e imutável; identifica o dono. |
| `username` | Obrigatório e único; de 3 a 30 caracteres; somente `a–z`, números e `_`, normalizado para minúsculas. |
| `displayName` | Obrigatório; de 1 a 80 caracteres após remover espaços nas extremidades; aceita acentos e nomes repetidos. |
| `bio` | Opcional, até 160 caracteres. |
| `avatarUrl` | Opcional; seu preenchimento depende do futuro fluxo de imagens. |
| `createdAt` | Data de criação gerada pelo sistema. |
| `updatedAt` | Data da última alteração do perfil. |

- [x] Gerar um `id` único e impedir sua alteração.
- [x] Exigir `userId` e impedir a troca do dono.
- [x] Criar exatamente um perfil associado ao usuário no fluxo de cadastro.
- [x] Exigir `username` e normalizá-lo para minúsculas.
- [x] Validar o tamanho do `username`: de 3 a 30 caracteres, inclusive.
- [x] Aceitar somente letras de `a` a `z`, números e `_` no username normalizado.
- [ ] Garantir a unicidade do username, considerando sua forma normalizada.
- [x] Remover espaços nas extremidades de `displayName`.
- [x] Exigir `displayName` com 1 a 80 caracteres após a normalização.
- [x] Permitir acentos, espaços internos e nomes públicos repetidos.
- [x] Permitir `bio` ausente e limitar seu conteúdo a 160 caracteres.
- [x] Permitir `avatarUrl` ausente.
- [x] Representar campos opcionais ausentes por `null`.
- [x] Gerar `createdAt` e preservar seu valor nas alterações.
- [x] Gerar `updatedAt` na criação e atualizá-lo quando o perfil mudar.

## Cadastro — coordenação entre as entidades

Estas regras pertencem ao fluxo de cadastro, não apenas às entidades isoladas.

- [x] Permitir o cadastro de qualquer pessoa, sem convite ou restrição institucional.
- [x] Receber `email`, `password`, `username` e `displayName` como obrigatórios.
  Campos ausentes ou com tipos diferentes de string retornam `Left` antes de
  consultas, geração de hash ou persistência.
- [x] Validar os campos antes da persistência.
- [x] Verificar a disponibilidade de e-mail e username normalizados.
- [ ] Criar `User` e `Profile` de forma atômica: ambos são persistidos ou nenhum é.
  `RegisterUser` delega o par em uma única chamada ao contrato
  `RegistrationRepository.create`; validado com implementação em memória.
  A transação no banco real permanece pendente.
- [x] Retornar erros de negócio esperados por `Either<Error, Success>`.
- [x] Retornar os dados necessários ao cliente sem senha ou hash.

### Garantias na persistência

- [ ] Criar restrição de unicidade para e-mail no banco.
- [ ] Criar restrição de unicidade para username no banco.
- [ ] Criar restrição de unicidade para `Profile.userId` no banco.
- [ ] Garantir que `Profile.userId` referencie um usuário existente.
- [ ] Tratar conflitos de unicidade em cadastros simultâneos como erros esperados.
  A aplicação já propaga conflitos retornados pelo contrato como `Left`; os testes
  cobrem concorrência por e-mail e username. Falta mapear as restrições do banco.
- [ ] Garantir a atomicidade do cadastro na implementação de persistência.

## Login

- [ ] Autenticar com e-mail e senha.
- [ ] Aplicar ao e-mail de login a mesma normalização do cadastro.
- [ ] Verificar a senha recebida contra o hash armazenado.
- [ ] Excluir senha e hash da resposta de autenticação.

## Alteração do perfil

- [ ] Permitir que somente o dono altere o perfil.
- [ ] Permitir alterações de `username`, `displayName`, `bio` e avatar.
- [x] Reaplicar as validações dos campos na alteração.
- [ ] Verificar a disponibilidade de um novo username desconsiderando o próprio perfil.
- [x] Permitir manter o username atual, inclusive após normalização.
- [ ] Proteger a unicidade do username em alterações simultâneas.
- [x] Preservar `id`, `userId` e `createdAt` nas alterações.
- [x] Atualizar `updatedAt` quando os dados do perfil mudarem.

## Limites desta definição

- Alteração de e-mail, troca de senha e recuperação de acesso ficam para casos de
  uso posteriores; suas regras ainda não foram detalhadas.
- O fluxo de imagens e as validações específicas do avatar ainda serão definidos.
- Verificação de e-mail, exclusão de conta e políticas de sessão não foram
  especificadas nesta etapa.
- E-mail usa somente a validação estrutural simples aprovada, sem confirmação de
  existência da caixa postal e sem exigir ponto no domínio.
- A senha tem de 12 a 60 pontos de código Unicode. Não é aparada, truncada nem
  convertida para minúsculas. Não há exigência de classes de caracteres.
- O cadastro ainda não tem controller nem providers concretos registrados no
  `AppModule`; o caso de uso é resolvido em teste Nest com os contratos substituídos.

## Responsabilidades técnicas acordadas

- Entidades em `enterprise`: protegem as regras locais de seus campos e estado.
- Casos de uso e contratos em `application`: coordenam disponibilidade, hash e
  persistência; casos de uso usam `@Injectable()`.
- HTTP e implementações de persistência em `infra`.
- Direção de dependências: `infra -> application -> enterprise -> core`.
- A disponibilidade global e a atomicidade não podem ser garantidas somente por
  uma instância de entidade.

## Evidências de implementação

As marcações de alteração de perfil acima cobrem somente o comportamento local
da entidade. Não representam um endpoint pronto nem garantem autorização ou
disponibilidade global do username.

- `src/enterprise/entities/user.ts` e `user.spec.ts`: identidade, e-mail obrigatório
  e normalizado, hash obrigatório, datas defensivas e reconstrução. A entidade
  recebe um hash pronto; não verifica seu algoritmo nem gera o hash. `toJSON()`
  omite credenciais, mas a proteção das respostas HTTP ainda depende da API.
- `src/enterprise/entities/profile.ts` e `profile.spec.ts`: identidade e dono,
  validação e normalização dos campos públicos, opcionais nulos, métodos de
  alteração, datas defensivas e reconstrução. Mudanças inválidas não alteram o
  estado; operações sem mudança efetiva preservam `updatedAt`.
  Os limites de nome e bio contam pontos de código Unicode, sem contar um emoji
  simples como duas unidades UTF-16; sequências compostas podem ocupar mais de um ponto.
- `User.updatedAt` é inicializado e reconstruído. Sua atualização permanece
  pendente porque ainda não existem operações de alteração de conta.
- `src/application/use-cases/register-user.ts` e `register-user.spec.ts`: cadastro
  aberto, senha de 12 a 60 pontos de código, verificação de disponibilidade
  normalizada, criação do par, solicitação de hash sem alterar a senha, retorno
  sem credenciais e propagação de conflitos esperados por `Either`.
- `src/application/repositories/registration-repository.ts`: contrato de consulta
  e escrita atômica, com conflitos de e-mail e username tipados.
- `src/application/cryptography/password-hasher.ts`: contrato de geração de hash;
  ainda não existe adaptador criptográfico de produção.
- `test/repositories/in-memory-registration-repository.ts`: implementação de teste
  que verifica conflitos novamente na escrita e não grava pares incompletos.
  Os testes cobrem falha de hash, falha de armazenamento, concorrência, limites
  de senha e resolução por injeção explícita de tokens no Nest.
- Login, autorização de alteração de perfil, endpoints HTTP, providers concretos
  e garantias de transação/unicidade no banco permanecem pendentes.
