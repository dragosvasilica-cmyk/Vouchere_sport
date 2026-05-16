import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { PG_POOL } from './postgres.constants';

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): Pool => {
        const connectionString = configService.get<string>('DATABASE_URL');
        if (connectionString) {
          return new Pool({ connectionString });
        }

        return new Pool({
          host: configService.get<string>('PGHOST') ?? 'localhost',
          port: Number(configService.get<string>('PGPORT') ?? 5432),
          database: configService.get<string>('PGDATABASE') ?? 'sport2edu',
          user: configService.get<string>('PGUSER') ?? 'postgres',
          password: configService.get<string>('PGPASSWORD') ?? 'postgres',
          max: Number(configService.get<string>('PGPOOL_MAX') ?? 10),
        });
      },
    },
  ],
  exports: [PG_POOL],
})
export class PostgresModule {}

