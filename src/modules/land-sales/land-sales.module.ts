import { Module } from '@nestjs/common';
import { LandSalesController } from './land-sales.controller';
import { LandSalesService } from './land-sales.service';

@Module({
  controllers: [LandSalesController],
  providers: [LandSalesService],
  exports: [LandSalesService],
})
export class LandSalesModule {}
