import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

@Injectable()
export class ServicesRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tenantId: string, dto: CreateServiceDto) {
    return this.prisma.service.create({
      data: {
        tenantId,
        ...dto,
      },
    });
  }

  findAll(tenantId: string) {
    return this.prisma.service.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async update(tenantId: string, serviceId: string, dto: UpdateServiceDto) {
    const updated = await this.prisma.service.updateMany({
      where: { id: serviceId, tenantId },
      data: dto,
    });
    if (updated.count === 0) return null;

    return this.prisma.service.findUnique({ where: { id: serviceId } });
  }

  async deactivate(tenantId: string, serviceId: string) {
    const updated = await this.prisma.service.updateMany({
      where: { id: serviceId, tenantId },
      data: { isActive: false },
    });
    if (updated.count === 0) return null;

    return this.prisma.service.findUnique({ where: { id: serviceId } });
  }
}
