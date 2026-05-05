import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SettlementSource, SettlementStatus } from '@prisma/client';
import { fromCents, toCents } from '../common/utils/money';
import { PrismaService } from '../prisma/prisma.service';
import { ToursService } from '../tours/tours.service';
import { CreateSettlementDto } from './dto/create-settlement.dto';
import { UpdateSettlementDto } from './dto/update-settlement.dto';

@Injectable()
export class SettlementsService {
constructor(
private readonly prisma: PrismaService,
private readonly toursService: ToursService,
) {}

async create(tourId: string, dto: CreateSettlementDto) {
await this.toursService.ensureEditableTour(tourId);
await this.validateSettlement(tourId, dto.paidById, dto.receivedById);


return this.prisma.settlement.create({
  data: {
    tourId,
    paidById: dto.paidById,
    receivedById: dto.receivedById,
    amount: fromCents(toCents(dto.amount)),
    paymentMethod: dto.paymentMethod,
    status: SettlementStatus.CONFIRMED,
    source: SettlementSource.MANUAL,
    note: dto.note,
    confirmedAt: new Date(),
  },
  include: this.settlementInclude(),
});


}

list(tourId: string) {
return this.prisma.settlement.findMany({
where: { tourId },
include: this.settlementInclude(),
orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
});
}

async findOne(id: string) {
const settlement = await this.prisma.settlement.findUnique({
where: { id },
include: this.settlementInclude(),
});


if (!settlement) {
  throw new NotFoundException('সেটেলমেন্ট পাওয়া যায়নি');
}

return settlement;


}

async update(id: string, dto: UpdateSettlementDto) {
const settlement = await this.findOne(id);


await this.toursService.ensureEditableTour(settlement.tourId);

const paidById = dto.paidById ?? settlement.paidById;
const receivedById = dto.receivedById ?? settlement.receivedById;

await this.validateSettlement(settlement.tourId, paidById, receivedById);

return this.prisma.settlement.update({
  where: { id },
  data: {
    paidById: dto.paidById,
    receivedById: dto.receivedById,
    amount: dto.amount !== undefined ? fromCents(toCents(dto.amount)) : undefined,
    paymentMethod: dto.paymentMethod,
    note: dto.note,
  },
  include: this.settlementInclude(),
});


}

async confirm(id: string) {
const settlement = await this.findOne(id);


await this.toursService.ensureEditableTour(settlement.tourId);

if (settlement.status === SettlementStatus.CONFIRMED) {
  return settlement;
}

return this.prisma.settlement.update({
  where: { id },
  data: {
    status: SettlementStatus.CONFIRMED,
    confirmedAt: new Date(),
  },
  include: this.settlementInclude(),
});


}

async markPending(id: string) {
const settlement = await this.findOne(id);


await this.toursService.ensureEditableTour(settlement.tourId);

return this.prisma.settlement.update({
  where: { id },
  data: {
    status: SettlementStatus.PENDING,
    confirmedAt: null,
  },
  include: this.settlementInclude(),
});


}

async remove(id: string) {
const settlement = await this.findOne(id);


await this.toursService.ensureEditableTour(settlement.tourId);

await this.prisma.settlement.delete({
  where: { id },
});

return { message: 'সেটেলমেন্ট ডিলিট করা হয়েছে' };


}

private async validateSettlement(tourId: string, paidById: string, receivedById: string) {
if (paidById === receivedById) {
throw new BadRequestException('যে দেবে এবং যে পাবে তারা একই মেম্বার হতে পারবে না');
}


await this.toursService.ensureTourMembers(tourId, [paidById, receivedById]);


}

private settlementInclude(): Prisma.SettlementInclude {
return {
paidBy: { select: this.userSelect() },
receivedBy: { select: this.userSelect() },
loan: {
include: {
lender: { select: this.userSelect() },
borrower: { select: this.userSelect() },
},
},
expense: {
select: {
id: true,
title: true,
category: true,
},
},
fuelExpense: {
select: {
id: true,
vehicleName: true,
},
},
};
}

private userSelect(): Prisma.UserSelect {
return {
id: true,
name: true,
email: true,
phone: true,
role: true,
avatarUrl: true,
};
}
}
