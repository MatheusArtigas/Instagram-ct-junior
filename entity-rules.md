# Regras e restrições das entidades

Este documento acompanha as regras acordadas para `User` e `Profile` e os fluxos
que dependem delas. As entidades e o caso de uso `RegisterUser` estão implementados.
O cadastro foi verificado com hash Argon2id e repositório em memória e no
PostgreSQL 17 local. A primeira migração foi aplicada pelo Prisma.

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
- [x] Gerar `updatedAt` na criação e avançá-lo quando o e-mail normalizado ou o hash mudar na entidade.

### Senha recebida no cadastro

`password` é um dado de entrada, não um campo persistido de `User`.

- [x] Exigir senha de 6 a 60 pontos de código Unicode, inclusive.
- [x] Exigir pelo menos um caractere especial, definido como pontuação ou
  símbolo Unicode (por exemplo `!`, `@`, `$` ou um emoji).
- [x] Permitir espaços na senha, sem remover ou alterar caracteres silenciosamente.
- [x] Solicitar o hash completo da senha por `PasswordHasher` antes da persistência.
- [x] Implementar o adaptador Argon2id e conectar ao cadastro via Nest,
  verificado por `test/register-user-argon2.spec.ts`.
- [x] Excluir senha e hash da resposta HTTP do cadastro.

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
- [x] Garantir a unicidade do username normalizado no cadastro e no banco.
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
- [x] Criar `User` e `Profile` de forma atômica: ambos são persistidos ou nenhum é.
  Verificado no PostgreSQL com conflito concorrente de username na gravação.
- [x] Retornar erros de negócio esperados por `Either<Error, Success>`.
- [x] Retornar os dados necessários ao cliente sem senha ou hash.

### Garantias na persistência

O PostgreSQL 17 está configurado para desenvolvimento local em `compose.yaml`.
Com o Docker Desktop em execução, defina `POSTGRES_PASSWORD` no ambiente do
terminal e rode `docker compose up -d postgres`. O serviço publica a porta
`5432` somente no loopback. Exporte também `DATABASE_URL` com a conexão local
e aplique a migração com `npx prisma db migrate`. O Docker Compose usa
`.env` local e `.env.example` documenta os valores esperados.

- [x] Criar restrição de unicidade para e-mail no banco.
- [x] Criar restrição de unicidade para username no banco.
- [x] Criar restrição de unicidade para `Profile.userId` no banco.
- [x] Garantir que `Profile.userId` referencie um usuário existente.
- [x] Tratar conflitos de unicidade em cadastros simultâneos como erros esperados.
  Colisões concorrentes de e-mail e username verificadas no PostgreSQL.
- [x] Garantir a atomicidade do cadastro na implementação de persistência.

## Login

- [x] Autenticar com e-mail e senha em `POST /login`.
- [x] Aplicar ao e-mail de login a mesma normalização do cadastro.
- [x] Verificar a senha recebida contra o hash Argon2id armazenado.
- [x] Retornar `401` com a mesma mensagem para e-mail desconhecido e senha incorreta.
- [x] Excluir senha e hash da resposta de autenticação.
- [x] Emitir JWT RS256 assinado com chave privada, com validade de duas horas.
  O payload contém apenas `sub` (ID do usuário) e `exp` (expiração).
- [x] Verificar a assinatura com a chave pública e rejeitar tokens alterados
  ou expirados.
- [x] Proteger rotas com o guard JWT do Nest. `GET /posts` exige
  `Authorization: Bearer <token>`. Token ausente, inválido ou expirado retorna
  `401`.

Em desenvolvimento, gere um par RSA PEM em um local seguro. Por exemplo,
com OpenSSL, em um diretório sem arquivos de chave existentes:

```sh
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out secret.private
openssl pkey -in secret.private -pubout -out secret.public
```

Restrinja o acesso à chave privada ao processo do backend. Exporte
`JWT_PRIVATE_KEY_PATH` e `JWT_PUBLIC_KEY_PATH` com os caminhos das chaves,
conforme `.env.example`. `POST /login` retorna `{ "accessToken": "..." }`
em caso de sucesso.

## Alteração do perfil

- [x] Permitir que somente o dono altere o perfil.
- [x] Permitir alterações de `username`, `displayName` e `bio`.
- [ ] Permitir substituir o avatar com armazenamento R2 configurado.
- [x] Reaplicar as validações dos campos na alteração.
- [x] Verificar a disponibilidade de um novo username desconsiderando o próprio perfil.
- [x] Permitir manter o username atual, inclusive após normalização.
- [x] Proteger a unicidade do username em alterações simultâneas com a restrição
  do banco e traduzir a violação para `409`.
- [x] Preservar `id`, `userId` e `createdAt` nas alterações.
- [x] Atualizar `updatedAt` quando os dados do perfil mudarem.

