import { useMemo, useState } from 'react';
import { Cloud, Download, Lock, LogOut, Plus, RotateCcw, Search } from 'lucide-react';
import { AnnualSummaryView } from './components/AnnualSummaryView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExpensesView } from './components/ExpensesView';
import { LedgerTable } from './components/LedgerTable';
import { MembersView } from './components/MembersView';
import {
  AdminLoginModal,
  DonationModal,
  MemberModal,
  MonthExpensesModal,
} from './components/Modals';
import { useCaixinhaStore } from './hooks/useCaixinhaStore';
import { MEMBER_STATUS_LABELS, computeMonthlyLedger } from './lib/calculations';
import { formatBRL, formatMonthTitle, generateMonthColumns } from './lib/formatters';
import { CaixinhaMember, MemberStatus } from './types/caixinha';

type ActiveTab = 'planilha' | 'gastos' | 'resumo' | 'integrantes';
type YearFilter = 'all' | 2025 | 2026 | 2027;
type StatusFilter = 'all' | MemberStatus;

function getCurrentMonthInfo(): { year: number; monthKey: string } {
  const now = new Date();
  const year = now.getFullYear();
  const monthKey = `${year}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return { year, monthKey };
}

function CaixinhaDashboard() {
  const store = useCaixinhaStore();
  const currentMonthInfo = useMemo(() => getCurrentMonthInfo(), []);
  const defaultYearFilter: YearFilter =
    currentMonthInfo.year === 2025 ||
    currentMonthInfo.year === 2026 ||
    currentMonthInfo.year === 2027
      ? currentMonthInfo.year
      : 'all';

  const [activeTab, setActiveTab] = useState<ActiveTab>('planilha');
  const [yearFilter, setYearFilter] = useState<YearFilter>(defaultYearFilter);
  const [monthFilter, setMonthFilter] = useState<string>(currentMonthInfo.monthKey);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [maxYear, setMaxYear] = useState<number>(Math.max(2027, currentMonthInfo.year));

  const [adminLoginOpen, setAdminLoginOpen] = useState(false);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<CaixinhaMember | null>(null);
  const [expensesModalMonth, setExpensesModalMonth] = useState<string | null>(null);
  const [donationModalState, setDonationModalState] = useState<{
    open: boolean;
    monthKey: string;
    memberId?: string;
  }>({ open: false, monthKey: '2026-12' });

  const allMonths = useMemo(
    () => generateMonthColumns(store.config.startMonth || '2025-09', maxYear),
    [store.config.startMonth, maxYear]
  );

  const yearMonths = useMemo(() => {
    if (yearFilter === 'all') return allMonths;
    return allMonths.filter((m) => m.year === yearFilter);
  }, [allMonths, yearFilter]);

  const visibleMonths = useMemo(() => {
    if (monthFilter === 'all') return yearMonths;
    const match = yearMonths.filter((m) => m.key === monthFilter);
    return match.length > 0 ? match : yearMonths;
  }, [yearMonths, monthFilter]);

  // Always compute balances across ALL months chronologically so carried balances stay accurate
  const totalsByMonth = useMemo(
    () =>
      computeMonthlyLedger(
        allMonths,
        store.members,
        store.summaries,
        store.expenses,
        store.config.initialBalance
      ),
    [allMonths, store.members, store.summaries, store.expenses, store.config.initialBalance]
  );

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.members.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (q) {
        const matchName = store.isAdmin && m.name.toLowerCase().includes(q);
        const matchMat = m.matricula.toLowerCase().includes(q);
        if (!matchName && !matchMat) return false;
      }
      return true;
    });
  }, [store.members, store.isAdmin, statusFilter, searchQuery]);

  // Latest month with activity (for the main Saldo Atual KPI)
  const latestActiveMonthKey = useMemo(() => {
    for (let i = allMonths.length - 1; i >= 0; i--) {
      const mk = allMonths[i].key;
      const t = totalsByMonth[mk];
      if (t && (t.totalArrecadacao !== 0 || t.totalGastos !== 0)) {
        return mk;
      }
    }
    return allMonths[0]?.key || '2025-09';
  }, [allMonths, totalsByMonth]);

  const selectedSingleMonthKey =
    monthFilter !== 'all' && visibleMonths.length === 1 ? visibleMonths[0].key : null;

  const displayBalance = selectedSingleMonthKey
    ? totalsByMonth[selectedSingleMonthKey]?.currentBalance ?? store.config.initialBalance
    : totalsByMonth[latestActiveMonthKey]?.currentBalance ?? store.config.initialBalance;

  const periodTotals = useMemo(() => {
    let arrecadado = 0;
    let gastos = 0;
    for (const m of visibleMonths) {
      const t = totalsByMonth[m.key];
      if (t) {
        arrecadado += t.totalArrecadacao;
        gastos += t.totalGastos;
      }
    }
    return { arrecadado, gastos };
  }, [visibleMonths, totalsByMonth]);

  const periodExpensesCount = useMemo(() => {
    const set = new Set(visibleMonths.map((m) => m.key));
    return store.expenses.filter((e) => set.has(e.monthKey)).length;
  }, [visibleMonths, store.expenses]);

  const activeMembersCount = store.members.filter((m) => m.status === 'active').length;
  const notContributedCount = store.members.filter((m) => m.status === 'not_contributed').length;
  const dismissedMembersCount = store.members.filter((m) => m.status === 'dismissed').length;

  const handleYearChange = (val: YearFilter) => {
    setYearFilter(val);
    setMonthFilter('all');
  };

  const handleSelectCurrentMonth = () => {
    setYearFilter(defaultYearFilter);
    setMonthFilter(currentMonthInfo.monthKey);
  };

  const handleSelectFullLedger = () => {
    setYearFilter('all');
    setMonthFilter('all');
  };

  const handleExportCSV = () => {
    const headers = store.isAdmin
      ? ['Nome', 'Matricula', 'Situacao', ...visibleMonths.map((m) => `${m.label}/${m.year}`)]
      : ['Matricula', 'Situacao', ...visibleMonths.map((m) => `${m.label}/${m.year}`)];

    const rows = filteredMembers.map((m) => {
      const monthCells = visibleMonths.map((col) => {
        const e = m.entries[col.key];
        if (!e) return '';
        if (e.kind === 'value' && typeof e.amount === 'number') {
          return e.amount.toFixed(2).replace('.', ',');
        }
        return e.kind;
      });
      return store.isAdmin
        ? [m.name, m.matricula, MEMBER_STATUS_LABELS[m.status], ...monthCells]
        : [m.matricula || 'Sem mat.', MEMBER_STATUS_LABELS[m.status], ...monthCells];
    });

    const spacer = store.isAdmin ? ['', ''] : [''];
    const summaryRows = [
      [
        'Extras',
        ...spacer,
        ...visibleMonths.map((col) =>
          (totalsByMonth[col.key]?.extras ?? 0).toFixed(2).replace('.', ',')
        ),
      ],
      [
        'Juros',
        ...spacer,
        ...visibleMonths.map((col) =>
          (totalsByMonth[col.key]?.juros ?? 0).toFixed(2).replace('.', ',')
        ),
      ],
      [
        'Total Arrecadacao',
        ...spacer,
        ...visibleMonths.map((col) =>
          (totalsByMonth[col.key]?.totalArrecadacao ?? 0).toFixed(2).replace('.', ',')
        ),
      ],
      [
        'Total Gastos',
        ...spacer,
        ...visibleMonths.map((col) =>
          (totalsByMonth[col.key]?.totalGastos ?? 0).toFixed(2).replace('.', ',')
        ),
      ],
      [
        'Saldo Mes Atual',
        ...spacer,
        ...visibleMonths.map((col) =>
          (totalsByMonth[col.key]?.currentBalance ?? 0).toFixed(2).replace('.', ',')
        ),
      ],
    ];

    const csv = [headers, ...rows, ...summaryRows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const suffix =
      selectedSingleMonthKey || (yearFilter === 'all' ? 'completa' : String(yearFilter));
    link.download = `caixinha_oeste_rj4_${suffix}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const defaultDonationMonth = selectedSingleMonthKey || latestActiveMonthKey;
  const needsAdminSetup = !store.authStatus.envConfigured && !store.authStatus.passwordClaimed;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-3.5">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('planilha');
            }}
            className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 font-display"
          >
            {store.config.name}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
            <button
              type="button"
              onClick={() => setActiveTab('planilha')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b-2 ${
                activeTab === 'planilha'
                  ? 'text-slate-100 border-emerald-500 font-semibold'
                  : 'border-transparent hover:text-slate-200'
              }`}
            >
              Planilha Mensal
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('gastos')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b-2 ${
                activeTab === 'gastos'
                  ? 'text-slate-100 border-emerald-500 font-semibold'
                  : 'border-transparent hover:text-slate-200'
              }`}
            >
              Gastos e Saídas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('resumo')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b-2 ${
                activeTab === 'resumo'
                  ? 'text-slate-100 border-emerald-500 font-semibold'
                  : 'border-transparent hover:text-slate-200'
              }`}
            >
              Resumo Mensal
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('integrantes')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b-2 ${
                activeTab === 'integrantes'
                  ? 'text-slate-100 border-emerald-500 font-semibold'
                  : 'border-transparent hover:text-slate-200'
              }`}
            >
              {store.isAdmin ? 'Integrantes' : 'Matrículas'}
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {store.isAdmin ? (
              <button
                type="button"
                onClick={store.logoutAdmin}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair do ADM
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAdminLoginOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                {needsAdminSetup ? 'Configurar ADM' : 'Entrar como ADM'}
              </button>
            )}
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="flex md:hidden items-center gap-4 mt-3 pt-2.5 border-t border-slate-800 overflow-x-auto text-xs font-medium text-slate-400">
          {(
            [
              ['planilha', 'Planilha Mensal'],
              ['gastos', 'Gastos e Saídas'],
              ['resumo', 'Resumo Mensal'],
              ['integrantes', store.isAdmin ? 'Integrantes' : 'Matrículas'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`whitespace-nowrap shrink-0 pb-1 border-b-2 ${
                activeTab === id
                  ? 'text-slate-100 border-emerald-500 font-semibold'
                  : 'border-transparent'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* ADM Cloud Backup Bar */}
        {store.isAdmin && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              Conectado como <span className="font-semibold text-emerald-400">ADM</span> · Todas as
              alterações são gravadas e exibidas online automaticamente para os demais integrantes.
            </div>
            <div className="flex items-center gap-2">
              {store.user ? (
                <>
                  <button
                    type="button"
                    onClick={store.syncCurrentToCloud}
                    disabled={store.cloudSaving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 disabled:opacity-60 whitespace-nowrap"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    {store.cloudSaving ? 'Salvando...' : 'Backup Firebase'}
                  </button>
                  <button
                    type="button"
                    onClick={store.signOutUser}
                    className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                  >
                    Desconectar Google
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={store.signInGoogle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 whitespace-nowrap"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  Conectar Backup Google
                </button>
              )}
            </div>
          </div>
        )}

        {store.actionError && (
          <div className="bg-rose-950/60 border border-rose-800 rounded-xl px-4 py-3 text-xs text-rose-200">
            {store.actionError}
          </div>
        )}

        {/* 4-Column Financial KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-slate-900 border border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
          <div className="p-4">
            <div className="text-xs text-slate-400">
              {selectedSingleMonthKey
                ? `Saldo em ${formatMonthTitle(selectedSingleMonthKey)}`
                : 'Saldo Atual em Caixa'}
            </div>
            <div className="mt-1 text-2xl font-bold font-mono-num text-emerald-400">
              {formatBRL(displayBalance)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {selectedSingleMonthKey
                ? `Saldo anterior: ${formatBRL(
                    totalsByMonth[selectedSingleMonthKey]?.previousBalance ?? 0
                  )}`
                : `Saldo inicial: ${formatBRL(store.config.initialBalance)}`}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-slate-400">
              {selectedSingleMonthKey
                ? `Arrecadado (${formatMonthTitle(selectedSingleMonthKey)})`
                : 'Total Arrecadado (Período)'}
            </div>
            <div className="mt-1 text-2xl font-bold font-mono-num text-slate-100">
              {formatBRL(periodTotals.arrecadado)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Doações, extras e rendimentos
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-slate-400">
              {selectedSingleMonthKey
                ? `Gastos (${formatMonthTitle(selectedSingleMonthKey)})`
                : 'Total de Gastos (Período)'}
            </div>
            <div className="mt-1 text-2xl font-bold font-mono-num text-rose-400">
              {formatBRL(periodTotals.gastos)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {periodExpensesCount}{' '}
              {periodExpensesCount === 1 ? 'lançamento registrado' : 'lançamentos registrados'}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs text-slate-400">Integrantes Cadastrados</div>
            <div className="mt-1 text-2xl font-bold font-mono-num text-slate-100">
              {store.members.length}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {activeMembersCount} ativos · {notContributedCount} não contribuiu ·{' '}
              {dismissedMembersCount} desligados
            </div>
          </div>
        </section>

        {/* Workspace Toolbar */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Quick Mode Toggle: Current Month vs Full Ledger */}
            <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={handleSelectCurrentMonth}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  monthFilter === currentMonthInfo.monthKey
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-slate-100'
                }`}
              >
                Mês Atual
              </button>
              <button
                type="button"
                onClick={handleSelectFullLedger}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  yearFilter === 'all' && monthFilter === 'all'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Todos os Meses
              </button>
            </div>

            {/* Year Filter Segmented Control */}
            <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-lg">
              {(
                [
                  ['all', 'Todos os Anos'],
                  [2025, '2025'],
                  [2026, '2026'],
                  [2027, '2027'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => handleYearChange(val)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    yearFilter === val && monthFilter === 'all'
                      ? 'bg-slate-800 text-slate-100'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Month Filter Select */}
            <select
              value={monthFilter}
              aria-label="Filtrar por mês"
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="all">Todos os meses ({yearMonths.length})</option>
              {yearMonths.map((m) => (
                <option key={m.key} value={m.key}>
                  {formatMonthTitle(m.key)}
                </option>
              ))}
            </select>

            {activeTab === 'planilha' && (
              <>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={store.isAdmin ? 'Buscar nome ou matrícula...' : 'Buscar matrícula...'}
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-900 border border-slate-800 text-slate-100 placeholder:text-slate-500 rounded-lg w-52 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="px-2.5 py-2 text-xs bg-slate-900 border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="all">Todos ({store.members.length})</option>
                  <option value="active">Ativo ({activeMembersCount})</option>
                  <option value="not_contributed">Não contribuiu ({notContributedCount})</option>
                  <option value="dismissed">Desligado do MC ({dismissedMembersCount})</option>
                </select>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {store.isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setDonationModalState({ open: true, monthKey: defaultDonationMonth })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Doação do Mês
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingMember(null);
                    setMemberModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-800 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Integrante
                </button>

                <button
                  type="button"
                  onClick={() => setExpensesModalMonth(defaultDonationMonth)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-800 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Lançar Gasto
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-900 border border-slate-800 rounded-lg hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>

            {maxYear < 2028 && (
              <button
                type="button"
                onClick={() => setMaxYear((y) => y + 1)}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-900 border border-slate-800 rounded-lg hover:bg-slate-800 whitespace-nowrap"
              >
                + Ano ({maxYear + 1})
              </button>
            )}

            {store.isAdmin && (
              <button
                type="button"
                onClick={store.restoreSeed}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-400 bg-slate-900 border border-slate-800 rounded-lg hover:bg-slate-800 hover:text-slate-200 whitespace-nowrap"
                title="Restaurar dados originais da planilha"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar Base
              </button>
            )}
          </div>
        </section>

        {/* Active View Content */}
        {store.initialLoading ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-10 text-center text-xs text-slate-400">
            Carregando dados online da Caixinha...
          </div>
        ) : activeTab === 'planilha' ? (
          <LedgerTable
            isAdmin={store.isAdmin}
            months={visibleMonths}
            members={filteredMembers}
            summaries={store.summaries}
            expenses={store.expenses}
            totalsByMonth={totalsByMonth}
            initialBalance={store.config.initialBalance}
            onUpdateMemberCell={store.updateMemberCell}
            onUpdateSummary={store.updateMonthSummary}
            onEditMember={(member) => {
              if (!store.isAdmin) return;
              setEditingMember(member);
              setMemberModalOpen(true);
            }}
            onOpenMonthExpenses={(monthKey) => setExpensesModalMonth(monthKey)}
            onOpenMonthDonation={(monthKey, memberId) => {
              if (!store.isAdmin) return;
              setDonationModalState({ open: true, monthKey, memberId });
            }}
            onUpdateInitialBalance={store.updateInitialBalance}
          />
        ) : activeTab === 'gastos' ? (
          <ExpensesView
            isAdmin={store.isAdmin}
            months={visibleMonths}
            expenses={store.expenses}
            onAddExpense={store.addExpense}
            onUpdateExpense={store.updateExpense}
            onDeleteExpense={store.deleteExpense}
          />
        ) : activeTab === 'resumo' ? (
          <AnnualSummaryView
            months={visibleMonths}
            totalsByMonth={totalsByMonth}
            selectedMonthKey={monthFilter}
          />
        ) : (
          <MembersView
            isAdmin={store.isAdmin}
            members={filteredMembers}
            months={visibleMonths}
            onAddMember={() => {
              if (!store.isAdmin) return;
              setEditingMember(null);
              setMemberModalOpen(true);
            }}
            onEditMember={(member) => {
              if (!store.isAdmin) return;
              setEditingMember(member);
              setMemberModalOpen(true);
            }}
            onUpdateStatus={store.updateMemberStatus}
          />
        )}
      </main>

      {/* Modals */}
      <AdminLoginModal
        open={adminLoginOpen}
        needsSetup={needsAdminSetup}
        onClose={() => setAdminLoginOpen(false)}
        onLogin={store.loginAdmin}
        onSetup={store.setupAdminPassword}
      />

      {store.isAdmin && (
        <>
          <DonationModal
            open={donationModalState.open}
            members={store.members}
            months={allMonths}
            defaultMonthKey={donationModalState.monthKey}
            defaultMemberId={donationModalState.memberId}
            onClose={() => setDonationModalState((prev) => ({ ...prev, open: false }))}
            onSaveDonation={store.updateMemberCell}
          />

          <MemberModal
            open={memberModalOpen}
            member={editingMember}
            onClose={() => setMemberModalOpen(false)}
            onSave={store.upsertMember}
            onDelete={store.deleteMember}
          />
        </>
      )}

      <MonthExpensesModal
        open={Boolean(expensesModalMonth)}
        isAdmin={store.isAdmin}
        monthKey={expensesModalMonth || latestActiveMonthKey}
        months={allMonths}
        expenses={store.expenses}
        onClose={() => setExpensesModalMonth(null)}
        onChangeMonth={(mk) => setExpensesModalMonth(mk)}
        onAddExpense={store.addExpense}
        onDeleteExpense={store.deleteExpense}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CaixinhaDashboard />
    </ErrorBoundary>
  );
}

