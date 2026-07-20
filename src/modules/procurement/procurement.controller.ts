import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ProcurementService } from './procurement.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('Procurement')
@Controller('procurement')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProcurementController {
  constructor(private procurementService: ProcurementService) {}

  @Post('purchase-requests')
  createPR(@Body() data: any, @CurrentUser('id') userId: string) {
    return this.procurementService.createPurchaseRequest(data, userId);
  }

  @Get('purchase-requests')
  getPRs(@Query() query: PaginationDto & { status?: string }) {
    return this.procurementService.getPurchaseRequests(query);
  }

  @Post('purchase-orders')
  createPO(@Body() data: any, @CurrentUser('id') userId: string) {
    return this.procurementService.createPurchaseOrder(data, userId);
  }

  @Get('purchase-orders')
  getPOs(@Query() query: PaginationDto & { status?: string }) {
    return this.procurementService.getPurchaseOrders(query);
  }

  @Post('vendors')
  createVendor(@Body() data: any) {
    return this.procurementService.createVendor(data);
  }

  @Get('vendors')
  getVendors() {
    return this.procurementService.getVendors();
  }

  @Post('contractors')
  createContractor(@Body() data: any, @CurrentUser('id') userId: string) {
    return this.procurementService.createContractor(data, userId);
  }

  @Get('contractors')
  getContractors() {
    return this.procurementService.getContractors();
  }

  @Post('projects')
  createProject(@Body() data: any) {
    return this.procurementService.createProject(data);
  }

  @Get('projects')
  getProjects(@Query() query: PaginationDto & { status?: string }) {
    return this.procurementService.getProjects(query);
  }

  @Post('milestones')
  createMilestone(@Body() data: any) {
    return this.procurementService.createMilestone(data);
  }
}
