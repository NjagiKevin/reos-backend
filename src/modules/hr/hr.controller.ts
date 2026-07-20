import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HrService } from './hr.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('HR')
@Controller('hr')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class HrController {
  constructor(private hrService: HrService) {}

  @Post('employees')
  createEmployee(@Body() data: any) {
    return this.hrService.createEmployee(data);
  }

  @Get('employees')
  getEmployees(
    @Query() query: PaginationDto & { department?: string },
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.hrService.getEmployees(query, companyId);
  }

  @Get('employees/:id')
  getEmployee(@Param('id') id: string) {
    return this.hrService.getEmployee(id);
  }

  @Post('leave-requests')
  createLeaveRequest(@Body() data: any) {
    return this.hrService.createLeaveRequest(data);
  }

  @Get('leave-requests')
  getLeaveRequests(@Query('employeeId') employeeId?: string) {
    return this.hrService.getLeaveRequests(employeeId);
  }

  @Post('leave-requests/:id/approve')
  approveLeave(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.hrService.approveLeave(id, userId);
  }

  @Post('payroll')
  processPayroll(@Body() data: any) {
    return this.hrService.processPayroll(data);
  }

  @Get('payroll')
  getPayroll(@Query('employeeId') employeeId?: string) {
    return this.hrService.getPayrollRecords(employeeId);
  }

  @Post('attendance')
  recordAttendance(@Body() data: any) {
    return this.hrService.recordAttendance(data);
  }

  @Get('attendance/:employeeId')
  getAttendance(
    @Param('employeeId') employeeId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.hrService.getAttendance(employeeId, startDate, endDate);
  }
}
