import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../common/auth-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateLocationDto } from './dto/create-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { LocationsService } from './locations.service';

@ApiTags('locations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Roles(UserRole.TENANT_ADMIN)
@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.locationsService.list(user.tenantId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLocationDto) {
    return this.locationsService.create(user.tenantId, dto);
  }

  @Patch(':locationId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('locationId', new ParseUUIDPipe()) locationId: string,
    @Body() dto: UpdateLocationDto,
  ) {
    return this.locationsService.update(user.tenantId, locationId, dto);
  }

  @Patch(':locationId/deactivate')
  deactivate(
    @CurrentUser() user: AuthUser,
    @Param('locationId', new ParseUUIDPipe()) locationId: string,
  ) {
    return this.locationsService.deactivate(user.tenantId, locationId);
  }
}
