import { maxImageBytes } from '../../application/storage/image-storage.js';
import { maxCommentLength } from '../../enterprise/entities/comment.js';

type Schema = Record<string, unknown>;

const uuid = { type: 'string', format: 'uuid' };
const timestamp = { type: 'string', format: 'date-time' };
const email = { type: 'string', format: 'email', example: 'ana@example.com' };
const username = {
  type: 'string',
  pattern: '^[a-zA-Z0-9_]{3,30}$',
  example: 'ana_ct',
};
const displayName = {
  type: 'string',
  minLength: 1,
  maxLength: 80,
  example: 'Ana Silva',
};
const bio = { type: 'string', maxLength: 160, nullable: true };
const description = { type: 'string', nullable: true };
const image = {
  type: 'string',
  format: 'binary',
  description: `Imagem PNG, JPEG ou WebP de até ${maxImageBytes / (1024 * 1024)} MiB.`,
};

function object(
  properties: Record<string, Schema>,
  required = Object.keys(properties),
) {
  return { type: 'object', properties, required };
}

function ref(name: string) {
  return { $ref: `#/components/schemas/${name}` };
}

function json(schema: Schema) {
  return { 'application/json': { schema } };
}

function response(description: string, schema?: Schema) {
  return schema ? { description, content: json(schema) } : { description };
}

function error(description: string) {
  return response(description, ref('Error'));
}

function body(schema: Schema) {
  return { required: true, content: json(schema) };
}

