import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';

@Injectable()
export class StaffRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, dto: CreateStaffDto) {
    return this.prisma.staff.create({
      data: {
        tenantId,
        ...dto,
      },
    });
  }

  findAll(tenantId: string) {
    return this.prisma.staff.findMany({
      where: { tenantId },
      include: { location: true, staffServices: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async update(tenantId: string, staffId: string, dto: UpdateStaffDto) {
    const updated = await this.prisma.staff.updateMany({
      where: { id: staffId, tenantId },
      data: dto,
    });
    if (updated.count === 0) return null;

    return this.prisma.staff.findUnique({
      where: { id: staffId },
      include: { location: true, staffServices: true },
    });
  }

  async deactivate(tenantId: string, staffId: string) {
    const updated = await this.prisma.staff.updateMany({
      where: { id: staffId, tenantId },
      data: { isActive: false },
    });
    if (updated.count === 0) return null;

    return this.prisma.staff.findUnique({
      where: { id: staffId },
      include: { location: true, staffServices: true },
    });
  }
}
