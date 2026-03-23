import { Injectable, NotFoundException } from '@nestjs/common';
import { AuthorizationPolicy } from '../common/authorization.policy';
import { TenantOwnershipPolicy } from '../common/tenant-ownership.policy';
import { CreateServiceDto } from './dto/create-service.dto';
import { ServicesRepository } from './services.repository';
import { UpdateServiceDto } from './dto/update-service.dto';

@Injectable()
export class ServicesService {
  constructor(
    private readonly servicesRepository: ServicesRepository,
    private readonly authorizationPolicy: AuthorizationPolicy,
    private readonly tenantOwnershipPolicy: TenantOwnershipPolicy,
  ) {}

  async create(tenantId: string, dto: CreateServiceDto) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    if (dto.locationId) {
      // Critical tenant-safety check: optional location reference must stay inside tenant boundary.
      await this.tenantOwnershipPolicy.assertLocationBelongsToTenant(tenantId, dto.locationId);
    }
    return this.servicesRepository.create(tenantId, dto);
  }

  list(tenantId: string) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    return this.servicesRepository.findAll(tenantId);
  }

  async update(tenantId: string, serviceId: string, dto: UpdateServiceDto) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    if (dto.locationId) {
      await this.tenantOwnershipPolicy.assertLocationBelongsToTenant(tenantId, dto.locationId);
    }

    const updated = await this.servicesRepository.update(tenantId, serviceId, dto);
    if (!updated) {
      throw new NotFoundException('Service not found');
    }
    // TODO(audit): write audit log for service update.
    return updated;
  }

  async deactivate(tenantId: string, serviceId: string) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    const updated = await this.servicesRepository.deactivate(tenantId, serviceId);
    if (!updated) {
      throw new NotFoundException('Service not found');
    }
    // TODO(audit): write audit log for service deactivation.
    return updated;
  }
}
