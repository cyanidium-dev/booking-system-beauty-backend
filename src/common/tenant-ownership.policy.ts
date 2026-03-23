import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { InvalidStaffServiceCombinationError } from '../bookings/domain/booking-errors';

type DbClient = PrismaService | Prisma.TransactionClient | PrismaClient;

@Injectable()
export class TenantOwnershipPolicy {
  constructor(private readonly prisma: PrismaService) {}

  async assertLocationBelongsToTenant(tenantId: string, locationId: string, db?: DbClient) {
    const client = db ?? this.prisma;
    const location = await client.location.findFirst({
      where: { id: locationId, tenantId },
    });
    if (!location) {
      throw new NotFoundException('Location not found for tenant');
    }
    return location;
  }

  async assertStaffBelongsToTenant(tenantId: string, staffId: string, db?: DbClient) {
    const client = db ?? this.prisma;
    const staff = await client.staff.findFirst({
      where: { id: staffId, tenantId },
    });
    if (!staff) {
      throw new NotFoundException('Staff not found for tenant');
    }
    return staff;
  }

  async assertServiceBelongsToTenant(tenantId: string, serviceId: string, db?: DbClient) {
    const client = db ?? this.prisma;
    const service = await client.service.findFirst({
      where: { id: serviceId, tenantId },
    });
    if (!service) {
      throw new NotFoundException('Service not found for tenant');
    }
    return service;
  }

  async assertCustomerBelongsToTenant(tenantId: string, customerId: string, db?: DbClient) {
    const client = db ?? this.prisma;
    const customer = await client.customer.findFirst({
      where: { id: customerId, tenantId },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found for tenant');
    }
    return customer;
  }

  assertStaffAssignedToLocation(staffLocationId: string, locationId: string): void {
    if (staffLocationId !== locationId) {
      throw new BadRequestException('Staff does not belong to selected location');
    }
  }

  assertServiceCanBeBookedAtLocation(serviceLocationId: string | null, locationId: string): void {
    // Service can be global (null locationId) or bound to the requested location.
    if (serviceLocationId && serviceLocationId !== locationId) {
      throw new BadRequestException('Service is not available at selected location');
    }
  }

  async assertStaffProvidesService(
    tenantId: string,
    staffId: string,
    serviceId: string,
    db?: DbClient,
  ) {
    const client = db ?? this.prisma;
    const staffService = await client.staffService.findFirst({
      where: {
        tenantId,
        staffId,
        serviceId,
      },
    });
    if (!staffService) {
      throw new InvalidStaffServiceCombinationError();
    }
    return staffService;
  }
}

