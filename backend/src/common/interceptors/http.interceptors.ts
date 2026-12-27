import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class RequestIdInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { requestId?: string }>();
    const response = http.getResponse<Response>();

    const incoming = request.headers['x-request-id'];
    const requestId =
      typeof incoming === 'string' && incoming.trim().length > 0 && incoming.length <= 128
        ? incoming.trim()
        : uuidv4();

    request.requestId = requestId;
    response.setHeader('X-Request-Id', requestId);
    return next.handle();
  }
}

@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { requestId?: string }>();

    return next.handle().pipe(
      map((payload: unknown) => {
        if (
          payload &&
          typeof payload === 'object' &&
          'success' in payload &&
          'meta' in payload
        ) {
          return payload;
        }

        const isPaged =
          Boolean(payload) &&
          typeof payload === 'object' &&
          'items' in (payload as object) &&
          'pagination' in (payload as object) &&
          Object.keys(payload as object).length === 2;

        return {
          success: true,
          data: isPaged ? (payload as { items: unknown }).items : payload,
          meta: {
            requestId: request.requestId ?? 'unknown',
            timestamp: new Date().toISOString(),
            version: 'v1',
            apiVersion: 'v1',
            ...(isPaged
              ? { pagination: (payload as { pagination: unknown }).pagination }
              : {}),
          },
        };
      }),
    );
  }
}
