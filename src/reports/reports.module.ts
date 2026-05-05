import { Module } from '@nestjs/common';
import { ToursModule } from '../tours/tours.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [ToursModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
