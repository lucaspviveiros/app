import React from 'react';
import { formatBRL, formatMonthTitle } from '../lib/formatters';
import { ComputedMonthTotals, MonthColumn } from '../types/caixinha';

interface AnnualSummaryViewProps {
  months: MonthColumn[];
  totalsByMonth: Record<string, ComputedMonthTotals>;
  selectedMonthKey: string;
}

export const AnnualSummaryView: React.FC<AnnualSummaryViewProps> = ({
  months,
  totalsByMonth,
  selectedMonthKey,
}) => {
  const isSingleMonth = selectedMonthKey !== 'all' && months.length === 1;
  const activeMonths = months.filter((m) => {
    const t = totalsByMonth[m.key];
    return t && (t.totalArrecadacao !== 0 || t.totalGastos !== 0);
  });

  const chartMonths = isSingleMonth
    ? months
    : activeMonths.length > 0
    ? activeMonths
    : months.slice(0, 12);

  const maxFlow = Math.max(
    100,
    ...chartMonths.map((m) => {
      const t = totalsByMonth[m.key];
      return Math.max(t?.totalArrecadacao ?? 0, t?.totalGastos ?? 0);
    })
  );

  const singleTotals = isSingleMonth ? totalsByMonth[months[0].key] : null;

  return (
    <div className="space-y-6">
      {/* Focused Single-Month Breakdown when filtered by month */}
      {isSingleMonth && singleTotals && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Resumo Detalhado — {formatMonthTitle(months[0].key)}
              </h2>
              <p className="text-xs text-slate-400">
                {singleTotals.payingCount} integrantes com doação em dinheiro ·{' '}
                {singleTotals.pgCount} com pagamento antecipado (pg)
              </p>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Saldo Final do Mês</div>
              <div className="text-lg font-bold font-mono-num text-emerald-400">
                {formatBRL(singleTotals.currentBalance)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Doações</div>
              <div className="mt-1 font-mono-num font-semibold text-slate-100">
                {formatBRL(singleTotals.memberDonations)}
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Extras</div>
              <div className="mt-1 font-mono-num font-semibold text-slate-100">
                {formatBRL(singleTotals.extras)}
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Juros</div>
              <div className="mt-1 font-mono-num font-semibold text-emerald-400">
                {formatBRL(singleTotals.juros)}
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Total Entradas</div>
              <div className="mt-1 font-mono-num font-semibold text-slate-100">
                {formatBRL(singleTotals.totalArrecadacao)}
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Total Gastos</div>
              <div className="mt-1 font-mono-num font-semibold text-rose-400">
                {formatBRL(singleTotals.totalGastos)}
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400">Resultado Líquido</div>
              <div
                className={`mt-1 font-mono-num font-semibold ${
                  singleTotals.netResult >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {singleTotals.netResult >= 0
                  ? `+${formatBRL(singleTotals.netResult)}`
                  : formatBRL(singleTotals.netResult)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clean SVG Comparative Bar Chart: Arrecadação vs Gastos */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Fluxo Mensal — Arrecadação vs Gastos
            </h2>
            <p className="text-xs text-slate-400">
              Comparativo mensal de entradas totais (doações + extras + juros) e saídas lançadas
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-emerald-500 rounded-xs inline-block" />
              Arrecadação
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-rose-500 rounded-xs inline-block" />
              Gastos
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className={isSingleMonth ? 'min-w-[260px] max-w-md pt-2' : 'min-w-[760px] pt-2'}>
            <div className="h-56 flex items-end gap-2 border-b border-slate-800 pb-2 px-1">
              {chartMonths.map((col) => {
                const t = totalsByMonth[col.key];
                const inflow = t?.totalArrecadacao ?? 0;
                const outflow = t?.totalGastos ?? 0;
                const inflowH = Math.max(2, Math.round((inflow / maxFlow) * 190));
                const outflowH = Math.max(
                  outflow > 0 ? 2 : 0,
                  Math.round((outflow / maxFlow) * 190)
                );

                return (
                  <div
                    key={col.key}
                    className="flex-1 flex flex-col items-center justify-end gap-1.5 group"
                    title={`${formatMonthTitle(col.key)} · Arrecadado: ${formatBRL(
                      inflow
                    )} · Gastos: ${formatBRL(outflow)}`}
                  >
                    <div className="w-full flex items-end justify-center gap-1.5 h-[196px]">
                      <div
                        className="w-3.5 sm:w-5 bg-emerald-500 rounded-t-xs transition-opacity group-hover:opacity-85"
                        style={{ height: `${inflowH}px` }}
                      />
                      <div
                        className="w-3.5 sm:w-5 bg-rose-500 rounded-t-xs transition-opacity group-hover:opacity-85"
                        style={{ height: `${outflowH}px` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-2 px-1">
              {chartMonths.map((col) => (
                <div
                  key={col.key}
                  className="flex-1 text-center text-[10px] font-mono-num text-slate-400"
                >
                  {col.shortLabel}/{String(col.year).slice(-2)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Cash Flow Ledger Statement */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800">
          <h3 className="text-xs font-semibold text-slate-100">
            Demonstrativo Mensal Consolidado
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-950 border-b border-slate-800 text-slate-400">
                <th className="px-4 py-2.5 font-semibold">Mês</th>
                <th className="px-4 py-2.5 font-semibold text-right">Doações</th>
                <th className="px-4 py-2.5 font-semibold text-right">Extras</th>
                <th className="px-4 py-2.5 font-semibold text-right">Juros</th>
                <th className="px-4 py-2.5 font-semibold text-right">Total Arrecadação</th>
                <th className="px-4 py-2.5 font-semibold text-right">Total Gastos</th>
                <th className="px-4 py-2.5 font-semibold text-right">Resultado</th>
                <th className="px-4 py-2.5 font-semibold text-right">Saldo Anterior</th>
                <th className="px-4 py-2.5 font-semibold text-right">Saldo Atual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {months.map((col) => {
                const t = totalsByMonth[col.key];
                if (!t) return null;
                return (
                  <tr key={col.key} className="hover:bg-slate-800/50">
                    <td className="px-4 py-2.5 font-medium text-slate-100 whitespace-nowrap">
                      {formatMonthTitle(col.key)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-300">
                      {formatBRL(t.memberDonations)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-300">
                      {formatBRL(t.extras)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-emerald-400">
                      {formatBRL(t.juros)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-100">
                      {formatBRL(t.totalArrecadacao)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-rose-400">
                      {formatBRL(t.totalGastos)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono-num font-semibold ${
                        t.netResult >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {t.netResult >= 0 ? `+${formatBRL(t.netResult)}` : formatBRL(t.netResult)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-400">
                      {formatBRL(t.previousBalance)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-100">
                      {formatBRL(t.currentBalance)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
