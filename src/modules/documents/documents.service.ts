import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class DocumentsService {
  constructor(private prisma: PrismaService) {}

  async create(data: any, userId: string, companyId?: string) {
    return this.prisma.document.create({
      data: { ...data, uploadedById: userId, companyId },
    });
  }

  async findAll(query: PaginationDto & { type?: string; status?: string }, companyId?: string) {
    const { page, limit, type, status } = query;
    const where: any = { companyId };
    if (type) where.type = type;
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.document.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: { uploadedBy: { select: { id: true, firstName: true, lastName: true } } },
      }),
      this.prisma.document.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async findOne(id: string) {
    const doc = await this.prisma.document.findUnique({
      where: { id },
      include: { versions: { orderBy: { version: 'desc' } }, uploadedBy: { select: { id: true, firstName: true, lastName: true } } },
    });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  async update(id: string, data: any) {
    await this.findOne(id);
    return this.prisma.document.update({ where: { id }, data });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.document.delete({ where: { id } });
    return { message: 'Document deleted' };
  }

  async createContract(data: any) {
    return this.prisma.contract.create({ data });
  }

  async getContracts(companyId?: string) {
    return this.prisma.contract.findMany({
      where: companyId ? { companyId } : {},
      orderBy: { createdAt: 'desc' },
    });
  }
}
