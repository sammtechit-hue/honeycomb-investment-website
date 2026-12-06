import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    AdminNotificationType,
    AuditAction,
    BankSelected,
    DisbursementPeriod,
    ExportFormat,
    InvestmentStatus,
    LogModule,
    LogSeverity,
    LogStatus,
    PayoutStatus,
    Prisma,
} from '@investment-platform/db';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestAuditContext } from '../../utils/common types';
import { fetchData } from '../../utils/common/fetchData.util';
import { AddItemsToBatchDto } from './dto/add-items-to-batch.dto';
import { DisbursementItemQueryDto } from './dto/query-disbursement-item.dto';
import { UpdateDisbursementItemDto } from './dto/update-disbursement-item.dto';
import { addDays, addMonths } from '../../utils/common/bangladeshTime.util';

// How many monthly profit-ledger rows make up one payout for each
// investment disbursement period.
const CYCLES_PER_DISBURSEMENT: Record<DisbursementPeriod, number> = {
    monthly: 1,
    quarterly: 3,
    half_yearly: 6,
    yearly: 12,
};

const MONTH_ABBREVIATIONS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

@Injectable()
export class DisbursementItemService {
    constructor(private readonly prisma: PrismaService) { }

    // --------------------------------------------------------
    // ---------------- findAllDisbursementItem ----------------
    //---------------------------------------------------------
    // For Getting All DisbursementItem's Data with filtering, searching, sorting & pagination
    // Example: GET /admin/disbursement-item?search=ROI&exportFormat=cbl&page=1&limit=10
    async findAllDisbursementItem(query: DisbursementItemQueryDto) {
        const {
            search,
            batchId,
            investmentId,
            investorId,
            exportFormat,
            snapshotBankName,
            minAmount,
            maxAmount,
            page,
            limit,
            sortBy,
            sortOrder,
        } = query;

        // 1. Build the WHERE clause from whichever filters were provided.
        const where: Prisma.DisbursementItemWhereInput = {
            ...(batchId && { batchId }),
            ...(investmentId && { investmentId }),
            ...(investorId && { investorId }),
            ...(exportFormat && { exportFormat }),
            ...(snapshotBankName && {
                snapshotBankName: { contains: snapshotBankName, mode: 'insensitive' },
            }),
            ...((minAmount !== undefined || maxAmount !== undefined) && {
                amount: {
                    ...(minAmount !== undefined && { gte: minAmount }),
                    ...(maxAmount !== undefined && { lte: maxAmount }),
                },
            }),
            ...(search && {
                OR: [
                    { reason: { contains: search, mode: 'insensitive' } },
                    { snapshotBankName: { contains: search, mode: 'insensitive' } },
                    { snapshotAccountName: { contains: search, mode: 'insensitive' } },
                    { snapshotAccountNumber: { contains: search, mode: 'insensitive' } },
                    // fullname is on the Investor row itself; email/phone on the User.
                    { investor: { fullname: { contains: search, mode: 'insensitive' } } },
                    { investor: { user: { email: { contains: search, mode: 'insensitive' } } } },
                    { investor: { user: { phone: { contains: search, mode: 'insensitive' } } } },
                ],
            }),
        };

        // Every sortBy value is a direct column, so no mapping is needed.
        const orderBy: Prisma.DisbursementItemOrderByWithRelationInput[] = [
            { [sortBy]: sortOrder },
            // Tie-breaker on id keeps pagination deterministic.
            { id: 'asc' as const },
        ];

        // Reuse the fetch function — current page and total count in parallel.
        const [disbursementItems, total] = await fetchData(
            this.prisma.disbursementItem,
            where,
            orderBy,
            page,
            limit,
            {
                include: {
                    investor: {
                        select: {
                            fullname: true,
                            status: true,
                            user: { select: { email: true, phone: true } },
                        },
                    },
                    investment: {
                        select: {
                            initialAmount: true,
                            currentAmount: true,
                            status: true,
                        },
                    },
                    batch: {
                        select: { slotLabel: true, batchDate: true, status: true },
                    },
                },
            },
        );

        const totalPages = Math.ceil(total / limit);

        return {
            message: 'Disbursement items fetched successfully',
            success: true,
            data: disbursementItems,
            meta: {
                page,
                limit,
                total,
                totalPages,
            },
        };
    }

