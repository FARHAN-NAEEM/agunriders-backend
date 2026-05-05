import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
LoanType,
PaymentMethod,
Prisma,
SettlementSource,
SettlementStatus,
} from '@prisma/client';
import { fromCents, toCents } from '../common/utils/money';
import { PrismaService } from '../prisma/prisma.service';
import { ToursService } from '../tours/tours.service';
import { CreateLoanDto } from './dto/create-loan.dto';
import { UpdateLoanDto } from './dto/update-loan.dto';

@Injectable()
export class LoansService {
constructor(
private readonly prisma: PrismaService,
private readonly toursService: ToursService,
) {}

async create(tourId: string, dto: CreateLoanDto) {
await this.toursService.ensureEditableTour(tourId);
await this.validateLoan(tourId, dto.lenderId, dto.borrowerId, dto.loanType);

const amount = fromCents(toCents(dto.amount));

return this.prisma.$transaction(async (tx) => {
  const loan = await tx.loan.create({
    data: {
      tourId,
      lenderId: dto.lenderId,
      borrowerId: dto.loanType === LoanType.MEMBER_TO_MEMBER ? dto.borrowerId : null,
      amount,
      loanType: dto.loanType,
      reason: dto.reason,
    },
    include: this.loanInclude(),
  });

  if (dto.loanType === LoanType.MEMBER_TO_MEMBER && dto.borrowerId) {
    await tx.settlement.create({
      data: {
        tourId,
        paidById: dto.borrowerId,
        receivedById: dto.lenderId,
        amount,
        paymentMethod: PaymentMethod.CASH,
        status: SettlementStatus.PENDING,
        source: SettlementSource.LOAN,
        loanId: loan.id,
        note: this.makeAutoSettlementNote(dto.reason),
      },
    });
  }

  return tx.loan.findUniqueOrThrow({
    where: { id: loan.id },
    include: this.loanInclude(),
  });
});


}

list(tourId: string) {
return this.prisma.loan.findMany({
where: { tourId },
include: this.loanInclude(),
orderBy: { createdAt: 'desc' },
});
}

async findOne(id: string) {
const loan = await this.prisma.loan.findUnique({
where: { id },
include: this.loanInclude(),
});


if (!loan) {
  throw new NotFoundException('লোন পাওয়া যায়নি');
}

return loan;


}

async update(id: string, dto: UpdateLoanDto) {
const existingLoan = await this.findOne(id);
await this.toursService.ensureEditableTour(existingLoan.tourId);


const lenderId = dto.lenderId ?? existingLoan.lenderId;
const loanType = dto.loanType ?? existingLoan.loanType;

const borrowerId =
  loanType === LoanType.MEMBER_TO_MEMBER
    ? dto.borrowerId ?? existingLoan.borrowerId ?? undefined
    : undefined;

await this.validateLoan(existingLoan.tourId, lenderId, borrowerId, loanType);

const amount =
  dto.amount !== undefined
    ? fromCents(toCents(dto.amount))
    : existingLoan.amount;

return this.prisma.$transaction(async (tx) => {
  const updatedLoan = await tx.loan.update({
    where: { id },
    data: {
      lenderId,
      borrowerId: loanType === LoanType.MEMBER_TO_MEMBER ? borrowerId : null,
      amount,
      loanType,
      reason: dto.reason,
    },
    include: this.loanInclude(),
  });

  if (loanType === LoanType.MEMBER_TO_MEMBER && borrowerId) {
    const existingAutoSettlement = await tx.settlement.findUnique({
      where: { loanId: id },
    });

    if (existingAutoSettlement) {
      await tx.settlement.update({
        where: { loanId: id },
        data: {
          paidById: borrowerId,
          receivedById: lenderId,
          amount,
          paymentMethod: existingAutoSettlement.paymentMethod,
          status: SettlementStatus.PENDING,
          source: SettlementSource.LOAN,
          note: this.makeAutoSettlementNote(updatedLoan.reason),
          confirmedAt: null,
        },
      });
    } else {
      await tx.settlement.create({
        data: {
          tourId: existingLoan.tourId,
          paidById: borrowerId,
          receivedById: lenderId,
          amount,
          paymentMethod: PaymentMethod.CASH,
          status: SettlementStatus.PENDING,
          source: SettlementSource.LOAN,
          loanId: id,
          note: this.makeAutoSettlementNote(updatedLoan.reason),
        },
      });
    }
  }

  if (loanType === LoanType.TOUR_FUND) {
    await tx.settlement.deleteMany({
      where: {
        loanId: id,
        source: SettlementSource.LOAN,
      },
    });
  }

  return tx.loan.findUniqueOrThrow({
    where: { id },
    include: this.loanInclude(),
  });
});


}

async remove(id: string) {
const loan = await this.findOne(id);
await this.toursService.ensureEditableTour(loan.tourId);


await this.prisma.$transaction(async (tx) => {
  await tx.settlement.deleteMany({
    where: {
      loanId: id,
      source: SettlementSource.LOAN,
    },
  });

  await tx.loan.delete({
    where: { id },
  });
});

return { message: 'লোন ডিলিট করা হয়েছে' };


}

private async validateLoan(
tourId: string,
lenderId: string,
borrowerId: string | undefined | null,
loanType: LoanType,
) {
await this.toursService.ensureTourMember(tourId, lenderId);


if (loanType === LoanType.MEMBER_TO_MEMBER) {
  if (!borrowerId) {
    throw new BadRequestException('মেম্বার টু মেম্বার লোনে টাকা গ্রহণকারী প্রয়োজন');
  }

  if (lenderId === borrowerId) {
    throw new BadRequestException('টাকা দাতা এবং গ্রহণকারী একই মেম্বার হতে পারবে না');
  }

  await this.toursService.ensureTourMember(tourId, borrowerId);
}


}

private makeAutoSettlementNote(reason?: string | null) {
if (reason?.trim()) {
return `লোন থেকে অটো তৈরি। কারণ: ${reason.trim()}`;
}


return 'লোন থেকে অটো তৈরি';


}

private loanInclude(): Prisma.LoanInclude {
return {
lender: { select: this.userSelect() },
borrower: { select: this.userSelect() },
settlement: {
include: {
paidBy: { select: this.userSelect() },
receivedBy: { select: this.userSelect() },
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
