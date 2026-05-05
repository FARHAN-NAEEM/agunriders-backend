export function toCents(value: number | string): number {
  const normalized = Number(value);

  if (!Number.isFinite(normalized)) {
    throw new Error('Invalid money value');
  }

  return Math.round(normalized * 100);
}

export function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function splitCents(totalCents: number, memberIds: string[]) {
  const base = Math.trunc(totalCents / memberIds.length);
  const remainder = totalCents % memberIds.length;

  return memberIds.map((userId, index) => ({
    userId,
    shareCents: base + (index < remainder ? 1 : 0),
  }));
}

export function sumCents(values: Array<number | string>): number {
  return values.reduce<number>((total, value) => total + toCents(value), 0);
}
