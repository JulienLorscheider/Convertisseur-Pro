import { create, all } from "mathjs";

const math = create(all, {});

export type ConvertOk = { ok: true; value: number; unit: string; text: string };
export type ConvertErr = { ok: false; error: string };
export type ConvertResult = ConvertOk | ConvertErr;

function toNumberFRSafe(raw: string): number | null {
  const s = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function formatNumber(n: number): string {
  const abs = Math.abs(n);
  const digits = abs >= 1000 ? 4 : abs >= 1 ? 6 : 8;
  const rounded = Number(n.toPrecision(digits));
  return String(rounded).replace(".", ",");
}

export function convertValue(rawValue: string, fromUnit: string, toUnit: string): ConvertResult {
  const num = toNumberFRSafe(rawValue);
  if (num === null) return { ok: false, error: "Entre une valeur valide (ex : 12,5)." };

  try {
    const u = math.unit(num, fromUnit).to(toUnit);
    const outNum = u.toNumber(toUnit);
    const text = `${formatNumber(outNum)} ${toUnit}`;
    return { ok: true, value: outNum, unit: toUnit, text };
  } catch {
    return { ok: false, error: "Conversion impossible : unités incompatibles ou inconnues." };
  }
}