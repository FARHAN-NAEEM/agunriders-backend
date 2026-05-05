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
import { CreateLoanDto } from './dto/create-loan.dto';
import { UpdateLoanDto } from './dto/update-loan.dto';
import { LoansService } from './loans.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class LoansController {
  constructor(private readonly loansService: LoansService) {}

  @Roles(Role.ADMIN)
  @Post('tours/:tourId/loans')
  create(@Param('tourId') tourId: string, @Body() dto: CreateLoanDto) {
    return this.loansService.create(tourId, dto);
  }

  @Roles(Role.ADMIN)
  @Get('tours/:tourId/loans')
  list(@Param('tourId') tourId: string) {
    return this.loansService.list(tourId);
  }

  @Roles(Role.ADMIN)
  @Get('loans/:id')
  findOne(@Param('id') id: string) {
    return this.loansService.findOne(id);
  }

  @Roles(Role.ADMIN)
  @Patch('loans/:id')
  update(@Param('id') id: string, @Body() dto: UpdateLoanDto) {
    return this.loansService.update(id, dto);
  }

  @Roles(Role.ADMIN)
  @Delete('loans/:id')
  remove(@Param('id') id: string) {
    return this.loansService.remove(id);
  }
}
