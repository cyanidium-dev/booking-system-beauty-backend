import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';

@Injectable()
export class LocationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, dto: CreateLocationDto) {
    return this.prisma.location.create({
      data: { tenantId, ...dto },
    });
  }

  findAll(tenantId: string) {
    return this.prisma.location.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async update(tenantId: string, locationId: string, dto: UpdateLocationDto) {
    const updated = await this.prisma.location.updateMany({
      where: { id: locationId, tenantId },
      data: dto,
    });
    if (updated.count === 0) return null;

    return this.prisma.location.findUnique({ where: { id: locationId } });
  }

  async deactivate(tenantId: string, locationId: string) {
    const updated = await this.prisma.location.updateMany({
      where: { id: locationId, tenantId },
      data: { isActive: false },
    });
    if (updated.count === 0) return null;

    return this.prisma.location.findUnique({ where: { id: locationId } });
  }
}
