import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { validateEnv } from './config/env';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { MailModule } from './mail/mail.module';
import { AdminModule } from './admin/admin.module';
import { InvestorModule } from './investor/investor.module';
import { InvestmentModule } from './investment/investment.module';
import { NotificationModule } from './notification/notification.module';
import { ProjectModule } from './project/project.module';
import { NomineeModule } from './nominee/nominee.module';
import { InvestorBankAccountModule } from './investor-bank-account/investor-bank-account.module';
import { InvestorKycDocumentModule } from './investor-kyc-document/investor-kyc-document.module';
import { WithdrawalRequestModule } from './withdrawal-request/withdrawal-request.module';
import { IncomingPaymentModule } from './incoming-payment/incoming-payment.module';
import { ReferralModule } from './referral/referral.module';
import { RoiCalculatorLeadModule } from './roi-calculator-lead/roi-calculator-lead.module';
import { ReferralCodeModule } from './referral-code/referral-code.module';
import { InvestmentDocumentModule } from './investment-document/investment-document.module';
import { FilesModule } from './files/files.module';
import { MonthlyProfitLedgerModule } from './monthly-profit-ledger/monthly-profit-ledger.module';
import { InvestorNotificationModule } from './investor-notification/investor-notification.module';
import { InvestorNotificationPreferenceModule } from './investor-notification-preference/investor-notification-preference.module';
import { InvestmentRenewalRequestModule } from './investment-renewal-request/investment-renewal-request.module';
import { AnnouncementModule } from './announcement/announcement.module';

@Module({
  imports: [
    // Loads apps/api/.env, then packages/db/.env (where DATABASE_URL lives
    // for the prisma CLI), and validates the result (config/env.ts) before
    // anything else is constructed — a bad/missing secret fails boot, not a
    // request. Paths are relative to apps/api, the cwd of every api script.
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', '../../packages/db/.env'],
      validate: validateEnv,
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    MailModule,
    AuthModule,
    AdminModule,
    InvestorModule,
    InvestmentModule,
    NotificationModule,
    ProjectModule,
    NomineeModule,
    InvestorBankAccountModule,
    InvestorKycDocumentModule,
    WithdrawalRequestModule,
    IncomingPaymentModule,
    ReferralModule,
    RoiCalculatorLeadModule,
    ReferralCodeModule,
    InvestmentDocumentModule,
    FilesModule,
    MonthlyProfitLedgerModule,
    InvestorNotificationModule,
    InvestorNotificationPreferenceModule,
    InvestmentRenewalRequestModule,
    AnnouncementModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }
