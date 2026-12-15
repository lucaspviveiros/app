import React, { useEffect, useRef, useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import { formatBRL, formatMonthTitle, parseBRLInput } from '../lib/formatters';
import {
  CaixinhaExpense,
  CaixinhaMember,
  ComputedMonthTotals,
  MemberEntry,
  MonthColumn,
  MonthSummary,
} from '../types/caixinha';

interface LedgerTableProps {
  isAdmin: boolean;
  months: MonthColumn[];
  members: CaixinhaMember[];
  summaries: Record<string, MonthSummary>;
  expenses: CaixinhaExpense[];
  totalsByMonth: Record<string, ComputedMonthTotals>;
  initialBalance: number;
  onUpdateMemberCell: (memberId: string, monthKey: string, entry: MemberEntry | null) => void;
  onUpdateSummary: (monthKey: string, patch: Partial<Pick<MonthSummary, 'extras' | 'juros'>>) => void;
  onEditMember: (member: CaixinhaMember) => void;
  onOpenMonthExpenses: (monthKey: string) => void;
  onOpenMonthDonation: (monthKey: string, memberId?: string) => void;
  onUpdateInitialBalance: (val: number) => void;
}

type ActiveEditor =
  | {
      type: 'cell';
      memberId: string;
      memberName: string;
      monthKey: string;
      rect: { top: number; left: number; width: number; bottom: number };
    }
  | { type: 'summary'; field: 'extras' | 'juros'; monthKey: string }
  | { type: 'initialBalance' }
  | null;

export const LedgerTable: React.FC<LedgerTableProps> = ({
  isAdmin,
  months,
  members,
  summaries,
  expenses,
  totalsByMonth,
  initialBalance,
  onUpdateMemberCell,
  onUpdateSummary,
  onEditMember,
  onOpenMonthExpenses,
  onOpenMonthDonation,
  onUpdateInitialBalance,
}) => {
  const [editor, setEditor] = useState<ActiveEditor>(null);
  const [inputVal, setInputVal] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setEditor(null);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (editor && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editor]);

  useEffect(() => {
    if (editor?.type !== 'cell') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditor(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [editor]);

  // Group months by year for the top spanned header row
  const yearGroups: Array<{ year: number; count: number }> = [];
  for (const col of months) {
    const last = yearGroups[yearGroups.length - 1];
    if (last && last.year === col.year) {
      last.count += 1;
    } else {
      yearGroups.push({ year: col.year, count: 1 });
    }
  }

  // Count expenses per month
  const expenseCountByMonth: Record<string, number> = {};
  for (const exp of expenses) {
    expenseCountByMonth[exp.monthKey] = (expenseCountByMonth[exp.monthKey] || 0) + 1;
  }

  const visibleMonthKeys = new Set(months.map((m) => m.key));
  const stickyColSpan = isAdmin ? 2 : 1;

  const openCellEditor = (
    member: CaixinhaMember,
    monthKey: string,
    targetEl: HTMLElement
  ) => {
    if (!isAdmin) return;
    const existing = member.entries[monthKey];
    if (existing?.kind === 'value' && typeof existing.amount === 'number') {
      setInputVal(existing.amount.toFixed(2).replace('.', ','));
    } else {
      setInputVal('');
    }
    const r = targetEl.getBoundingClientRect();
    setEditor({
      type: 'cell',
      memberId: member.id,
      memberName: member.name || member.matricula,
      monthKey,
      rect: { top: r.top, left: r.left, width: r.width, bottom: r.bottom },
    });
  };

  const openSummaryEditor = (field: 'extras' | 'juros', monthKey: string) => {
    if (!isAdmin) return;
    const val = summaries[monthKey]?.[field] ?? 0;
    setInputVal(val === 0 ? '' : val.toFixed(2).replace('.', ','));
    setEditor({ type: 'summary', field, monthKey });
  };

  const commitCellValue = (memberId: string, monthKey: string) => {
    if (!isAdmin) return;
    const trimmed = inputVal.trim().toLowerCase();
    if (!trimmed) {
      onUpdateMemberCell(memberId, monthKey, null);
    } else if (trimmed === 'pg') {
      onUpdateMemberCell(memberId, monthKey, { kind: 'pg' });
    } else if (trimmed === 'x' || trimmed === 'xx') {
      onUpdateMemberCell(memberId, monthKey, { kind: trimmed });
    } else {
      const parsed = parseBRLInput(inputVal);
      if (parsed !== null) {
        onUpdateMemberCell(memberId, monthKey, { kind: 'value', amount: parsed });
      }
    }
    setEditor(null);
  };

  const commitSummaryValue = (field: 'extras' | 'juros', monthKey: string) => {
    if (!isAdmin) return;
    const trimmed = inputVal.trim();
    if (!trimmed) {
      onUpdateSummary(monthKey, { [field]: 0 });
    } else {
      const parsed = parseBRLInput(trimmed);
      if (parsed !== null) {
        onUpdateSummary(monthKey, { [field]: parsed });
      }
    }
    setEditor(null);
  };

  const commitInitialBalance = () => {
    if (!isAdmin) return;
    const parsed = parseBRLInput(inputVal);
    if (parsed !== null) {
      onUpdateInitialBalance(parsed);
    }
    setEditor(null);
  };

  const totalPeriodDonations = members.reduce((sum, m) => {
    let mSum = 0;
    for (const mk of visibleMonthKeys) {
      const entry = m.entries[mk];
      if (entry?.kind === 'value' && typeof entry.amount === 'number') {
        mSum += entry.amount;
      }
    }
    return sum + mSum;
  }, 0);

  const totalPeriodExtras = months.reduce((sum, m) => sum + (totalsByMonth[m.key]?.extras ?? 0), 0);
  const totalPeriodJuros = months.reduce((sum, m) => sum + (totalsByMonth[m.key]?.juros ?? 0), 0);
  const totalPeriodArrecadacao = months.reduce(
    (sum, m) => sum + (totalsByMonth[m.key]?.totalArrecadacao ?? 0),
    0
  );
  const totalPeriodGastos = months.reduce(
    (sum, m) => sum + (totalsByMonth[m.key]?.totalGastos ?? 0),
    0
  );

  // Compute safe fixed coordinates for floating cell editor so it never clips inside scroll container
  let popoverStyle: React.CSSProperties | undefined;
  if (editor?.type === 'cell' && typeof window !== 'undefined') {
    const popW = 240;
    const popH = 160;
    const left = Math.min(Math.max(12, editor.rect.left), window.innerWidth - popW - 12);
    const fitsBelow = editor.rect.bottom + popH + 12 <= window.innerHeight;
    const top = fitsBelow
      ? editor.rect.bottom + 4
      : Math.max(12, editor.rect.top - popH - 4);
    popoverStyle = { top, left, width: popW };
  }

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      {/* Ledger Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 bg-slate-900">
        <div className="text-xs text-slate-400">
          {isAdmin
            ? months.length === 1
              ? `Editando ${formatMonthTitle(months[0].key)}: clique nas células para entradas ou em Gastos para saídas.`
              : 'Modo ADM ativo: clique em qualquer célula para lançar ou editar valores. As alterações ficam visíveis online.'
            : 'Visualização online somente leitura · Nomes ocultos por privacidade (exibindo matrícula e valores).'}
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenMonthDonation(months[months.length - 1]?.key || '2026-12')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Doação (Entrada)
            </button>
            <button
              type="button"
              onClick={() => onOpenMonthExpenses(months[months.length - 1]?.key || '2026-12')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-200 bg-rose-950/70 border border-rose-800/80 rounded-lg hover:bg-rose-900/70 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Gasto (Saída)
            </button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto max-h-[72vh]">
        <table className="w-full border-separate border-spacing-0 text-left text-xs">
          {/* Header Row 1: Years */}
          <thead className="sticky top-0 z-30">
            <tr className="bg-slate-950 text-slate-200">
              <th
                colSpan={stickyColSpan}
                className="sticky left-0 z-40 bg-slate-950 px-3 py-2 text-[11px] font-medium text-slate-400 border-b border-r border-slate-800"
              >
                {isAdmin ? 'Integrantes · Matrícula' : 'Matrícula'}
              </th>
              {yearGroups.map((yg) => (
                <th
                  key={yg.year}
                  colSpan={yg.count}
                  className="px-3 py-2 text-center text-xs font-semibold tracking-wide border-b border-r border-slate-800 font-mono-num text-slate-100"
                >
                  {yg.year}
                </th>
              ))}
              <th className="px-3 py-2 text-right text-[11px] font-medium text-slate-400 border-b border-slate-800 min-w-[125px]">
                Acumulado
              </th>
            </tr>

            {/* Header Row 2 */}
            <tr className="bg-slate-900 text-slate-300">
              {isAdmin && (
                <th className="sticky left-0 z-40 bg-slate-900 px-3 py-2.5 font-semibold text-slate-100 border-b border-r border-slate-800 min-w-[180px] w-[180px]">
                  Nome
                </th>
              )}
              <th
                className={`sticky ${
                  isAdmin ? 'left-[180px]' : 'left-0 min-w-[145px] w-[145px]'
                } z-40 bg-slate-900 px-3 py-2.5 font-semibold text-slate-300 border-b border-r border-slate-700 min-w-[105px] w-[105px]`}
              >
                Matrícula
              </th>
              {months.map((col) => (
                <th
                  key={col.key}
                  className="px-2.5 py-2.5 font-semibold text-slate-200 text-right border-b border-r border-slate-800 min-w-[116px] whitespace-nowrap"
                >
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => onOpenMonthDonation(col.key)}
                      className="w-full inline-flex items-center justify-end gap-1 hover:text-emerald-400 transition-colors"
                      title={`Lançar doação em ${formatMonthTitle(col.key)}`}
                    >
                      <span>{col.label}</span>
                      <Plus className="w-3 h-3 opacity-60" />
                    </button>
                  ) : (
                    <span>{col.label}</span>
                  )}
                </th>
              ))}
              <th className="px-3 py-2.5 font-semibold text-slate-100 text-right bg-slate-900 border-b border-slate-800 min-w-[125px] whitespace-nowrap">
                Total Período
              </th>
            </tr>
          </thead>

          <tbody>
            {members.length === 0 ? (
              <tr>
                <td
                  colSpan={months.length + stickyColSpan + 1}
                  className="px-6 py-12 text-center text-sm text-slate-400 border-b border-slate-800"
                >
                  Nenhum integrante encontrado com o filtro atual.
                </td>
              </tr>
            ) : (
              members.map((member) => {
                const isDismissed = member.status === 'dismissed';
                const isNotContributed = member.status === 'not_contributed';
                let memberTotal = 0;
                for (const col of months) {
                  const e = member.entries[col.key];
                  if (e?.kind === 'value' && typeof e.amount === 'number') {
                    memberTotal += e.amount;
                  }
                }

                const stickyBg = isDismissed
                  ? 'bg-slate-900/95 text-slate-500 group-hover:bg-slate-800'
                  : isNotContributed
                  ? 'bg-amber-950/35 text-slate-100 group-hover:bg-amber-950/55'
                  : 'bg-slate-900 text-slate-100 group-hover:bg-slate-800/80';

                return (
                  <tr
                    key={member.id}
                    className={`group transition-colors ${
                      isDismissed
                        ? 'bg-slate-950/70 text-slate-500 hover:bg-slate-800/60'
                        : isNotContributed
                        ? 'bg-amber-950/15 hover:bg-amber-950/30'
                        : 'bg-slate-900 hover:bg-slate-800/50'
                    }`}
                  >
                    {/* Column 1 (ADM only): Nome */}
                    {isAdmin && (
                      <td
                        className={`sticky left-0 z-20 px-3 py-2 border-b border-r border-slate-800 font-medium ${stickyBg}`}
                      >
                        <button
                          type="button"
                          onClick={() => onEditMember(member)}
                          className="w-full flex items-center justify-between gap-2 text-left hover:text-emerald-400 transition-colors"
                          title="Editar integrante"
                        >
                          <span className="truncate">
                            {member.name}
                            {isDismissed && (
                              <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                                (Desligado do MC)
                              </span>
                            )}
                            {isNotContributed && (
                              <span className="ml-1.5 text-[10px] font-normal text-amber-400">
                                (Não contribuiu)
                              </span>
                            )}
                          </span>
                          <Edit2 className="w-3 h-3 opacity-0 group-hover:opacity-70 shrink-0" />
                        </button>
                      </td>
                    )}

                    {/* Column: Matrícula */}
                    <td
                      className={`sticky ${
                        isAdmin ? 'left-[180px]' : 'left-0'
                      } z-20 px-3 py-2 border-b border-r border-slate-700 font-mono-num text-[11px] ${stickyBg}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span>{member.matricula || 'Sem mat.'}</span>
                        {!isAdmin && isDismissed && (
                          <span className="text-[10px] font-sans text-slate-500">Deslig.</span>
                        )}
                        {!isAdmin && isNotContributed && (
                          <span className="text-[10px] font-sans text-amber-400">Pend.</span>
                        )}
                      </div>
                    </td>

                    {/* Following Columns: Monthly Values */}
                    {months.map((col) => {
                      const entry = member.entries[col.key];
                      const isEditing =
                        isAdmin &&
                        editor?.type === 'cell' &&
                        editor.memberId === member.id &&
                        editor.monthKey === col.key;

                      const isCellInactive = entry?.kind === 'inactive';
                      const isPg = entry?.kind === 'pg';
                      const isX = entry?.kind === 'x' || entry?.kind === 'xx';
                      const isNegative =
                        entry?.kind === 'value' &&
                        typeof entry.amount === 'number' &&
                        entry.amount < 0;

                      let cellBg = '';
                      let cellText = 'text-slate-100';
                      if (isCellInactive) {
                        cellBg = 'bg-rose-950/30';
                        cellText = 'text-rose-400/70';
                      } else if (isPg) {
                        cellBg = 'bg-emerald-950/40';
                        cellText = 'text-emerald-400 font-medium';
                      } else if (isX) {
                        cellBg = 'bg-slate-950/40';
                        cellText = 'text-slate-500';
                      } else if (isNegative) {
                        cellBg = 'bg-rose-950/60';
                        cellText = 'text-rose-400 font-semibold';
                      }

                      return (
                        <td
                          key={col.key}
                          className={`px-2.5 py-2 border-b border-r border-slate-800 text-right font-mono-num transition-colors ${
                            isAdmin ? 'cursor-pointer hover:bg-emerald-950/35' : ''
                          } ${cellBg} ${
                            isEditing ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-950/50' : ''
                          }`}
                          onClick={
                            isAdmin
                              ? (e) => openCellEditor(member, col.key, e.currentTarget)
                              : undefined
                          }
                          title={
                            isAdmin
                              ? `${member.name} · ${formatMonthTitle(col.key)} (clique para editar)`
                              : undefined
                          }
                        >
                          {entry?.kind === 'value' && typeof entry.amount === 'number' ? (
                            <span className={cellText}>{formatBRL(entry.amount)}</span>
                          ) : entry?.kind === 'pg' ? (
                            <span className={cellText}>pg</span>
                          ) : entry?.kind === 'x' || entry?.kind === 'xx' ? (
                            <span className={cellText}>{entry.kind}</span>
                          ) : entry?.kind === 'inactive' ? (
                            <span className="text-[10px] text-rose-400/70">—</span>
                          ) : (
                            <span className="text-slate-600">·</span>
                          )}
                        </td>
                      );
                    })}

                    {/* Member Row Total */}
                    <td
                      className={`px-3 py-2 border-b border-slate-800 text-right font-mono-num font-semibold ${
                        memberTotal < 0
                          ? 'text-rose-400'
                          : memberTotal > 0
                          ? 'text-slate-100'
                          : 'text-slate-600'
                      }`}
                    >
                      {memberTotal !== 0 ? formatBRL(memberTotal) : '—'}
                    </td>
                  </tr>
                );
              })
            )}

            {/* Divider & Summary Section: Extras, Juros, Total Arrecadação, Gastos, Saldos */}
            <tr className="bg-slate-950/80">
              <td
                colSpan={stickyColSpan}
                className="sticky left-0 z-20 bg-slate-950 px-3 py-2 font-semibold text-slate-200 border-t border-b border-r border-slate-700"
              >
                Extras
              </td>
              {months.map((col) => {
                const isEditing =
                  isAdmin &&
                  editor?.type === 'summary' &&
                  editor.field === 'extras' &&
                  editor.monthKey === col.key;
                const val = totalsByMonth[col.key]?.extras ?? 0;

                return (
                  <td
                    key={col.key}
                    onClick={() => isAdmin && !isEditing && openSummaryEditor('extras', col.key)}
                    className={`px-2.5 py-2 border-t border-b border-r border-slate-800 text-right font-mono-num ${
                      isAdmin ? 'cursor-pointer hover:bg-slate-800/70' : ''
                    }`}
                    title={isAdmin ? 'Clique para editar Extras do mês' : undefined}
                  >
                    {isEditing ? (
                      <input
                        ref={inputRef}
                        type="text"
                        value={inputVal}
                        onChange={(e) => setInputVal(e.target.value)}
                        onBlur={() => commitSummaryValue('extras', col.key)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitSummaryValue('extras', col.key);
                          if (e.key === 'Escape') setEditor(null);
                        }}
                        className="w-full px-1.5 py-0.5 text-xs font-mono-num text-right border border-emerald-500 rounded bg-slate-900 text-slate-100 focus:outline-none"
                      />
                    ) : val !== 0 ? (
                      <span className="text-slate-100">{formatBRL(val)}</span>
                    ) : (
                      <span className="text-slate-600">·</span>
                    )}
                  </td>
                );
              })}
              <td className="px-3 py-2 border-t border-b border-slate-800 text-right font-mono-num font-semibold text-slate-200">
                {formatBRL(totalPeriodExtras)}
              </td>
            </tr>

            <tr className="bg-slate-950/80">
              <td
                colSpan={stickyColSpan}
                className="sticky left-0 z-20 bg-slate-950 px-3 py-2 font-semibold text-slate-200 border-b border-r border-slate-700"
              >
                Juros / Rendimentos
              </td>
              {months.map((col) => {
                const isEditing =
                  isAdmin &&
                  editor?.type === 'summary' &&
                  editor.field === 'juros' &&
                  editor.monthKey === col.key;
                const val = totalsByMonth[col.key]?.juros ?? 0;

                return (
                  <td
                    key={col.key}
                    onClick={() => isAdmin && !isEditing && openSummaryEditor('juros', col.key)}
                    className={`px-2.5 py-2 border-b border-r border-slate-800 text-right font-mono-num ${
                      isAdmin ? 'cursor-pointer hover:bg-slate-800/70' : ''
                    }`}
                    title={isAdmin ? 'Clique para editar Juros do mês' : undefined}
                  >
                    {isEditing ? (
                      <input
                        ref={inputRef}
                        type="text"
                        value={inputVal}
                        onChange={(e) => setInputVal(e.target.value)}
                        onBlur={() => commitSummaryValue('juros', col.key)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitSummaryValue('juros', col.key);
                          if (e.key === 'Escape') setEditor(null);
                        }}
                        className="w-full px-1.5 py-0.5 text-xs font-mono-num text-right border border-emerald-500 rounded bg-slate-900 text-slate-100 focus:outline-none"
                      />
                    ) : val !== 0 ? (
                      <span className="text-emerald-400">{formatBRL(val)}</span>
                    ) : (
                      <span className="text-slate-600">·</span>
                    )}
                  </td>
                );
              })}
              <td className="px-3 py-2 border-b border-slate-800 text-right font-mono-num font-semibold text-emerald-400">
                {formatBRL(totalPeriodJuros)}
              </td>
            </tr>

            {/* Total Arrecadação */}
            <tr className="bg-slate-800 text-slate-100 font-semibold">
              <td
                colSpan={stickyColSpan}
                className="sticky left-0 z-20 bg-slate-800 px-3 py-2.5 border-b border-r border-slate-700"
              >
                Total Arrecadação
              </td>
              {months.map((col) => {
                const val = totalsByMonth[col.key]?.totalArrecadacao ?? 0;
                return (
                  <td
                    key={col.key}
                    className="px-2.5 py-2.5 border-b border-r border-slate-700 text-right font-mono-num"
                  >
                    {val !== 0 ? formatBRL(val) : '—'}
                  </td>
                );
              })}
              <td className="px-3 py-2.5 border-b border-slate-700 text-right font-mono-num bg-slate-800">
                {formatBRL(totalPeriodArrecadacao)}
              </td>
            </tr>

            {/* Total Gastos */}
            <tr className="bg-rose-950/40 text-rose-200">
              <td
                colSpan={stickyColSpan}
                className="sticky left-0 z-20 bg-rose-950/90 px-3 py-2.5 font-semibold border-b border-r border-rose-900/70"
              >
                Total Gastos (clique no mês)
              </td>
              {months.map((col) => {
                const val = totalsByMonth[col.key]?.totalGastos ?? 0;
                const count = expenseCountByMonth[col.key] ?? 0;
                return (
                  <td
                    key={col.key}
                    onClick={() => onOpenMonthExpenses(col.key)}
                    className="px-2.5 py-2 border-b border-r border-rose-900/50 text-right font-mono-num cursor-pointer hover:bg-rose-900/40 transition-colors"
                    title={
                      isAdmin
                        ? `Gerenciar gastos de ${formatMonthTitle(col.key)}`
                        : `Visualizar gastos de ${formatMonthTitle(col.key)}`
                    }
                  >
                    <div className="flex items-center justify-end gap-1">
                      {val > 0 ? (
                        <span className="font-semibold text-rose-300">{formatBRL(val)}</span>
                      ) : isAdmin ? (
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-rose-400/70">
                          <Plus className="w-3 h-3" /> Gasto
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </div>
                    {count > 0 && (
                      <div className="text-[10px] font-sans text-rose-400/80">
                        {count} {count === 1 ? 'lançamento' : 'lançamentos'}
                      </div>
                    )}
                  </td>
                );
              })}
              <td className="px-3 py-2.5 border-b border-rose-900/50 text-right font-mono-num font-semibold text-rose-300">
                {formatBRL(totalPeriodGastos)}
              </td>
            </tr>

            {/* Saldo Mês Anterior */}
            <tr className="bg-slate-900 text-slate-300">
              <td
                colSpan={stickyColSpan}
                className="sticky left-0 z-20 bg-slate-900 px-3 py-2 font-medium border-b border-r border-slate-700"
              >
                Saldo Mês Anterior
              </td>
              {months.map((col, idx) => {
                const val = totalsByMonth[col.key]?.previousBalance ?? 0;
                const isFirstMonth = isAdmin && idx === 0 && col.key === '2025-09';
                const isEditingInit = isFirstMonth && editor?.type === 'initialBalance';

                return (
                  <td
                    key={col.key}
                    onClick={() => {
                      if (isFirstMonth && !isEditingInit) {
                        setInputVal(initialBalance.toFixed(2).replace('.', ','));
                        setEditor({ type: 'initialBalance' });
                      }
                    }}
                    className={`px-2.5 py-2 border-b border-r border-slate-800 text-right font-mono-num ${
                      isFirstMonth ? 'cursor-pointer hover:bg-slate-800' : ''
                    }`}
                    title={isFirstMonth ? 'Clique para editar o saldo inicial' : undefined}
                  >
                    {isEditingInit ? (
                      <input
                        ref={inputRef}
                        type="text"
                        value={inputVal}
                        onChange={(e) => setInputVal(e.target.value)}
                        onBlur={commitInitialBalance}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitInitialBalance();
                          if (e.key === 'Escape') setEditor(null);
                        }}
                        className="w-full px-1.5 py-0.5 text-xs font-mono-num text-right text-slate-100 bg-slate-950 border border-emerald-500 rounded focus:outline-none"
                      />
                    ) : (
                      formatBRL(val)
                    )}
                  </td>
                );
              })}
              <td className="px-3 py-2 border-b border-slate-800 text-right font-mono-num text-slate-400">
                {formatBRL(totalPeriodDonations)} (doações)
              </td>
            </tr>

            {/* Saldo Mês Atual */}
            <tr className="bg-emerald-950/70 text-emerald-100 font-semibold">
              <td
                colSpan={stickyColSpan}
                className="sticky left-0 z-20 bg-emerald-950 px-3 py-2.5 border-r border-emerald-900"
              >
                Saldo Mês Atual
              </td>
              {months.map((col) => {
                const val = totalsByMonth[col.key]?.currentBalance ?? 0;
                return (
                  <td
                    key={col.key}
                    className={`px-2.5 py-2.5 border-r border-emerald-900/70 text-right font-mono-num ${
                      val < 0 ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    {formatBRL(val)}
                  </td>
                );
              })}
              <td className="px-3 py-2.5 text-right font-mono-num text-emerald-300 bg-emerald-950">
                {months.length > 0
                  ? formatBRL(totalsByMonth[months[months.length - 1].key]?.currentBalance ?? 0)
                  : '—'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Unclipped Fixed-Position Cell Popover */}
      {editor?.type === 'cell' && popoverStyle && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setEditor(null)} />
          <div
            style={popoverStyle}
            className="fixed z-50 bg-slate-900 border border-emerald-500 rounded-xl shadow-2xl p-3 space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-100 truncate">
                {editor.memberName}
              </span>
              <span className="text-slate-400 shrink-0 ml-2">
                {formatMonthTitle(editor.monthKey)}
              </span>
            </div>

            <input
              ref={inputRef}
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitCellValue(editor.memberId, editor.monthKey);
                if (e.key === 'Escape') setEditor(null);
              }}
              placeholder="Valor R$ (ex: 35,00)"
              className="w-full px-2.5 py-1.5 text-xs font-mono-num text-right bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
            />

            <div className="flex items-center gap-1 flex-wrap">
              {['30,00', '35,00', '50,00'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    const parsed = parseBRLInput(preset);
                    if (parsed !== null) {
                      onUpdateMemberCell(editor.memberId, editor.monthKey, {
                        kind: 'value',
                        amount: parsed,
                      });
                      setEditor(null);
                    }
                  }}
                  className="px-2 py-1 text-[10px] font-mono-num bg-slate-800 text-slate-200 border border-slate-700 rounded hover:bg-slate-700"
                >
                  R$ {preset}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-800">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateMemberCell(editor.memberId, editor.monthKey, { kind: 'pg' });
                    setEditor(null);
                  }}
                  className="px-2 py-1 text-[10px] font-medium bg-emerald-950 text-emerald-300 border border-emerald-700 rounded hover:bg-emerald-900"
                >
                  pg
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateMemberCell(editor.memberId, editor.monthKey, { kind: 'x' });
                    setEditor(null);
                  }}
                  className="px-2 py-1 text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700 rounded hover:bg-slate-700"
                >
                  x
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateMemberCell(editor.memberId, editor.monthKey, { kind: 'inactive' });
                    setEditor(null);
                  }}
                  className="px-2 py-1 text-[10px] font-medium bg-rose-950 text-rose-300 border border-rose-800 rounded hover:bg-rose-900"
                >
                  Inat.
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateMemberCell(editor.memberId, editor.monthKey, null);
                    setEditor(null);
                  }}
                  className="px-1.5 py-1 text-[10px] text-slate-400 hover:text-slate-100"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  onClick={() => commitCellValue(editor.memberId, editor.monthKey)}
                  className="px-2.5 py-1 text-[10px] font-medium bg-emerald-600 text-white rounded hover:bg-emerald-500"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
