import { Injectable, BadRequestException } from '@nestjs/common';
import * as path from 'path';
import * as fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class MediaService {
  private uploadDir = path.join(process.cwd(), 'uploads');

  constructor() {
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  async uploadFile(file: Express.Multer.File, folder: string = 'general') {
    if (!file) throw new BadRequestException('No file provided');

    const ext = path.extname(file.originalname);
    const filename = `${uuidv4()}${ext}`;
    const subfolder = path.join(this.uploadDir, folder);
    if (!fs.existsSync(subfolder)) fs.mkdirSync(subfolder, { recursive: true });

    const filepath = path.join(subfolder, filename);
    fs.writeFileSync(filepath, file.buffer);

    return {
      filename,
      originalName: file.originalname,
      url: `/uploads/${folder}/${filename}`,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  async uploadMultiple(files: Express.Multer.File[], folder: string = 'general') {
    return Promise.all(files.map((file) => this.uploadFile(file, folder)));
  }

  async deleteFile(url: string) {
    const filepath = path.join(process.cwd(), url);
    if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath);
    }
    return { message: 'File deleted' };
  }
}
