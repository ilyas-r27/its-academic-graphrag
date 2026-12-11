/** Pasal numbers named in an answer, same regex the API uses for `sources[].dikutip`. */
export function citedNumbers(answer: string): Set<string> {
  return new Set([...answer.matchAll(/Pasal\s+(\d+[A-Z]?)/g)].map((m) => m[1]));
}

/** "Pasal 51 ayat (2) Peraturan Rektor ..." -> "Pasal 51 ayat (2)" */
export function shortCitation(sumber: string): string {
  return sumber.match(/Pasal\s+\d+[A-Z]?(\s+ayat\s+\(\d+\))?/)?.[0] ?? sumber;
}

/**
 * IPS value from a question that asks about the SKS limit, e.g.
 * "IPS saya 2,40. Berapa SKS maksimal?" -> 2.4. These go to the Z3 rule engine as well.
 */
export function ipsFromQuestion(question: string): number | null {
  if (!/\bsks\b/i.test(question)) return null;
  const match = question.match(/\bIPS\b\D{0,30}?([0-4](?:[.,]\d{1,2})?)(?!\d)/i);
  if (!match) return null;
  const ips = Number(match[1].replace(",", "."));
  return ips >= 0 && ips <= 4 ? ips : null;
}

/** 2.4 -> "2,40" */
export function formatIps(ips: number): string {
  return ips.toFixed(2).replace(".", ",");
}
