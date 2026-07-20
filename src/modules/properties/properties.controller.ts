import {
  Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PropertiesService } from './properties.service';
import { CreatePropertyDto, UpdatePropertyDto, PropertyFilterDto } from './dto/property.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Properties')
@Controller('properties')
export class PropertiesController {
  constructor(private propertiesService: PropertiesService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a property' })
  create(@Body() dto: CreatePropertyDto, @CurrentUser() user: any) {
    return this.propertiesService.create(dto, user.companyId);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'List all properties' })
  findAll(
    @Query() pagination: PaginationDto,
    @Query() filters: PropertyFilterDto,
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.propertiesService.findAll(pagination, filters, companyId);
  }

  @Public()
  @Get('stats')
  @ApiOperation({ summary: 'Get property statistics' })
  getStats(@CurrentUser('companyId') companyId: string) {
    return this.propertiesService.getStats(companyId);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get property by ID' })
  findOne(@Param('id') id: string) {
    return this.propertiesService.findOne(id);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update property' })
  update(@Param('id') id: string, @Body() dto: UpdatePropertyDto) {
    return this.propertiesService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete property' })
  remove(@Param('id') id: string) {
    return this.propertiesService.remove(id);
  }

  @Post(':id/images')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add property image' })
  addImage(
    @Param('id') id: string,
    @Body('url') url: string,
    @Body('isPrimary') isPrimary?: boolean,
    @Body('alt') alt?: string,
  ) {
    return this.propertiesService.addImage(id, url, isPrimary, alt);
  }

  @Delete('images/:imageId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove property image' })
  removeImage(@Param('imageId') id: string) {
    return this.propertiesService.removeImage(id);
  }

  @Get(':id/units')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get property units' })
  getUnits(@Param('id') id: string) {
    return this.propertiesService.getUnits(id);
  }

  @Post(':id/units')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create property unit' })
  createUnit(@Param('id') id: string, @Body() data: any) {
    return this.propertiesService.createUnit(id, data);
  }

  @Put('units/:unitId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update property unit' })
  updateUnit(@Param('unitId') id: string, @Body() data: any) {
    return this.propertiesService.updateUnit(id, data);
  }
}
