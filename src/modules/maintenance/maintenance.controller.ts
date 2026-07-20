import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { MaintenanceService } from './maintenance.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { MaintenanceRequestsQueryDto, WorkOrdersQueryDto } from './dto/maintenance.dto';

@ApiTags('Maintenance')
@Controller('maintenance')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class MaintenanceController {
  constructor(private maintenanceService: MaintenanceService) {}

  @Post('requests')
  @ApiOperation({ summary: 'Create maintenance request' })
  create(@Body() data: any) {
    return this.maintenanceService.create(data);
  }

  @Get('requests')
  @ApiOperation({ summary: 'List maintenance requests' })
  findAll(
    @Query() query: MaintenanceRequestsQueryDto,
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.maintenanceService.findAll(query, companyId);
  }

  @Get('requests/stats')
  @ApiOperation({ summary: 'Get maintenance stats' })
  getStats(@CurrentUser('companyId') companyId: string) {
    return this.maintenanceService.getStats(companyId);
  }

  @Get('requests/:id')
  @ApiOperation({ summary: 'Get maintenance request' })
  findOne(@Param('id') id: string) {
    return this.maintenanceService.findOne(id);
  }

  @Put('requests/:id')
  @ApiOperation({ summary: 'Update maintenance request' })
  update(@Param('id') id: string, @Body() data: any) {
    return this.maintenanceService.update(id, data);
  }

  @Post('work-orders')
  @ApiOperation({ summary: 'Create work order' })
  createWorkOrder(@Body() data: any) {
    return this.maintenanceService.createWorkOrder(data.requestId, data);
  }

  @Get('work-orders')
  @ApiOperation({ summary: 'List work orders' })
  getWorkOrders(@Query() query: WorkOrdersQueryDto) {
    return this.maintenanceService.getWorkOrders(query);
  }

  @Put('work-orders/:id')
  @ApiOperation({ summary: 'Update work order' })
  updateWorkOrder(@Param('id') id: string, @Body() data: any) {
    return this.maintenanceService.updateWorkOrder(id, data);
  }
}
