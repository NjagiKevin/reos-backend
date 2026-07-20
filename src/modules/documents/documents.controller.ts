import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DocumentsService } from './documents.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';

@ApiTags('Documents')
@Controller('documents')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DocumentsController {
  constructor(private documentsService: DocumentsService) {}

  @Post()
  create(@Body() data: any, @CurrentUser() user: any) {
    return this.documentsService.create(data, user.id, user.companyId);
  }

  @Get()
  findAll(
    @Query() query: PaginationDto & { type?: string; status?: string },
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.documentsService.findAll(query, companyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.documentsService.findOne(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() data: any) {
    return this.documentsService.update(id, data);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.documentsService.remove(id);
  }

  @Post('contracts')
  createContract(@Body() data: any) {
    return this.documentsService.createContract(data);
  }

  @Get('contracts')
  getContracts(@CurrentUser('companyId') companyId: string) {
    return this.documentsService.getContracts(companyId);
  }
}
