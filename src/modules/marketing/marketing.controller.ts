import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { MarketingService } from './marketing.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('Marketing')
@Controller('marketing')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class MarketingController {
  constructor(private marketingService: MarketingService) {}

  @Post('campaigns')
  createCampaign(@Body() data: any, @CurrentUser() user: any) {
    return this.marketingService.createCampaign(data, user.id, user.companyId);
  }

  @Get('campaigns')
  getCampaigns(
    @Query() query: PaginationDto & { status?: string; type?: string },
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.marketingService.getCampaigns(query, companyId);
  }

  @Get('campaigns/:id')
  getCampaign(@Param('id') id: string) {
    return this.marketingService.getCampaign(id);
  }

  @Post('email-templates')
  createEmailTemplate(@Body() data: any) {
    return this.marketingService.createEmailTemplate(data);
  }

  @Get('email-templates')
  getEmailTemplates(@CurrentUser('companyId') companyId: string) {
    return this.marketingService.getEmailTemplates(companyId);
  }

  @Post('sms-templates')
  createSmsTemplate(@Body() data: any) {
    return this.marketingService.createSmsTemplate(data);
  }

  @Get('sms-templates')
  getSmsTemplates(@CurrentUser('companyId') companyId: string) {
    return this.marketingService.getSmsTemplates(companyId);
  }
}
