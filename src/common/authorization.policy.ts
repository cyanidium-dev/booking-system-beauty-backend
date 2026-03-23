import { ForbiddenException, Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ActorContextService } from './actor-context.service';
import { AuthUser } from './auth-user.interface';

@Injectable()
export class AuthorizationPolicy {
  constructor(private readonly actorContext: ActorContextService) {}

  assertCanManageAdminEntities(tenantId: string): void {
    const actor = this.getRequiredActor();
    this.assertTenantBoundary(actor, tenantId);
    if (actor.role === UserRole.PLATFORM_ADMIN || actor.role === UserRole.TENANT_ADMIN) {
      return;
    }
    throw new ForbiddenException('Insufficient role for admin operation');
  }

  assertCanManageBookings(tenantId: string): void {
    const actor = this.getRequiredActor();
    this.assertTenantBoundary(actor, tenantId);
    if (
      actor.role === UserRole.PLATFORM_ADMIN ||
      actor.role === UserRole.TENANT_ADMIN ||
      actor.role === UserRole.MANAGER
    ) {
      return;
    }
    throw new ForbiddenException('Insufficient role for booking operation');
  }

  private getRequiredActor(): AuthUser {
    const actor = this.actorContext.getActor();
    if (!actor) {
      throw new ForbiddenException('Missing actor context for protected operation');
    }
    return actor;
  }

  private assertTenantBoundary(actor: AuthUser, tenantId: string): void {
    if (actor.role === UserRole.PLATFORM_ADMIN) return;
    if (actor.tenantId !== tenantId) {
      throw new ForbiddenException('Cross-tenant operation is not allowed');
    }
  }
}

