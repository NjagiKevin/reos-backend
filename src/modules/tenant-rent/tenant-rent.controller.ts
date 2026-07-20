import {
  Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TenantRentService } from './tenant-rent.service';
import { CreateTenantDto, CreateLeaseDto, CreateInvoiceDto, RecordPaymentDto, LeasesQueryDto } from './dto/tenant-rent.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('Tenant & Rent')
@Controller('tenants')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class TenantRentController {
  constructor(private tenantRentService: TenantRentService) {}

  @Post()
  @ApiOperation({ summary: 'Create a tenant' })
  create(@Body() dto: CreateTenantDto, @CurrentUser() user: any) {
    return this.tenantRentService.createTenant(dto, user.id, user.companyId);
  }

  @Get()
  @ApiOperation({ summary: 'List tenants' })
  findAll(
    @Query() query: PaginationDto & { status?: string },
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.tenantRentService.getTenants(query, companyId);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get rent statistics' })
  getStats(@CurrentUser('companyId') companyId: string) {
    return this.tenantRentService.getRentStats(companyId);
  }

  @Post('leases')
  @ApiOperation({ summary: 'Create a lease' })
  createLease(@Body() dto: CreateLeaseDto) {
    return this.tenantRentService.createLease(dto);
  }

  @Get('leases')
  @ApiOperation({ summary: 'List leases' })
  getLeases(
    @Query() query: LeasesQueryDto,
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.tenantRentService.getLeases(query, companyId);
  }

  @Get('leases/:id')
  @ApiOperation({ summary: 'Get lease by ID' })
  getLease(@Param('id') id: string) {
    return this.tenantRentService.getLease(id);
  }

  @Post('leases/:id/terminate')
  @ApiOperation({ summary: 'Terminate lease' })
  terminateLease(@Param('id') id: string) {
    return this.tenantRentService.terminateLease(id);
  }

  @Post('invoices')
  @ApiOperation({ summary: 'Create invoice' })
  createInvoice(@Body() dto: CreateInvoiceDto, @CurrentUser('id') userId: string) {
    return this.tenantRentService.createInvoice(dto, userId);
  }

  @Get('invoices')
  @ApiOperation({ summary: 'List invoices' })
  getInvoices(
    @Query() query: PaginationDto & { status?: string; leaseId?: string },
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.tenantRentService.getInvoices(query, companyId);
  }

  @Get('invoices/outstanding')
  @ApiOperation({ summary: 'Get outstanding/overdue invoices' })
  getOutstanding(@CurrentUser('companyId') companyId: string) {
    return this.tenantRentService.getOutstandingInvoices(companyId);
  }

  @Post('payments')
  @ApiOperation({ summary: 'Record payment' })
  recordPayment(@Body() dto: RecordPaymentDto, @CurrentUser('id') userId: string) {
    return this.tenantRentService.recordPayment(dto, userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get tenant by ID' })
  findOne(@Param('id') id: string) {
    return this.tenantRentService.getTenant(id);
  }
}
