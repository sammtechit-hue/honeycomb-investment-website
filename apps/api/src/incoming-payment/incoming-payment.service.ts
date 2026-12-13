import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, AdminNotificationType } from '@investment-platform/db';
import { PrismaService } from '../prisma/prisma.service';
import { CreateIncomingPaymentDto } from './dto/create-incoming-payment.dto';
import { UpdateIncomingPaymentDto } from './dto/update-incoming-payment.dto';
import { IncomingPaymentQueryDto } from './dto/query-incoming-payment.dto';
import { buildOrderBy } from '../utils/common/build-order-by.util';
import { fetchData } from '../utils/common/fetchData.util';
import { findInvestorId } from '../utils/common/investor.utils';

const INCOMING_PAYMENT_CREATE_SELECT = {
  id: true,
  investmentId: true,
  amount: true,
  paymentMethod: true,
  screenshotUrl: true,
  senderAccountInfo: true,
  status: true,
  createdAt: true,
} satisfies Prisma.IncomingPaymentSelect;

// The investment a payment belongs to, as the investor sees it. The admin
// select additionally carries the investor's name; an investor already knows
// their own, so it is left out here.
const INCOMING_PAYMENT_INVESTMENT_SELECT = {
  id: true,
  initialAmount: true,
  currentAmount: true,
  status: true,
  projectId: true,
  project: { select: { name: true } },
} satisfies Prisma.InvestmentSelect;

const INCOMING_PAYMENT_LIST_SELECT = {
  id: true,
  investmentId: true,
  amount: true,
  paymentMethod: true,
  screenshotUrl: true,
  senderAccountInfo: true,
  confirmedAt: true,
  status: true,

  createdAt: true,
  updatedAt: true,

  investment: { select: INCOMING_PAYMENT_INVESTMENT_SELECT },
} satisfies Prisma.IncomingPaymentSelect;

