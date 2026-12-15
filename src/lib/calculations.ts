import type {
  CaixinhaExpense,
  CaixinhaMember,
  ComputedMonthTotals,
  MemberEntry,
  MemberStatus,
  MonthColumn,
  MonthSummary,
} from '../types/caixinha.ts';

export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  active: 'Ativo',
  not_contributed: 'Não contribuiu',
  dismissed: 'Desligado do MC',
};

export function normalizeMemberStatus(raw: unknown): MemberStatus {
  if (raw === 'active' || raw === 'not_contributed' || raw === 'dismissed') {
    return raw;
  }
  if (raw === 'inactive') {
    return 'dismissed';
  }
  return 'active';
}

export function didContributeInMonth(entry?: MemberEntry): boolean {
  if (!entry) return false;
  if (entry.kind === 'pg') return true;
  if (entry.kind === 'value' && typeof entry.amount === 'number' && entry.amount > 0) {
    return true;
  }
  return false;
}

export function evaluateMemberStatus(
  member: Pick<CaixinhaMember, 'status' | 'entries'>,
  currentMonthKey: string,
  previousMonthKey: string | null
): MemberStatus {
  if (member.status === 'dismissed') return 'dismissed';
  if (didContributeInMonth(member.entries[currentMonthKey])) {
    return 'active';
  }
  if (previousMonthKey && didContributeInMonth(member.entries[previousMonthKey])) {
    return 'active';
  }
  return 'not_contributed';
}

export function roundCurrency(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeMonthlyLedger(
  months: MonthColumn[],
  members: CaixinhaMember[],
  summaries: Record<string, MonthSummary>,
  expenses: CaixinhaExpense[],
  initialBalance: number
): Record<string, ComputedMonthTotals> {
  const result: Record<string, ComputedMonthTotals> = {};

  const expensesByMonth: Record<string, number> = {};
  for (const exp of expenses) {
    expensesByMonth[exp.monthKey] = roundCurrency((expensesByMonth[exp.monthKey] || 0) + exp.amount);
  }

  let runningBalance = initialBalance;

  for (const col of months) {
    const summary = summaries[col.key];
    const previousBalance =
      summary?.previousBalanceOverride !== undefined
        ? summary.previousBalanceOverride
        : runningBalance;

    let memberDonations = 0;
    let payingCount = 0;
    let pgCount = 0;

    for (const member of members) {
      const entry = member.entries[col.key];
      if (!entry) continue;
      if (entry.kind === 'value' && typeof entry.amount === 'number') {
        memberDonations = roundCurrency(memberDonations + entry.amount);
        if (entry.amount > 0) payingCount += 1;
      } else if (entry.kind === 'pg') {
        pgCount += 1;
      }
    }

    const extras = summary?.extras ?? 0;
    const juros = summary?.juros ?? 0;
    const totalArrecadacao = roundCurrency(memberDonations + extras + juros);
    const totalGastos = expensesByMonth[col.key] ?? 0;
    const netResult = roundCurrency(totalArrecadacao - totalGastos);
    const currentBalance = roundCurrency(previousBalance + netResult);

    result[col.key] = {
      monthKey: col.key,
      memberDonations,
      extras,
      juros,
      totalArrecadacao,
      totalGastos,
      previousBalance,
      currentBalance,
      netResult,
      payingCount,
      pgCount,
    };

    runningBalance = currentBalance;
  }

  return result;
}

export function computeMemberTotal(member: CaixinhaMember, monthFilter?: Set<string>): number {
  let sum = 0;
  for (const [key, entry] of Object.entries(member.entries)) {
    if (monthFilter && !monthFilter.has(key)) continue;
    if (entry.kind === 'value' && typeof entry.amount === 'number') {
      sum = roundCurrency(sum + entry.amount);
    }
  }
  return sum;
}
