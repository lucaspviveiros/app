import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatBRL, formatMonthTitle, parseBRLInput } from '../lib/formatters';
import { CaixinhaExpense, MonthColumn } from '../types/caixinha';

interface ExpensesViewProps {
  isAdmin: boolean;
  months: MonthColumn[];
  expenses: CaixinhaExpense[];
  onAddExpense: (payload: {
    monthKey: string;
    description: string;
    amount: number;
    category: string;
  }) => void;
  onUpdateExpense: (
    expenseId: string,
    patch: Partial<Pick<CaixinhaExpense, 'monthKey' | 'description' | 'amount' | 'category'>>
  ) => void;
  onDeleteExpense: (expenseId: string) => void;
}

const CATEGORIES = ['Geral', 'Manutenção', 'Confraternização', 'Equipamentos / Eventos', 'Taxas'];

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  isAdmin,
  months,
  expenses,
  onAddExpense,
  onDeleteExpense,
}) => {
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [monthKey, setMonthKey] = useState<string>(months[months.length - 1]?.key || '2026-12');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Geral');
  const [amountStr, setAmountStr] = useState('');

  const visibleMonthSet = useMemo(() => new Set(months.map((m) => m.key)), [months]);

  const effectiveMonthKey = visibleMonthSet.has(monthKey)
    ? monthKey
    : months[months.length - 1]?.key || '2026-12';

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((e) => visibleMonthSet.has(e.monthKey))
      .filter((e) => (filterMonth === 'all' ? true : e.monthKey === filterMonth))
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [expenses, visibleMonthSet, filterMonth]);

  const totalFiltered = useMemo(
    () => filteredExpenses.reduce((acc, e) => acc + e.amount, 0),
    [filteredExpenses]
  );

  const totalsByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of filteredExpenses) {
      map[e.category] = (map[e.category] || 0) + e.amount;
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [filteredExpenses]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const parsed = parseBRLInput(amountStr);
    if (!description.trim() || parsed === null || parsed <= 0) return;
    onAddExpense({
      monthKey: effectiveMonthKey,
      description: description.trim(),
      amount: parsed,
      category,
    });
    setDescription('');
    setAmountStr('');
  };

  return (
    <div className="space-y-6">
      {/* Add Expense Bar (ADM only) */}
      {isAdmin && (
        <form
          onSubmit={handleSubmit}
          className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Lançar Novo Gasto ou Saída</h2>
              <p className="text-xs text-slate-400">
                Todo gasto lançado atualiza automaticamente o saldo do mês correspondente e os meses seguintes.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Mês</label>
              <select
                value={effectiveMonthKey}
                onChange={(e) => setMonthKey(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
              >
                {months.map((m) => (
                  <option key={m.key} value={m.key}>
                    {formatMonthTitle(m.key)}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Descrição</label>
              <input
                type="text"
                required
                maxLength={140}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: Churrasco, material esportivo, tarifa..."
                className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-300 mb-1">Valor (R$)</label>
              <input
                type="text"
                required
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="0,00"
                className="w-full px-3 py-2 text-xs font-mono-num text-right bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="md:col-span-1 flex items-end">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Salvar
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Split Layout: Expense List + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800">
            <div className="text-xs font-semibold text-slate-100">
              Histórico de Gastos ({filteredExpenses.length})
            </div>
            <div className="flex items-center gap-3">
              {months.length > 1 && (
                <select
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="all">Todos os meses do período</option>
                  {months.map((m) => (
                    <option key={m.key} value={m.key}>
                      {formatMonthTitle(m.key)}
                    </option>
                  ))}
                </select>
              )}
              <div className="text-xs font-mono-num font-semibold text-rose-400">
                {formatBRL(totalFiltered)}
              </div>
            </div>
          </div>

          {filteredExpenses.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Nenhum gasto registrado para este filtro.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-950 border-b border-slate-800 text-slate-400">
                    <th className="px-4 py-2.5 font-semibold">Mês</th>
                    <th className="px-4 py-2.5 font-semibold">Descrição</th>
                    <th className="px-4 py-2.5 font-semibold">Categoria</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Valor</th>
                    {isAdmin && <th className="px-4 py-2.5 font-semibold text-right">Ação</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredExpenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-800/50">
                      <td className="px-4 py-2.5 font-medium text-slate-200 whitespace-nowrap">
                        {formatMonthTitle(exp.monthKey)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-100">{exp.description}</td>
                      <td className="px-4 py-2.5 text-slate-400">{exp.category}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-rose-400 whitespace-nowrap">
                        {formatBRL(exp.amount)}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteExpense(exp.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                            title="Excluir gasto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-xs font-semibold text-slate-100">Gastos por Categoria</h3>
          {totalsByCategory.length === 0 ? (
            <p className="text-xs text-slate-400">Sem dados no período.</p>
          ) : (
            <div className="space-y-3">
              {totalsByCategory.map(([cat, amount]) => {
                const pct = totalFiltered > 0 ? Math.round((amount / totalFiltered) * 100) : 0;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-medium">{cat}</span>
                      <span className="font-mono-num text-slate-100 font-semibold">
                        {formatBRL(amount)}{' '}
                        <span className="text-slate-500 font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
