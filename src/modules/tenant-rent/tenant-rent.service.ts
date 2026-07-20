import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { CreateTenantDto, CreateLeaseDto, CreateInvoiceDto, RecordPaymentDto } from './dto/tenant-rent.dto';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class TenantRentService {
  constructor(private prisma: PrismaService) {}

  async createTenant(dto: CreateTenantDto, userId: string, companyId?: string) {
    return this.prisma.tenant.create({
      data: { ...dto, userId, companyId },
    });
  }

  async getTenants(query: PaginationDto & { status?: string }, companyId?: string) {
    const { page, limit, status } = query;
    const where: any = { companyId };
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where,
        ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
          _count: { select: { leases: true, maintenanceRequests: true } },
        },
      }),
      this.prisma.tenant.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async getTenant(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: {
        leases: {
          include: {
            property: { select: { id: true, name: true, address: true } },
            invoices: { orderBy: { dueDate: 'desc' } },
          },
        },
        maintenanceRequests: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  async createLease(dto: CreateLeaseDto) {
    return this.prisma.lease.create({
      data: {
        propertyId: dto.propertyId,
        unitId: dto.unitId,
        tenantId: dto.tenantId,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        rentAmount: dto.rentAmount,
        depositAmount: dto.depositAmount,
        rentDueDay: dto.rentDueDay || 1,
        gracePeriod: dto.gracePeriod || 7,
        terms: dto.terms,
        status: 'ACTIVE',
      },
      include: { property: true, tenant: true },
    });
  }

  async getLeases(query: PaginationDto & { status?: string }, companyId?: string) {
    const { page, limit, status } = query;
    const where: any = {};
    if (companyId) where.property = { companyId };
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.lease.findMany({
        where,
        ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: {
          property: { select: { id: true, name: true, address: true } },
          tenant: { select: { id: true, firstName: true, lastName: true, phone: true } },
          _count: { select: { invoices: true } },
        },
      }),
      this.prisma.lease.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async getLease(id: string) {
    const lease = await this.prisma.lease.findUnique({
      where: { id },
      include: {
        property: true,
        tenant: true,
        invoices: {
          include: { payments: true, invoiceItems: true },
          orderBy: { dueDate: 'desc' },
        },
      },
    });
    if (!lease) throw new NotFoundException('Lease not found');
    return lease;
  }

  async terminateLease(id: string) {
    await this.getLease(id);
    return this.prisma.lease.update({
      where: { id },
      data: { status: 'TERMINATED', endDate: new Date() },
    });
  }

  async createInvoice(dto: CreateInvoiceDto, userId: string) {
    const invoiceNumber = `INV-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const { items, ...data } = dto;
    return this.prisma.invoice.create({
      data: {
        ...data,
        userId,
        invoiceNumber,
        dueDate: new Date(dto.dueDate),
        balance: dto.amount,
        invoiceItems: items ? { create: items.map((item) => ({ ...item, total: item.quantity * item.unitPrice })) } : undefined,
      },
      include: { invoiceItems: true, lease: true },
    });
  }

  async getInvoices(query: PaginationDto & { status?: string; leaseId?: string }, companyId?: string) {
    const { page, limit, status, leaseId } = query;
    const where: any = {};
    if (status) where.status = status;
    if (leaseId) where.leaseId = leaseId;

    const [data, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        ...getPaginationArgs(page, limit),
        orderBy: { dueDate: 'desc' },
        include: {
          lease: { include: { tenant: { select: { id: true, firstName: true, lastName: true } } } },
          payments: true,
        },
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async recordPayment(dto: RecordPaymentDto, userId: string) {
    const invoice = await this.prisma.invoice.findUnique({ where: { id: dto.invoiceId } });
    if (!invoice) throw new NotFoundException('Invoice not found');

    const payment = await this.prisma.payment.create({
      data: {
        invoiceId: dto.invoiceId,
        userId,
        amount: dto.amount,
        method: dto.method,
        reference: dto.reference,
        transactionCode: dto.transactionCode,
        notes: dto.notes,
        status: 'COMPLETED',
        paidAt: new Date(),
      },
    });

    const totalPaid = await this.prisma.payment.aggregate({
      where: { invoiceId: dto.invoiceId, status: 'COMPLETED' },
      _sum: { amount: true },
    });

    const paidAmount = totalPaid._sum.amount?.toNumber() || 0;
    const balance = invoice.amount.toNumber() - paidAmount;

    let invoiceStatus = invoice.status;
    if (balance <= 0) invoiceStatus = 'PAID';
    else if (paidAmount > 0) invoiceStatus = 'PARTIALLY_PAID';
    else invoiceStatus = invoice.status;

    await this.prisma.invoice.update({
      where: { id: dto.invoiceId },
      data: { status: invoiceStatus as any, balance, paidAt: balance <= 0 ? new Date() : undefined },
    });

    return payment;
  }

  async getOutstandingInvoices(companyId?: string) {
    const now = new Date();
    const where: any = {
      status: { in: ['SENT', 'PARTIALLY_PAID', 'OVERDUE'] },
      dueDate: { lte: now },
    };

    return this.prisma.invoice.findMany({
      where,
      include: {
        lease: { include: { tenant: { select: { id: true, firstName: true, lastName: true, phone: true } } } },
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  async getRentStats(companyId?: string) {
    const where = companyId ? { property: { companyId } } : {};
    const [
      totalLeases,
      activeLeases,
      totalInvoices,
      paidInvoices,
      overdueInvoices,
    ] = await Promise.all([
      this.prisma.lease.count({ where }),
      this.prisma.lease.count({ where: { ...where, status: 'ACTIVE' } }),
      this.prisma.invoice.count(),
      this.prisma.invoice.count({ where: { status: 'PAID' } }),
      this.prisma.invoice.count({ where: { status: { in: ['SENT', 'OVERDUE', 'PARTIALLY_PAID'] }, dueDate: { lt: new Date() } } }),
    ]);

    const rentCollection = await this.prisma.payment.aggregate({
      where: { status: 'COMPLETED' },
      _sum: { amount: true },
    });

    return {
      totalLeases,
      activeLeases,
      totalInvoices,
      paidInvoices,
      overdueInvoices,
      totalCollected: rentCollection._sum.amount,
    };
  }
}
