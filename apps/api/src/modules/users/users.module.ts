import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CredentialsService } from '../../common/security/credentials.service';
import { InMemoryUsersRepository } from './repositories/in-memory-users.repository';
import { PostgresUsersRepository } from './repositories/postgres-users.repository';
import { USERS_REPOSITORY } from './repositories/users.repository';
import { UsersService } from './users.service';

@Module({
  providers: [
    InMemoryUsersRepository,
    PostgresUsersRepository,
    CredentialsService,
    UsersService,
    {
      provide: USERS_REPOSITORY,
      inject: [ConfigService, PostgresUsersRepository, InMemoryUsersRepository],
      useFactory: (
        configService: ConfigService,
        postgresRepository: PostgresUsersRepository,
        inMemoryRepository: InMemoryUsersRepository,
      ) => {
        const storage = (configService.get<string>('AUTH_STORAGE') ?? 'postgres').toLowerCase();
        return storage === 'in_memory' ? inMemoryRepository : postgresRepository;
      },
    },
  ],
  exports: [UsersService],
})
export class UsersModule {}
