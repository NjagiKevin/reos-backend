import { Module } from '@nestjs/common';
import { APP_GUARD, APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { PrismaModule } from './config/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { CrmModule } from './modules/crm/crm.module';
import { PropertiesModule } from './modules/properties/properties.module';
import { TenantRentModule } from './modules/tenant-rent/tenant-rent.module';
import { MaintenanceModule } from './modules/maintenance/maintenance.module';
import { FinanceModule } from './modules/finance/finance.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { MarketingModule } from './modules/marketing/marketing.module';
import { LandSalesModule } from './modules/land-sales/land-sales.module';
import { CustomerPortalModule } from './modules/customer-portal/customer-portal.module';
import { OwnerPortalModule } from './modules/owner-portal/owner-portal.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { ProcurementModule } from './modules/procurement/procurement.module';
import { AiAssistantModule } from './modules/ai-assistant/ai-assistant.module';
import { AdminModule } from './modules/admin/admin.module';
import { HrModule } from './modules/hr/hr.module';
import { MediaModule } from './modules/media/media.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { HealthModule } from './modules/health/health.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { ValidationPipe } from './common/pipes/validation.pipe';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    PrismaModule,
    AuthModule,
    HealthModule,
    CrmModule,
    PropertiesModule,
    TenantRentModule,
    MaintenanceModule,
    FinanceModule,
    DocumentsModule,
    MarketingModule,
    LandSalesModule,
    CustomerPortalModule,
    OwnerPortalModule,
    DashboardModule,
    ProcurementModule,
    AiAssistantModule,
    AdminModule,
    HrModule,
    MediaModule,
    NotificationsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_PIPE, useClass: ValidationPipe },
  ],
})
export class AppModule {}
