import {
  Controller, Post, Delete, UseInterceptors, UploadedFile, UploadedFiles, Body, UseGuards,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { MediaService } from './media.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Media')
@Controller('media')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class MediaController {
  constructor(private mediaService: MediaService) {}

  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a file' })
  @UseInterceptors(FileInterceptor('file'))
  uploadFile(@UploadedFile() file: Express.Multer.File, @Body('folder') folder?: string) {
    return this.mediaService.uploadFile(file, folder);
  }

  @Post('upload-multiple')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload multiple files' })
  @UseInterceptors(FilesInterceptor('files'))
  uploadMultiple(@UploadedFiles() files: Express.Multer.File[], @Body('folder') folder?: string) {
    return this.mediaService.uploadMultiple(files, folder);
  }

  @Delete('delete')
  @ApiOperation({ summary: 'Delete a file by URL' })
  deleteFile(@Body('url') url: string) {
    return this.mediaService.deleteFile(url);
  }
}
