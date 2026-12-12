import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { investmentPeriodDisbursementError } from '@investment-platform/contracts/investment';
import type {
  InvestmentRenewalRequestCreateInput,
  InvestmentRenewalRequestQuery,
} from '@investment-platform/contracts/investmentRenewalRequest';
import {
  AdminNotificationType,
  InvestmentStatus,
  Prisma,
  RenewalRequestStatus,
} from '@investment-platform/db';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.interface';
import { PrismaService } from '../prisma/prisma.service';
import { buildOrderBy } from '../utils/common/build-order-by.util';
import { fetchData } from '../utils/common/fetchData.util';
import { findInvestorId } from '../utils/common/investor.utils';

// Investor-facing view — `adminNote` stays internal.
const RENEWAL_REQUEST_SELECT = {
  id: true,
  status: true,
  requestedPeriodMonths: true,
  rejectionReason: true,
  reviewedAt: true,
  createdAt: true,
  updatedAt: true,
  investmentId: true,
  investment: {
    select: {
      id: true,
      initialAmount: true,
      currentAmount: true,
      status: true,
      agreementEndDate: true,
      project: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.InvestmentRenewalRequestSelect;

@Injectable()
export class InvestmentRenewalRequestService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    user: AuthenticatedUser,
    query: InvestmentRenewalRequestQuery,
  ) {
    if (!user.userId) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    const investorId = await findInvestorId(this.prisma, user.userId);
    const { search, status, investmentId, page, limit, sortBy, sortOrder } =
      query;

    const where: Prisma.InvestmentRenewalRequestWhereInput = {
      investorId,
      ...(status && { status }),
      ...(investmentId && { investmentId }),
      ...(search && {
        investment: {
          project: { name: { contains: search, mode: 'insensitive' } },
        },
      }),
    };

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
      { select: RENEWAL_REQUEST_SELECT },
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

  async findOne(user: AuthenticatedUser, id: string) {
    if (!user.userId) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    const investorId = await findInvestorId(this.prisma, user.userId);

    const renewalRequest = await this.prisma.investmentRenewalRequest.findFirst(
      {
        where: { id, investorId },
        select: RENEWAL_REQUEST_SELECT,
      },
    );

    if (!renewalRequest) {
      throw new NotFoundException('Renewal request not found');
    }

    return {
      message: 'Renewal request fetched successfully',
      success: true,
      data: renewalRequest,
    };
  }

  async create(
    createRenewalRequestDto: InvestmentRenewalRequestCreateInput,
    user: AuthenticatedUser,
  ) {
    if (!user.userId) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    const investorId = await findInvestorId(this.prisma, user.userId);

    const investment = await this.prisma.investment.findUnique({
      where: { id: createRenewalRequestDto.investmentId },
      select: {
        id: true,
        status: true,
        investorId: true,
        investmentPeriodMonths: true,
        disbursementPeriod: true,
        agreementEndDate: true,
        investor: { select: { fullname: true } },
      },
    });

    if (!investment) {
      throw new NotFoundException('Investment not found');
    }

    if (investment.investorId !== investorId) {
      throw new ForbiddenException('Invalid user!');
    }

    if (investment.status !== InvestmentStatus.active) {
      throw new BadRequestException(
        'Only active investments can be renewed.',
      );
    }

    // The request snapshots the current term, which the model requires.
    const previousPeriodMonths = investment.investmentPeriodMonths;
    const previousAgreementEndDate = investment.agreementEndDate;

    if (previousPeriodMonths === null || previousAgreementEndDate === null) {
      throw new BadRequestException(
        'This investment is missing its current term details and cannot be renewed.',
      );
    }

    const pendingRequest = await this.prisma.investmentRenewalRequest.findFirst(
      {
        where: {
          investmentId: investment.id,
          status: RenewalRequestStatus.pending,
        },
        select: { id: true },
      },
    );

    if (pendingRequest) {
      throw new ConflictException(
        'A renewal request for this investment is already pending.',
      );
    }

    // The renewed term must stay aligned with the profit payout cycle.
    const periodError = investmentPeriodDisbursementError({
      investmentPeriodMonths: createRenewalRequestDto.requestedPeriodMonths,
      disbursementPeriod: investment.disbursementPeriod,
    });

    if (periodError) {
      throw new BadRequestException(periodError);
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const renewalRequest = await tx.investmentRenewalRequest.create({
          data: {
            investmentId: investment.id,
            investorId,
            requestedPeriodMonths: createRenewalRequestDto.requestedPeriodMonths,
            status: RenewalRequestStatus.pending,
            previousPeriodMonths,
            previousAgreementEndDate,
          },
          select: RENEWAL_REQUEST_SELECT,
        });

        await tx.adminNotification.create({
          data: {
            type: AdminNotificationType.renewal_request,
            referenceId: renewalRequest.id,
            message:
              `New renewal request: ${investment.investor.fullname} — ${createRenewalRequestDto.requestedPeriodMonths} months`.slice(
                0,
                255,
              ),
            isRead: false,
            clickLink: `/admin/investment-renewal-request/${renewalRequest.id}`,
          },
        });

        return {
          message: 'Renewal request created successfully',
          success: true,
          data: renewalRequest,
        };
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2003'
      ) {
        throw new BadRequestException(
          'One or more referenced records do not exist.',
        );
      }
      throw err;
    }
  }
}
