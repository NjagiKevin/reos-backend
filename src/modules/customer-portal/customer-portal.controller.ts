import { Controller, Get, Post, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CustomerPortalService } from './customer-portal.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Customer Portal')
@Controller('portal')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class CustomerPortalController {
  constructor(private portalService: CustomerPortalService) {}

  @Get('profile')
  getProfile(@CurrentUser('id') userId: string) {
    return this.portalService.getProfile(userId);
  }

  @Get('properties')
  getProperties(@CurrentUser('id') userId: string) {
    return this.portalService.getProperties(userId);
  }

  @Get('reservations')
  getReservations(@CurrentUser('id') userId: string) {
    return this.portalService.getReservations(userId);
  }

  @Get('bookings')
  getBookings(@CurrentUser('id') userId: string) {
    return this.portalService.getBookings(userId);
  }

  @Get('invoices')
  getInvoices(@CurrentUser('id') userId: string) {
    return this.portalService.getInvoices(userId);
  }

  @Get('payments')
  getPayments(@CurrentUser('id') userId: string) {
    return this.portalService.getPayments(userId);
  }

  @Get('maintenance')
  getMaintenance(@CurrentUser('id') userId: string) {
    return this.portalService.getMaintenanceRequests(userId);
  }

  @Get('notifications')
  getNotifications(@CurrentUser('id') userId: string) {
    return this.portalService.getNotifications(userId);
  }

  @Post('notifications/:id/read')
  markRead(@Param('id') id: string, @CurrentUser('id') userId: string) {
    return this.portalService.markNotificationRead(id, userId);
  }
}
