import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { LoanType, Role, SettlementStatus } from '@prisma/client';
import { fromCents, splitCents, toCents } from '../common/utils/money';
import { PrismaService } from '../prisma/prisma.service';
import { ToursService } from '../tours/tours.service';

type MemberBalance = {
  userId: string;
  name: string;
  email: string;
  isActive: boolean;
  totalPaidCents: number;
  totalShareCents: number;
  loanGivenCents: number;
  loanTakenCents: number;
  settlementPaidCents: number;
  settlementReceivedCents: number;
  finalBalanceCents: number;
};

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly toursService: ToursService,
  ) {}

  async getTourReport(tourId: string, requesterId: string, requesterRole: Role) {
    await this.toursService.findOne(tourId, requesterId, requesterRole);
    const tour = await this.loadTour(tourId);
    const members = this.calculateMemberBalances(tour);
    const totalExpenseCents =
      tour.expenses.reduce((total, expense) => total + toCents(String(expense.amount)), 0) +
      tour.fuelExpenses.reduce((total, fuel) => total + toCents(String(fuel.amount)), 0);
    const totalFuelCents = tour.fuelExpenses.reduce(
      (total, fuel) => total + toCents(String(fuel.amount)),
      0,
    );
    const totalLoanCents = tour.loans.reduce(
      (total, loan) => total + toCents(String(loan.amount)),
      0,
    );
    const settlementSuggestions = this.suggestSettlements(members);

    if (requesterRole !== Role.ADMIN) {
      const member = members.find((item) => item.userId === requesterId);

      if (!member) {
        throw new ForbiddenException('Members can only view their own report');
      }

      return {
        tour: {
          id: tour.id,
          title: tour.title,
          startLocation: tour.startLocation,
          destination: tour.destination,
          requirements: tour.requirements,
          estimatedBudget: tour.estimatedBudget,
          status: tour.status,
          startDate: tour.startDate,
          endDate: tour.endDate,
        },
        summary: {
          totalExpense: fromCents(member.totalShareCents),
          totalFuelCost: fromCents(0),
          totalLoan: fromCents(member.loanGivenCents + member.loanTakenCents),
          totalMembers: 1,
          averageShare: fromCents(member.totalShareCents),
        },
        members: [this.presentMember(member)],
        settlementSuggestions: settlementSuggestions.filter(
          (suggestion) =>
            suggestion.fromUserId === requesterId || suggestion.toUserId === requesterId,
        ),
      };
    }

    return {
      tour: {
        id: tour.id,
        title: tour.title,
        startLocation: tour.startLocation,
        destination: tour.destination,
        requirements: tour.requirements,
        estimatedBudget: tour.estimatedBudget,
        status: tour.status,
        startDate: tour.startDate,
        endDate: tour.endDate,
      },
      summary: {
        totalExpense: fromCents(totalExpenseCents),
        totalFuelCost: fromCents(totalFuelCents),
        totalLoan: fromCents(totalLoanCents),
        totalMembers: tour.members.length,
        averageShare: fromCents(
          tour.members.length ? Math.round(this.sum(members.map((m) => m.totalShareCents)) / tour.members.length) : 0,
        ),
      },
      members: members.map((member) => this.presentMember(member)),
      settlementSuggestions,
    };
  }

  async getMemberReport(
    tourId: string,
    memberId: string,
    requesterId: string,
    requesterRole: Role,
  ) {
    if (requesterRole !== Role.ADMIN && requesterId !== memberId) {
      throw new ForbiddenException('Members can only view their own report');
    }

    const report = await this.getTourReport(tourId, requesterId, requesterRole);
    const member = report.members.find((item) => item.userId === memberId);

    if (!member) {
      throw new NotFoundException('Member report not found');
    }

    const [expenses, fuelExpenses, loans, settlements] = await Promise.all([
      this.prisma.expense.findMany({
        where: {
          tourId,
          OR: [{ paidById: memberId }, { members: { some: { userId: memberId } } }],
        },
        include: {
          paidBy: { select: this.userSelect() },
          members: { include: { user: { select: this.userSelect() } } },
        },
        orderBy: { expenseDate: 'desc' },
      }),
      this.prisma.fuelExpense.findMany({
        where: {
          tourId,
          OR: [{ paidById: memberId }, { driverId: memberId }, { members: { some: { userId: memberId } } }],
        },
        include: {
          paidBy: { select: this.userSelect() },
          driver: { select: this.userSelect() },
          members: { include: { user: { select: this.userSelect() } } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.loan.findMany({
        where: {
          tourId,
          OR: [{ lenderId: memberId }, { borrowerId: memberId }],
        },
        include: {
          lender: { select: this.userSelect() },
          borrower: { select: this.userSelect() },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.settlement.findMany({
        where: {
          tourId,
          OR: [{ paidById: memberId }, { receivedById: memberId }],
        },
        include: {
          paidBy: { select: this.userSelect() },
          receivedBy: { select: this.userSelect() },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      tour: report.tour,
      member,
      expenses,
      fuelExpenses,
      loans,
      settlements,
    };
  }

  async getBalances(tourId: string, requesterId: string, requesterRole: Role) {
    const report = await this.getTourReport(tourId, requesterId, requesterRole);
    return {
      members: report.members,
      settlementSuggestions: report.settlementSuggestions,
    };
  }

  private async loadTour(tourId: string) {
    const tour = await this.prisma.tour.findUnique({
      where: { id: tourId },
      include: {
        members: { include: { user: { select: this.userSelect() } } },
        expenses: {
          include: {
            paidBy: { select: this.userSelect() },
            members: { include: { user: { select: this.userSelect() } } },
          },
        },
        fuelExpenses: {
          include: {
            paidBy: { select: this.userSelect() },
            driver: { select: this.userSelect() },
            members: { include: { user: { select: this.userSelect() } } },
          },
        },
        loans: {
          include: {
            lender: { select: this.userSelect() },
            borrower: { select: this.userSelect() },
          },
        },
        settlements: {
          include: {
            paidBy: { select: this.userSelect() },
            receivedBy: { select: this.userSelect() },
          },
        },
      },
    });

    if (!tour) {
      throw new NotFoundException('Tour not found');
    }

    return tour;
  }

  private calculateMemberBalances(tour: Awaited<ReturnType<ReportsService['loadTour']>>) {
    const members = new Map<string, MemberBalance>();

    for (const member of tour.members) {
      members.set(member.userId, {
        userId: member.userId,
        name: member.user.name,
        email: member.user.email,
        isActive: member.isActive,
        totalPaidCents: 0,
        totalShareCents: 0,
        loanGivenCents: 0,
        loanTakenCents: 0,
        settlementPaidCents: 0,
        settlementReceivedCents: 0,
        finalBalanceCents: 0,
      });
    }

    for (const expense of tour.expenses) {
      this.ensureBalanceUser(members, expense.paidBy, true);
      this.add(members, expense.paidById, 'totalPaidCents', toCents(String(expense.amount)));

      for (const member of expense.members) {
        this.add(members, member.userId, 'totalShareCents', toCents(String(member.shareAmount)));
      }
    }

    for (const fuel of tour.fuelExpenses) {
      this.ensureBalanceUser(members, fuel.paidBy, true);
      this.add(members, fuel.paidById, 'totalPaidCents', toCents(String(fuel.amount)));

      for (const member of fuel.members) {
        this.add(members, member.userId, 'totalShareCents', toCents(String(member.shareAmount)));
      }
    }

    for (const loan of tour.loans) {
      const amountCents = toCents(String(loan.amount));
      this.add(members, loan.lenderId, 'loanGivenCents', amountCents);

      if (loan.loanType === LoanType.MEMBER_TO_MEMBER && loan.borrowerId) {
        this.add(members, loan.borrowerId, 'loanTakenCents', amountCents);
      }

      if (loan.loanType === LoanType.TOUR_FUND) {
        const activeMemberIds = tour.members
          .filter((member) => member.isActive)
          .map((member) => member.userId);
        const splitMemberIds = activeMemberIds.length
          ? activeMemberIds
          : tour.members.map((member) => member.userId);

        for (const share of splitCents(amountCents, splitMemberIds)) {
          this.add(members, share.userId, 'loanTakenCents', share.shareCents);
        }
      }
    }

    for (const settlement of tour.settlements) {
      if (settlement.status !== SettlementStatus.CONFIRMED) {
        continue;
      }

      const amountCents = toCents(String(settlement.amount));
      this.add(members, settlement.paidById, 'settlementPaidCents', amountCents);
      this.add(members, settlement.receivedById, 'settlementReceivedCents', amountCents);
    }

    for (const member of members.values()) {
      member.finalBalanceCents =
        member.totalPaidCents -
        member.totalShareCents +
        member.loanGivenCents -
        member.loanTakenCents +
        member.settlementPaidCents -
        member.settlementReceivedCents;
    }

    return [...members.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  private suggestSettlements(members: MemberBalance[]) {
    const debtors = members
      .filter((member) => member.finalBalanceCents < 0)
      .map((member) => ({ ...member, remainingCents: Math.abs(member.finalBalanceCents) }))
      .sort((a, b) => b.remainingCents - a.remainingCents);
    const creditors = members
      .filter((member) => member.finalBalanceCents > 0)
      .map((member) => ({ ...member, remainingCents: member.finalBalanceCents }))
      .sort((a, b) => b.remainingCents - a.remainingCents);
    const suggestions: Array<{ fromUserId: string; from: string; toUserId: string; to: string; amount: string }> = [];

    let debtorIndex = 0;
    let creditorIndex = 0;

    while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
      const debtor = debtors[debtorIndex];
      const creditor = creditors[creditorIndex];
      const amountCents = Math.min(debtor.remainingCents, creditor.remainingCents);

      if (amountCents > 0) {
        suggestions.push({
          fromUserId: debtor.userId,
          from: debtor.name,
          toUserId: creditor.userId,
          to: creditor.name,
          amount: fromCents(amountCents),
        });
      }

      debtor.remainingCents -= amountCents;
      creditor.remainingCents -= amountCents;

      if (debtor.remainingCents === 0) {
        debtorIndex += 1;
      }

      if (creditor.remainingCents === 0) {
        creditorIndex += 1;
      }
    }

    return suggestions;
  }

  private presentMember(member: MemberBalance) {
    return {
      userId: member.userId,
      name: member.name,
      email: member.email,
      isActive: member.isActive,
      totalPaid: fromCents(member.totalPaidCents),
      totalShare: fromCents(member.totalShareCents),
      loanGiven: fromCents(member.loanGivenCents),
      loanTaken: fromCents(member.loanTakenCents),
      settlementPaid: fromCents(member.settlementPaidCents),
      settlementReceived: fromCents(member.settlementReceivedCents),
      finalBalance: fromCents(member.finalBalanceCents),
      status:
        member.finalBalanceCents > 0
          ? 'WILL_RECEIVE'
          : member.finalBalanceCents < 0
            ? 'WILL_PAY'
            : 'SETTLED',
    };
  }

  private add(
    members: Map<string, MemberBalance>,
    userId: string,
    key: keyof Pick<
      MemberBalance,
      | 'totalPaidCents'
      | 'totalShareCents'
      | 'loanGivenCents'
      | 'loanTakenCents'
      | 'settlementPaidCents'
      | 'settlementReceivedCents'
    >,
    amountCents: number,
  ) {
    const member = members.get(userId);

    if (member) {
      member[key] += amountCents;
    }
  }

  private ensureBalanceUser(
    members: Map<string, MemberBalance>,
    user: { id: string; name: string; email: string },
    isActive: boolean,
  ) {
    if (members.has(user.id)) {
      return;
    }

    members.set(user.id, {
      userId: user.id,
      name: user.name,
      email: user.email,
      isActive,
      totalPaidCents: 0,
      totalShareCents: 0,
      loanGivenCents: 0,
      loanTakenCents: 0,
      settlementPaidCents: 0,
      settlementReceivedCents: 0,
      finalBalanceCents: 0,
    });
  }

  private sum(values: number[]) {
    return values.reduce((total, value) => total + value, 0);
  }

  private userSelect() {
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
