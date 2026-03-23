import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsUUID, Min } from 'class-validator';

export class AvailabilityQueryDto {
  @ApiProperty()
  @IsUUID()
  locationId!: string;

  @ApiProperty()
  @IsUUID()
  staffId!: string;

  @ApiProperty()
  @IsUUID()
  serviceId!: string;

  @ApiProperty()
  @IsDateString()
  date!: string;

  @ApiProperty({ default: 30 })
  @Type(() => Number)
  @IsInt()
  @Min(5)
  stepMinutes = 30;
}
