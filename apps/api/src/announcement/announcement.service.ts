import { Injectable } from '@nestjs/common';
import { Prisma } from '@investment-platform/db';
import { PrismaService } from '../prisma/prisma.service';

const INVESTOR_ANNOUNCEMENT_SELECT = {
    id: true,
    title: true,
    body: true,
    isPinned: true,
    attachmentUrl: true,
    createdAt: true,
} satisfies Prisma.AnnouncementSelect;

@Injectable()
export class AnnouncementService {
    constructor(private readonly prisma: PrismaService) { }

    // --------------------------------------------------------
    // --------------- List Published Announcements -----------
    //---------------------------------------------------------
    async findPublishedAnnouncements() {
        const announcements = await this.prisma.announcement.findMany({
            where: {
                status: 'published',
            },
            orderBy: [
                { isPinned: 'desc' },
                { publishedAt: 'desc' },
                { id: 'asc' },
            ],
            select: INVESTOR_ANNOUNCEMENT_SELECT,
        });

        return {
            message: 'Announcements fetched successfully',
            success: true,
            data: announcements,
        };
    }
}