`PATCH /user` com `Content-Type: application/json` recebe um ou mais campos
entre `username`, `displayName` e `bio`. Campos omitidos são preservados.
Envie `"bio": null` para limpar a bio. A rota identifica o dono pelo JWT e
retorna `204` em caso de sucesso, `400` para dados inválidos, `401` sem
autenticação válida, `404` se o perfil não existir e `409` por username em uso.

### Avatar e publicações

- `PATCH /user` recebe `multipart/form-data` com o campo `image`. Usa o
  usuário autenticado, substitui a chave do avatar e remove a imagem anterior
  após a gravação da nova chave. Responde `204`.
- `Post` guarda ID, ID do autor, data de criação, descrição opcional e chave
  da imagem. O backend gera o ID e a data e usa o ID autenticado como autor.
- `POST /post` recebe `multipart/form-data` com `image` e, opcionalmente,
  `description`. Os uploads aceitam PNG, JPEG e WebP até 5 MiB.
- `PATCH /post/:id` recebe `{ "description": string | null }` e retorna
  `204`. `DELETE /post/:id` remove também a imagem e retorna `200` com
  corpo vazio. Ambos retornam `403` para outro autor e `404` para ID ausente.
- `GET /posts` lista todos os posts e `GET /my-posts` limita ao autor
  autenticado. Ordenam por data decrescente e, em caso de empate, por ID
  decrescente. Aceitam `limit` e `offset` opcionais. A resposta usa
  `imageUrl`, resolvida pelo adaptador de imagens.
- As seis rotas acima exigem JWT. `GET /posts?authorId=<uuid>` filtra pelo
  autor antes da paginação. `GET /my-posts` usa somente o ID autenticado.
- As rotas extras de busca de perfis e comentários exigem JWT.
- `GET /profiles?search=ana` procura um trecho do nome público sem distinção
  entre maiúsculas e minúsculas. A busca ordena por nome público e username.
  `GET /profiles?username=ana_silva` compara o username completo após normalização.
  Envie somente um dos parâmetros. Ambas devolvem uma lista com `userId`,
  `username`, `displayName`, `bio` e `avatarUrl`, com lista vazia quando não
  houver resultado. A paginação usa `limit` e `offset`, com padrão 20 e 0.
- Os testes HTTP usam armazenamento em memória. Sem o adaptador R2, operações
  que precisam efetivamente acessar imagens retornam `503`.
- A exclusão grava a remoção do post antes de apagar seu arquivo. A troca de
  avatar grava a nova chave antes de apagar a anterior. Se a segunda operação
  falhar, o arquivo antigo pode ficar órfão. Uma fila persistente de limpeza
  e o tratamento de retomada dessas falhas ficam para a integração com R2.

### Comentários

- `POST /post/:postId/comments` aceita `{ "text": "Ótima foto!" }` e retorna
  `201` com ID, post, autor, texto e data de criação. Qualquer usuário
  autenticado pode comentar em uma publicação existente. O autor vem do JWT.
- O texto deve ter de 1 a 500 pontos de código Unicode depois de remover os
  espaços nas extremidades. Texto ou ID inválido retorna `400`, e publicação
  ausente retorna `404`.
- `DELETE /post/:postId/comments/:id` retorna `204` quando o autor exclui
  seu próprio comentário. Retorna `403` para outro usuário e `404` se o
  comentário estiver ausente ou pertencer a outra publicação.
- Ao excluir uma publicação, o PostgreSQL remove seus comentários na mesma
  operação com a chave estrangeira `ON DELETE CASCADE`.

## Limites desta definição

- Alteração de e-mail, troca de senha e recuperação de acesso ficam para casos de
  uso posteriores; suas regras ainda não foram detalhadas.
- O fluxo de imagens e as validações específicas do avatar ainda serão definidos.
- Verificação de e-mail, exclusão de conta e políticas de sessão não foram
  especificadas nesta etapa.
- E-mail usa somente a validação estrutural simples aprovada, sem confirmação de
  existência da caixa postal e sem exigir ponto no domínio.
- E-mail e campos de texto do perfil rejeitam o caractere NUL, que o PostgreSQL
  não permite em colunas `text`.
- No cadastro, a senha tem de 6 a 60 pontos de código Unicode e inclui pelo
  menos uma pontuação ou um símbolo. Espaços são preservados, mas não contam
  como caractere especial. O login verifica o hash já cadastrado sem reaplicar
  a política de cadastro.
- A única rota de cadastro é `POST /user`. Se o cliente omitir
  `displayName`, essa rota usa o username recebido como nome público.
  O `AppModule` fornece ao
  `RegisterUser` o repositório PostgreSQL e o adaptador Argon2id.

## Responsabilidades técnicas acordadas

- Entidades em `enterprise`: protegem as regras locais de seus campos e estado.
- Casos de uso e contratos em `application`: coordenam disponibilidade, hash e
  persistência; casos de uso usam `@Injectable()`.
