import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { investmentPeriodDisbursementError } from '@investment-platform/contracts/investment';
import type {
  InvestmentRenewalRequestQuery,
  InvestmentRenewalRequestUpdateInput,
} from '@investment-platform/contracts/investmentRenewalRequest';
import {
  AuditAction,
  InvestmentStatus,
  LogModule,
  LogSeverity,
  LogStatus,
  Prisma,
  RenewalRequestStatus,
} from '@investment-platform/db';
import type { RequestAuditContext } from '../../utils/common types';
import { PrismaService } from '../../prisma/prisma.service';
import { addMonths } from '../../utils/common/bangladeshTime.util';
import { buildOrderBy } from '../../utils/common/build-order-by.util';
import { fetchData } from '../../utils/common/fetchData.util';

const ADMIN_RENEWAL_REQUEST_SELECT = {
  id: true,
  status: true,
  requestedPeriodMonths: true,
  rejectionReason: true,
  adminNote: true,
  reviewedBy: true,
  reviewedAt: true,
  createdAt: true,
  updatedAt: true,
  investmentId: true,
  investorId: true,
  investment: {
    select: {
      status: true,
      investmentPeriodMonths: true,
      disbursementPeriod: true,
      agreementEndDate: true,
      investor: { select: { id: true, fullname: true } },
      project: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.InvestmentRenewalRequestSelect;

@Injectable()
export class InvestmentRenewalRequestService {
  constructor(private readonly prisma: PrismaService) {}

  // -----------------------------------------------------------------------------
  // ------------------------ Find All Renewal Requests --------------------------
  // -----------------------------------------------------------------------------
  // GET /api/admin/investment-renewal-request?search=&status=&investmentId=
  //   &investorId=&page=1&limit=10&sortBy=createdAt&sortOrder=desc
  async findAll(query: InvestmentRenewalRequestQuery) {
    const {
      search,
      status,
      investmentId,
      investorId,
      page,
      limit,
      sortBy,
      sortOrder,
    } = query;

    // Only the filters the caller actually sent are applied.
    const where: Prisma.InvestmentRenewalRequestWhereInput = {
      ...(status && { status }),
      ...(investmentId && { investmentId }),
      ...(investorId && { investorId }),
      ...(search && {
        OR: [
          {
            investor: {
              fullname: { contains: search, mode: 'insensitive' },
            },
          },
          {
            investment: {
              project: {
                name: { contains: search, mode: 'insensitive' },
              },
            },
          },
        ],
      }),
    };

    // Tie-breaker on id keeps pagination deterministic.
    const orderBy =
      buildOrderBy<Prisma.InvestmentRenewalRequestOrderByWithRelationInput>(
        sortBy,
        sortOrder,
      );

    const [renewalRequests, total] = await fetchData(
      this.prisma.investmentRenewalRequest,
      where,
      orderBy,
      page,
      limit,
      { select: ADMIN_RENEWAL_REQUEST_SELECT },
    );

    return {
      message: 'Renewal requests fetched successfully',
      success: true,
      data: renewalRequests,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // -----------------------------------------------------------------------------
  // ------------------------- Find One Renewal Request --------------------------
  // -----------------------------------------------------------------------------
  // GET /api/admin/investment-renewal-request/:id
  async findOne(id: string) {
    const renewalRequest = await this.prisma.investmentRenewalRequest.findUnique(
      {
        where: { id },
        select: ADMIN_RENEWAL_REQUEST_SELECT,
      },
    );

    if (!renewalRequest) {
      throw new NotFoundException(`Renewal request with id ${id} not found`);
    }

    return {
      message: 'Renewal request fetched successfully',
      success: true,
      data: renewalRequest,
    };
  }

  // -----------------------------------------------------------------------------
  // -------------------------- Review Renewal Request ---------------------------
  // -----------------------------------------------------------------------------
  async review(
    id: string,
    updateRenewalRequestDto: InvestmentRenewalRequestUpdateInput,
    adminUserId?: string,
    context?: RequestAuditContext,
  ) {
    const [existingRenewalRequest, admin] = await Promise.all([
      this.prisma.investmentRenewalRequest.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          requestedPeriodMonths: true,
          investment: {
            select: {
              id: true,
              status: true,
              investmentPeriodMonths: true,
              disbursementPeriod: true,
              agreementEndDate: true,
            },
          },
        },
      }),
      adminUserId
        ? this.prisma.adminProfile.findUnique({
            where: { userId: adminUserId },
            select: { id: true, name: true },
          })
        : Promise.resolve(null),
    ]);

    if (!existingRenewalRequest) {
      throw new NotFoundException(`Renewal request with id ${id} not found`);
    }

    // Only a pending request can be reviewed; terminal states are read-only.
    if (existingRenewalRequest.status !== RenewalRequestStatus.pending) {
      throw new ConflictException(
        `Renewal request is already ${existingRenewalRequest.status} and can no longer be reviewed.`,
      );
    }

    const isApproved =
      updateRenewalRequestDto.status === RenewalRequestStatus.approved;

    // An admin may adjust the requested period during review; otherwise the
    // investor's requested period is used.
    const monthsToMerge =
      updateRenewalRequestDto.requestedPeriodMonths ??
      existingRenewalRequest.requestedPeriodMonths;

    // Approving extends the investment term by the requested months.
    const mergedPeriodMonths = isApproved
      ? (existingRenewalRequest.investment.investmentPeriodMonths ?? 0) +
        monthsToMerge
      : undefined;

    // The agreement ends when the (extended) term ends, so moving the term
    // forward by `monthsToMerge` moves the agreement end date the same way.
    // A missing end date stays missing — there is nothing to extend.
    const extendedAgreementEndDate =
      isApproved && existingRenewalRequest.investment.agreementEndDate
        ? addMonths(
            existingRenewalRequest.investment.agreementEndDate,
            monthsToMerge,
          )
        : undefined;

    if (isApproved) {
      if (existingRenewalRequest.investment.status !== InvestmentStatus.active) {
        throw new BadRequestException(
          'Only an active investment can be renewed.',
        );
      }

      // console.log(mergedPeriodMonths)
      // console.log(existingRenewalRequest.investment.disbursementPeriod)

      // The extended term must stay aligned with the profit payout cycle.
      const periodError = investmentPeriodDisbursementError({
        investmentPeriodMonths: mergedPeriodMonths,
        disbursementPeriod:
          existingRenewalRequest.investment.disbursementPeriod,
      });

      if (periodError) {
        throw new BadRequestException(periodError);
      }
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const result = await tx.investmentRenewalRequest.updateMany({
          where: { id, status: RenewalRequestStatus.pending },
          data: {
            status: updateRenewalRequestDto.status,
            requestedPeriodMonths: monthsToMerge,
            reviewedBy: adminUserId ?? null,
            reviewedAt: new Date(),
            ...(updateRenewalRequestDto.rejectionReason !== undefined && {
              rejectionReason: updateRenewalRequestDto.rejectionReason,
            }),
            ...(updateRenewalRequestDto.adminNote !== undefined && {
              adminNote: updateRenewalRequestDto.adminNote,
            }),
          },
        });

        if (result.count === 0) {
          throw new ConflictException(
            'This renewal request changed while it was being reviewed. Reload and try again.',
          );
        }

        if (isApproved && mergedPeriodMonths !== undefined) {
          await tx.investment.update({
            where: { id: existingRenewalRequest.investment.id },
            data: {
              investmentPeriodMonths: mergedPeriodMonths,
              ...(extendedAgreementEndDate && {
                agreementEndDate: extendedAgreementEndDate,
              }),
            },
            select: { id: true },
          });
        }

        const updatedRenewalRequest =
          await tx.investmentRenewalRequest.findUniqueOrThrow({
            where: { id },
            select: ADMIN_RENEWAL_REQUEST_SELECT,
          });

        await tx.auditLog.create({
          data: {
            adminName: admin?.name ?? 'Admin',
            adminProfileId: admin?.id ?? null,
            action: AuditAction.investment_renewal_request_reviewed,
            module: LogModule.INVESTMENT,
            severity: LogSeverity.INFO,
            status: LogStatus.SUCCESS,
            targetLabel: `Investment renewal request ${updateRenewalRequestDto.status}: ${updatedRenewalRequest.id}`,
            targetTable: 'investment_renewal_requests',
            targetId: updatedRenewalRequest.id,
            oldValue: {
              status: existingRenewalRequest.status,
              requestedPeriodMonths:
                existingRenewalRequest.requestedPeriodMonths,
              investmentPeriodMonths:
                existingRenewalRequest.investment.investmentPeriodMonths,
              agreementEndDate:
                existingRenewalRequest.investment.agreementEndDate?.toISOString() ??
                null,
            } as Prisma.InputJsonValue,
            newValue: {
              status: updatedRenewalRequest.status,
              requestedPeriodMonths:
                updatedRenewalRequest.requestedPeriodMonths,
              investmentPeriodMonths:
                updatedRenewalRequest.investment.investmentPeriodMonths,
              agreementEndDate:
                updatedRenewalRequest.investment.agreementEndDate?.toISOString() ??
                null,
            } as Prisma.InputJsonValue,
            ipAddress: context?.ipAddress ?? null,
            userAgent: context?.userAgent ?? null,
            sessionId: context?.sessionId ?? null,
          },
        });

        return {
          message: isApproved
            ? 'Renewal request approved and investment period extended successfully'
            : 'Renewal request rejected successfully',
          success: true,
          data: updatedRenewalRequest,
        };
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2025'
      ) {
        throw new ConflictException(
          'This renewal request changed while it was being reviewed. Reload and try again.',
        );
      }
      throw err;
    }
  }
}
