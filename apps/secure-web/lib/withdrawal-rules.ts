// Pure rules shared by server pages and client forms (no server imports).

// The notice before a withdrawal is paid, by amount. Mirrors
// withdrawalNoticeDays in apps/api/src/utils/common/roi-schedule.util.ts:
// 40 days up to ৳2,00,000, then 60 days plus 20 for every full ৳1,00,000
// above ৳2,00,000.
export function withdrawalNoticeDays(amount: number): number {
  const extra = amount - 200_000;
  if (extra <= 0) return 40;
  return 60 + 20 * Math.floor(extra / 100_000);
}
