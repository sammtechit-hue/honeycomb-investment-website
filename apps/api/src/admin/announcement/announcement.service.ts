import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    AuditAction,
    LogModule,
    LogSeverity,
    LogStatus,
    Prisma,
} from '@investment-platform/db';
import type {
    AnnouncementCreateInput,
    AnnouncementQuery,
    AnnouncementUpdateInput,
} from '@investment-platform/contracts/announcement';
import { PrismaService } from '../../prisma/prisma.service';
import type { RequestAuditContext } from '../../utils/common types';
import { fetchData } from '../../utils/common/fetchData.util';
import { buildOrderBy } from '../../utils/common/build-order-by.util';

@Injectable()
export class AnnouncementService {
    constructor(private readonly prisma: PrismaService) { }

    // --------------------------------------------------------
    // --------------- List Announcements ---------------
    //---------------------------------------------------------
    // GET /api/admin/announcement
    async findAllAnnouncement(query: AnnouncementQuery) {
        const {
            search,
            status,
            priority,
            isPinned,
            page,
            limit,
            sortBy,
            sortOrder,
        } = query;

        // 1. Build the WHERE clause from whichever filters were provided.
        const where: Prisma.AnnouncementWhereInput = {
            ...(status && { status }),
            ...(priority && { priority }),
            ...(isPinned !== undefined && { isPinned }),
            ...(search && {
                OR: [
                    { title: { contains: search, mode: 'insensitive' } },
                    { body: { contains: search, mode: 'insensitive' } },
                ],
            }),
        };

        // Tie-breaker on id keeps pagination deterministic.
        const orderBy = buildOrderBy<Prisma.AnnouncementOrderByWithRelationInput>(
            sortBy,
            sortOrder,
        );

        // 2. Rows plus the admin names the table shows for each post.
        const [announcements, total] = await fetchData(
            this.prisma.announcement,
            where,
            orderBy,
            page,
            limit,
            {
                include: {
                    createdBy: { select: { id: true, name: true } },
                    updatedBy: { select: { id: true, name: true } },
                },
            },
        );

        const totalPages = Math.ceil(total / limit);

        return {
            message: 'Announcements fetched successfully',
            success: true,
            data: announcements,
            meta: {
                page,
                limit,
                total,
                totalPages,
            },
        };
    }

    // --------------------------------------------------------
    // --------------- Create Announcement -------------
    //---------------------------------------------------------
    // POST /api/admin/announcement
    async createAnnouncement(
        input: AnnouncementCreateInput,
        userId?: string,
        context?: RequestAuditContext,
    ) {

        // createdById is a required FK to AdminProfile — a User without one
        // cannot own an announcement.
        const adminProfile = await this.prisma.adminProfile.findUnique({
            where: { userId },
            select: { id: true, name: true },
        });

        if (!adminProfile) {
            throw new ForbiddenException(
                'invalid admin account!',
            );
        }

        // An announcement is created to be written or published, not archived.
        if (input.status === 'archived') {
            throw new BadRequestException(
                'A new announcement cannot be created as archived',
            );
        }

        // Publishing without a publish time means "publish now". A future
        // publishedAt keeps the post scheduled (see schema.prisma §25).
        const publishedAt =
            input.status === 'published'
                ? input.publishedAt ?? new Date()
                : input.publishedAt ?? null;

        const expiresAt = input.expiresAt ?? null;

        // Re-checked here because publishedAt may have been defaulted above.
        // if (publishedAt && expiresAt && expiresAt <= publishedAt) {
        //     throw new BadRequestException('expiresAt must be after publishedAt');
        // }

        try {
            const announcement = await this.prisma.$transaction(async (tx) => {
                const created = await tx.announcement.create({
                    data: {
                        title: input.title,
                        body: input.body,
                        priority: input.priority,
                        status: input.status,
                        isPinned: input.isPinned,
                        attachmentUrl: input.attachmentUrl ?? null,
                        publishedAt,
                        expiresAt,
                        createdById: adminProfile.id,
                    },
                });

                await tx.auditLog.create({
                    data: {
                        adminName: adminProfile.name ?? 'Admin',
                        adminProfileId: adminProfile.id,
                        action: AuditAction.announcement_created,
                        module: LogModule.ANNOUNCEMENT,
                        severity: LogSeverity.INFO,
                        status: LogStatus.SUCCESS,
                        targetLabel: `Announcement Created: ${created.title}`,
                        targetTable: 'announcements',
                        targetId: created.id,
                        statement: `Admin ${adminProfile.name ?? 'Admin'} created announcement "${created.title}" (${created.status})`,
                        oldValue: Prisma.DbNull,
                        newValue: toAnnouncementSnapshot(created) as unknown as Prisma.InputJsonValue,
                        ipAddress: context?.ipAddress ?? null,
                        userAgent: context?.userAgent ?? null,
                        sessionId: context?.sessionId ?? null,
                    },
                });

                return created;
            });

            return {
                message: 'Announcement created successfully',
                success: true,
                data: announcement,
            };
        } catch (err) {
            // Only translate errors we can describe; anything else is a 500.
            if (err instanceof Prisma.PrismaClientKnownRequestError) {
                if (err.code === 'P2003') {
                    throw new BadRequestException(
                        'One or more referenced records do not exist',
                    );
                }
            }
            throw err;
        }
    }

