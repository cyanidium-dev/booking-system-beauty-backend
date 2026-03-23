import { Global, Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ActorContextService } from './actor-context.service';
import { AuthorizationPolicy } from './authorization.policy';
import { TenantOwnershipPolicy } from './tenant-ownership.policy';
import { RolesGuard } from './guards/roles.guard';
import { ActorContextInterceptor } from './interceptors/actor-context.interceptor';

@Global()
@Module({
  providers: [
    ActorContextService,
    AuthorizationPolicy,
    TenantOwnershipPolicy,
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ActorContextInterceptor,
    },
  ],
  exports: [TenantOwnershipPolicy, AuthorizationPolicy],
})
export class CommonModule {}

