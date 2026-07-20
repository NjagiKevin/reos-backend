import { IsString, IsOptional, IsEnum, IsBoolean, IsArray, IsInt, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PropertyType, PropertyStatus, PropertyCategory, UnitType } from '@prisma/client';

export class CreatePropertyDto {
  @ApiProperty() @IsString() name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiProperty({ enum: PropertyType }) @IsEnum(PropertyType) type: PropertyType;
  @ApiPropertyOptional({ enum: PropertyCategory }) @IsOptional() @IsEnum(PropertyCategory) category?: PropertyCategory;
  @ApiPropertyOptional({ enum: PropertyStatus }) @IsOptional() @IsEnum(PropertyStatus) status?: PropertyStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() state?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() country?: string;
  @ApiPropertyOptional() @IsOptional() latitude?: number;
  @ApiPropertyOptional() @IsOptional() longitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() bedrooms?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() bathrooms?: number;
  @ApiPropertyOptional() @IsOptional() floorArea?: number;
  @ApiPropertyOptional() @IsOptional() landArea?: number;
  @ApiPropertyOptional() @IsOptional() @IsEnum(UnitType) unitType?: UnitType;
  @ApiPropertyOptional() @IsOptional() price?: number;
  @ApiPropertyOptional() @IsOptional() rentalPrice?: number;
  @ApiPropertyOptional() @IsOptional() depositAmount?: number;
  @ApiPropertyOptional() @IsOptional() serviceCharge?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() ownerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsArray() amenities?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPublished?: boolean;
}

export class UpdatePropertyDto {
  @ApiPropertyOptional() @IsOptional() @IsString() name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional({ enum: PropertyType }) @IsOptional() @IsEnum(PropertyType) type?: PropertyType;
  @ApiPropertyOptional({ enum: PropertyStatus }) @IsOptional() @IsEnum(PropertyStatus) status?: PropertyStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() city?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() bedrooms?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() bathrooms?: number;
  @ApiPropertyOptional() @IsOptional() floorArea?: number;
  @ApiPropertyOptional() @IsOptional() landArea?: number;
  @ApiPropertyOptional() @IsOptional() price?: number;
  @ApiPropertyOptional() @IsOptional() rentalPrice?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPublished?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() ownerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() amenities?: string[];
}

export class PropertyFilterDto {
  @ApiPropertyOptional({ enum: PropertyType }) @IsOptional() @IsEnum(PropertyType) type?: PropertyType;
  @ApiPropertyOptional({ enum: PropertyStatus }) @IsOptional() @IsEnum(PropertyStatus) status?: PropertyStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() query?: string;
  @ApiPropertyOptional() @IsOptional() minPrice?: number;
  @ApiPropertyOptional() @IsOptional() maxPrice?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() bedrooms?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() ownerId?: string;
}
