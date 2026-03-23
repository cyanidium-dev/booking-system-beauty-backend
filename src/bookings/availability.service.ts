import { BadRequestException, Injectable } from '@nestjs/common';
import { BookingStatus, HoldStatus } from '@prisma/client';
import { DateTime } from 'luxon';
import { PrismaService } from '../prisma/prisma.service';
import { timeRangeOverlaps } from './domain/booking-policy';
import { AvailabilityQueryDto } from './dto/availability-query.dto';

@Injectable()
export class AvailabilityService {
  constructor(private readonly prisma: PrismaService) {}

  async getAvailability(tenantId: string, dto: AvailabilityQueryDto): Promise<Date[]> {
    const [service, location, staff] = await Promise.all([
      this.prisma.service.findFirst({
        where: { tenantId, id: dto.serviceId, isActive: true },
      }),
      this.prisma.location.findFirst({
        where: { tenantId, id: dto.locationId, isActive: true },
      }),
      this.prisma.staff.findFirst({
        where: { tenantId, id: dto.staffId, isActive: true },
      }),
    ]);
    if (!service || !location || !staff) return [];
    if (staff.locationId !== location.id) return [];

    const zone = location.timezone;
    const localDate = this.parseLocalDate(dto.date, zone);

    // Timezone-sensitive flow:
    // 1) treat input as location-local business date
    // 2) build local day window and local schedule slots
    // 3) convert each local timestamp to UTC only for DB comparisons/output
    const dayStartLocal = localDate.startOf('day');
    const dayEndLocal = dayStartLocal.plus({ days: 1 });
    const dayStartUtc = dayStartLocal.toUTC().toJSDate();
    const dayEndUtc = dayEndLocal.toUTC().toJSDate();
    const dayOfWeek = dayStartLocal.weekday % 7;

    const workingHours = await this.prisma.workingHours.findMany({
      where: { tenantId, staffId: dto.staffId, dayOfWeek, isActive: true },
    });
    if (!workingHours.length) return [];

    const [bookings, holds, timeOff] = await Promise.all([
      this.prisma.booking.findMany({
        where: {
          tenantId,
          staffId: dto.staffId,
          status: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
          startsAt: { lt: dayEndUtc },
          endsAt: { gt: dayStartUtc },
        },
      }),
      this.prisma.bookingHold.findMany({
        where: {
          tenantId,
          staffId: dto.staffId,
          status: HoldStatus.ACTIVE,
          expiresAt: { gt: new Date() },
          startsAt: { lt: dayEndUtc },
          endsAt: { gt: dayStartUtc },
        },
      }),
      this.prisma.timeOff.findMany({
        where: {
          tenantId,
          staffId: dto.staffId,
          startsAt: { lt: dayEndUtc },
          endsAt: { gt: dayStartUtc },
        },
      }),
    ]);

    const slots: Date[] = [];
    for (const wh of workingHours) {
      const [startHour, startMinute] = wh.startTime.split(':').map(Number);
      const [endHour, endMinute] = wh.endTime.split(':').map(Number);
      const windowStartLocal = dayStartLocal.set({
        hour: startHour,
        minute: startMinute,
        second: 0,
        millisecond: 0,
      });
      const windowEndLocal = dayStartLocal.set({
        hour: endHour,
        minute: endMinute,
        second: 0,
        millisecond: 0,
      });

      for (
        let slotStartLocal = windowStartLocal;
        slotStartLocal.plus({ minutes: service.durationMinutes }) <= windowEndLocal;
        slotStartLocal = slotStartLocal.plus({ minutes: dto.stepMinutes })
      ) {
        const slotStartUtc = slotStartLocal.toUTC().toJSDate();
        const slotEndUtc = slotStartLocal.plus({ minutes: service.durationMinutes }).toUTC().toJSDate();

        const blockedByBooking = bookings.some((b) =>
          timeRangeOverlaps(slotStartUtc, slotEndUtc, b.startsAt, b.endsAt),
        );
        const blockedByHold = holds.some((h) =>
          timeRangeOverlaps(slotStartUtc, slotEndUtc, h.startsAt, h.endsAt),
        );
        const blockedByTimeOff = timeOff.some((t) =>
          timeRangeOverlaps(slotStartUtc, slotEndUtc, t.startsAt, t.endsAt),
        );
        if (!blockedByBooking && !blockedByHold && !blockedByTimeOff) {
          slots.push(slotStartUtc);
        }
      }
    }

    return slots;
  }

  private parseLocalDate(input: string, zone: string): DateTime {
    const plainDate = /^\d{4}-\d{2}-\d{2}$/;
    if (plainDate.test(input)) {
      const [year, month, day] = input.split('-').map(Number);
      const dt = DateTime.fromObject({ year, month, day }, { zone });
      if (!dt.isValid) {
        throw new BadRequestException('Invalid date');
      }
      return dt;
    }

    const dt = DateTime.fromISO(input, { zone });
    if (!dt.isValid) {
      throw new BadRequestException('Invalid date');
    }
    return dt;
  }
}
