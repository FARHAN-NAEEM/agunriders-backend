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
import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { ExpensesService } from './expenses.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Roles(Role.ADMIN)
  @Post('tours/:tourId/expenses')
  create(@Param('tourId') tourId: string, @Body() dto: CreateExpenseDto) {
    return this.expensesService.create(tourId, dto);
  }

  @Roles(Role.ADMIN)
  @Get('tours/:tourId/expenses')
  list(@Param('tourId') tourId: string) {
    return this.expensesService.list(tourId);
  }

  @Roles(Role.ADMIN)
  @Get('expenses/:id')
  findOne(@Param('id') id: string) {
    return this.expensesService.findOne(id);
  }

  @Roles(Role.ADMIN)
  @Patch('expenses/:id')
  update(@Param('id') id: string, @Body() dto: UpdateExpenseDto) {
    return this.expensesService.update(id, dto);
  }

  @Roles(Role.ADMIN)
  @Delete('expenses/:id')
  remove(@Param('id') id: string) {
    return this.expensesService.remove(id);
  }
}
