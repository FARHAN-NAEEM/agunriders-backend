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
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateFuelExpenseDto } from './dto/create-fuel-expense.dto';
import { UpdateFuelExpenseDto } from './dto/update-fuel-expense.dto';
import { FuelService } from './fuel.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class FuelController {
  constructor(private readonly fuelService: FuelService) {}

  @Roles(Role.ADMIN)
  @Post('tours/:tourId/fuel-expenses')
  create(@Param('tourId') tourId: string, @Body() dto: CreateFuelExpenseDto) {
    return this.fuelService.create(tourId, dto);
  }

  @Roles(Role.ADMIN)
  @Get('tours/:tourId/fuel-expenses')
  list(@Param('tourId') tourId: string) {
    return this.fuelService.list(tourId);
  }

  @Roles(Role.ADMIN)
  @Get('fuel-expenses/:id')
  findOne(@Param('id') id: string) {
    return this.fuelService.findOne(id);
  }

  @Roles(Role.ADMIN)
  @Patch('fuel-expenses/:id')
  update(@Param('id') id: string, @Body() dto: UpdateFuelExpenseDto) {
    return this.fuelService.update(id, dto);
  }

  @Roles(Role.ADMIN)
  @Delete('fuel-expenses/:id')
  remove(@Param('id') id: string) {
    return this.fuelService.remove(id);
  }
}
