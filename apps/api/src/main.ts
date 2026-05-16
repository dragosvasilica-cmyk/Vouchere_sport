import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import * as express from 'express';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const webRoot = resolveWebRoot();
  if (webRoot) {
    const expressApp = app.getHttpAdapter().getInstance();
    expressApp.use(express.static(webRoot));
    expressApp.get(/^\/(?!api).*/, (_request: Request, response: Response) => {
      response.sendFile(resolve(webRoot, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
}

function resolveWebRoot(): string | null {
  const candidates = [
    resolve(process.cwd(), '../web'),
    resolve(__dirname, '../../web'),
  ];

  for (const candidate of candidates) {
    if (existsSync(resolve(candidate, 'index.html'))) {
      return candidate;
    }
  }

  return null;
}

bootstrap();
