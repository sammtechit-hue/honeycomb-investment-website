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
import { InvestmentRenewalRequestQueryDto } from './dto/query-investment-renewal-request.dto';
import { UpdateInvestmentRenewalRequestDto } from './dto/update-investment-renewal-request.dto';
import { InvestmentRenewalRequestService } from './investment-renewal-request.service';

@Controller('admin/investment-renewal-request')
@UsePipes(ZodValidationPipe)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.MODERATOR)
export class InvestmentRenewalRequestController {
  constructor(
    private readonly investmentRenewalRequestService: InvestmentRenewalRequestService,
  ) {}

  // GET /api/admin/investment-renewal-request?search=&status=&investmentId=
  //   &investorId=&page=1&limit=10&sortBy=createdAt&sortOrder=desc
  @Get()
  @HttpCode(HttpStatus.OK)
  findAll(@Query() query: InvestmentRenewalRequestQueryDto) {
    return this.investmentRenewalRequestService.findAll(query);
  }

  // GET /api/admin/investment-renewal-request/:id
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.investmentRenewalRequestService.findOne(id);
  }

  // PATCH /api/admin/investment-renewal-request/:id
  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateRenewalRequestDto: UpdateInvestmentRenewalRequestDto,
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
    return this.investmentRenewalRequestService.review(
      id,
      updateRenewalRequestDto,
      user?.userId,
      context,
    );
  }
}