const unauthorized = error('JWT ausente ou inválido.');
const unavailable = error('Armazenamento de imagens indisponível.');
const tooLarge = error('Arquivo excede o limite do parser multipart.');
const postNotFound = error('Publicação não encontrada.');
const postForbidden = error(
  'Apenas o autor pode alterar ou excluir a publicação.',
);
const postId = { in: 'path', name: 'id', required: true, schema: uuid };
const commentPostId = { ...postId, name: 'postId' };
const pagination = [
  {
    in: 'query',
    name: 'limit',
    description:
      'Quantidade de resultados. Se apenas offset for enviado, o limite é 20.',
    schema: { type: 'integer', minimum: 1, maximum: 100 },
  },
  {
    in: 'query',
    name: 'offset',
    description: 'Quantidade de resultados a ignorar. Se omitido, vale 0.',
    schema: { type: 'integer', minimum: 0, maximum: 2_147_483_647 },
  },
];
const publicProfile = {
  userId: uuid,
  username,
  displayName,
  bio,
  avatarUrl: { type: 'string', nullable: true },
};
const postList = response('Publicações em ordem decrescente de criação.', {
  type: 'array',
  items: ref('Post'),
});

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Instagram CT Junior API',
    version: '1.0.0',
    description:
      'Operações que dependem das imagens podem retornar 503 enquanto o armazenamento estiver indisponível.',
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/user': {
      post: {
        tags: ['Usuários'],
        summary: 'Cadastrar usuário e perfil',
        security: [],
        requestBody: body(
          object(
            {
              email,
              password: {
                type: 'string',
                format: 'password',
                minLength: 6,
                maxLength: 60,
                description:
                  'Inclua pelo menos um caractere de pontuação ou símbolo.',
              },
              username,
              displayName: {
                ...displayName,
                description: 'Quando omitido, usa o username informado.',
              },
            },
            ['email', 'password', 'username'],
          ),
        ),
        responses: {
          201: response(
            'Usuário e perfil criados.',
            object({ user: ref('User'), profile: ref('Profile') }),
          ),
          400: error('Dados de cadastro inválidos.'),
          409: error('E-mail ou username já cadastrado.'),
        },
      },
      patch: {
        tags: ['Perfis'],
        summary: 'Atualizar o próprio perfil ou avatar',
        description:
          'Envie JSON com pelo menos um campo de perfil, ou multipart com apenas o arquivo image. Use bio igual a null para limpar a biografia.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                minProperties: 1,
                additionalProperties: false,
                properties: { username, displayName, bio },
              },
            },
            'multipart/form-data': { schema: object({ image }) },
          },
        },
        responses: {
          204: response(
            'Perfil ou avatar atualizado. O arquivo do avatar anterior é removido em segundo plano.',
          ),
          400: error('Campos do perfil ou imagem inválidos.'),
          401: unauthorized,
          404: error('Perfil não encontrado.'),
          409: error('Username já cadastrado.'),
          413: tooLarge,
          503: unavailable,
        },
      },
    },
    '/login': {
      post: {
        tags: ['Usuários'],
        summary: 'Autenticar e obter um JWT',
        security: [],
        requestBody: body(
          object({
            email,
            password: {
              type: 'string',
              format: 'password',
              minLength: 1,
              maxLength: 120,
            },
          }),
        ),
        responses: {
          200: response(
            'JWT de acesso emitido.',
            object({ accessToken: { type: 'string' } }),
          ),
          401: error('E-mail ou senha inválidos.'),
        },
      },
    },
    '/user-info/{id}': {
      get: {
        tags: ['Perfis'],
        summary: 'Consultar perfil público pelo ID do usuário',
        parameters: [{ in: 'path', name: 'id', required: true, schema: uuid }],
        responses: {
          200: response('Perfil público encontrado.', ref('PublicProfile')),
          400: error('ID do usuário inválido.'),
          401: unauthorized,
          404: error('Perfil não encontrado.'),
          503: unavailable,
        },
      },
    },
    '/profiles': {
      get: {
        tags: ['Perfis'],
        summary: 'Buscar perfis',
        description:
          'Envie exatamente um dos filtros. A paginação padrão é de 20 resultados a partir de 0.',
        parameters: [
          {
            in: 'query',
            name: 'search',
            description: 'Trecho do nome de exibição.',
            schema: { type: 'string', minLength: 1, maxLength: 80 },
          },
          {
            in: 'query',
            name: 'username',
            description: 'Nome de usuário exato. Retorna até um perfil.',
            schema: username,
          },
          ...pagination,
        ],
        responses: {
          200: response('Perfis encontrados.', {
            type: 'array',
            items: ref('PublicProfile'),
          }),
          400: error('Filtro ou paginação inválidos.'),
          401: unauthorized,
          503: unavailable,
        },
      },
    },
    '/post': {
      post: {
        tags: ['Publicações'],
        summary: 'Criar publicação com imagem',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: object({ image, description: { type: 'string' } }, [
                'image',
              ]),
            },
          },
        },
        responses: {
          201: response('Publicação criada.', ref('Post')),
          400: error('Imagem ou descrição inválida.'),
          401: unauthorized,
          413: tooLarge,
          503: unavailable,
        },
      },
    },
    '/post/{id}': {
      patch: {
        tags: ['Publicações'],
        summary: 'Editar a descrição de uma publicação',
        parameters: [postId],
        requestBody: body(object({ description })),
        responses: {
          204: response('Descrição atualizada.'),
          400: error('ID ou descrição inválidos.'),
          401: unauthorized,
          403: postForbidden,
          404: postNotFound,
        },
      },
      delete: {
        tags: ['Publicações'],
        summary: 'Excluir uma publicação',
        description:
          'Remove os comentários junto com a publicação e enfileira a exclusão do arquivo de imagem para processamento em segundo plano.',
        parameters: [postId],
        responses: {
          200: response('Publicação excluída.'),
          400: error('ID inválido.'),
          401: unauthorized,
          403: postForbidden,
          404: postNotFound,
        },
      },
    },
    '/post/{postId}/comments': {
      get: {
        tags: ['Comentários'],
        summary: 'Listar comentários de uma publicação',
        description:
          'Ordena do mais recente para o mais antigo, com desempate por ID decrescente. A paginação padrão é de 20 resultados a partir de 0.',
        parameters: [commentPostId, ...pagination],
        responses: {
          200: response(
            'Página de comentários. Retorna uma lista vazia se a página não tiver resultados.',
            {
              type: 'array',
              items: ref('Comment'),
            },
          ),
          400: error('ID da publicação ou paginação inválida.'),
          401: unauthorized,
          404: postNotFound,
        },
      },
      post: {
        tags: ['Comentários'],
        summary: 'Comentar em uma publicação',
        description:
          'Qualquer usuário autenticado pode comentar em uma publicação existente.',
        parameters: [commentPostId],
        requestBody: body(
          object({
            text: {
              type: 'string',
              minLength: 1,
              maxLength: maxCommentLength,
              description:
                'O limite é aplicado após remover espaços nas extremidades.',
              example: 'Ótima foto!',
            },
          }),
        ),
        responses: {
          201: response('Comentário criado.', ref('Comment')),
          400: error('ID da publicação ou texto inválido.'),
          401: unauthorized,
          404: postNotFound,
        },
      },
    },
    '/post/{postId}/comments/{id}': {
      delete: {
        tags: ['Comentários'],
        summary: 'Excluir o próprio comentário',
        parameters: [commentPostId, postId],
        responses: {
          204: response('Comentário excluído.'),
          400: error('ID da publicação ou do comentário inválido.'),
          401: unauthorized,
          403: error('Apenas o autor do comentário pode excluí-lo.'),
          404: error('Comentário não encontrado nesta publicação.'),
        },
      },
    },
    '/posts': {
      get: {
        tags: ['Publicações'],
        summary: 'Listar publicações do feed',
        description:
          'A paginação é aplicada quando limit ou offset é informado.',
        parameters: [
          {
            in: 'query',
            name: 'authorId',
            description: 'Filtra pelo ID do usuário autor.',
            schema: uuid,
          },
          ...pagination,
        ],
        responses: {
          200: postList,
          400: error('Autor ou paginação inválidos.'),
          401: unauthorized,
          503: unavailable,
        },
      },
    },
    '/my-posts': {
      get: {
        tags: ['Publicações'],
        summary: 'Listar as próprias publicações',
        description:
          'A paginação é aplicada quando limit ou offset é informado.',
        parameters: pagination,
        responses: {
          200: postList,
          400: error('Paginação inválida.'),
          401: unauthorized,
          503: unavailable,
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Comment: object({
        id: uuid,
        postId: uuid,
        userId: uuid,
        text: { type: 'string', minLength: 1, maxLength: maxCommentLength },
        createdAt: timestamp,
      }),
      User: object({
        id: uuid,
        email,
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
      Profile: object({
        id: uuid,
        ...publicProfile,
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
      PublicProfile: object(publicProfile),
      Post: object({
        id: uuid,
        userId: uuid,
        description,
        imageUrl: { type: 'string' },
        createdAt: timestamp,
      }),
      Error: object(
        {
          statusCode: { type: 'integer' },
          message: { type: 'string' },
          error: { type: 'string' },
        },
        ['statusCode', 'message'],
      ),
    },
  },
};
