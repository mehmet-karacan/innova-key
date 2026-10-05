export const MASTER_MIN = 15;

/** Ana parola kurallari (kurulum, rekey ve yedek dosyasi parolasi icin ortak). Core ayrica dogrular. */
export function masterProblem(master: string): string | null {
  const n = master.normalize('NFC');
  if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(n)) return 'Parolada geçersiz karakter var.';
  if ([...n].length < MASTER_MIN) return `Ana parola en az ${MASTER_MIN} karakter olmalı (şu an ${[...n].length}).`;
  if (new TextEncoder().encode(n).length > 1024) return 'Ana parola çok uzun (en fazla 1024 bayt).';
  return null;
}
