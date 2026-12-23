import { IsString, IsNotEmpty, IsOptional, IsIn } from 'class-validator';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
] as const;

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export class UploadImageDto {
  @IsString()
  @IsNotEmpty()
  base64: string;

  @IsOptional()
  @IsString()
  @IsIn([...ALLOWED_IMAGE_MIME_TYPES])
  mimeType?: string;
}
