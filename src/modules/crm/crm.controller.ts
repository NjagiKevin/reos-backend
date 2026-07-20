import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CrmService } from './crm.service';
import { CreateLeadDto, UpdateLeadDto, LeadActivityDto, CreateQuotationDto } from './dto/crm.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('CRM')
@Controller('crm')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class CrmController {
  constructor(private crmService: CrmService) {}

  @Post('leads')
  @ApiOperation({ summary: 'Create a new lead' })
  createLead(@Body() dto: CreateLeadDto, @CurrentUser() user: any) {
    return this.crmService.createLead(dto, user.id, user.companyId);
  }

  @Get('leads')
  @ApiOperation({ summary: 'List all leads' })
  getLeads(
    @Query() query: PaginationDto & { status?: string; source?: string; assignedToId?: string },
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.crmService.getLeads(query, companyId);
  }

  @Get('leads/stats')
  @ApiOperation({ summary: 'Get lead statistics' })
  getLeadStats(@CurrentUser('companyId') companyId: string) {
    return this.crmService.getLeadStats(companyId);
  }

  @Get('leads/:id')
  @ApiOperation({ summary: 'Get lead by ID' })
  getLead(@Param('id') id: string) {
    return this.crmService.getLead(id);
  }

  @Put('leads/:id')
  @ApiOperation({ summary: 'Update lead' })
  updateLead(@Param('id') id: string, @Body() dto: UpdateLeadDto) {
    return this.crmService.updateLead(id, dto);
  }

  @Delete('leads/:id')
  @ApiOperation({ summary: 'Delete lead' })
  deleteLead(@Param('id') id: string) {
    return this.crmService.deleteLead(id);
  }

  @Post('leads/:id/activities')
  @ApiOperation({ summary: 'Add activity to lead' })
  addActivity(
    @Param('id') id: string,
    @Body() dto: LeadActivityDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.crmService.addActivity(id, dto, userId);
  }

  @Get('leads/:id/activities')
  @ApiOperation({ summary: 'Get lead activities' })
  getActivities(@Param('id') id: string) {
    return this.crmService.getActivities(id);
  }

  @Post('leads/:id/convert')
  @ApiOperation({ summary: 'Convert lead to won' })
  convertLead(@Param('id') id: string) {
    return this.crmService.convertLead(id);
  }

  @Post('quotations')
  @ApiOperation({ summary: 'Create quotation' })
  createQuotation(@Body() dto: CreateQuotationDto, @CurrentUser('id') userId: string) {
    return this.crmService.createQuotation(dto, userId);
  }

  @Get('quotations')
  @ApiOperation({ summary: 'List quotations' })
  getQuotations(@Query('leadId') leadId?: string) {
    return this.crmService.getQuotations(leadId);
  }
}
