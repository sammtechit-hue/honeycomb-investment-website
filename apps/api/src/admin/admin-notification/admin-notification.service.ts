import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { AdminNotificationQuery } from '@investment-platform/contracts/notification';
import { Prisma } from '@investment-platform/db';
import { PrismaService } from '../../prisma/prisma.service';
import { fetchData } from '../../utils/common/fetchData.util';

@Injectable()
export class AdminNotificationService {
    private readonly logger = new Logger(AdminNotificationService.name);

    constructor(private readonly prisma: PrismaService) {}

    // --------------------------------------------------------
    // --------------- FindAll Admin Notification -------------
    //---------------------------------------------------------
    //  http://localhost:3000/api/admin-notification?search=payout&type=upcoming_payout&isRead=false&page=1&limit=10&sortBy=createdAt&sortOrder=desc
    async findAllAdminNotification(query: AdminNotificationQuery) {
        const {
            search,
            type,
            isRead,
            referenceId,
            page,
            limit,
            sortBy,
            sortOrder,
        } = query;

        const where: Prisma.AdminNotificationWhereInput = {
            ...(type && { type }),
            ...(isRead !== undefined && { isRead }),   //undefined used for store false value.
            ...(referenceId && { referenceId }),
            ...(search && {
                message: { contains: search, mode: 'insensitive' },
            }),
        };

        const orderBy: Prisma.AdminNotificationOrderByWithRelationInput[] = [
            { [sortBy]: sortOrder },
            { id: 'asc' },
        ];

        const [notifications, total] = await fetchData(
            this.prisma.adminNotification,
            where,
            orderBy,
            page,
            limit,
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
    // --------------- FindOne Admin Notification -------------
    //---------------------------------------------------------
    async findOneAdminNotification(id: string) {
        const notification = await this.prisma.adminNotification.findUnique({
            where: { id },
        });

        if (!notification) {
            throw new NotFoundException('Notification not found');
        }

        return {
            message: 'Notification fetched successfully',
            success: true,
            data: notification,
        };
    }

    // --------------------------------------------------------
    // --------------- Remove Admin Notification -------------
    //---------------------------------------------------------
    // Keeps the notification table from growing forever. Called by cron:
    // purges every notification created more than 3 months ago.
    async removeAdminNotification() {
        const threeMonthsAgo = new Date();
        threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

        const { count } = await this.prisma.adminNotification.deleteMany({
            where: { createdAt: { lt: threeMonthsAgo } },
        });

        this.logger.log(
            `Purged ${count} admin notifications older than 3 months`,
        );

        return {
            message: 'Old notifications removed successfully',
            success: true,
            data: { deletedCount: count },
        };
    }
}