- HTTP e implementações de persistência em `infra`.
- Direção de dependências: `infra -> application -> enterprise -> core`.
- A disponibilidade global e a atomicidade não podem ser garantidas somente por
  uma instância de entidade.

## Evidências de implementação

- `src/enterprise/entities/user.ts` e `user.spec.ts`: identidade, e-mail obrigatório
  e normalizado, hash obrigatório, datas defensivas e reconstrução. A entidade
  recebe um hash pronto; não verifica seu algoritmo nem gera o hash. `toJSON()`
  omite credenciais.
- `src/enterprise/entities/profile.ts` e `profile.spec.ts`: identidade e dono,
  validação e normalização dos campos públicos, opcionais nulos, métodos de
  alteração, datas defensivas e reconstrução. Mudanças inválidas não alteram o
  estado; operações sem mudança efetiva preservam `updatedAt`.
  Os limites de nome e bio contam pontos de código Unicode, sem contar um emoji
  simples como duas unidades UTF-16; sequências compostas podem ocupar mais de um ponto.
- `User.updatedAt` é inicializado e reconstruído e avança quando `changeEmail`
  ou `changePasswordHash` altera o estado da conta. A atualização foi
  verificada no teste de domínio. Os fluxos de conta permanecem fora do escopo.
- `src/application/use-cases/register-user.ts` e `register-user.spec.ts`: cadastro
  aberto, senha de 6 a 60 pontos de código com pelo menos um caractere especial,
  verificação de disponibilidade
  normalizada, criação do par, solicitação de hash sem alterar a senha, retorno
  sem credenciais e propagação de conflitos esperados por `Either`.
- `src/application/repositories/registration-repository.ts`: contrato de consulta
  e escrita atômica, com conflitos de e-mail e username tipados.
- `src/infra/cryptography/cryptography-module.ts`: fornece o adaptador Argon2id
  pelo contrato `PasswordHasher`.
- `test/repositories/in-memory-registration-repository.ts`: implementação de teste
  que verifica conflitos novamente na escrita e não grava pares incompletos.
  Os testes cobrem falha de hash, falha de armazenamento, concorrência, limites
  de senha e resolução por injeção explícita de tokens no Nest.
- `src/infra/database/contract.prisma` e `migrations/app`: migração inicial
  `20261215T1121_create_users_and_profiles` aplicada no PostgreSQL 17 local.
- `src/infra/database/postgres-registration-repository.ts`: consultas de
  disponibilidade e gravação transacional. Conflitos de e-mail e username
  detectados na escrita retornam os erros previstos após o rollback.
- Teste no PostgreSQL: `RegisterUser` persistiu o par com vínculo correto,
  armazenou um hash Argon2id verificável e retornou dados sem hash. Duas
  requisições com e-mails distintos passaram pela consulta de disponibilidade
  com o mesmo username. Uma foi confirmada e a outra retornou
  `UsernameAlreadyInUseError`, sem deixar uma conta órfã. Um cadastro posterior
  com o e-mail vencedor retornou `EmailAlreadyInUseError`.
- Teste de concorrência por e-mail no PostgreSQL: duas requisições com o
  mesmo e-mail e usernames diferentes passaram pela consulta de disponibilidade.
  Uma gravou um usuário e seu perfil vinculado. A outra retornou
  `EmailAlreadyInUseError` e não deixou um perfil no banco.
- `src/infra/http/register-user-controller.ts`: teste HTTP com PostgreSQL real
  confirmou `201` com usuário e perfil vinculados e sem credenciais,
  `400` para campos ausentes ou inválidos e `409` para e-mail ou username
  em uso. O teste também verificou o hash Argon2id no banco e a ausência
  de registros adicionais nas tentativas rejeitadas.
- `test/login.spec.ts`: teste HTTP com Argon2id e chaves RSA temporárias cobre
  sucesso, falha genérica, claims, prazo, assinatura inválida e expiração.
  Uma verificação adicional com PostgreSQL real confirmou cadastro, login,
  validação pela chave pública e `401` para credenciais inválidas.
- `src/infra/http/jwt-auth-guard.ts`: o teste HTTP em
  `test/login.spec.ts` confirma `200` com o token emitido pelo login e
  `401` sem token, com esquema incorreto, token malformado, assinatura
  alterada ou no instante da expiração. Cadastro e login permanecem públicos.
- `test/social-routes.spec.ts` verifica as rotas de avatar, publicações e feed
  via HTTP com repositórios e armazenamento em memória.
- `test/comment-routes.spec.ts` cobre criação de comentário, limite de texto,
  autenticação e exclusão pelo autor via HTTP com repositório em memória.
- `test/update-profile.spec.ts` verifica a edição autenticada por JSON, a
  validação, a normalização e os conflitos HTTP na consulta e na gravação.
  Um teste local do adaptador Prisma com PostgreSQL embarcado (PGlite) confirmou
  a restrição de unicidade, o mapeamento do conflito e a preservação dos dados
  em uma atualização sem mudança efetiva.
