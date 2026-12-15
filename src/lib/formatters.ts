import { MonthColumn } from '../types/caixinha';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const MONTH_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export function formatBRL(value: number): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return value < 0 ? `-R$ ${formatted}` : `R$ ${formatted}`;
}

export function parseBRLInput(raw: string): number | null {
  const cleaned = raw
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

export function generateMonthColumns(startMonth = '2025-09', endYear = 2027): MonthColumn[] {
  const [startYearStr, startMonthStr] = startMonth.split('-');
  const startY = Number(startYearStr);
  const startM = Number(startMonthStr);
  const cols: MonthColumn[] = [];

  for (let y = startY; y <= endYear; y++) {
    const mStart = y === startY ? startM : 1;
    for (let m = mStart; m <= 12; m++) {
      const key = `${y}-${String(m).padStart(2, '0')}`;
      cols.push({
        key,
        year: y,
        month: m,
        label: MONTH_NAMES[m - 1],
        shortLabel: MONTH_SHORT[m - 1],
      });
    }
  }
  return cols;
}

export function formatMonthTitle(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  const m = Number(monthStr);
  if (!m || m < 1 || m > 12) return monthKey;
  return `${MONTH_NAMES[m - 1]} ${yearStr}`;
}
