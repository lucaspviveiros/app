export type CellKind = 'value' | 'pg' | 'x' | 'xx' | 'inactive';

export interface MemberEntry {
  kind: CellKind;
  amount?: number;
}

export type MemberStatus = 'active' | 'not_contributed' | 'dismissed';

export interface CaixinhaConfig {
  id: string;
  ownerId: string;
  name: string;
  initialBalance: number;
  startMonth: string; // YYYY-MM
}

export interface CaixinhaMember {
  id: string;
  ownerId: string;
  caixinhaId: string;
  name: string;
  matricula: string;
  order: number;
  status: MemberStatus;
  entries: Record<string, MemberEntry>;
}

export interface MonthSummary {
  id: string; // monthKey YYYY-MM
  ownerId: string;
  caixinhaId: string;
  monthKey: string;
  extras: number;
  juros: number;
  previousBalanceOverride?: number;
  notes: string;
}

export interface CaixinhaExpense {
  id: string;
  ownerId: string;
  caixinhaId: string;
  monthKey: string;
  description: string;
  amount: number;
  category: string;
}

export interface MonthColumn {
  key: string; // e.g. '2025-09'
  year: number;
  month: number; // 1..12
  label: string; // e.g. 'Setembro'
  shortLabel: string; // e.g. 'Set'
}

export interface ComputedMonthTotals {
  monthKey: string;
  memberDonations: number;
  extras: number;
  juros: number;
  totalArrecadacao: number;
  totalGastos: number;
  previousBalance: number;
  currentBalance: number;
  netResult: number;
  payingCount: number;
  pgCount: number;
}
