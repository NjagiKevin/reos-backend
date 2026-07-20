import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  async create(data: { userId: string; type: any; title: string; message?: string; data?: any }) {
    return this.prisma.notification.create({ data });
  }

  async bulkCreate(notifications: { userId: string; type: any; title: string; message?: string; data?: any }[]) {
    await this.prisma.notification.createMany({ data: notifications });
    return { count: notifications.length };
  }

  async getUserNotifications(userId: string, query: PaginationDto) {
    const { page, limit } = query;
    const where = { userId };

    const [data, total] = await Promise.all([
      this.prisma.notification.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async markAsRead(id: string, userId: string) {
    return this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async markAllAsRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async getUnreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, isRead: false } });
  }

  async deleteNotification(id: string, userId: string) {
    return this.prisma.notification.deleteMany({ where: { id, userId } });
  }
}
