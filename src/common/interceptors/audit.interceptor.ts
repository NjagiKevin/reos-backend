import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { PrismaService } from '../../config/prisma.service';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const { method, url, user, ip } = request;

    if (['GET', 'OPTIONS', 'HEAD'].includes(method)) {
      return next.handle();
    }

    const now = Date.now();

    return next.handle().pipe(
      tap(() => {
        try {
          this.prisma.auditLog.create({
            data: {
              userId: user?.id,
              companyId: user?.companyId,
              action: method,
              entity: url.split('/').pop() || url,
              entityId: request.params?.id || request.body?.id,
              newValue: request.body ? JSON.parse(JSON.stringify(request.body)) : undefined,
              ipAddress: ip,
              userAgent: request.headers['user-agent'],
            },
          }).catch(() => {});
        } catch {}
      }),
    );
  }
}