@Injectable()
export class IncomingPaymentService {
  constructor(private readonly prisma: PrismaService) { }

  
  // For Getting All IncomingPayment's Data of an Investor
  // Example: GET /api/incoming-payment?investmentId=&status=pending&paymentMethod=bank
  //   &minAmount=&maxAmount=&search=&page=1&limit=10&sortBy=createdAt&sortOrder=desc
  async findAllPayment(query: IncomingPaymentQueryDto, userId: string | undefined) {
    if (!userId) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    // Investor-facing routes are always scoped to the logged-in investor.
    const investorId = await findInvestorId(this.prisma, userId);

    const {
      investmentId,
      status,
      paymentMethod,
      minAmount,
      maxAmount,
      search,
      page,
      limit,
      sortBy,
      sortOrder,
    } = query;

    const where: Prisma.IncomingPaymentWhereInput = {
      // Scope first: only payments on the caller's own investments. The
      // `investorId` filter in the contract is intentionally ignored here so
      // the scope cannot be widened by the query string.
      investment: { investorId },
      ...(investmentId && { investmentId }),
      ...(status && { status }),
      ...(paymentMethod && { paymentMethod }),
      // Payment amount range.
      ...((minAmount !== undefined || maxAmount !== undefined) && {
        amount: {
          ...(minAmount !== undefined && { gte: minAmount }),
          ...(maxAmount !== undefined && { lte: maxAmount }),
        },
      }),
      // Free-text search over the caller's own sender account info.
      ...(search && {
        senderAccountInfo: { contains: search, mode: 'insensitive' },
      }),
    };

    // `sortBy` is the contract's per-resource allowlist; buildOrderBy adds the
    // id tie-breaker that keeps pagination deterministic.
    const orderBy = buildOrderBy<Prisma.IncomingPaymentOrderByWithRelationInput>(
      sortBy,
      sortOrder,
    );

    // Current page and total count in parallel.
    const [payments, total] = await fetchData(
      this.prisma.incomingPayment,
      where,
      orderBy,
      page,
      limit,
      { select: INCOMING_PAYMENT_LIST_SELECT },
    );

    return {
      message: 'Incoming payments fetched successfully',
      success: true,
      data: payments,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // For Getting One IncomingPayment's Data
  async findOnePayment(id: string, userId: string | undefined) {
    if (!userId) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    const investorId = await findInvestorId(this.prisma, userId);

    const payment = await this.prisma.incomingPayment.findUnique({
      where: { id },
      select: {
        ...INCOMING_PAYMENT_LIST_SELECT,
        // Only used for the ownership check below, then stripped.
        investment: {
          select: { ...INCOMING_PAYMENT_INVESTMENT_SELECT, investorId: true },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException(`IncomingPayment not found!`);
    }

    if (payment.investment.investorId !== investorId ){
      throw new ForbiddenException('Invalid incoming payment!');
    }

    const {
      investment: { investorId: ownerId, ...investment },
      ...data
    } = payment;

    return {
      message: 'Incoming payment fetched successfully',
      success: true,
      data: { ...data, investment },
    };
  }

  // For Creating IncomingPayment — POST /api/incoming-payment. Investor
  async createPayment(dto: CreateIncomingPaymentDto, userId: string | undefined) {
    if (!userId) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    const amount = new Prisma.Decimal(dto.amount);

    const investment = await this.prisma.investment.findUnique({
      where: { id: dto.investmentId },
      select: {
        id: true,
        investor: { select: { userId: true, status: true } },
        incomingPayments: { select: { id: true } },
      },
    });

    if (!investment) {
      throw new NotFoundException('Investment not found');
    }

    // Ownership scoping: 403 (not 404) for another investor's record so
    // investment IDs cannot be enumerated.
    if (investment.investor.userId !== userId) {
      throw new ForbiddenException(
        'Invalid investment!',
      );
    }

    // Payment is made from the portal, which opens once the account
    // application is approved.
    if (investment.investor.status !== 'active') {
      throw new ForbiddenException(
        'You can record a payment once your account is approved.',
      );
    }

    // An investment takes exactly one payment (no installments).
    if (investment.incomingPayments) {
      throw new ConflictException(
        'A payment has already been recorded for this investment.',
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const payment = await tx.incomingPayment.create({
          data: {
            amount,
            paymentMethod: dto.paymentMethod,
            screenshotUrl: dto.screenshotUrl,
            senderAccountInfo: dto.senderAccountInfo ?? null,
            status: 'pending',
            investment: { connect: { id: investment.id } },
          },
          // select: INCOMING_PAYMENT_CREATE_SELECT,
        });

        await tx.adminNotification.create({
          data: {
            type: 'incoming_payments' as AdminNotificationType,
            referenceId: payment.id,
            message: `New incoming payment: ${amount.toFixed(2)} via ${dto.paymentMethod} (Status: pending) is waiting for your manual review.`,
            isRead: false,
            clickLink: `/admin/incoming-payment/${payment.id}`,
          },
        });

        return {
          message: 'IncomingPayment Created Successfully',
          success: true,
          // data: payment,
        };
      });
    } catch (err) {
      // Two submissions racing past the check above: the unique
      // investment_id rejects the second (P2002, or P2014 when Prisma
      // catches it as a one-to-one relation violation).
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        (err.code === 'P2002' || err.code === 'P2014')
      ) {
        throw new ConflictException(
          'A payment has already been recorded for this investment.',
        );
      }
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2003'
      ) {
        throw new BadRequestException(
          'One or more referenced records do not exist.',
        );
      }
      // P2000 = value too long for column (e.g. senderAccountInfo over
      // VARCHAR(150)). Surface as 400 instead of 500.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2000'
      ) {
        throw new BadRequestException(
          'One of the provided values is too long for its field.',
        );
      }
      throw err;
    }
  }

  // // For updating IncomingPayment Information
  // async update(id: string, updateIncomingPaymentDto: UpdateIncomingPaymentDto) {
  //   return {
  //     message: 'IncomingPayment Updated Successfully',
  //   };
  // }

  // // For deleting IncomingPayment
  // async remove(id: string) {
  //   return {
  //     message: 'IncomingPayment Deleted Successfully',
  //   };
  // }
}
