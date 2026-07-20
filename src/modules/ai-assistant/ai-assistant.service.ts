import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { PrismaService } from '../../config/prisma.service';

@Injectable()
export class AiAssistantService {
  private mlBaseUrl: string;

  constructor(
    private prisma: PrismaService,
    private http: HttpService,
  ) {
    this.mlBaseUrl = process.env.REOS_ML_URL || 'http://localhost:8000/api/v1';
  }

  async chat(message: string, threadId = 'default'): Promise<{ response: string; threadId: string }> {
    try {
      const { data } = await this.http.axiosRef.post(`${this.mlBaseUrl}/chat`, {
        message,
        thread_id: threadId,
      });
      return { response: data.response, threadId: data.thread_id };
    } catch {
      return { response: 'Shamim is currently unavailable. Please ensure the ML service is running on port 8000.', threadId };
    }
  }

  async generateReport(type: string, parameters: any, userId: string, companyId?: string) {
    let content: any = {};

    try {
      const { data } = await this.http.axiosRef.post(`${this.mlBaseUrl}/reports/generate`, { type, parameters });
      content = data.data;
    } catch {
      content = { note: 'ML service unreachable — report saved locally' };
    }

    const report = await this.prisma.aiReport.create({
      data: { type, title: `${type} report`, parameters, content, generatedById: userId, companyId },
    });
    return report;
  }

  async getReports(companyId?: string) {
    return this.prisma.aiReport.findMany({
      where: companyId ? { companyId } : {},
      orderBy: { createdAt: 'desc' },
    });
  }

  async logQuery(query: string, response: any, userId: string, companyId?: string) {
    return this.prisma.aiQueryLog.create({
      data: { query, response, userId, companyId },
    });
  }

  async getQueryHistory(userId: string) {
    return this.prisma.aiQueryLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}
