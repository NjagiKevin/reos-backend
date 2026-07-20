import { IsString, IsOptional, IsEmail, IsEnum, IsInt, IsNumber, Min, Max, IsArray, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LeaseStatus, InvoiceStatus, PaymentMethod, UtilityType } from '@prisma/client';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class CreateTenantDto {
  @ApiProperty() @IsString() firstName: string;
  @ApiProperty() @IsString() lastName: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() idNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() emergencyContact?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}

export class CreateLeaseDto {
  @ApiProperty() @IsString() propertyId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() unitId?: string;
  @ApiProperty() @IsString() tenantId: string;
  @ApiProperty() @IsDateString() startDate: string;
  @ApiProperty() @IsDateString() endDate: string;
  @ApiProperty() @IsNumber() rentAmount: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() depositAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(31) rentDueDay?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() gracePeriod?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() terms?: string;
}

export class CreateInvoiceDto {
  @ApiPropertyOptional() @IsOptional() @IsString() leaseId?: string;
  @ApiProperty() @IsString() type: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiProperty() @IsNumber() amount: number;
  @ApiProperty() @IsDateString() dueDate: string;
  @ApiPropertyOptional() @IsOptional() items?: { description: string; quantity: number; unitPrice: number }[];
}

export class RecordPaymentDto {
  @ApiProperty() @IsString() invoiceId: string;
  @ApiProperty() @IsNumber() amount: number;
  @ApiProperty({ enum: PaymentMethod }) @IsEnum(PaymentMethod) method: PaymentMethod;
  @ApiPropertyOptional() @IsOptional() @IsString() reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() transactionCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}

export class LeasesQueryDto extends PaginationDto {
  @ApiPropertyOptional() @IsOptional() @IsString()
  status?: string;
}
