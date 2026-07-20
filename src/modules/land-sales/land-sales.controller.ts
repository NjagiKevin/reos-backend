import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { LandSalesService } from './land-sales.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('Land Sales')
@Controller('land-sales')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class LandSalesController {
  constructor(private landSalesService: LandSalesService) {}

  @Post('plots')
  @ApiOperation({ summary: 'Create plot inventory' })
  createPlot(@Body() data: any) {
    return this.landSalesService.createPlot(data);
  }

  @Get('plots/:propertyId')
  @ApiOperation({ summary: 'Get plots for property' })
  getPlots(@Param('propertyId') propertyId: string) {
    return this.landSalesService.getPlots(propertyId);
  }

  @Put('plots/:id')
  @ApiOperation({ summary: 'Update plot' })
  updatePlot(@Param('id') id: string, @Body() data: any) {
    return this.landSalesService.updatePlot(id, data);
  }

  @Post('allocations')
  @ApiOperation({ summary: 'Allocate plot to customer' })
  allocate(@Body() data: any) {
    return this.landSalesService.allocatePlot(data);
  }

  @Get('allocations')
  @ApiOperation({ summary: 'List allocations' })
  getAllocations(@Query() query: PaginationDto & { status?: string }) {
    return this.landSalesService.getAllocations(query);
  }

  @Post('allocations/:id/installments')
  @ApiOperation({ summary: 'Create installment plan' })
  createInstallmentPlan(
    @Param('id') id: string,
    @Body() installments: { dueDate: string; amount: number }[],
  ) {
    return this.landSalesService.createInstallmentPlan(id, installments);
  }

  @Post('installments/:id/pay')
  @ApiOperation({ summary: 'Record installment payment' })
  payInstallment(
    @Param('id') id: string,
    @Body('amount') amount: number,
    @Body('paymentId') paymentId?: string,
  ) {
    return this.landSalesService.recordInstallmentPayment(id, amount, paymentId);
  }

  @Post('title-deeds')
  @ApiOperation({ summary: 'Create title deed' })
  createTitleDeed(@Body() data: any) {
    return this.landSalesService.createTitleDeed(data);
  }

  @Get('title-deeds/:allocationId')
  @ApiOperation({ summary: 'Get title deeds for allocation' })
  getTitleDeeds(@Param('allocationId') allocationId: string) {
    return this.landSalesService.getTitleDeeds(allocationId);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get land sales stats' })
  getStats() {
    return this.landSalesService.getStats();
  }
}
