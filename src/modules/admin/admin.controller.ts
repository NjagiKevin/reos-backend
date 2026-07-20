import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN', 'ADMIN')
@ApiBearerAuth()
export class AdminController {
  constructor(private adminService: AdminService) {}

  @Post('users')
  @ApiOperation({ summary: 'Create user (admin)' })
  createUser(@Body() data: any, @CurrentUser('id') userId: string) {
    return this.adminService.createUser(data, userId);
  }

  @Get('users')
  @ApiOperation({ summary: 'List users' })
  getUsers(
    @Query() query: PaginationDto & { role?: string; status?: string },
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.adminService.getUsers(query, companyId);
  }

  @Put('users/:id')
  @ApiOperation({ summary: 'Update user' })
  updateUser(@Param('id') id: string, @Body() data: any) {
    return this.adminService.updateUser(id, data);
  }

  @Post('roles')
  @ApiOperation({ summary: 'Create role' })
  createRole(@Body() data: { name: string; description?: string; permissions?: string[] }) {
    return this.adminService.createRole(data);
  }

  @Get('roles')
  @ApiOperation({ summary: 'List roles' })
  getRoles() {
    return this.adminService.getRoles();
  }

  @Post('permissions')
  @ApiOperation({ summary: 'Create permission' })
  createPermission(@Body() data: { code: string; name: string; description?: string; module: string }) {
    return this.adminService.createPermission(data);
  }

  @Get('permissions')
  @ApiOperation({ summary: 'List permissions' })
  getPermissions() {
    return this.adminService.getPermissions();
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Get audit logs' })
  getAuditLogs(@Query() query: PaginationDto & { action?: string; entity?: string }) {
    return this.adminService.getAuditLogs(query);
  }

  @Get('companies/:id')
  @ApiOperation({ summary: 'Get company details' })
  getCompany(@Param('id') id: string) {
    return this.adminService.getCompany(id);
  }

  @Put('companies/:id')
  @ApiOperation({ summary: 'Update company' })
  updateCompany(@Param('id') id: string, @Body() data: any) {
    return this.adminService.updateCompany(id, data);
  }

  @Post('branches')
  @ApiOperation({ summary: 'Create branch' })
  createBranch(@Body() data: any) {
    return this.adminService.createBranch(data);
  }

  @Get('branches')
  @ApiOperation({ summary: 'List branches' })
  getBranches(@CurrentUser('companyId') companyId: string) {
    return this.adminService.getBranches(companyId);
  }

  @Get('config')
  @ApiOperation({ summary: 'Get system config' })
  getConfig(@CurrentUser('companyId') companyId: string) {
    return this.adminService.getSystemConfig(companyId);
  }

  @Put('config/:key')
  @ApiOperation({ summary: 'Update system config' })
  updateConfig(@Param('key') key: string, @Body('value') value: any, @CurrentUser('companyId') companyId: string) {
    return this.adminService.updateSystemConfig(key, value, companyId);
  }
}
