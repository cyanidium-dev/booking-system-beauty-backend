import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../common/auth-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AvailabilityQueryDto } from './dto/availability-query.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateHoldDto } from './dto/create-hold.dto';
import { BookingsService } from './bookings.service';

@ApiTags('bookings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles(UserRole.TENANT_ADMIN, UserRole.MANAGER)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Get('availability')
  availability(@CurrentUser() user: AuthUser, @Query() dto: AvailabilityQueryDto) {
    return this.bookingsService.availability(user.tenantId, dto);
  }

  @Post('holds')
  createHold(@CurrentUser() user: AuthUser, @Body() dto: CreateHoldDto) {
    return this.bookingsService.createHold(user.tenantId, dto);
  }

  @Post('holds/:holdId/confirm')
  confirm(@CurrentUser() user: AuthUser, @Param('holdId') holdId: string) {
    return this.bookingsService.confirmFromHold(user.tenantId, holdId);
  }

  @Patch(':bookingId/cancel')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('bookingId') bookingId: string,
    @Body() dto: CancelBookingDto,
  ) {
    return this.bookingsService.cancel(user.tenantId, bookingId, dto);
  }
}
