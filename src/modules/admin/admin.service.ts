import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../config/prisma.service';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  async createUser(data: any, createdById: string) {
    const existing = await this.prisma.user.findUnique({ where: { email: data.email } });
    if (existing) throw new ConflictException('Email already registered');

    const passwordHash = await bcrypt.hash(data.password || 'Default@123', 12);
    return this.prisma.user.create({
      data: {
        ...data,
        passwordHash,
        createdById,
        isEmailVerified: true,
      },
      select: { id: true, email: true, firstName: true, lastName: true, role: true, status: true, createdAt: true },
    });
  }

  async getUsers(query: PaginationDto & { role?: string; status?: string }, companyId?: string) {
    const { page, limit, role, status } = query;
    const where: any = { companyId };
    if (role) where.role = role;
    if (status) where.status = status;

    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        select: { id: true, email: true, firstName: true, lastName: true, role: true, status: true, avatar: true, lastLoginAt: true, createdAt: true },
      }),
      this.prisma.user.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async updateUser(id: string, data: any) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return this.prisma.user.update({ where: { id }, data });
  }

  async createRole(data: { name: string; description?: string; permissions?: string[] }) {
    const role = await this.prisma.role.create({
      data: { name: data.name, description: data.description },
    });

    if (data.permissions?.length) {
      const perms = await this.prisma.permission.findMany({
        where: { code: { in: data.permissions } },
      });
      await this.prisma.rolePermission.createMany({
        data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
      });
    }
    return role;
  }

  async getRoles() {
    return this.prisma.role.findMany({
      include: { permissions: { include: { permission: true } } },
    });
  }

  async createPermission(data: { code: string; name: string; description?: string; module: string }) {
    return this.prisma.permission.create({ data });
  }

  async getPermissions() {
    return this.prisma.permission.findMany({ orderBy: { module: 'asc' } });
  }

  async getAuditLogs(query: PaginationDto & { action?: string; entity?: string }) {
    const { page, limit, action, entity } = query;
    const where: any = {};
    if (action) where.action = action;
    if (entity) where.entity = entity;

    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async getCompany(id: string) {
    return this.prisma.company.findUnique({ where: { id }, include: { branches: true, users: { take: 10 } } });
  }

  async updateCompany(id: string, data: any) {
    return this.prisma.company.update({ where: { id }, data });
  }

  async createBranch(data: any) {
    return this.prisma.branch.create({ data });
  }

  async getBranches(companyId: string) {
    return this.prisma.branch.findMany({ where: { companyId } });
  }

  async getSystemConfig(companyId?: string) {
    return this.prisma.systemConfig.findMany({
      where: companyId ? { companyId } : { companyId: null },
    });
  }

  async updateSystemConfig(key: string, value: any, companyId?: string) {
    return this.prisma.systemConfig.upsert({
      where: { companyId_key: { companyId: companyId || 'null', key } },
      update: { value },
      create: { companyId, key, value },
    });
  }
}
