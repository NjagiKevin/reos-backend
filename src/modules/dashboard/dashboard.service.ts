import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async getExecutiveDashboard(companyId?: string) {
    const where = companyId ? { companyId } : {};

    const propertyWhere = companyId ? { companyId } : {};
    const leaseWhere = companyId ? { property: { companyId } } : {};
    const tenantWhere = companyId ? { companyId } : {};
    const maintenanceWhere = companyId ? { property: { companyId } } : {};
    const leadWhere = companyId ? { companyId } : {};

    const [
      totalProperties,
      activeLeases,
      totalTenants,
      totalIncome,
      totalExpenses,
      maintenanceCount,
      leadCount,
      revenueByMonth,
    ] = await Promise.all([
      this.prisma.property.count({ where: propertyWhere }),
      this.prisma.lease.count({ where: { ...leaseWhere, status: 'ACTIVE' } }),
      this.prisma.tenant.count({ where: tenantWhere }),
      this.prisma.payment.aggregate({ where: { status: 'COMPLETED' }, _sum: { amount: true } }),
      this.prisma.expense.aggregate({ where: propertyWhere, _sum: { amount: true } }),
      this.prisma.maintenanceRequest.count({ where: maintenanceWhere }),
      this.prisma.lead.count({ where: leadWhere }),
      this.getMonthlyRevenue(companyId),
    ]);

    const income = totalIncome._sum.amount?.toNumber() || 0;
    const expenses = totalExpenses._sum.amount?.toNumber() || 0;

    return {
      totalProperties,
      activeLeases,
      totalTenants,
      totalIncome: income,
      totalExpenses: expenses,
      netProfit: income - expenses,
      maintenanceCount,
      leadCount,
      revenueByMonth,
    };
  }

  async getKpiSummary(companyId?: string) {
    const where = companyId ? { companyId } : {};

    const [
      occupancyRate,
      collectionRate,
      avgLeadConversion,
    ] = await Promise.all([
      this.getOccupancyRate(companyId),
      this.getCollectionRate(companyId),
      this.getLeadConversionRate(companyId),
    ]);

    return { occupancyRate, collectionRate, avgLeadConversion };
  }

  private async getMonthlyRevenue(companyId?: string) {
    const payments = await this.prisma.payment.findMany({
      where: { status: 'COMPLETED' },
      select: { amount: true, paidAt: true },
    });

    const monthly: Record<string, number> = {};
    payments.forEach((p) => {
      if (p.paidAt) {
        const key = `${p.paidAt.getFullYear()}-${String(p.paidAt.getMonth() + 1).padStart(2, '0')}`;
        monthly[key] = (monthly[key] || 0) + p.amount.toNumber();
      }
    });

    return Object.entries(monthly)
      .map(([month, revenue]) => ({ month, revenue }))
      .sort((a, b) => a.month.localeCompare(b.month));
  }

  private async getOccupancyRate(companyId?: string) {
    const totalUnits = await this.prisma.propertyUnit.count();
    const activeLeases = await this.prisma.lease.count({ where: { status: 'ACTIVE' } });
    return totalUnits > 0 ? Math.round((activeLeases / totalUnits) * 100) : 0;
  }

  private async getCollectionRate(companyId?: string) {
    const totalInvoiced = await this.prisma.invoice.aggregate({
      where: companyId ? {} : {},
      _sum: { amount: true },
    });
    const totalPaid = await this.prisma.payment.aggregate({
      where: { status: 'COMPLETED' },
      _sum: { amount: true },
    });

    const invoiced = totalInvoiced._sum.amount?.toNumber() || 0;
    const paid = totalPaid._sum.amount?.toNumber() || 0;
    return invoiced > 0 ? Math.round((paid / invoiced) * 100) : 0;
  }

  private async getLeadConversionRate(companyId?: string) {
    const where = companyId ? { companyId } : {};
    const total = await this.prisma.lead.count({ where });
    const won = await this.prisma.lead.count({ where: { ...where, status: 'WON' } });
    return total > 0 ? Math.round((won / total) * 100) : 0;
  }
}