    // --------------------------------------------------------
    // --------------- createDisbursementItem -----------------
    //---------------------------------------------------------
    async createDisbursementItem(
        userId?: string,
    ) {
        const investments = await this.prisma.investment.findMany({
            where: {
                status: {
                    in: [InvestmentStatus.active],
                },
                investor: {
                    bankAccount: {
                        some: {
                            isActive: true,
                        },
                    },
                },
                monthlyProfitLedger: {
                    some: {
                        payoutStatus: PayoutStatus.accrued,
                        disbursementItemId: null,
                    },
                },
            },
            select: {
                id: true,
                status: true,
                investorId: true,
                disbursementPeriod: true,
                investor: {
                    select: {
                        id: true,
                        fullname: true,
                        // Payout bank details are read from the investor.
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
                monthlyProfitLedger: {
                    where: {
                        payoutStatus: PayoutStatus.accrued,
                        disbursementItemId: null,
                    },
                    orderBy: { cycleStart: 'asc' },
                    select: {
                        id: true,
                        cycleStart: true,
                        cycleEnd: true,
                        daysCounted: true,   // <-- new
                        profitAmount: true,
                        principalAmount: true,   // <-- new
                        isFinalCycle: true,      // <-- new
                    },
                },
            },
        });

        if (investments.length === 0) {
            throw new NotFoundException('No investment with unpaid profit found');
        }


        const created: { investmentId: string; itemId: string; ledgerRowIds: string[] }[] = [];
        const skipped: { investmentId: string; reason: string }[] = [];

        const MIN_CYCLE_DAYS = 15;

        for (const inv of investments) {

            const cycles = CYCLES_PER_DISBURSEMENT[inv.disbursementPeriod];
            const rows = inv.monthlyProfitLedger; // already ordered by cycleStart asc

            // Only full-enough cycles (>= 15 days) count toward the disbursement.
            const eligibleIdx: number[] = [];
            rows.forEach((row, i) => {
                if (row.isFinalCycle || row.daysCounted >= MIN_CYCLE_DAYS) eligibleIdx.push(i);
            });


            const finalIdx = rows.findIndex((row) => row.isFinalCycle);
            const hasFinal = finalIdx !== -1;

            // check that if any row has final cycle
            if (eligibleIdx.length < cycles && !hasFinal) {
                const shortCount = rows.length - eligibleIdx.length;
                skipped.push({
                    investmentId: inv.id,
                    reason: `ROI disbursement not due yet: needs ${cycles} ${cycles === 1 ? 'cycle' : 'cycles'} of at least ${MIN_CYCLE_DAYS} days, has ${eligibleIdx.length}${shortCount > 0 ? ` (${shortCount} short ${shortCount === 1 ? 'cycle' : 'cycles'} deferred to the next disbursement)` : ''}`,
                });
                continue;
            }

            // Take rows from the start up to and including the last needed eligible cycle.
            // Short rows before it are carried into this item; short rows after it wait.
            const lastChosenIdx =
                eligibleIdx.length >= cycles ? eligibleIdx[cycles - 1] : finalIdx;
            const chosenRows = rows.slice(0, lastChosenIdx + 1);


            // Principal is returned only when this item includes the final cycle.
            const includesFinal = hasFinal && lastChosenIdx >= finalIdx;
            const principalAmount = includesFinal
                ? rows[finalIdx].principalAmount
                : new Prisma.Decimal(0);

            const profitAmount = chosenRows.reduce(
                (sum, row) => sum.add(row.profitAmount),
                new Prisma.Decimal(0),
            );

            const amount = profitAmount.add(principalAmount);

            if (amount.lte(0)) {
                skipped.push({
                    investmentId: inv.id,
                    reason: `The selected profit ledger rows do not add up to a positive payout amount`,
                });
                continue;
            }

            const bankAccount = inv.investor.bankAccount[0];
            // console.log(bankAccount)

            if (!bankAccount) {
                skipped.push({
                    investmentId: inv.id,
                    reason: `The investor has no active bank account for this disbursement`,
                });
                continue;
            }

            const snapshot = {
                snapshotBankName: bankAccount.bankName,
                snapshotAccountName: bankAccount.accountName,
                snapshotAccountNumber: bankAccount.accountNumber,
                snapshotRoutingNumber: bankAccount.routingNumber,
                snapshotAccountType: bankAccount.accountType,
                snapshotBranchName: bankAccount.branchName,
            };

            const exportFormat =
                bankAccount.selectedBank === BankSelected.city_bank
                    ? ExportFormat.cbl
                    : ExportFormat.beftn;

            // Normal cycle er jonno
            const baseReason = buildReason(
                chosenRows[0].cycleStart,
                chosenRows[chosenRows.length - 1].cycleEnd,
            );

            // final cycle include hole
            const reason = includesFinal
                ? `${baseReason} + Principal ${principalAmount.toFixed(2)}`
                : baseReason;

            // এই লাইনের কাজ হলো যে MonthlyProfitLedger row-গুলো Disbursement-এর জন্য select করা হয়েছে, সেগুলোর ID আলাদা array-তে রাখা।
            const ledgerRowIds = chosenRows.map((row) => row.id);

            // createMany id return kore na (shudhu count dey)
            //  id dorkar, Ledger row link korte
            const item = await this.prisma.$transaction(async (tx) => {
                const createdItem = await tx.disbursementItem.create({
                    data: {
                        reason,
                        amount,
                        exportFormat,
                        investmentId: inv.id,
                        investorId: inv.investorId,
                        ...snapshot,
                    },
                });

                await tx.monthlyProfitLedger.updateMany({
                    where: {
                        id: { in: ledgerRowIds },
                        disbursementItemId: null,
                        payoutStatus: PayoutStatus.accrued,
                    },
                    data: { disbursementItemId: createdItem.id },
                });

                return createdItem;
            })

            created.push({
                investmentId: inv.id,
                itemId: item.id,
                ledgerRowIds
            });
        }

        // One summary notification for the whole run.
        if (created.length > 0) {
            await this.prisma.adminNotification.create({
                data: {
                    type: 'disbursement_sent' as AdminNotificationType,
                    message: `Disbursement run completed: ${created.length} item${created.length === 1 ? '' : 's'} created, ${skipped.length} skipped.`.slice(
                        0,
                        255,
                    ),
                    isRead: false,
                    clickLink: '/admin/disbursement-item',
                },
            });
        }

        return {
            message: `Disbursement Items Created Successfully: ${created.length} created, ${skipped.length} skipped`,
            success: true,
            data: { created, skipped },
        };
    }

    // --------------------------------------------------------
    // --------------- updateDisbursementItem -----------------
    //---------------------------------------------------------
    async updateDisbursementItem(
        id: string,
        dto: UpdateDisbursementItemDto,
        userId?: string,
        context?: RequestAuditContext,
    ) {
        const [existingItem, admin, batch] = await Promise.all([
            this.prisma.disbursementItem.findUnique({
                where: { id },
                select: { id: true, remarks: true, investorNote: true, batchId: true, isDisbursed: true, },
            }),
            userId
                ? this.prisma.adminProfile.findUnique({
                    where: { userId },
                    select: { id: true, name: true },
                })
                : Promise.resolve(null),
            dto.batchId
                ? this.prisma.disbursementBatch.findUnique({
                    where: { id: dto.batchId },
                    select: { id: true },
                })
                : Promise.resolve(null),
        ]);

        if (!existingItem) {
            throw new NotFoundException(`Disbursement item with id ${id} not found`);
        }

        // batchId is a nullable FK; reject unknown ids before Prisma surfaces P2003.
        if (dto.batchId && !batch) {
            throw new NotFoundException(
                `Disbursement batch with id ${dto.batchId} not found`,
            );
        }

        // Empty string / null clears each note; both are nullable per the schema.
        const remarks = dto.remarks?.trim() || null;
        const investorNote = dto.investorNote?.trim() || null;

        const updated = await this.prisma.$transaction(async (tx) => {
        const updatedItem = await tx.disbursementItem.update({
            where: { id },
            data: {
                remarks,
                investorNote,
                ...(dto.batchId !== undefined && { batchId: dto.batchId }),
                ...(dto.isDisbursed !== undefined && { isDisbursed: dto.isDisbursed }),
            },
        });

        // Keep ledger rows in sync with the item's disbursed state.
        // updateMany is a no-op (count = 0) when the item has no ledger rows.
        let ledgersUpdated = 0;
        if (
            dto.isDisbursed !== undefined &&
            dto.isDisbursed !== existingItem.isDisbursed
        ) {
            const result = await tx.monthlyProfitLedger.updateMany({
                where: { disbursementItemId: id },
                data: {
                    payoutStatus: dto.isDisbursed
                        ? PayoutStatus.disbursed
                        : PayoutStatus.accrued,
                },
            });
            ledgersUpdated = result.count;
        }

        

            // --------------------------------------------------------
            // ---------------------- AuditLog -------------------------
            //-----------------------------------------------------------
            await tx.auditLog.create({
                data: {
                    adminName: admin?.name ?? 'Admin',
                    adminProfileId: admin?.id ?? null,
                    action: AuditAction.disbursement_item_remark_updated,
                    module: LogModule.DISBURSEMENT,
                    severity: LogSeverity.INFO,
                    status: LogStatus.SUCCESS,
                    targetLabel: `Disbursement Item Updated: ${updatedItem.id}`,
                    targetTable: 'disbursement_items',
                    targetId: updatedItem.id,
                    oldValue: {
                        remarks: existingItem.remarks,
                        investorNote: existingItem.investorNote,
                        batchId: existingItem.batchId,
                    } as unknown as Prisma.InputJsonValue,
                    newValue: {
                        remarks: updatedItem.remarks,
                        investorNote: updatedItem.investorNote,
                        batchId: updatedItem.batchId,
                    } as unknown as Prisma.InputJsonValue,
                    ipAddress: context?.ipAddress ?? null,
                    userAgent: context?.userAgent ?? null,
                    sessionId: context?.sessionId ?? null,
                },
            });

            return updatedItem;
        });

        return {
            message: 'Disbursement Item Remark Updated Successfully',
            success: true,
            data: updated,
        };
    }

    // --------------------------------------------------------
    // -------------- addDisbursementItemsToBatch -------------
    //---------------------------------------------------------
    // PATCH /admin/disbursement-batch/items
    // Attaches the selected items to a draft batch. The items are only marked
    // disbursed later, when the batch is confirmed.
    async addDisbursementItemsToBatch(
        dto: AddItemsToBatchDto,
        userId?: string,
        context?: RequestAuditContext,
    ) {
        const { batchId, itemIds } = dto;

        // 1. Batch, selected items and the acting admin are independent reads.
        const [batch, items, admin] = await Promise.all([
            this.prisma.disbursementBatch.findUnique({
                where: { id: batchId },
                select: {
                    id: true,
                    slotLabel: true,
                    status: true,
                },
            }),
            this.prisma.disbursementItem.findMany({
                where: {
                    id: { in: itemIds },
                },
                select: {
                    id: true,
                    batchId: true,
                    isDisbursed: true,
                },
            }),
            userId
                ? this.prisma.adminProfile.findUnique({
                    where: { userId },
                    select: { id: true, name: true },
                })
                : Promise.resolve(null),
        ]);

        if (!batch) {
            throw new NotFoundException('Disbursement batch not found');
        }

        // 2. Only draft batches can receive items
        if (batch.status !== 'draft') {
            throw new BadRequestException(
                'Items can only be added to a draft batch',
            );
        }

        // 3. Every requested item must exist
        if (items.length !== itemIds.length) {
            throw new NotFoundException(
                'One or more disbursement items were not found',
            );
        }

        // 4. Admin profile is needed for the audit trail.
        if (!admin) {
            throw new NotFoundException('Admin profile not found');
        }

        // 5. An item can only belong to one batch and can only be paid once.
        const alreadyDisbursed = items.filter((item) => item.isDisbursed);
        if (alreadyDisbursed.length > 0) {
            throw new ConflictException(
                `Items already disbursed: ${alreadyDisbursed
                    .map((item) => item.id)
                    .join(', ')}`,
            );
        }

        const assignedElsewhere = items.filter(
            (item) => item.batchId && item.batchId !== batchId,
        );
        if (assignedElsewhere.length > 0) {
            throw new ConflictException(
                `Items already assigned to another batch: ${assignedElsewhere
                    .map((item) => item.id)
                    .join(', ')}`,
            );
        }

        // 6. Attach the items and audit — atomically. `isDisbursed` stays false
        // until the batch is confirmed.
        const updatedCount = await this.prisma.$transaction(async (tx) => {
            const result = await tx.disbursementItem.updateMany({
                where: {
                    id: { in: itemIds },
                    isDisbursed: false,
                },
                data: {
                    batchId,
                },
            });

            // A concurrent request changed one of the rows.
            if (result.count !== itemIds.length) {
                throw new ConflictException(
                    'Some disbursement items changed. Reload and try again.',
                );
            }

            // --------------------------------------------------------
            // ---------------------- AuditLog -------------------------
            //-----------------------------------------------------------
            await tx.auditLog.create({
                data: {
                    adminName: admin?.name ?? 'Admin',
                    adminProfileId: admin?.id ?? null,
                    action: AuditAction.disbursement_batch_updated,
                    module: LogModule.DISBURSEMENT,
                    severity: LogSeverity.INFO,
                    status: LogStatus.SUCCESS,
                    targetLabel: `Disbursement Items Added To Batch: ${batch.slotLabel}`.slice(
                        0,
                        255,
                    ),
                    targetTable: 'disbursement_batches',
                    targetId: batch.id,
                    oldValue: {
                        items: items.map((item) => ({
                            id: item.id,
                            batchId: item.batchId,
                            isDisbursed: item.isDisbursed,
                        })),
                    } as unknown as Prisma.InputJsonValue,
                    newValue: {
                        batchId,
                        itemIds,
                    } as unknown as Prisma.InputJsonValue,
                    ipAddress: context?.ipAddress ?? null,
                    userAgent: context?.userAgent ?? null,
                    sessionId: context?.sessionId ?? null,
                },
            });

            return result.count;
        });

        return {
            message: 'Disbursement items added to batch successfully',
            success: true,
            data: {
                batchId,
                itemIds,
                updatedCount,
            },
        };
    }

}

// --------------------------------------------------------
// ---------------------- buildReason ---------------------
//---------------------------------------------------------
function buildReason(firstCycleStart: Date, lastCycleEnd: Date): string {
    const firstYear = firstCycleStart.getUTCFullYear();
    const lastYear = lastCycleEnd.getUTCFullYear();

    const from =
        firstYear === lastYear
            ? formatDayAndMonth(firstCycleStart)
            : `${formatDayAndMonth(firstCycleStart)} ${firstYear}`;

    return `ROI Disbursement - ${from} to ${formatDayAndMonth(lastCycleEnd)} ${lastYear}`;
}

// --------------------------------------------------------
// ------------------- formatDayAndMonth ------------------
//---------------------------------------------------------
function formatDayAndMonth(date: Date): string {
    return `${date.getUTCDate()} ${MONTH_ABBREVIATIONS[date.getUTCMonth()]}`;
}


