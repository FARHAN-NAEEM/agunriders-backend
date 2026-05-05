import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AuthUser } from '../common/types/auth-user.type';
import { AddTourMemberDto } from './dto/add-tour-member.dto';
import { CreateTourDto } from './dto/create-tour.dto';
import { UpdateMemberStatusDto } from './dto/update-member-status.dto';
import { UpdateTourStatusDto } from './dto/update-tour-status.dto';
import { UpdateTourDto } from './dto/update-tour.dto';
import { ToursService } from './tours.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tours')
export class ToursController {
  constructor(private readonly toursService: ToursService) {}

  @Roles(Role.ADMIN)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTourDto) {
    return this.toursService.create(dto, user.id);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.toursService.list(user.id, user.role);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.toursService.findOne(id, user.id, user.role);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTourDto) {
    return this.toursService.update(id, dto);
  }

  @Roles(Role.ADMIN)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.toursService.remove(id);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateTourStatusDto) {
    return this.toursService.updateStatus(id, dto.status);
  }

  @Roles(Role.ADMIN)
  @Post(':tourId/members')
  addMember(@Param('tourId') tourId: string, @Body() dto: AddTourMemberDto) {
    return this.toursService.addMember(tourId, dto);
  }

  @Roles(Role.ADMIN)
  @Get(':tourId/members')
  listMembers(@Param('tourId') tourId: string) {
    return this.toursService.listMembers(tourId);
  }

  @Roles(Role.ADMIN)
  @Patch(':tourId/members/:memberId/status')
  setMemberStatus(
    @Param('tourId') tourId: string,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateMemberStatusDto,
  ) {
    return this.toursService.setMemberStatus(tourId, memberId, dto.isActive);
  }

  @Roles(Role.ADMIN)
  @Delete(':tourId/members/:memberId')
  removeMember(@Param('tourId') tourId: string, @Param('memberId') memberId: string) {
    return this.toursService.removeMember(tourId, memberId);
  }
}
