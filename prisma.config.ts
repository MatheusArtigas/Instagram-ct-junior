import { definePrismaConfig } from 'prisma/config';
import {
  defineConfig,
  postgres17,
  postgresDriver,
  prisma7Schema,
} from '@prisma/orm-postgres/config';

export default definePrismaConfig({
  orm: defineConfig({
    contract: prisma7Schema('src/infra/database/contract.prisma', {
      requiredCapabilities: [...postgres17, ...postgresDriver],
    }),
    output: 'src/infra/database',
    db: { connection: process.env.DATABASE_URL },
  }),
});
