import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import type { ValidatedEnv } from './common/env/env.schema';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function extractOrigin(raw?: string): string | null {
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    bodyParser: false,
  });

  const config = app.get<ConfigService<ValidatedEnv, true>>(ConfigService);
  const port = config.get('PORT', { infer: true });
  const apiPrefix = config.get('API_PREFIX', { infer: true });
  const corsOrigins = config.get('CORS_ALLOWED_ORIGINS', { infer: true });
  const enableSwagger = config.get('ENABLE_SWAGGER', { infer: true });
  const trustProxy = config.get('TRUST_PROXY', { infer: true });
  const nodeEnv = config.get('NODE_ENV', { infer: true });

  const allowedOriginSet = new Set(corsOrigins.map((o) => o.replace(/\/+$/, '')));

  app.disable('x-powered-by');
  if (trustProxy) {
    app.set('trust proxy', 1);
  }

  // Strict payload size limits to prevent JSON/form DoS exhaustion
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Hardened OWASP HTTP Security Headers
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
          ...(enableSwagger
            ? {
                scriptSrc: ["'self'", "'unsafe-inline'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:'],
                connectSrc: ["'self'"],
              }
            : {}),
        },
      },
      frameguard: { action: 'deny' },
      hsts:
        nodeEnv === 'production'
          ? { maxAge: 31536000, includeSubDomains: true, preload: true }
          : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      xContentTypeOptions: true,
    }),
  );

  // Additional Permissions-Policy header for modern browsers
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    );
    next();
  });

  // Defense-in-depth CSRF protection for cookie-bearing mutating requests
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (STATE_CHANGING_METHODS.has(req.method) && req.headers.cookie) {
      const originHeader =
        extractOrigin(req.headers.origin) ?? extractOrigin(req.headers.referer);
      if (originHeader && allowedOriginSet.size > 0 && !allowedOriginSet.has(originHeader)) {
        logger.warn(`Blocked cross-origin mutating request from ${originHeader} to ${req.path}`);
        res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'درخواست نامعتبر بین‌دامنه‌ای (CSRF) مسدود شد.',
            statusCode: 403,
          },
        });
        return;
      }
    }
    next();
  });

  app.use(compression());
  app.setGlobalPrefix(apiPrefix);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'Idempotency-Key'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  if (enableSwagger) {
    if (nodeEnv === 'production') {
      logger.warn('ENABLE_SWAGGER=true in production — restrict /api/docs at reverse proxy.');
    }
    const swaggerConfig = new DocumentBuilder()
      .setTitle('BARGONJ Enterprise API')
      .setDescription(
        'Versioned REST API for the SOLICO Group BARGONJ employee product knowledge platform.',
      )
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  app.enableShutdownHooks();
  await app.listen(port, '0.0.0.0');
  logger.log(`BARGONJ API listening on port ${port} (${nodeEnv}) at /${apiPrefix}`);
  if (enableSwagger) {
    logger.log(`Swagger docs enabled at /api/docs`);
  }
}

void bootstrap();
