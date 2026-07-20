import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.service';
import { paginate, getPaginationArgs } from '../../common/utils/pagination';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Injectable()
export class HrService {
  constructor(private prisma: PrismaService) {}

  async createEmployee(data: any) {
    return this.prisma.employee.create({ data });
  }

  async getEmployees(query: PaginationDto & { department?: string }, companyId?: string) {
    const { page, limit, department } = query;
    const where: any = { companyId };
    if (department) where.department = department;

    const [data, total] = await Promise.all([
      this.prisma.employee.findMany({
        where, ...getPaginationArgs(page, limit),
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } } },
      }),
      this.prisma.employee.count({ where }),
    ]);
    return paginate(data, total, page!, limit!);
  }

  async getEmployee(id: string) {
    return this.prisma.employee.findUnique({
      where: { id },
      include: { user: true, leaveRequests: true, payrollRecords: true },
    });
  }

  async createLeaveRequest(data: any) {
    return this.prisma.leaveRequest.create({ data });
  }

  async getLeaveRequests(employeeId?: string) {
    const where = employeeId ? { employeeId } : {};
    return this.prisma.leaveRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { employee: { include: { user: { select: { id: true, firstName: true, lastName: true } } } } },
    });
  }

  async approveLeave(id: string, approvedById: string) {
    return this.prisma.leaveRequest.update({
      where: { id },
      data: { status: 'APPROVED', approvedById, approvedAt: new Date() },
    });
  }

  async processPayroll(data: any) {
    return this.prisma.payroll.create({ data });
  }

  async getPayrollRecords(employeeId?: string) {
    const where = employeeId ? { employeeId } : {};
    return this.prisma.payroll.findMany({
      where,
      orderBy: { periodEnd: 'desc' },
      include: { employee: { include: { user: { select: { id: true, firstName: true, lastName: true } } } } },
    });
  }

  async recordAttendance(data: any) {
    return this.prisma.attendance.upsert({
      where: { employeeId_date: { employeeId: data.employeeId, date: new Date(data.date) } },
      update: data,
      create: data,
    });
  }

  async getAttendance(employeeId: string, startDate: string, endDate: string) {
    return this.prisma.attendance.findMany({
      where: {
        employeeId,
        date: { gte: new Date(startDate), lte: new Date(endDate) },
      },
      orderBy: { date: 'asc' },
    });
  }
}
