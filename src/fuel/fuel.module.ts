import { Module } from '@nestjs/common';
import { ToursModule } from '../tours/tours.module';
import { FuelController } from './fuel.controller';
import { FuelService } from './fuel.service';

@Module({
  imports: [ToursModule],
  controllers: [FuelController],
  providers: [FuelService],
})
export class FuelModule {}
