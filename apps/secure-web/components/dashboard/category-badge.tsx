import type { InvestorCategory } from '@/lib/investor';

// Investor tiers each get their own colour + shield so they're told apart
// at a glance (the rest of the UI stays monochrome).
const TIER: Record<InvestorCategory, { bg: string; text: string; icon: string }> = {
  bronze: { bg: '#f6e7da', text: '#7a3f17', icon: '#b06a32' },
  silver: { bg: '#eceff3', text: '#3f4a57', icon: '#8a94a3' },
  gold: { bg: '#fbf1cf', text: '#6b4f00', icon: '#c99a06' },
  diamond: { bg: '#e2f1fa', text: '#0b5a82', icon: '#2b9bd6' },
  platinum: { bg: '#ece9f6', text: '#46397f', icon: '#8b7fc7' },
  // Dark, so it reads apart from Silver's pale grey.
  titanium: { bg: '#2f3337', text: '#f1f3f5', icon: '#9aa3ab' },
};

export function categoryLabel(category: InvestorCategory) {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export function CategoryBadge({ category, suffix = '' }: { category: InvestorCategory; suffix?: string }) {
  const tier = TIER[category] ?? TIER.titanium;
  return (
    <span
      className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-[2px] px-2 text-xs leading-4 font-semibold whitespace-nowrap"
      style={{ backgroundColor: tier.bg, color: tier.text }}
    >
      <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true">
        <path d="M5 0 10 2v3.6C10 8.6 7.9 11 5 12 2.1 11 0 8.6 0 5.6V2L5 0Z" fill={tier.icon} />
        <path d="m5 3 .9 1.9 2 .2-1.5 1.4.4 2L5 7.5 3.2 8.5l.4-2L2.1 5.1l2-.2L5 3Z" fill="#fff" fillOpacity=".85" />
      </svg>
      {categoryLabel(category)}
      {suffix}
    </span>
  );
}
