import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { CreateLeadDto, UpdateLeadDto, LeadActivityDto, CreateQuotationDto } from './dto/crm.dto';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class CrmService {
  constructor(private prisma: PrismaService) {}

  async createLead(dto: CreateLeadDto, userId: string, companyId?: string) {
    return this.prisma.lead.create({
      data: {
        ...dto,
        companyId,
        createdById: userId,
        assignedToId: dto.assignedToId || userId,
        budgetMin: dto.budgetMin ? dto.budgetMin : undefined,
        budgetMax: dto.budgetMax ? dto.budgetMax : undefined,
      },
      include: { assignedTo: { select: { id: true, firstName: true, lastName: true } } },
    });
  }

  async getLeads(query: PaginationDto & { status?: string; source?: string; assignedToId?: string }, companyId?: string) {
    const { page, limit, status, source, assignedToId } = query;
    const where: any = { companyId };
    if (status) where.status = status;
    if (source) where.source = source;
    if (assignedToId) where.assignedToId = assignedToId;

    const [data, total] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: {
          assignedTo: { select: { id: true, firstName: true, lastName: true } },
          _count: { select: { activities: true, quotations: true } },
        },
      }),
      this.prisma.lead.count({ where }),
    ]);

    return paginate(data, total, page!, limit!);
  }

  async getLead(id: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id },
      include: {
        assignedTo: { select: { id: true, firstName: true, lastName: true } },
        activities: { orderBy: { createdAt: 'desc' } },
        quotations: { include: { items: true } },
      },
    });
    if (!lead) throw new NotFoundException('Lead not found');
    return lead;
  }

  async updateLead(id: string, dto: UpdateLeadDto) {
    await this.getLead(id);
    return this.prisma.lead.update({ where: { id }, data: dto });
  }

  async deleteLead(id: string) {
    await this.getLead(id);
    await this.prisma.lead.delete({ where: { id } });
    return { message: 'Lead deleted successfully' };
  }

  async addActivity(leadId: string, dto: LeadActivityDto, userId: string) {
    await this.getLead(leadId);
    return this.prisma.leadActivity.create({
      data: { leadId, ...dto, performedById: userId },
    });
  }

  async getActivities(leadId: string) {
    return this.prisma.leadActivity.findMany({
      where: { leadId },
      orderBy: { createdAt: 'desc' },
      include: { performedBy: { select: { id: true, firstName: true, lastName: true } } },
    });
  }

  async createQuotation(dto: CreateQuotationDto, userId: string) {
    const { items, ...quotationData } = dto;
    return this.prisma.quotation.create({
      data: {
        ...quotationData,
        userId,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
        items: items ? { create: items.map((item) => ({ ...item, total: item.quantity * item.unitPrice })) } : undefined,
      },
      include: { items: true, lead: true, property: true },
    });
  }

  async getQuotations(leadId?: string) {
    const where = leadId ? { leadId } : {};
    return this.prisma.quotation.findMany({
      where,
      include: { items: true, lead: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async convertLead(leadId: string) {
    const lead = await this.getLead(leadId);
    return this.prisma.lead.update({
      where: { id: leadId },
      data: { status: 'WON', closedAt: new Date() },
    });
  }

  async getLeadStats(companyId?: string) {
    const where = companyId ? { companyId } : {};
    const [total, byStatus, bySource] = await Promise.all([
      this.prisma.lead.count({ where }),
      this.prisma.lead.groupBy({ by: ['status'], where, _count: true }),
      this.prisma.lead.groupBy({ by: ['source'], where, _count: true }),
    ]);
    return { total, byStatus, bySource };
  }
}
