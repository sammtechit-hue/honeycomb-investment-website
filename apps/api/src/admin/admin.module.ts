import { Module } from '@nestjs/common';
import { InvestorModule } from './investor/investor.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { InvestmentModule } from './investment/investment.module';
import { MonthlyRateSettingModule } from './monthly-rate-setting/monthly-rate-setting.module';
import { AuditLogModule } from './audit-log/audit-log.module';
import { DisbursementBatchModule } from './disbursement-batch/disbursement-batch.module';
import { DisbursementItemModule } from './disbursement-item/disbursement-item.module';
import { IncomingPaymentModule } from './incoming-payment/incoming-payment.module';
import { InvestmentDocumentModule } from './investment-document/investment-document.module';
import { ProjectModule } from './project/project.module';
import { WithdrawalRequestModule } from './withdrawal-request/withdrawal-request.module';
import { InvestorKycDocumentModule } from './investor-kyc-document/investor-kyc-document.module';
import { MonthlyProfitLedgerModule } from './monthly-profit-ledger/monthly-profit-ledger.module';
import { AdminAccountModule } from './admin-account/admin-account.module';
import { RoiCalculatorLeadModule } from './roi-calculator-lead/roi-calculator-lead.module';
import { AdminNotificationModule } from './admin-notification/admin-notification.module';
import { PayoutWindowModule } from './payout-window/payout-window.module';
import { BusinessSettingsModule } from './business-settings/business-settings.module';
import { ReferralModule } from './referral/referral.module';
import { ReferralCodeModule } from './referral-code/referral-code.module';
import { InvestmentRenewalRequestModule } from './investment-renewal-request/investment-renewal-request.module';
import { InvestorNotificationModule } from './investor-notification/investor-notification.module';
import { AnnouncementModule } from './announcement/announcement.module';

@Module({
  imports: [AdminAccountModule, InvestorModule, InvestmentModule, MonthlyRateSettingModule, AuditLogModule, DisbursementBatchModule, DisbursementItemModule, IncomingPaymentModule, InvestmentDocumentModule, ProjectModule, WithdrawalRequestModule, InvestorKycDocumentModule, MonthlyProfitLedgerModule, AdminNotificationModule, RoiCalculatorLeadModule, PayoutWindowModule, BusinessSettingsModule, ReferralModule, ReferralCodeModule, InvestmentRenewalRequestModule, InvestorNotificationModule, AnnouncementModule],
  controllers: [AdminController],
  providers: [AdminService]
})
export class AdminModule {}
