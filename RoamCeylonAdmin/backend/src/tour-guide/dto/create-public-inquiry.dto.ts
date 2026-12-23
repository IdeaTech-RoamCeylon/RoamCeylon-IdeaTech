import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsEmail,
  IsDateString,
  Min,
} from 'class-validator';

export class CreatePublicInquiryDto {
  @IsString()
  @IsNotEmpty()
  packageId: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsDateString()
  date: string;

  @IsNumber()
  @Min(1)
  numberOfPeople: number;

  @IsString()
  @IsNotEmpty()
  guestName: string;

  @IsEmail()
  guestEmail: string;

  @IsOptional()
  @IsString()
  message?: string;

  @IsOptional()
  @IsString()
  guestAvatar?: string;

  @IsOptional()
  @IsString()
  customerPhone?: string;

  @IsOptional()
  @IsString()
  pickupLocation?: string;

  @IsOptional()
  @IsString()
  specialRequests?: string;
}
