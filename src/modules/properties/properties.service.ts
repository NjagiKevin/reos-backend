import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { CreatePropertyDto, UpdatePropertyDto, PropertyFilterDto } from './dto/property.dto';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class PropertiesService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreatePropertyDto, companyId?: string) {
    return this.prisma.property.create({
      data: {
        ...dto,
        companyId,
        latitude: dto.latitude ? dto.latitude : undefined,
        longitude: dto.longitude ? dto.longitude : undefined,
        floorArea: dto.floorArea ? dto.floorArea : undefined,
        landArea: dto.landArea ? dto.landArea : undefined,
        price: dto.price ? dto.price : undefined,
        rentalPrice: dto.rentalPrice ? dto.rentalPrice : undefined,
        depositAmount: dto.depositAmount ? dto.depositAmount : undefined,
        serviceCharge: dto.serviceCharge ? dto.serviceCharge : undefined,
      },
    });
  }

  async findAll(
    pagination: PaginationDto,
    filters: PropertyFilterDto,
    companyId?: string,
  ) {
    const { page, limit } = pagination;
    const where: any = { companyId };

    if (filters.type) where.type = filters.type;
    if (filters.status) where.status = filters.status;
    if (filters.city) where.city = { contains: filters.city, mode: 'insensitive' };
    if (filters.bedrooms) where.bedrooms = filters.bedrooms;
    if (filters.ownerId) where.ownerId = filters.ownerId;
    if (filters.query) {
      where.OR = [
        { name: { contains: filters.query, mode: 'insensitive' } },
        { description: { contains: filters.query, mode: 'insensitive' } },
        { address: { contains: filters.query, mode: 'insensitive' } },
      ];
    }
    if (filters.minPrice || filters.maxPrice) {
      where.price = {};
      if (filters.minPrice) where.price.gte = filters.minPrice;
      if (filters.maxPrice) where.price.lte = filters.maxPrice;
    }

    const [data, total] = await Promise.all([
      this.prisma.property.findMany({
        where,
        ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: {
          images: { where: { isPrimary: true }, take: 1 },
          _count: { select: { units: true, leases: true } },
        },
      }),
      this.prisma.property.count({ where }),
    ]);

    return paginate(data, total, page!, limit!);
  }

  async findOne(id: string) {
    const property = await this.prisma.property.findUnique({
      where: { id },
      include: {
        images: { orderBy: { sortOrder: 'asc' } },
        documents: true,
        units: true,
        owner: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        manager: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    if (!property) throw new NotFoundException('Property not found');

    await this.prisma.property.update({
      where: { id },
      data: { viewCount: { increment: 1 } },
    });

    return property;
  }

  async update(id: string, dto: UpdatePropertyDto) {
    await this.findOne(id);
    return this.prisma.property.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.property.delete({ where: { id } });
    return { message: 'Property deleted successfully' };
  }

  async addImage(propertyId: string, url: string, isPrimary?: boolean, alt?: string) {
    if (isPrimary) {
      await this.prisma.propertyImage.updateMany({
        where: { propertyId, isPrimary: true },
        data: { isPrimary: false },
      });
    }
    return this.prisma.propertyImage.create({
      data: { propertyId, url, isPrimary: isPrimary || false, alt },
    });
  }

  async removeImage(id: string) {
    await this.prisma.propertyImage.delete({ where: { id } });
    return { message: 'Image removed' };
  }

  async getUnits(propertyId: string) {
    return this.prisma.propertyUnit.findMany({
      where: { propertyId },
      orderBy: { name: 'asc' },
    });
  }

  async createUnit(propertyId: string, data: any) {
    return this.prisma.propertyUnit.create({
      data: { ...data, propertyId },
    });
  }

  async updateUnit(id: string, data: any) {
    return this.prisma.propertyUnit.update({ where: { id }, data });
  }

  async getStats(companyId?: string) {
    const where = companyId ? { companyId } : {};
    const [total, byType, byStatus, totalValue] = await Promise.all([
      this.prisma.property.count({ where }),
      this.prisma.property.groupBy({ by: ['type'], where, _count: true }),
      this.prisma.property.groupBy({ by: ['status'], where, _count: true }),
      this.prisma.property.aggregate({ where: { ...where, price: { not: null } }, _sum: { price: true } }),
    ]);
    return { total, byType, byStatus, totalValue: totalValue._sum.price };
  }
}
