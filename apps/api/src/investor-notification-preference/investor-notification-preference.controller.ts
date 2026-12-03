import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
import { InvestorNotificationPreferenceQueryDto } from './dto/query-investor-notification-preference.dto';
import { InvestorNotificationPreferenceService } from './investor-notification-preference.service';

@Controller('investor-notification-preference')
@UsePipes(ZodValidationPipe)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.INVESTOR)
export class InvestorNotificationPreferenceController {
  constructor(
    private readonly investorNotificationPreferenceService: InvestorNotificationPreferenceService,
  ) {}

  //  http://localhost:3000/api/investor-notification-preference?type=investment_renewal&isEnabled=true&page=1&limit=10&sortBy=type&sortOrder=asc
  @Get()
  @HttpCode(HttpStatus.OK)
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: InvestorNotificationPreferenceQueryDto,
  ) {
    return this.investorNotificationPreferenceService.findAll(user, query);
  }
}
