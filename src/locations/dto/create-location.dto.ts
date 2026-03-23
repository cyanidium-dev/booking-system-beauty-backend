import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateLocationDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsString()
  timezone!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  addressLine?: string;
}
