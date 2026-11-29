import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  BankSelected,
  DisbursementItemType,
  ExportFormat,
  InvestmentStatus,
  InvestmentType,
  Prisma,
} from '@investment-platform/db';
import { computeProfit } from './roi-schedule.util';

type WithdrawalDisbursementDb = Pick<
    Prisma.TransactionClient,
    'investment' | 'monthlyRateSetting' | 'disbursementItem'
>;

export interface WithdrawalForDisbursement {
    investmentId: string;
    requestedAmount: Prisma.Decimal;
    noticePeriodDays: number;
    noticePeriodEnd: Date;
}

export interface WithdrawalDisbursementResult {
    disbursementItemId: string;
    finalRoiDays: number;
    finalRoiAmount: Prisma.Decimal;
}

interface WithdrawalInvestment {
    id: string;
    investorId: string;
    projectId: string;
    investmentType: InvestmentType;
    status: InvestmentStatus;
    rate: Prisma.Decimal | null;
    project: { projectRate: Prisma.Decimal | null };
    investor: {
        bankAccount: {
            selectedBank: BankSelected;
            bankName: string;
            accountName: string;
            accountNumber: string;
            routingNumber: string | null;
            accountType: string | null;
            branchName: string | null;
        }[];
    };
}

/**
 * The rate to apply to the withdrawn principal for the notice period.
 * Fixed investments take the project rate; variable ones take the active
 * monthly rate for the notice-end month.
 */
export async function resolveWithdrawalRate(
    db: Pick<WithdrawalDisbursementDb, 'monthlyRateSetting'>,
    investment: Pick<
        WithdrawalInvestment,
        'projectId' | 'investmentType' | 'rate' | 'project'
    >,
    periodMonth: Date,
): Promise<Prisma.Decimal> {
    if (investment.investmentType === InvestmentType.fixed) {
        const projectRate = investment.project.projectRate ?? investment.rate ;

        if (projectRate == null) {
            throw new BadRequestException(
                'The project has no fixed rate configured for this withdrawal.',
            );
        }

        return projectRate;
    }

    // First day of the month before the notice period ends. Date.UTC
    // normalises month -1, so January rolls back to December of last year.
    const previousMonth = new Date(
        Date.UTC(
            periodMonth.getUTCFullYear(),
            periodMonth.getUTCMonth() - 1,
            1,
        ),
    );

    const rateSetting = await db.monthlyRateSetting.findFirst({
        where: {
            projectId: investment.projectId,
            periodMonth: previousMonth,
            isActive: true,
        },
        select: { ratePercent: true },
    });

    if (!rateSetting) {
        throw new BadRequestException(
            `No active monthly rate is configured for this project in ${previousMonth.toISOString().slice(0, 7)}.`,
        );
    }

    return rateSetting.ratePercent;
}


export async function createWithdrawalDisbursement(
    db: WithdrawalDisbursementDb,
    withdrawal: WithdrawalForDisbursement,
): Promise<WithdrawalDisbursementResult> {

    // investment check korlam ar bank account niye aslam
    const investment: WithdrawalInvestment | null = await db.investment.findUnique({
        where: { id: withdrawal.investmentId },
        select: {
            id: true,
            investorId: true,
            projectId: true,
            investmentType: true,
            status: true,
            rate: true,
            project: { select: { projectRate: true } },
            investor: {
                select: {
                    bankAccount: {
                        where: { isActive: true },
                        select: {
                            selectedBank: true,
                            bankName: true,
                            accountName: true,
                            accountNumber: true,
                            routingNumber: true,
                            accountType: true,
                            branchName: true,
                        },
                    },
                },
            },
        },
    });

    if (!investment) {
        throw new NotFoundException('Investment not found');
    }

    if (investment.status !== InvestmentStatus.active) {
        throw new BadRequestException(
            'Only an active investment can be withdrawn from.',
        );
    }

    const bankAccount = investment.investor.bankAccount[0];

    if (!bankAccount) {
        throw new BadRequestException(
            'The investor has no active bank account for this disbursement.',
        );
    }

    const finalRoiDays = withdrawal.noticePeriodDays;
    const rate = await resolveWithdrawalRate(
        db,
        investment,
        withdrawal.noticePeriodEnd,
    );
    // Settlement recorded on the request: the withdrawn principal plus the ROI
    // earned over the notice period.
    const finalRoiAmount = withdrawal.requestedAmount.plus(
        computeProfit(withdrawal.requestedAmount, rate, finalRoiDays),
    );

    const item = await db.disbursementItem.create({
        data: {
            reason: `Principal Withdrawal - ${withdrawal.requestedAmount.toFixed(2)}`,
            amount: finalRoiAmount,
            type: DisbursementItemType.principal_withdrawal,
            exportFormat:
                bankAccount.selectedBank === BankSelected.city_bank
                    ? ExportFormat.cbl
                    : ExportFormat.beftn,
            investmentId: investment.id,
            investorId: investment.investorId,
            snapshotBankName: bankAccount.bankName,
            snapshotAccountName: bankAccount.accountName,
            snapshotAccountNumber: bankAccount.accountNumber,
            snapshotRoutingNumber: bankAccount.routingNumber,
            snapshotAccountType: bankAccount.accountType,
            snapshotBranchName: bankAccount.branchName,
        },
        select: { id: true },
    });

    

    return {
        disbursementItemId: item.id,
        finalRoiDays,
        finalRoiAmount,
    };
}
