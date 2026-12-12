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
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { SendInvestorNotificationDto } from './dto/send-investor-notification.dto';
import { SendAllInvestorNotificationDto } from './dto/send-all-investor-notification.dto';
import { InvestorNotificationQueryDto } from './dto/query-investor-notification.dto';
import { InvestorNotificationService } from './investor-notification.service';

@Controller('admin/investor-notification')
@UsePipes(ZodValidationPipe)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.MODERATOR)
export class InvestorNotificationController {
  constructor(
    private readonly investorNotificationService: InvestorNotificationService,
  ) {}

  // GET /api/admin/investor-notification?search=profit&type=investor_selected_notification
  //   &isRead=false&investorId=&page=1&limit=10&sortBy=createdAt&sortOrder=desc
  @Get()
  @HttpCode(HttpStatus.OK)
  findAll(@Query() query: InvestorNotificationQueryDto) {
    return this.investorNotificationService.findAllAdminInvestorNotification(
      query,
    );
  }

  // POST /api/admin/investor-notification
  // Body: { investorIds: string[], title: string, message?, clickLink? }
  // Writes the same notification to every selected investor.
  @Post()
  @HttpCode(HttpStatus.CREATED)
  send(@Body() body: SendInvestorNotificationDto) {
    return this.investorNotificationService.sendToInvestors(body);
  }

  // POST /api/admin/investor-notification/all
  // Body: { title: string, message?, clickLink? }
  // Writes the same notification for every investor on the platform.
  // @Post('all')
  // @HttpCode(HttpStatus.CREATED)
  // sendAll(@Body() body: SendAllInvestorNotificationDto) {
  //   return this.investorNotificationService.sendToAllInvestors(body);
  // }
}
