import {
  Body,
  Controller,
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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.interface';
import { CreateInvestmentRenewalRequestDto } from './dto/create-investment-renewal-request.dto';
import { InvestmentRenewalRequestQueryDto } from './dto/query-investment-renewal-request.dto';
import { InvestmentRenewalRequestService } from './investment-renewal-request.service';

@Controller('investment-renewal-request')
@UsePipes(ZodValidationPipe)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.INVESTOR)
export class InvestmentRenewalRequestController {
  constructor(
    private readonly investmentRenewalRequestService: InvestmentRenewalRequestService,
  ) {}

  // GET /api/investment-renewal-request?search=&status=pending&investmentId=
  //   &page=1&limit=10&sortBy=createdAt&sortOrder=desc
  @Get()
  @HttpCode(HttpStatus.OK)
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: InvestmentRenewalRequestQueryDto,
  ) {
    return this.investmentRenewalRequestService.findAll(user, query);
  }

  // GET /api/investment-renewal-request/:id
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.investmentRenewalRequestService.findOne(user, id);
  }

  // POST /api/investment-renewal-request
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() createRenewalRequestDto: CreateInvestmentRenewalRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.investmentRenewalRequestService.create(
      createRenewalRequestDto,
      user,
    );
  }
}
