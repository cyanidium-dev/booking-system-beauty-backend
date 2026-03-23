import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../common/auth-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
import { ServicesService } from './services.service';

@ApiTags('services')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles(UserRole.TENANT_ADMIN)
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.servicesService.list(user.tenantId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateServiceDto) {
    return this.servicesService.create(user.tenantId, dto);
  }

  @Patch(':serviceId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('serviceId', new ParseUUIDPipe()) serviceId: string,
    @Body() dto: UpdateServiceDto,
  ) {
    return this.servicesService.update(user.tenantId, serviceId, dto);
  }

  @Patch(':serviceId/deactivate')
  deactivate(
    @CurrentUser() user: AuthUser,
    @Param('serviceId', new ParseUUIDPipe()) serviceId: string,
  ) {
    return this.servicesService.deactivate(user.tenantId, serviceId);
  }
}
