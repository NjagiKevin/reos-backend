import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class ProcurementService {
  constructor(private prisma: PrismaService) {}

  async createPurchaseRequest(data: any, userId: string) {
    return this.prisma.purchaseRequest.create({
      data: { ...data, requestedById: userId },
      include: { items: true },
    });
  }

  async getPurchaseRequests(query: PaginationDto & { status?: string }) {
    const { page, limit, status } = query;
    const where: any = {};
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.purchaseRequest.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: { items: true, requestedBy: { select: { id: true, firstName: true, lastName: true } } },
      }),
      this.prisma.purchaseRequest.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async createPurchaseOrder(data: any, userId: string) {
    const orderNumber = `PO-${Date.now()}`;
    return this.prisma.purchaseOrder.create({
      data: { ...data, orderNumber, createdById: userId },
      include: { items: true },
    });
  }

  async getPurchaseOrders(query: PaginationDto & { status?: string }) {
    const { page, limit, status } = query;
    const where: any = {};
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: { items: true, vendor: true },
      }),
      this.prisma.purchaseOrder.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async createVendor(data: any) {
    return this.prisma.vendor.create({ data });
  }

  async getVendors() {
    return this.prisma.vendor.findMany({ orderBy: { name: 'asc' } });
  }

  async createContractor(data: any, userId: string) {
    return this.prisma.contractor.create({ data: { ...data, createdById: userId } });
  }

  async getContractors() {
    return this.prisma.contractor.findMany({ orderBy: { name: 'asc' } });
  }

  async createProject(data: any) {
    return this.prisma.project.create({ data });
  }

  async getProjects(query: PaginationDto & { status?: string }) {
    const { page, limit, status } = query;
    const where: any = {};
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.project.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: { milestones: true },
      }),
      this.prisma.project.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async createMilestone(data: any) {
    return this.prisma.projectMilestone.create({ data });
  }
}
