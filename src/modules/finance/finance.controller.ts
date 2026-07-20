import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { FinanceService } from './finance.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('Finance')
@Controller('finance')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class FinanceController {
  constructor(private financeService: FinanceService) {}

  @Post('accounts')
  @ApiOperation({ summary: 'Create chart of account' })
  createAccount(@Body() data: any) {
    return this.financeService.createAccount(data);
  }

  @Get('accounts')
  @ApiOperation({ summary: 'List chart of accounts' })
  getAccounts(@CurrentUser('companyId') companyId: string) {
    return this.financeService.getAccounts(companyId);
  }

  @Post('journal-entries')
  @ApiOperation({ summary: 'Create journal entry' })
  createJournalEntry(@Body() data: any, @CurrentUser('id') userId: string) {
    return this.financeService.createJournalEntry(data, userId);
  }

  @Get('journal-entries')
  @ApiOperation({ summary: 'List journal entries' })
  getJournalEntries(
    @Query() query: PaginationDto & { status?: string },
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.financeService.getJournalEntries(query, companyId);
  }

  @Post('expenses')
  @ApiOperation({ summary: 'Create expense' })
  createExpense(@Body() data: any) {
    return this.financeService.createExpense(data);
  }

  @Get('expenses')
  @ApiOperation({ summary: 'List expenses' })
  getExpenses(
    @Query() query: PaginationDto & { category?: string },
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.financeService.getExpenses(query, companyId);
  }

  @Get('income-stats')
  @ApiOperation({ summary: 'Get income/expense stats' })
  getIncomeStats(@CurrentUser('companyId') companyId: string) {
    return this.financeService.getIncomeStats(companyId);
  }

  @Get('profit-loss')
  @ApiOperation({ summary: 'Get profit & loss' })
  getProfitLoss(
    @CurrentUser('companyId') companyId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.financeService.getProfitLoss(companyId, startDate, endDate);
  }
}
