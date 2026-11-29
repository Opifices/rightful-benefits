import type { Profile } from '../domain/facts';
import type { DocumentFacts } from '../domain/documents';

/** Every class P value of the session, as the gateway's R2 scanner should look for it. */
export const privateValuesOf = (profile: Profile, documents: readonly DocumentFacts[], notes: string): string[] => {
  const values = [
    ...Object.values(profile).flatMap((entry) => (entry && typeof entry.value !== 'boolean' ? [String(entry.value)] : [])),
    ...documents.flatMap((doc) => [doc.amount === null ? '' : String(doc.amount), doc.issuer ?? '']),
    notes.trim(),
    ...notes.split(/[\n.]/).map((line) => line.trim()).filter((line) => line.length >= 12),
  ];
  return [...new Set(values.filter((v) => v.length > 0))];
};

const numericVariants = (n: number): string[] => {
  const fixed = n.toFixed(2);
  const [whole = '', cents = '00'] = fixed.split('.');
  const grouped = (separator: string) => whole.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  return [
    String(n),
    fixed,
    `${whole},${cents}`,
    `${grouped(',')}.${cents}`,
    `${grouped('.')},${cents}`,
    ...(cents === '00' ? [grouped(','), grouped('.')] : []),
  ];
};

/** Spellings to search for; values under three characters would match public text by chance. */
export const searchVariants = (value: string): string[] => {
  const trimmed = value.trim();
  if (trimmed.length < 3) return [];
  const asNumber = Number(trimmed);
  const variants = Number.isFinite(asNumber) && /^-?\d+(\.\d+)?$/.test(trimmed) ? numericVariants(asNumber) : [trimmed];
  return [...new Set(variants.filter((v) => v.length >= 3).map((v) => v.toLowerCase()))];
};
