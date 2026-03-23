import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreateServiceDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  locationId?: string;

  @ApiProperty()
  @IsInt()
  @Min(5)
  durationMinutes!: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  priceMinor!: number;
}
