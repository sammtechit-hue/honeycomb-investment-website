// The investor notifications the API words from a template in business
// settings. Keys and placeholders are the ones the API fills in:
// investment_renewal (investor-notification.service), monthly_profit_cycle
// (admin monthly-profit-ledger.service) and investment_approved (admin
// investment.service). Examples are the API's DEFAULT_NOTIFICATION_TEMPLATES.

export type TemplateText = { title: string; message: string };

export const NOTIFICATION_TEMPLATES = [
  {
    key: 'investment_renewal',
    label: 'Renewal reminder',
    when: 'Sent the set number of days before an agreement ends.',
    placeholders: ['daysLeft', 'endDate'],
    example: {
      title: 'Investment renewal in {daysLeft} days',
      message: 'Your investment agreement ends on {endDate} — {daysLeft} days left. Please review your renewal options.',
    },
  },
  {
    key: 'monthly_profit_cycle',
    label: 'Monthly profit',
    when: 'Sent for each investment that earns profit in the monthly run.',
    placeholders: ['profitAmount', 'projectName', 'cycleStart', 'cycleEnd'],
    example: {
      title: 'Monthly profit generated',
      message: 'Your monthly profit of {profitAmount} has been generated for {projectName}.',
    },
  },
  {
    key: 'investment_approved',
    label: 'Investment activated',
    when: 'Sent when staff activate an investment.',
    placeholders: ['projectName', 'amount'],
    example: {
      title: 'Investment approved',
      message: 'Your investment in {projectName} has been approved.',
    },
  },
] as const;

export type TemplateKey = (typeof NOTIFICATION_TEMPLATES)[number]['key'];

// The saved templates, read defensively: the column is free JSON.
export function readTemplates(value: unknown): Partial<Record<TemplateKey, TemplateText>> {
  const out: Partial<Record<TemplateKey, TemplateText>> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  const record = value as Record<string, unknown>;
  for (const { key } of NOTIFICATION_TEMPLATES) {
    const entry = record[key];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const { title, message } = entry as Record<string, unknown>;
    out[key] = {
      title: typeof title === 'string' ? title : '',
      message: typeof message === 'string' ? message : '',
    };
  }
  return out;
}
