import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { AdminNotificationQueryDto } from './dto/query-admin-notification.dto';
import { AdminNotificationService } from './admin-notification.service';
import { InvestorNotificationService } from '../../investor-notification/investor-notification.service';
import { RunRenewalRemindersDto } from '../../investor-notification/dto/run-renewal-reminders.dto';

@Controller('admin/admin-notification')
@UsePipes(ZodValidationPipe)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.MODERATOR)
export class AdminNotificationController {
  constructor(
    private readonly adminNotificationService: AdminNotificationService,
    private readonly investorNotificationService: InvestorNotificationService,
  ) { }

  //  http://localhost:3000/api/admin-notification?search=payout&type=upcoming_payout&isRead=false&page=1&limit=10&sortBy=createdAt&sortOrder=desc
  @Get()
  findAll(@Query() query: AdminNotificationQueryDto) {
    return this.adminNotificationService.findAllAdminNotification(query);
  }

  // GET /api/admin-notification/:id — AdminNotification.id is a uuid.
  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminNotificationService.findOneAdminNotification(id);
  }

  // DELETE /api/admin-notification — purges notifications older than 3 months.
  @Delete()
  @Roles(Role.ADMIN)
  remove() {
    return this.adminNotificationService.removeAdminNotification();
  }

  // POST /api/admin/admin-notification/renewal-reminders/run
  // Test-only trigger for processRenewalReminders. Body: { today?: "YYYY-MM-DD" }.
  @Post('renewal-reminders/run')
  @HttpCode(HttpStatus.OK)
  runRenewalReminders(@Body() body: RunRenewalRemindersDto) {
    return this.investorNotificationService.processRenewalReminders({
      today: body.today ? new Date(body.today) : undefined,
    });
  }
}
