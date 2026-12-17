import {
    Body,
    Controller,
    Get,
    Headers,
    HttpCode,
    HttpStatus,
    Ip,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
    UseGuards,
    UsePipes,
} from '@nestjs/common';
import { ZodValidationPipe } from 'nestjs-zod';
import { Role } from '@investment-platform/db';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../auth/types/jwt-payload.interface';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { AnnouncementQueryDto } from './dto/query-announcement.dto';
import { AnnouncementService } from './announcement.service';

@Controller('admin/announcement')
@UsePipes(ZodValidationPipe)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.MODERATOR)
export class AnnouncementController {
    constructor(
        private readonly announcementService: AnnouncementService,
    ) { }

    // GET /api/admin/announcement?search=&status=published&priority=urgent&isPinned=true&page=1&limit=10&sortBy=createdAt&sortOrder=desc
    @Get()
    @HttpCode(HttpStatus.OK)
    findAll(@Query() query: AnnouncementQueryDto) {
        return this.announcementService.findAllAnnouncement(query);
    }

    // POST /api/admin/announcement
    @Post()
    @HttpCode(HttpStatus.CREATED)
    create(
        @Body() createAnnouncementDto: CreateAnnouncementDto,
        @CurrentUser() user: AuthenticatedUser,
        @Ip() ip?: string,
        @Headers('user-agent') userAgent?: string,
        @Headers('x-session-id') sessionId?: string,
    ) {
        const context = {
            ipAddress: ip,
            userAgent: userAgent,
            sessionId: sessionId,
        };

        // user.userId is the User.id attached by JwtAuthGuard/JwtStrategy.
        return this.announcementService.createAnnouncement(
            createAnnouncementDto,
            user?.userId,
            context,
        );
    }

    // PATCH /api/admin/announcement/:id
    @Patch(':id')
    @HttpCode(HttpStatus.OK)
    update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() updateAnnouncementDto: UpdateAnnouncementDto,
        @CurrentUser() user: AuthenticatedUser,
        @Ip() ip?: string,
        @Headers('user-agent') userAgent?: string,
        @Headers('x-session-id') sessionId?: string,
    ) {
        const context = {
            ipAddress: ip,
            userAgent: userAgent,
            sessionId: sessionId,
        };

        // user.userId is the User.id attached by JwtAuthGuard/JwtStrategy.
        return this.announcementService.updateAnnouncement(
            id,
            updateAnnouncementDto,
            user?.userId,
            context,
        );
    }
}
