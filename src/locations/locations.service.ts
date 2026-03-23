import { Injectable, NotFoundException } from '@nestjs/common';
import { AuthorizationPolicy } from '../common/authorization.policy';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { LocationsRepository } from './locations.repository';

@Injectable()
export class LocationsService {
  constructor(
    private readonly locationsRepository: LocationsRepository,
    private readonly authorizationPolicy: AuthorizationPolicy,
  ) {}

  create(tenantId: string, dto: CreateLocationDto) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    return this.locationsRepository.create(tenantId, dto);
  }

  list(tenantId: string) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    return this.locationsRepository.findAll(tenantId);
  }

  async update(tenantId: string, locationId: string, dto: UpdateLocationDto) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    const updated = await this.locationsRepository.update(tenantId, locationId, dto);
    if (!updated) {
      throw new NotFoundException('Location not found');
    }
    // TODO(audit): write audit log for location update.
    return updated;
  }

  async deactivate(tenantId: string, locationId: string) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    const updated = await this.locationsRepository.deactivate(tenantId, locationId);
    if (!updated) {
      throw new NotFoundException('Location not found');
    }
    // TODO(audit): write audit log for location deactivation.
    return updated;
  }
}
