import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class LandSalesService {
  constructor(private prisma: PrismaService) {}

  async createPlot(data: any) {
    return this.prisma.landInventory.create({ data });
  }

  async getPlots(propertyId: string) {
    return this.prisma.landInventory.findMany({
      where: { propertyId },
      orderBy: { plotNumber: 'asc' },
    });
  }

  async updatePlot(id: string, data: any) {
    return this.prisma.landInventory.update({ where: { id }, data });
  }

  async allocatePlot(data: any) {
    return this.prisma.landAllocation.create({
      data,
      include: { inventory: true, property: true },
    });
  }

  async getAllocations(query: PaginationDto & { status?: string }) {
    const { page, limit, status } = query;
    const where: any = {};
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.landAllocation.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: {
          inventory: true,
          property: { select: { id: true, name: true } },
          installments: { orderBy: { dueDate: 'asc' } },
        },
      }),
      this.prisma.landAllocation.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async createInstallmentPlan(allocationId: string, installments: { dueDate: string; amount: number }[]) {
    const allocation = await this.prisma.landAllocation.findUnique({ where: { id: allocationId } });
    if (!allocation) throw new NotFoundException('Allocation not found');

    const data = installments.map((inst) => ({
      allocationId,
      dueDate: new Date(inst.dueDate),
      amount: inst.amount,
    }));

    await this.prisma.landInstallment.createMany({ data });
    return this.prisma.landInstallment.findMany({ where: { allocationId }, orderBy: { dueDate: 'asc' } });
  }

  async recordInstallmentPayment(installmentId: string, amount: number, paymentId?: string) {
    const installment = await this.prisma.landInstallment.findUnique({ where: { id: installmentId } });
    if (!installment) throw new NotFoundException('Installment not found');

    return this.prisma.landInstallment.update({
      where: { id: installmentId },
      data: { paidAmount: amount, status: 'PAID', paidAt: new Date(), paymentId },
    });
  }

  async createTitleDeed(data: any) {
    return this.prisma.titleDeed.create({ data });
  }

  async getTitleDeeds(allocationId: string) {
    return this.prisma.titleDeed.findMany({ where: { allocationId } });
  }

  async getStats() {
    const [totalPlots, availablePlots, allocatedPlots, totalAllocations] = await Promise.all([
      this.prisma.landInventory.count(),
      this.prisma.landInventory.count({ where: { status: 'AVAILABLE' } }),
      this.prisma.landInventory.count({ where: { status: { not: 'AVAILABLE' } } }),
      this.prisma.landAllocation.count(),
    ]);
    return { totalPlots, availablePlots, allocatedPlots, totalAllocations };
  }
}