    // --------------------------------------------------------
    // --------------- Update Announcement -------------
    //---------------------------------------------------------
    // PATCH /api/admin/announcement/:id
    async updateAnnouncement(
        id: string,
        input: AnnouncementUpdateInput,
        userId?: string,
        context?: RequestAuditContext,
    ) {
        // Prisma skips `undefined` keys, so only fields the client sent are written.
        if (Object.values(input).every((value) => value === undefined)) {
            throw new BadRequestException('No fields provided to update');
        }

        // Both reads only need id / userId, so they run in parallel.
        // updatedById is a FK to AdminProfile, so the editor must own one.
        const [adminProfile, existingAnnouncement] = await Promise.all([
            this.prisma.adminProfile.findUnique({
                where: { userId },
                select: { id: true, name: true },
            }),
            this.prisma.announcement.findUnique({
                where: { id },
            }),
        ]);

        if (!adminProfile) {
            throw new ForbiddenException(
                'invalid admin account!',
            );
        }

        if (!existingAnnouncement) {
            throw new NotFoundException(`Announcement with id ${id} not found`);
        }

        // An archived announcement is history; it is kept as it was published.
        if (existingAnnouncement.status === 'archived') {
            throw new BadRequestException(
                'An archived announcement cannot be updated',
            );
        }

        // Merge the partial input with the stored row, so the cross-field check
        // runs on the values the row will have after the update.
        let publishedAt =
            input.publishedAt !== undefined
                ? input.publishedAt
                : existingAnnouncement.publishedAt;

        const expiresAt =
            input.expiresAt !== undefined
                ? input.expiresAt
                : existingAnnouncement.expiresAt;

        // Publishing an announcement that was never published stamps "now".
        // A future publishedAt keeps the post scheduled (see schema.prisma §25).
        if (input.status === 'published' && publishedAt == null) {
            publishedAt = new Date();
        }

        if (publishedAt && expiresAt && expiresAt <= publishedAt) {
            throw new BadRequestException('expiresAt must be after publishedAt');
        }

        // Unchecked input takes the scalar FK directly instead of a nested connect.
        const data: Prisma.AnnouncementUncheckedUpdateInput = {
            ...(input.title !== undefined && { title: input.title }),
            ...(input.body !== undefined && { body: input.body }),
            ...(input.priority !== undefined && { priority: input.priority }),
            ...(input.status !== undefined && { status: input.status }),
            ...(input.isPinned !== undefined && { isPinned: input.isPinned }),
            ...(input.attachmentUrl !== undefined && {
                attachmentUrl: input.attachmentUrl ?? null,
            }),
            publishedAt,
            ...(input.expiresAt !== undefined && { expiresAt }),
            updatedById: adminProfile.id,
        };

        try {
            const announcement = await this.prisma.$transaction(async (tx) => {
                let updated;
                try {
                    updated = await tx.announcement.update({
                        where: { id, updatedAt: existingAnnouncement.updatedAt },
                        data,
                    });
                } catch (e) {
                    if (
                        e instanceof Prisma.PrismaClientKnownRequestError &&
                        e.code === 'P2025'
                    ) {
                        throw new ConflictException(
                            'Announcement was modified by someone else. Reload and try again.',
                        );
                    }
                    throw e;
                }

                await tx.auditLog.create({
                    data: {
                        adminName: adminProfile.name ?? 'Admin',
                        adminProfileId: adminProfile.id,
                        action: AuditAction.announcement_updated,
                        module: LogModule.ANNOUNCEMENT,
                        severity: LogSeverity.INFO,
                        status: LogStatus.SUCCESS,
                        targetLabel: `Announcement Updated: ${updated.title}`,
                        targetTable: 'announcements',
                        targetId: updated.id,
                        statement: `Admin ${adminProfile.name ?? 'Admin'} updated announcement "${updated.title}" (${updated.status})`,
                        oldValue: toAnnouncementSnapshot(existingAnnouncement) as unknown as Prisma.InputJsonValue,
                        newValue: toAnnouncementSnapshot(updated) as unknown as Prisma.InputJsonValue,
                        ipAddress: context?.ipAddress ?? null,
                        userAgent: context?.userAgent ?? null,
                        sessionId: context?.sessionId ?? null,
                    },
                });

                return updated;
            });

            return {
                message: 'Announcement updated successfully',
                success: true,
                data: announcement,
            };
        } catch (err) {
            // Only translate errors we can describe; anything else is a 500.
            if (err instanceof Prisma.PrismaClientKnownRequestError) {
                if (err.code === 'P2003') {
                    throw new BadRequestException(
                        'One or more referenced records do not exist',
                    );
                }
            }
            throw err;
        }
    }
}

// Shape an Announcement row for the audit log's oldValue / newValue JSON
// columns. Dates become ISO strings so the snapshot is JSON-safe.
function toAnnouncementSnapshot(announcement: {
    title: string;
    body: string;
    priority: string;
    status: string;
    isPinned: boolean;
    attachmentUrl: string | null;
    publishedAt: Date | null;
    expiresAt: Date | null;
}) {
    return {
        title: announcement.title,
        body: announcement.body,
        priority: announcement.priority,
        status: announcement.status,
        isPinned: announcement.isPinned,
        attachmentUrl: announcement.attachmentUrl,
        publishedAt: announcement.publishedAt?.toISOString() ?? null,
        expiresAt: announcement.expiresAt?.toISOString() ?? null,
    };
}
