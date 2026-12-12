import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AdminInvestorNotificationQuery,
  AdminSendAllInvestorNotificationInput,
  AdminSendInvestorNotificationInput,
} from '@investment-platform/contracts/adminInvestorNotification';
import { InvestorNotificationType, Prisma } from '@investment-platform/db';
import type { Env } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { fetchData } from '../../utils/common/fetchData.util';

@Injectable()
export class InvestorNotificationService {
  // private readonly logger = new Logger(InvestorNotificationService.name);

  // Rows per createMany statement for a broadcast (env-validated, default 1000).
  private readonly insertChunkSize: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.insertChunkSize = config.get('NOTIFICATION_INSERT_CHUNK_SIZE', {
      infer: true,
    });
  }

  // --------------------------------------------------------
  // --------------- FindAll Investor Notification -----------
  //---------------------------------------------------------
  // GET /api/admin/investor-notification?search=profit&type=investor_selected_notification
  //   &isRead=false&investorId=&page=1&limit=10&sortBy=createdAt&sortOrder=desc
  async findAllAdminInvestorNotification(
    query: AdminInvestorNotificationQuery,
  ) {
    const {
      search,
      type,
      isRead,
      investorId,
      page,
      limit,
      sortBy,
      sortOrder,
    } = query;

    const where: Prisma.InvestorNotificationWhereInput = {
      ...(type && { type }),
      ...(isRead !== undefined && { isRead }),   // undefined used for store false value.
      ...(investorId && { investorId }),
      ...(search && {
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { message: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const orderBy: Prisma.InvestorNotificationOrderByWithRelationInput[] = [
      { [sortBy]: sortOrder },
      // Tie-breaker on id keeps pagination deterministic.
      { id: 'asc' },
    ];

    // The recipient is selected alongside each row so the admin can tell
    // which investor a notification was sent to.
    const [notifications, total] = await fetchData(
      this.prisma.investorNotification,
      where,
      orderBy,
      page,
      limit,
      {
        select: {
          id: true,
          type: true,
          title: true,
          message: true,
          referenceId: true,
          clickLink: true,
          isRead: true,
          readAt: true,
          createdAt: true,
          investor: {
            select: {
              id: true,
              fullname: true,
            },
          },
        },
      },
    );

    return {
      message: 'Notifications fetched successfully',
      success: true,
      data: notifications,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // --------------------------------------------------------
  // ----------- Send Notification To Investors -------------
  //---------------------------------------------------------
  async sendToInvestors(input: AdminSendInvestorNotificationInput) {
    const { investorIds, title, message, clickLink } = input;

    const investors = await this.prisma.investor.findMany({
      where: { id: { in: investorIds } },
      select: { id: true },
    });

    const foundIds = new Set(investors.map((investor) => investor.id));
    const missingIds = investorIds.filter((id) => !foundIds.has(id));

    if (missingIds.length > 0) {
      throw new BadRequestException(
        `Investor not found: ${missingIds.join(', ')}`,
      );
    }

    const data: Prisma.InvestorNotificationCreateManyInput[] = investorIds.map(
      (investorId) => ({
        investorId,
        type: InvestorNotificationType.investor_selected_notification,
        title,
        message: message ?? null,
        clickLink: clickLink ?? null,
        isRead: false,
      }),
    );

    const { count } = await this.prisma.investorNotification.createMany({
      data,
    });

    // this.logger.log(`Sent notification "${title}" to ${count} investor(s)`);

    return {
      message: `Notification sent to ${count} investor${count === 1 ? '' : 's'}`,
      success: true,
      data: {
        recipientCount: count,
        investorIds,
      },
    };
  }

  // --------------------------------------------------------
  // --------- Send Notification To All Investors -----------
  //---------------------------------------------------------
  // POST /api/admin/investor-notification/all
  // Writes the same notification for every investor on the platform.
  // async sendToAllInvestors(input: AdminSendAllInvestorNotificationInput) {
  //   const { title, message, clickLink } = input;

  //   // Only the ids are needed; the notification content is the same for all.
  //   const investors = await this.prisma.investor.findMany({
  //     select: { id: true },
  //   });

  //   if (investors.length === 0) {
  //     return {
  //       message: 'No investors to notify',
  //       success: true,
  //       data: { recipientCount: 0 },
  //     };
  //   }

  //   const data: Prisma.InvestorNotificationCreateManyInput[] = investors.map(
  //     ({ id: investorId }) => ({
  //       investorId,
  //       type: InvestorNotificationType.investor_selected_notification,
  //       title,
  //       message: message ?? null,
  //       clickLink: clickLink ?? null,
  //       isRead: false,
  //     }),
  //   );

  //   let count = 0;

  //   for (let i = 0; i < data.length; i += this.insertChunkSize) {
  //     const { count: chunkCount } =
  //       await this.prisma.investorNotification.createMany({
  //         data: data.slice(i, i + this.insertChunkSize),
  //       });

  //     count += chunkCount;
  //   }

  //   return {
  //     message: `Notification sent to ${count} investor${count === 1 ? '' : 's'}`,
  //     success: true,
  //     data: { recipientCount: count },
  //   };
  // }
}
