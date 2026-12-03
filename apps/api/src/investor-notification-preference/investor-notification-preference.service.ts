import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { InvestorNotificationPreferenceQuery } from '@investment-platform/contracts/investorNotificationPreference';
import {
  InvestorNotificationType,
  Prisma,
} from '@investment-platform/db';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.interface';
import { PrismaService } from '../prisma/prisma.service';
import { fetchData } from '../utils/common/fetchData.util';

// Every investor gets one preference row per notification type. The enum is
// the source of the list, so a type added in Prisma is created automatically.
const NOTIFICATION_TYPES = Object.values(InvestorNotificationType);

@Injectable()
export class InvestorNotificationPreferenceService {
  constructor(private readonly prisma: PrismaService) {}

  // --------------------------------------------------------
  // --------- FindAll Investor Notification Preference -----
  //---------------------------------------------------------
  //  http://localhost:3000/api/investor-notification-preference?type=investment_renewal&isEnabled=true&page=1&limit=10&sortBy=type&sortOrder=asc
  async findAll(
    user: AuthenticatedUser,
    query: InvestorNotificationPreferenceQuery,
  ) {
    if (!user.userId) {
      throw new UnauthorizedException('Session is no longer valid');
    }

    // Resolve the investor profile behind this login so the list is scoped to
    // the caller — another investor's preferences can never be read here.
    const investor = await this.prisma.investor.findUnique({
      where: { userId: user.userId },
      select: { id: true },
    });

    if (!investor) {
      throw new NotFoundException('No investor profile found for the user');
    }

    // Investors created after the backfill can be missing rows; fill them with
    // the model default (enabled) before listing.
    await this.ensurePreferences(investor.id);

    const { type, isEnabled, page, limit, sortBy, sortOrder } = query;

    const where: Prisma.InvestorNotificationPreferenceWhereInput = {
      investorId: investor.id,
      ...(type && { type }),
      ...(isEnabled !== undefined && { isEnabled }), // undefined keeps a false filter intact
    };

    const orderBy: Prisma.InvestorNotificationPreferenceOrderByWithRelationInput[] =
      [
        { [sortBy]: sortOrder },
        // Tie-breaker on id keeps pagination deterministic.
        { id: 'asc' },
      ];

    // Explicit select — only what the preferences screen renders.
    const [preferences, total] = await fetchData(
      this.prisma.investorNotificationPreference,
      where,
      orderBy,
      page,
      limit,
      {
        select: {
          id: true,
          type: true,
          isEnabled: true,
          updatedAt: true,
        },
      },
    );

    return {
      message: 'Notification preferences fetched successfully',
      success: true,
      data: preferences,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // One row per notification type per investor. `skipDuplicates` makes this
  // safe to call on every read and preserves any preference the investor
  // already changed.
  private async ensurePreferences(investorId: string) {
    const existing = await this.prisma.investorNotificationPreference.findMany({
      where: { investorId },
      select: { type: true },
    });

    const existingTypes = new Set(existing.map((preference) => preference.type));
    const missingTypes = NOTIFICATION_TYPES.filter(
      (type) => !existingTypes.has(type),
    );

    if (missingTypes.length === 0) {
      return;
    }

    await this.prisma.investorNotificationPreference.createMany({
      data: missingTypes.map((type) => ({ investorId, type })),
      skipDuplicates: true,
    });
  }
}
