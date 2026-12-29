---
name: object-storage-consistency
description: Projete, implemente ou revise a criação, a substituição e a exclusão de anexos quando o banco de dados guarda referências para objetos em um armazenamento separado. Use quando falhas parciais, uploads abandonados ou operações concorrentes exigirem uma estratégia de limpeza e recuperação.
---

# Consistência entre banco de dados e armazenamento de objetos

Identifique onde a aplicação grava as referências, quem pode alterá-las, se um objeto pode ter mais de uma referência e como o armazenamento confirma uploads e exclusões. Use uma chave nova para cada versão do anexo, guarde a chave como referência persistente e gere URLs de acesso separadamente, se necessário. Uma tarefa de limpeza atrasada deve continuar apontando para a versão antiga, mesmo depois de outra substituição.

## Criação e substituição

- Quando uploads órfãos precisarem de recuperação automática, registre uma reserva durável para a chave antes de iniciar o upload. Defina um prazo compatível com a operação.
- Após a confirmação do upload, grave a referência e consuma a reserva na mesma transação do banco. Faça a confirmação competir atomicamente com o vencimento da reserva. Se a limpeza já tomou posse da reserva ou se ela venceu, rejeite a associação.
- Ao substituir, leia a referência anterior com bloqueio ou verificação de versão e troque-a na mesma transação. Se houver limpeza durável, registre nela a tarefa para a chave anterior. Ao excluir, remova a referência e registre a tarefa da mesma forma.
- Para objetos compartilhados, serialize por chave a inclusão e a remoção de referências e a decisão de limpar. Na remoção da última referência, marque a chave como elegível para exclusão na mesma transação e impeça novas associações a partir desse estado.
- Se o resultado da transação for incerto, consulte o estado durável antes de tentar excluir o objeto. Um timeout pode ocorrer depois de o banco confirmar a referência.

## Quando usar uma fila de limpeza

Use uma fila durável quando a alteração do registro puder ser confirmada antes da remoção física do objeto e a limpeza precisar sobreviver a falhas, reinícios ou indisponibilidade do armazenamento. Reaproveite a infraestrutura do projeto. Uma tabela de tarefas no mesmo banco pode bastar. Para uma fila externa, grave primeiro a intenção de limpeza na transação do banco e publique a partir desse registro durável.

Se o projeto tolera manter órfãos por um intervalo definido, uma reconciliação periódica pode bastar, desde que consiga identificar com segurança quais objetos podem ser removidos. Se há prazo para a remoção física, escolha o mecanismo e o intervalo de execução para atender a esse prazo.

## Execução e recuperação

- Faça a exclusão tolerar repetição e trate objeto já ausente como sucesso. Com múltiplos consumidores, use uma reivindicação atômica com prazo ou a garantia equivalente da fila. Ao confirmar ou reagendar a tarefa, verifique se o consumidor ainda detém a reivindicação. Reagende falhas transitórias com atraso progressivo e torne visíveis as falhas persistentes.
- Limite a reconciliação a chaves gerenciadas cuja elegibilidade para exclusão possa ser confirmada pelo estado da aplicação. Se um upload puder terminar depois que a reserva expirou e a limpeza já tentou excluir a chave, preserve um registro de abandono para identificar e remover o objeto caso ele apareça mais tarde. Dimensione a retenção desse registro de acordo com as garantias do armazenamento e com a frequência da reconciliação.
- Verifique os cenários aplicáveis de falha ou timeout no upload, rollback e confirmação incerta no banco, substituições concorrentes, remoções simultâneas de referências compartilhadas, repetição da exclusão e upload concluído depois da limpeza. Use testes de integração para validar garantias que dependam de transações ou da reivindicação concorrente de tarefas.
