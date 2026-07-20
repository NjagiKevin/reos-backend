import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class MaintenanceService {
  constructor(private prisma: PrismaService) {}

  async create(data: any) {
    return this.prisma.maintenanceRequest.create({ data });
  }

  async findAll(query: PaginationDto & { status?: string; propertyId?: string }, companyId?: string) {
    const { page, limit, status, propertyId } = query;
    const where: any = {};
    if (companyId) where.property = { companyId };
    if (status) where.status = status;
    if (propertyId) where.propertyId = propertyId;

    const [data, total] = await Promise.all([
      this.prisma.maintenanceRequest.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: {
          property: { select: { id: true, name: true, address: true } },
          tenant: { select: { id: true, firstName: true, lastName: true } },
          workOrders: { select: { id: true, status: true, assignedTo: { select: { id: true, firstName: true, lastName: true } } } },
        },
      }),
      this.prisma.maintenanceRequest.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async findOne(id: string) {
    const item = await this.prisma.maintenanceRequest.findUnique({
      where: { id },
      include: { property: true, tenant: true, workOrders: { include: { assignedTo: true, vendor: true } } },
    });
    if (!item) throw new NotFoundException('Maintenance request not found');
    return item;
  }

  async update(id: string, data: any) {
    await this.findOne(id);
    return this.prisma.maintenanceRequest.update({ where: { id }, data });
  }

  async createWorkOrder(requestId: string, data: any) {
    return this.prisma.workOrder.create({ data: { ...data, requestId } });
  }

  async getWorkOrders(query: PaginationDto & { status?: string; assignedToId?: string }) {
    const { page, limit, status, assignedToId } = query;
    const where: any = {};
    if (status) where.status = status;
    if (assignedToId) where.assignedToId = assignedToId;

    const [data, total] = await Promise.all([
      this.prisma.workOrder.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: {
          request: { select: { id: true, title: true, priority: true } },
          assignedTo: { select: { id: true, firstName: true, lastName: true } },
          vendor: true,
        },
      }),
      this.prisma.workOrder.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async updateWorkOrder(id: string, data: any) {
    return this.prisma.workOrder.update({ where: { id }, data });
  }

  async getStats(companyId?: string) {
    const where = companyId ? { property: { companyId } } : {};
    const [total, open, inProgress, completed] = await Promise.all([
      this.prisma.maintenanceRequest.count({ where }),
      this.prisma.maintenanceRequest.count({ where: { ...where, status: 'PENDING' } }),
      this.prisma.maintenanceRequest.count({ where: { ...where, status: 'IN_PROGRESS' } }),
      this.prisma.maintenanceRequest.count({ where: { ...where, status: 'COMPLETED' } }),
    ]);
    return { total, open, inProgress, completed };
  }
}
