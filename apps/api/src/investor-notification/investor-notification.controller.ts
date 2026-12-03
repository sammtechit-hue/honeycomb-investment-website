import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { ZodValidationPipe } from 'nestjs-zod';
import { Role } from '@investment-platform/db';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.interface';
import { InvestorNotificationQueryDto } from './dto/query-investor-notification.dto';
import { InvestorNotificationService } from './investor-notification.service';
import { RunRenewalRemindersDto } from './dto/run-renewal-reminders.dto';

@Controller('investor-notification')
@UsePipes(ZodValidationPipe)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.INVESTOR)
export class InvestorNotificationController {
  constructor(
    private readonly investorNotificationService: InvestorNotificationService,
  ) {}

  //  http://localhost:3000/api/investor-notification?search=profit&type=monthly_profit_cycle_generated&isRead=false&page=1&limit=10&sortBy=createdAt&sortOrder=desc
  @Get()
  @HttpCode(HttpStatus.OK)
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: InvestorNotificationQueryDto,
  ) {
    return this.investorNotificationService.findAll(user, query);
  }
}
