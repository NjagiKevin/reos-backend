import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AiAssistantService } from './ai-assistant.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('AI Assistant')
@Controller('ai')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AiAssistantController {
  constructor(private aiService: AiAssistantService) {}

  @Post('chat')
  @ApiOperation({ summary: 'Chat with Shamim AI' })
  async chat(@Body('message') message: string, @Body('threadId') threadId: string) {
    return this.aiService.chat(message, threadId || 'default');
  }

  @Post('reports/generate')
  @ApiOperation({ summary: 'Generate AI report' })
  generateReport(
    @Body('type') type: string,
    @Body('parameters') parameters: any,
    @CurrentUser() user: any,
  ) {
    return this.aiService.generateReport(type, parameters, user.id, user.companyId);
  }

  @Get('reports')
  @ApiOperation({ summary: 'Get AI reports' })
  getReports(@CurrentUser('companyId') companyId: string) {
    return this.aiService.getReports(companyId);
  }

  @Post('query')
  @ApiOperation({ summary: 'Log AI query' })
  logQuery(@Body('query') query: string, @Body('response') response: any, @CurrentUser() user: any) {
    return this.aiService.logQuery(query, response, user.id, user.companyId);
  }

  @Get('history')
  @ApiOperation({ summary: 'Get query history' })
  getHistory(@CurrentUser('id') userId: string) {
    return this.aiService.getQueryHistory(userId);
  }
}
