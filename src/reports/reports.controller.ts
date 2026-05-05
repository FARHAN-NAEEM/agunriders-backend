import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser } from '../common/types/auth-user.type';
import { ReportsService } from './reports.service';

@UseGuards(JwtAuthGuard)
@Controller()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('tours/:tourId/report')
  getTourReport(@Param('tourId') tourId: string, @CurrentUser() user: AuthUser) {
    return this.reportsService.getTourReport(tourId, user.id, user.role);
  }

  @Get('tours/:tourId/member/:memberId/report')
  getMemberReport(
    @Param('tourId') tourId: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.getMemberReport(tourId, memberId, user.id, user.role);
  }

  @Get('tours/:tourId/balances')
  getBalances(@Param('tourId') tourId: string, @CurrentUser() user: AuthUser) {
    return this.reportsService.getBalances(tourId, user.id, user.role);
  }
}
