import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { BookingStatus, HoldStatus, Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { AuthorizationPolicy } from '../common/authorization.policy';
import { runWithSerializableRetry } from '../common/prisma-transaction-retry.helper';
import { TenantOwnershipPolicy } from '../common/tenant-ownership.policy';
import { PrismaService } from '../prisma/prisma.service';
import { AvailabilityService } from './availability.service';
import { HoldClaimFailedError, HoldSlotConflictError } from './domain/booking-errors';
import { AvailabilityQueryDto } from './dto/availability-query.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateHoldDto } from './dto/create-hold.dto';

const BOOKING_HOLD_QUEUE = 'booking-hold-expiration';

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly authorizationPolicy: AuthorizationPolicy,
    private readonly tenantOwnershipPolicy: TenantOwnershipPolicy,
    private readonly availabilityService: AvailabilityService,
    @InjectQueue(BOOKING_HOLD_QUEUE) private readonly holdQueue: Queue,
  ) {}

  availability(tenantId: string, dto: AvailabilityQueryDto) {
    this.authorizationPolicy.assertCanManageBookings(tenantId);
    return this.availabilityService.getAvailability(tenantId, dto);
  }

  async createHold(tenantId: string, dto: CreateHoldDto) {
    this.authorizationPolicy.assertCanManageBookings(tenantId);
    const [location, staff, service] = await Promise.all([
      this.tenantOwnershipPolicy.assertLocationBelongsToTenant(tenantId, dto.locationId),
      this.tenantOwnershipPolicy.assertStaffBelongsToTenant(tenantId, dto.staffId),
      this.tenantOwnershipPolicy.assertServiceBelongsToTenant(tenantId, dto.serviceId),
    ]);
    await this.tenantOwnershipPolicy.assertCustomerBelongsToTenant(tenantId, dto.customerId);

    // Critical tenant-safety checks across related entities.
    this.tenantOwnershipPolicy.assertStaffAssignedToLocation(staff.locationId, location.id);
    this.tenantOwnershipPolicy.assertServiceCanBeBookedAtLocation(service.locationId, location.id);
    // Explicit business rule: staff can be booked only for services they provide.
    await this.tenantOwnershipPolicy.assertStaffProvidesService(tenantId, dto.staffId, dto.serviceId);
    if (!service.isActive) throw new NotFoundException('Service not found');

    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);

    const slots = await this.availabilityService.getAvailability(tenantId, {
      locationId: dto.locationId,
      staffId: dto.staffId,
      serviceId: dto.serviceId,
      date: startsAt.toISOString(),
      stepMinutes: service.durationMinutes,
    });
    const isAvailable = slots.some((slot) => slot.getTime() === startsAt.getTime());
    if (!isAvailable) throw new BadRequestException('Selected slot is not available');

    const expiresAt = new Date(Date.now() + 10 * 60_000);
    const hold = await this.prisma.bookingHold.create({
      data: {
        tenantId,
        locationId: dto.locationId,
        staffId: dto.staffId,
        serviceId: dto.serviceId,
        customerId: dto.customerId,
        startsAt,
        endsAt,
        expiresAt,
      },
    });

    await this.holdQueue.add(
      'expire-hold',
      { tenantId, holdId: hold.id },
      { delay: Math.max(0, expiresAt.getTime() - Date.now()), removeOnComplete: true },
    );

    return hold;
  }

  async confirmFromHold(tenantId: string, holdId: string) {
    this.authorizationPolicy.assertCanManageBookings(tenantId);
    try {
      return await runWithSerializableRetry(
        () =>
          this.prisma.$transaction(
            async (tx) => {
        const existingHold = await tx.bookingHold.findFirst({
          where: { id: holdId, tenantId },
        });
        if (!existingHold) {
          throw new NotFoundException('Hold not found');
        }

        // Idempotency: repeated confirm returns the already created booking if it exists.
        if (existingHold.status === HoldStatus.CONFIRMED) {
          const existingBooking = await tx.booking.findFirst({
            where: {
              tenantId,
              locationId: existingHold.locationId,
              staffId: existingHold.staffId,
              serviceId: existingHold.serviceId,
              customerId: existingHold.customerId,
              startsAt: existingHold.startsAt,
              endsAt: existingHold.endsAt,
              status: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
            },
            orderBy: { createdAt: 'asc' },
          });
          if (existingBooking) {
            return existingBooking;
          }
          throw new HoldClaimFailedError();
        }

        const now = new Date();

        // Atomic CAS: claim hold only when it is still ACTIVE and not expired.
        const claimResult = await tx.bookingHold.updateMany({
          where: {
            id: holdId,
            tenantId,
            status: HoldStatus.ACTIVE,
            expiresAt: { gt: now },
          },
          data: { status: HoldStatus.CONFIRMED },
        });
        if (claimResult.count !== 1) {
          throw new HoldClaimFailedError();
        }

        const claimedHold = await tx.bookingHold.findUnique({ where: { id: holdId } });
        if (!claimedHold) {
          throw new HoldClaimFailedError();
        }

        // Re-validate tenant ownership inside transaction to prevent stale/cross-tenant linkage.
        const [location, staff, service] = await Promise.all([
          this.tenantOwnershipPolicy.assertLocationBelongsToTenant(
            tenantId,
            claimedHold.locationId,
            tx,
          ),
          this.tenantOwnershipPolicy.assertStaffBelongsToTenant(tenantId, claimedHold.staffId, tx),
          this.tenantOwnershipPolicy.assertServiceBelongsToTenant(tenantId, claimedHold.serviceId, tx),
        ]);
        await this.tenantOwnershipPolicy.assertCustomerBelongsToTenant(
          tenantId,
          claimedHold.customerId,
          tx,
        );
        this.tenantOwnershipPolicy.assertStaffAssignedToLocation(staff.locationId, location.id);
        this.tenantOwnershipPolicy.assertServiceCanBeBookedAtLocation(service.locationId, location.id);
        await this.tenantOwnershipPolicy.assertStaffProvidesService(
          tenantId,
          claimedHold.staffId,
          claimedHold.serviceId,
          tx,
        );

        const [conflictingBooking, conflictingActiveHold] = await Promise.all([
          tx.booking.findFirst({
            where: {
              tenantId,
              staffId: claimedHold.staffId,
              status: { in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED] },
              startsAt: { lt: claimedHold.endsAt },
              endsAt: { gt: claimedHold.startsAt },
            },
          }),
          tx.bookingHold.findFirst({
            where: {
              tenantId,
              id: { not: claimedHold.id },
              staffId: claimedHold.staffId,
              status: HoldStatus.ACTIVE,
              expiresAt: { gt: now },
              startsAt: { lt: claimedHold.endsAt },
              endsAt: { gt: claimedHold.startsAt },
            },
          }),
        ]);

        if (conflictingBooking || conflictingActiveHold) {
          throw new HoldSlotConflictError();
        }

        // Database-level overlap protection is enforced by EXCLUDE constraint in SQL migration.
        const booking = await tx.booking.create({
          data: {
            tenantId: claimedHold.tenantId,
            locationId: claimedHold.locationId,
            staffId: claimedHold.staffId,
            serviceId: claimedHold.serviceId,
            customerId: claimedHold.customerId,
            startsAt: claimedHold.startsAt,
            endsAt: claimedHold.endsAt,
            status: BookingStatus.CONFIRMED,
          },
        });

        return booking;
            },
            {
              isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
            },
          ),
        {
          operationName: `confirmFromHold(${holdId})`,
          maxAttempts: 3,
          baseDelayMs: 40,
          logger: this.logger,
        },
      );
    } catch (error: unknown) {
      if (this.isBookingOverlapConstraintError(error)) {
        throw new HoldSlotConflictError();
      }
      throw error;
    }
  }

  async cancel(tenantId: string, bookingId: string, dto: CancelBookingDto) {
    this.authorizationPolicy.assertCanManageBookings(tenantId);
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, tenantId },
    });
    if (!booking) throw new NotFoundException('Booking not found');

    return this.prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: BookingStatus.CANCELLED,
        cancellationReason: dto.reason,
      },
    });
  }

  async expireHold(tenantId: string, holdId: string): Promise<void> {
    await this.prisma.bookingHold.updateMany({
      where: {
        id: holdId,
        tenantId,
        status: HoldStatus.ACTIVE,
        expiresAt: { lte: new Date() },
      },
      data: { status: HoldStatus.EXPIRED },
    });
  }

  private isBookingOverlapConstraintError(error: unknown): boolean {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
      return false;
    }

    const metaText = JSON.stringify(error.meta ?? {});
    return (
      error.code === 'P2004' &&
      (metaText.includes('booking_staff_time_no_overlap') ||
        metaText.includes('exclusion') ||
        metaText.includes('23P01'))
    );
  }
}
