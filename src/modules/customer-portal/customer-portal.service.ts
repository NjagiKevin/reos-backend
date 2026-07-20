import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';

@Injectable()
export class CustomerPortalService {
  constructor(private prisma: PrismaService) {}

  async getProfile(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, firstName: true, lastName: true, email: true, phone: true,
        avatar: true, role: true, createdAt: true,
      },
    });
  }

  async getProperties(userId: string) {
    return this.prisma.property.findMany({
      where: { ownerId: userId },
      include: {
        images: { where: { isPrimary: true }, take: 1 },
        leases: { include: { tenant: true } },
      },
    });
  }

  async getReservations(userId: string) {
    return this.prisma.propertyReservation.findMany({
      where: { userId },
      include: { property: { select: { id: true, name: true, address: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getBookings(userId: string) {
    return this.prisma.booking.findMany({
      where: { userId },
      include: { property: { select: { id: true, name: true, address: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getInvoices(userId: string) {
    return this.prisma.invoice.findMany({
      where: { userId },
      include: { payments: true },
      orderBy: { dueDate: 'desc' },
    });
  }

  async getPayments(userId: string) {
    return this.prisma.payment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getMaintenanceRequests(userId: string) {
    return this.prisma.maintenanceRequest.findMany({
      where: { requestedById: userId },
      include: { property: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getNotifications(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markNotificationRead(id: string, userId: string) {
    return this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true, readAt: new Date() },
    });
  }
}
