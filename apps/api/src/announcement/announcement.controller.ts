import {
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    UseGuards,
    UsePipes,
} from '@nestjs/common';
import { ZodValidationPipe } from 'nestjs-zod';
import { Role } from '@investment-platform/db';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { AnnouncementService } from './announcement.service';

@Controller('announcement')
@UsePipes(ZodValidationPipe)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.INVESTOR)
export class AnnouncementController {
    constructor(
        private readonly announcementService: AnnouncementService,
    ) { }

    // GET /api/announcement — the investor feed: published, live posts only.
    @Get()
    @HttpCode(HttpStatus.OK)
    findAll() {
        return this.announcementService.findPublishedAnnouncements();
    }
}
