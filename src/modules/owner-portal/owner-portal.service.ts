import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';

@Injectable()
export class OwnerPortalService {
  constructor(private prisma: PrismaService) {}

  async getPortfolio(ownerId: string) {
    const properties = await this.prisma.property.findMany({
      where: { ownerId },
      include: {
        images: { where: { isPrimary: true }, take: 1 },
        _count: { select: { units: true, leases: true, maintenanceRequests: true } },
      },
    });

    const totalValue = properties.reduce((sum, p) => sum + (p.price?.toNumber() || 0), 0);
    const activeLeases = await this.prisma.lease.count({
      where: { property: { ownerId }, status: 'ACTIVE' },
    });

    return { properties, totalValue, propertyCount: properties.length, activeLeases };
  }

  async getIncome(ownerId: string, startDate?: string, endDate?: string) {
    const dateFilter: any = {};
    if (startDate) dateFilter.gte = new Date(startDate);
    if (endDate) dateFilter.lte = new Date(endDate);

    const payments = await this.prisma.payment.findMany({
      where: {
        status: 'COMPLETED',
        ...(dateFilter.gte || dateFilter.lte ? { paidAt: dateFilter } : {}),
        invoice: { lease: { property: { ownerId } } },
      },
      include: { invoice: { include: { lease: { include: { property: { select: { id: true, name: true } } } } } } },
      orderBy: { paidAt: 'desc' },
    });

    const totalIncome = payments.reduce((sum, p) => sum + p.amount.toNumber(), 0);
    return { payments, totalIncome, count: payments.length };
  }

  async getOccupancy(ownerId: string) {
    const properties = await this.prisma.property.findMany({
      where: { ownerId },
      select: { id: true, name: true, status: true, _count: { select: { units: true, leases: { where: { status: 'ACTIVE' } } } } },
    });

    return properties.map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      totalUnits: p._count.units,
      occupiedUnits: p._count.leases,
      occupancyRate: p._count.units > 0 ? Math.round((p._count.leases / p._count.units) * 100) : 0,
    }));
  }

  async getOwnerStatement(ownerId: string) {
    return this.prisma.ownerStatement.findMany({
      where: { ownerId },
      orderBy: { periodTo: 'desc' },
    });
  }

  async getMaintenanceHistory(ownerId: string) {
    return this.prisma.maintenanceRequest.findMany({
      where: { property: { ownerId } },
      include: { property: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getROI(ownerId: string) {
    const properties = await this.prisma.property.findMany({
      where: { ownerId },
      select: { id: true, name: true, price: true, rentalPrice: true },
    });

    return properties.map((p) => {
      const price = p.price?.toNumber() || 0;
      const annualRent = (p.rentalPrice?.toNumber() || 0) * 12;
      return {
        id: p.id,
        name: p.name,
        propertyValue: price,
        annualRent,
        roi: price > 0 ? ((annualRent / price) * 100).toFixed(2) + '%' : 'N/A',
      };
    });
  }
}
