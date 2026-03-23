import { Injectable, NotFoundException } from '@nestjs/common';
import { AuthorizationPolicy } from '../common/authorization.policy';
import { TenantOwnershipPolicy } from '../common/tenant-ownership.policy';
import { CreateStaffDto } from './dto/create-staff.dto';
import { StaffRepository } from './staff.repository';
import { UpdateStaffDto } from './dto/update-staff.dto';

@Injectable()
export class StaffService {
  constructor(
    private readonly staffRepository: StaffRepository,
    private readonly authorizationPolicy: AuthorizationPolicy,
    private readonly tenantOwnershipPolicy: TenantOwnershipPolicy,
  ) {}

  async create(tenantId: string, dto: CreateStaffDto) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    // Critical tenant-safety check: referenced location must belong to current tenant.
    await this.tenantOwnershipPolicy.assertLocationBelongsToTenant(tenantId, dto.locationId);
    return this.staffRepository.create(tenantId, dto);
  }

  list(tenantId: string) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    return this.staffRepository.findAll(tenantId);
  }

  async update(tenantId: string, staffId: string, dto: UpdateStaffDto) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    if (dto.locationId) {
      await this.tenantOwnershipPolicy.assertLocationBelongsToTenant(tenantId, dto.locationId);
    }

    const updated = await this.staffRepository.update(tenantId, staffId, dto);
    if (!updated) {
      throw new NotFoundException('Staff not found');
    }
    // TODO(audit): write audit log for staff update.
    return updated;
  }

  async deactivate(tenantId: string, staffId: string) {
    this.authorizationPolicy.assertCanManageAdminEntities(tenantId);
    const updated = await this.staffRepository.deactivate(tenantId, staffId);
    if (!updated) {
      throw new NotFoundException('Staff not found');
    }
    // TODO(audit): write audit log for staff deactivation.
    return updated;
  }
}
