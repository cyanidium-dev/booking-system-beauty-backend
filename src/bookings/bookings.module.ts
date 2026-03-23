import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { BookingsController } from './bookings.controller';
import { AvailabilityService } from './availability.service';
import { BookingsService } from './bookings.service';
import { HoldExpirationProcessor } from './hold-expiration.processor';

const BOOKING_HOLD_QUEUE = 'booking-hold-expiration';

@Module({
  imports: [
    BullModule.registerQueue({
      name: BOOKING_HOLD_QUEUE,
    }),
  ],
  controllers: [BookingsController],
  providers: [BookingsService, AvailabilityService, HoldExpirationProcessor],
})
export class BookingsModule {}
