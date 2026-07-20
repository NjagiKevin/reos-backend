import { Module } from '@nestjs/common';
import { TenantRentController } from './tenant-rent.controller';
import { TenantRentService } from './tenant-rent.service';

@Module({
  controllers: [TenantRentController],
  providers: [TenantRentService],
  exports: [TenantRentService],
})
export class TenantRentModule {}
