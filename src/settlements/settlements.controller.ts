import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateSettlementDto } from './dto/create-settlement.dto';
import { UpdateSettlementDto } from './dto/update-settlement.dto';
import { SettlementsService } from './settlements.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class SettlementsController {
  constructor(private readonly settlementsService: SettlementsService) {}

  @Roles(Role.ADMIN)
  @Post('tours/:tourId/settlements')
  create(@Param('tourId') tourId: string, @Body() dto: CreateSettlementDto) {
    return this.settlementsService.create(tourId, dto);
  }

  @Roles(Role.ADMIN)
  @Get('tours/:tourId/settlements')
  list(@Param('tourId') tourId: string) {
    return this.settlementsService.list(tourId);
  }

  @Roles(Role.ADMIN)
  @Patch('settlements/:id')
  update(@Param('id') id: string, @Body() dto: UpdateSettlementDto) {
    return this.settlementsService.update(id, dto);
  }

  @Roles(Role.ADMIN)
  @Patch('settlements/:id/confirm')
  confirm(@Param('id') id: string) {
    return this.settlementsService.confirm(id);
  }

  @Roles(Role.ADMIN)
  @Patch('settlements/:id/pending')
  markPending(@Param('id') id: string) {
    return this.settlementsService.markPending(id);
  }

  @Roles(Role.ADMIN)
  @Delete('settlements/:id')
  remove(@Param('id') id: string) {
    return this.settlementsService.remove(id);
  }
}
