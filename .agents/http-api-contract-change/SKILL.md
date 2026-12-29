---
name: http-api-contract-change
description: Use ao criar ou alterar uma rota HTTP quando consumidores passam a observar novos parâmetros, regras de acesso, códigos de status, cabeçalhos ou formatos de resposta. Identifique o comportamento que precisa continuar compatível e alinhe a implementação, a documentação da API e os testes HTTP.
---

# Mudanças de contrato em APIs HTTP

## Quando usar

Use esta skill para criar uma rota ou mudar o que um cliente consegue enviar ou observar, incluindo paginação, campos da resposta, permissões e erros. Uma refatoração interna que preserva o comportamento HTTP pode seguir o fluxo normal do projeto.

## Como aplicar

1. **Levante o contrato atual.** Para uma rota existente, confira o comportamento pelo código e pelos testes HTTP. Consulte o OpenAPI ou outra documentação da API e os consumidores conhecidos, quando disponíveis. Procure divergências, especialmente em valores padrão, campos ausentes ou nulos e regras de acesso.
2. **Defina o que o consumidor vai observar.** Para cada mudança, descreva as entradas aceitas, o comportamento quando elas são omitidas, os status e o formato da resposta. Se a mudança quebrar chamadas existentes, explicite o impacto e preserve o contrato anterior ou siga a estratégia de migração ou versionamento acordada.
3. **Atualize a implementação e sua documentação.** Use o mecanismo que o projeto já adota para documentar o contrato. Verifique que os exemplos e esquemas descrevem os mesmos parâmetros, valores padrão e respostas que a rota entrega.
4. **Teste pela rota HTTP.** Cubra o caminho de sucesso, as chamadas antigas que precisam continuar funcionando e os erros que a mudança introduz ou pode afetar. Quando houver campos privados ou internos, verifique o corpo da resposta para detectar exposição acidental.

## Exemplo de paginação compatível

Suponha que `GET /posts/{postId}/comments` hoje devolva todos os comentários como um array. Se os clientes existentes dependem desse comportamento e a API pode mantê-lo, habilite a paginação por adesão explícita.

- Sem `limit` e sem `offset`, a rota continua devolvendo o array completo na ordem já usada.
- Com `?limit=20&offset=40`, a rota devolve até 20 comentários a partir da posição 40, com o mesmo formato de array. Neste exemplo, se só um parâmetro vier, use `20` como limite ou `0` como deslocamento, conforme o parâmetro omitido.
- Valide os parâmetros como inteiros e documente os limites. Neste exemplo, aceite `limit` entre 1 e 100 e `offset` entre 0 e 1.000.000. Retorne `400` para valores fora do intervalo e um array vazio quando o deslocamento ultrapassar o fim da lista.
- Aplique uma ordenação determinística antes do recorte. Se a ordenação existente usa data, desempate por um identificador único. Mantenha filtros e permissões iguais nas duas formas da chamada.

Nos testes HTTP, compare os resultados sem parâmetros e com uma página conhecida. Exercite o valor padrão de cada parâmetro isolado, um limite inválido e uma página vazia. Inclua comentários com a mesma data quando a ordem depender de desempate. Se houver necessidade de limitar também chamadas antigas ou mudar para um objeto com metadados, trate isso como mudança de contrato e combine a migração.
