import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { OwnerPortalService } from './owner-portal.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Owner Portal')
@Controller('owner-portal')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class OwnerPortalController {
  constructor(private ownerPortalService: OwnerPortalService) {}

  @Get('portfolio')
  @ApiOperation({ summary: 'Get owner portfolio overview' })
  getPortfolio(@CurrentUser('id') userId: string) {
    return this.ownerPortalService.getPortfolio(userId);
  }

  @Get('income')
  @ApiOperation({ summary: 'Get owner income' })
  getIncome(
    @CurrentUser('id') userId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.ownerPortalService.getIncome(userId, startDate, endDate);
  }

  @Get('occupancy')
  @ApiOperation({ summary: 'Get occupancy status' })
  getOccupancy(@CurrentUser('id') userId: string) {
    return this.ownerPortalService.getOccupancy(userId);
  }

  @Get('statements')
  @ApiOperation({ summary: 'Get owner statements' })
  getStatements(@CurrentUser('id') userId: string) {
    return this.ownerPortalService.getOwnerStatement(userId);
  }

  @Get('maintenance')
  @ApiOperation({ summary: 'Get maintenance history' })
  getMaintenance(@CurrentUser('id') userId: string) {
    return this.ownerPortalService.getMaintenanceHistory(userId);
  }

  @Get('roi')
  @ApiOperation({ summary: 'Get ROI tracking' })
  getROI(@CurrentUser('id') userId: string) {
    return this.ownerPortalService.getROI(userId);
  }
}
