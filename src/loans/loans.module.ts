import { Module } from '@nestjs/common';
import { ToursModule } from '../tours/tours.module';
import { LoansController } from './loans.controller';
import { LoansService } from './loans.service';

@Module({
  imports: [ToursModule],
  controllers: [LoansController],
  providers: [LoansService],
})
export class LoansModule {}
