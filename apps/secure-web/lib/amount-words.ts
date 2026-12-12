// Taka amounts in words, in the South Asian system (hundred, thousand,
// lac, crore). Bangla words when the amount was typed with Bangla digits,
// English otherwise: "১০০০" → "এক হাজার টাকা", "100000" → "One lac taka".

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export function hasBanglaDigits(value: string): boolean {
  return /[০-৯]/.test(value);
}

// "১,০০০" → "1,000"; other characters are left alone.
export function toLatinDigits(value: string): string {
  return value.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

const EN_ONES = [
  '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

// Bangla numbers below 100 are irregular, so they're listed in full.
const BN_UNDER_100 = [
  '', 'এক', 'দুই', 'তিন', 'চার', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়',
  'দশ', 'এগারো', 'বারো', 'তেরো', 'চৌদ্দ', 'পনেরো', 'ষোলো', 'সতেরো', 'আঠারো', 'উনিশ',
  'বিশ', 'একুশ', 'বাইশ', 'তেইশ', 'চব্বিশ', 'পঁচিশ', 'ছাব্বিশ', 'সাতাশ', 'আটাশ', 'ঊনত্রিশ',
  'ত্রিশ', 'একত্রিশ', 'বত্রিশ', 'তেত্রিশ', 'চৌত্রিশ', 'পঁয়ত্রিশ', 'ছত্রিশ', 'সাঁইত্রিশ', 'আটত্রিশ', 'ঊনচল্লিশ',
  'চল্লিশ', 'একচল্লিশ', 'বিয়াল্লিশ', 'তেতাল্লিশ', 'চুয়াল্লিশ', 'পঁয়তাল্লিশ', 'ছেচল্লিশ', 'সাতচল্লিশ', 'আটচল্লিশ', 'ঊনপঞ্চাশ',
  'পঞ্চাশ', 'একান্ন', 'বায়ান্ন', 'তিপ্পান্ন', 'চুয়ান্ন', 'পঞ্চান্ন', 'ছাপ্পান্ন', 'সাতান্ন', 'আটান্ন', 'ঊনষাট',
  'ষাট', 'একষট্টি', 'বাষট্টি', 'তেষট্টি', 'চৌষট্টি', 'পঁয়ষট্টি', 'ছেষট্টি', 'সাতষট্টি', 'আটষট্টি', 'ঊনসত্তর',
  'সত্তর', 'একাত্তর', 'বাহাত্তর', 'তিয়াত্তর', 'চুয়াত্তর', 'পঁচাত্তর', 'ছিয়াত্তর', 'সাতাত্তর', 'আটাত্তর', 'ঊনআশি',
  'আশি', 'একাশি', 'বিরাশি', 'তিরাশি', 'চুরাশি', 'পঁচাশি', 'ছিয়াশি', 'সাতাশি', 'আটাশি', 'ঊননব্বই',
  'নব্বই', 'একানব্বই', 'বিরানব্বই', 'তিরানব্বই', 'চুরানব্বই', 'পঁচানব্বই', 'ছিয়ানব্বই', 'সাতানব্বই', 'আটানব্বই', 'নিরানব্বই',
];

type Lang = 'en' | 'bn';

const SCALES: Record<Lang, { crore: string; lac: string; thousand: string; hundred: string }> = {
  en: { crore: 'crore', lac: 'lac', thousand: 'thousand', hundred: 'hundred' },
  bn: { crore: 'কোটি', lac: 'লক্ষ', thousand: 'হাজার', hundred: 'শত' },
};

function under100(n: number, lang: Lang): string {
  if (lang === 'bn') return BN_UNDER_100[n];
  if (n < 20) return EN_ONES[n];
  const ones = n % 10;
  return ones ? `${EN_TENS[Math.floor(n / 10)]}-${EN_ONES[ones]}` : EN_TENS[Math.floor(n / 10)];
}

// Whole numbers; above 99 crore the crore count is itself spelled out
// ("one hundred fifty crore").
function wholeWords(n: number, lang: Lang): string {
  const s = SCALES[lang];
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  if (crore) parts.push(`${wholeWords(crore, lang)} ${s.crore}`);
  const lac = Math.floor(n / 100_000) % 100;
  if (lac) parts.push(`${under100(lac, lang)} ${s.lac}`);
  const thousand = Math.floor(n / 1000) % 100;
  if (thousand) parts.push(`${under100(thousand, lang)} ${s.thousand}`);
  const hundred = Math.floor(n / 100) % 10;
  if (hundred) parts.push(`${under100(hundred, lang)} ${s.hundred}`);
  const rest = n % 100;
  if (rest) parts.push(under100(rest, lang));
  return parts.join(' ');
}

// Words for a typed amount, or null while it isn't a usable number yet.
export function amountInWords(input: string): string | null {
  const bn = hasBanglaDigits(input);
  const cleaned = toLatinDigits(input).replace(/[,\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [intPart, fracPart = ''] = cleaned.split('.');
  const taka = Number(intPart);
  const paisa = Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(taka) || (taka === 0 && paisa === 0)) return null;

  const lang: Lang = bn ? 'bn' : 'en';
  const parts: string[] = [];
  if (taka) parts.push(`${wholeWords(taka, lang)} ${bn ? 'টাকা' : 'taka'}`);
  if (paisa) parts.push(`${under100(paisa, lang)} ${bn ? 'পয়সা' : 'paisa'}`);
  const text = parts.join(bn ? ' ' : ' and ');
  return bn ? text : text.charAt(0).toUpperCase() + text.slice(1);
}
