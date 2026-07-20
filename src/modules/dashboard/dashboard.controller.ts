import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';

@ApiTags('Dashboard')
@Controller('dashboard')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DashboardController {
  constructor(private dashboardService: DashboardService) {}

  @Get('executive')
  @UseGuards(RolesGuard)
  @Roles('SUPER_ADMIN', 'ADMIN', 'FINANCE_MANAGER')
  @ApiOperation({ summary: 'Get executive dashboard' })
  getExecutive(@CurrentUser('companyId') companyId: string) {
    return this.dashboardService.getExecutiveDashboard(companyId);
  }

  @Get('kpi')
  @ApiOperation({ summary: 'Get KPI summary' })
  getKpi(@CurrentUser('companyId') companyId: string) {
    return this.dashboardService.getKpiSummary(companyId);
  }
}
