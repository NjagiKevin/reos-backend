import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class MarketingService {
  constructor(private prisma: PrismaService) {}

  async createCampaign(data: any, userId: string, companyId?: string) {
    return this.prisma.campaign.create({
      data: { ...data, createdById: userId, companyId },
    });
  }

  async getCampaigns(query: PaginationDto & { status?: string; type?: string }, companyId?: string) {
    const { page, limit, status, type } = query;
    const where: any = { companyId };
    if (status) where.status = status;
    if (type) where.type = type;

    const [data, total] = await Promise.all([
      this.prisma.campaign.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.campaign.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async getCampaign(id: string) {
    return this.prisma.campaign.findUnique({
      where: { id },
      include: { leads: true },
    });
  }

  async createEmailTemplate(data: any) {
    return this.prisma.emailTemplate.create({ data });
  }

  async getEmailTemplates(companyId?: string) {
    return this.prisma.emailTemplate.findMany({
      where: companyId ? { companyId } : {},
      orderBy: { createdAt: 'desc' },
    });
  }

  async createSmsTemplate(data: any) {
    return this.prisma.smsTemplate.create({ data });
  }

  async getSmsTemplates(companyId?: string) {
    return this.prisma.smsTemplate.findMany({
      where: companyId ? { companyId } : {},
      orderBy: { createdAt: 'desc' },
    });
  }
}
