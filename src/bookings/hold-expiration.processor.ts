import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { BookingsService } from './bookings.service';

const BOOKING_HOLD_QUEUE = 'booking-hold-expiration';

@Processor(BOOKING_HOLD_QUEUE)
export class HoldExpirationProcessor extends WorkerHost {
  constructor(private readonly bookingsService: BookingsService) {
    super();
  }

  async process(job: Job<{ tenantId: string; holdId: string }>): Promise<void> {
    await this.bookingsService.expireHold(job.data.tenantId, job.data.holdId);
  }
}
