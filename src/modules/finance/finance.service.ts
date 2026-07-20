import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class FinanceService {
  constructor(private prisma: PrismaService) {}

  async createAccount(data: any) {
    return this.prisma.chartOfAccount.create({ data });
  }

  async getAccounts(companyId?: string) {
    return this.prisma.chartOfAccount.findMany({
      where: companyId ? { companyId } : {},
      orderBy: { code: 'asc' },
    });
  }

  async createJournalEntry(data: any, userId: string) {
    const { lines, ...entryData } = data;
    const entryNumber = `JE-${Date.now()}`;

    if (!lines || lines.length < 2) {
      throw new BadRequestException('Journal entry must have at least 2 lines');
    }

    const totalDebit = lines.reduce((sum: number, l: any) => sum + Number(l.debitAmount || 0), 0);
    const totalCredit = lines.reduce((sum: number, l: any) => sum + Number(l.creditAmount || 0), 0);

    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new BadRequestException('Debits must equal credits');
    }

    return this.prisma.journalEntry.create({
      data: {
        ...entryData,
        entryNumber,
        postedById: userId,
        lines: { create: lines },
      },
      include: { lines: { include: { account: true } } },
    });
  }

  async getJournalEntries(query: PaginationDto & { status?: string }, companyId?: string) {
    const { page, limit, status } = query;
    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.journalEntry.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { entryDate: 'desc' },
        include: {
          lines: { include: { account: true } },
          postedBy: { select: { id: true, firstName: true, lastName: true } },
        },
      }),
      this.prisma.journalEntry.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async createExpense(data: any) {
    return this.prisma.expense.create({ data });
  }

  async getExpenses(query: PaginationDto & { category?: string }, companyId?: string) {
    const { page, limit, category } = query;
    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (category) where.category = category;

    const [data, total] = await Promise.all([
      this.prisma.expense.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { expenseDate: 'desc' },
      }),
      this.prisma.expense.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async getIncomeStats(companyId?: string) {
    const where = companyId ? { companyId } : {};
    const [totalIncome, totalExpenses] = await Promise.all([
      this.prisma.payment.aggregate({ where: { status: 'COMPLETED' }, _sum: { amount: true } }),
      this.prisma.expense.aggregate({ where, _sum: { amount: true } }),
    ]);
    return {
      totalIncome: totalIncome._sum.amount || 0,
      totalExpenses: totalExpenses._sum.amount || 0,
      netProfit: (totalIncome._sum.amount?.toNumber() || 0) - (totalExpenses._sum.amount?.toNumber() || 0),
    };
  }

  async getProfitLoss(companyId?: string, startDate?: string, endDate?: string) {
    const dateFilter: any = {};
    if (startDate) dateFilter.gte = new Date(startDate);
    if (endDate) dateFilter.lte = new Date(endDate);

    const income = await this.prisma.payment.aggregate({
      where: { status: 'COMPLETED', ...(dateFilter.gte || dateFilter.lte ? { paidAt: dateFilter } : {}) },
      _sum: { amount: true },
    });

    const expenses = await this.prisma.expense.aggregate({
      where: { ...(dateFilter.gte || dateFilter.lte ? { expenseDate: dateFilter } : {}) },
      _sum: { amount: true },
    });

    const inc = income._sum.amount?.toNumber() || 0;
    const exp = expenses._sum.amount?.toNumber() || 0;

    return { income: inc, expenses: exp, netProfit: inc - exp };
  }
}
