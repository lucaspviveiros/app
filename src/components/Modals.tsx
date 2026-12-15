import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { formatBRL, formatMonthTitle, parseBRLInput } from '../lib/formatters';
import {
  CaixinhaExpense,
  CaixinhaMember,
  CellKind,
  MemberEntry,
  MemberStatus,
  MonthColumn,
} from '../types/caixinha';

interface MemberModalProps {
  open: boolean;
  member: CaixinhaMember | null;
  onClose: () => void;
  onSave: (payload: { id?: string; name: string; matricula: string; status: MemberStatus }) => void;
  onDelete?: (memberId: string) => void;
}

export const MemberModal: React.FC<MemberModalProps> = ({
  open,
  member,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [matricula, setMatricula] = useState('');
  const [status, setStatus] = useState<MemberStatus>('active');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (open) {
      setName(member?.name ?? '');
      setMatricula(member?.matricula ?? '');
      setStatus(member?.status ?? 'active');
      setConfirmDelete(false);
    }
  }, [open, member]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      id: member?.id,
      name: name.trim(),
      matricula: matricula.trim(),
      status,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h3 className="text-base font-semibold text-slate-100">
            {member ? 'Editar Integrante' : 'Novo Integrante'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-100 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Nome do Integrante *
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Alencar"
              className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Número de Matrícula
            </label>
            <input
              type="text"
              maxLength={30}
              value={matricula}
              onChange={(e) => setMatricula(e.target.value)}
              placeholder="Ex: 327581"
              className="w-full px-3 py-2 text-sm font-mono-num bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Situação na Caixinha
            </label>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setStatus('active')}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                  status === 'active'
                    ? 'bg-emerald-950/60 border-emerald-500 text-emerald-200'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <div className="text-xs font-semibold">Ativo</div>
                <div className="text-[11px] opacity-80">
                  Integrante que contribuiu no mês ou está em dia.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStatus('not_contributed')}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                  status === 'not_contributed'
                    ? 'bg-amber-950/50 border-amber-500 text-amber-200'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <div className="text-xs font-semibold">Não contribuiu</div>
                <div className="text-[11px] opacity-80">
                  Não contribuiu no mês anterior e ainda não contribuiu esse mês.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStatus('dismissed')}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                  status === 'dismissed'
                    ? 'bg-slate-800 border-slate-500 text-slate-100'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <div className="text-xs font-semibold">Desligado do MC</div>
                <div className="text-[11px] opacity-80">
                  Irmão que saiu e não irá retornar à Caixinha.
                </div>
              </button>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-800">
            {member && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(member.id);
                      onClose();
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-rose-600 text-white rounded-lg hover:bg-rose-500"
                  >
                    Confirmar exclusão
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2 py-1.5 text-xs text-slate-400 hover:text-slate-100"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remover
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-500"
              >
                Salvar
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

interface DonationModalProps {
  open: boolean;
  members: CaixinhaMember[];
  months: MonthColumn[];
  defaultMonthKey: string;
  defaultMemberId?: string;
  onClose: () => void;
  onSaveDonation: (memberId: string, monthKey: string, entry: MemberEntry | null) => void;
}

export const DonationModal: React.FC<DonationModalProps> = ({
  open,
  members,
  months,
  defaultMonthKey,
  defaultMemberId,
  onClose,
  onSaveDonation,
}) => {
  const [memberId, setMemberId] = useState('');
  const [monthKey, setMonthKey] = useState(defaultMonthKey);
  const [kind, setKind] = useState<CellKind | 'clear'>('value');
  const [amountStr, setAmountStr] = useState('35,00');

  useEffect(() => {
    if (open) {
      const initialMember =
        defaultMemberId ||
        members.find((m) => m.status !== 'dismissed')?.id ||
        members[0]?.id ||
        '';
      setMemberId(initialMember);
      setMonthKey(defaultMonthKey);
      const existing = members.find((m) => m.id === initialMember)?.entries[defaultMonthKey];
      if (existing?.kind === 'value' && typeof existing.amount === 'number') {
        setKind('value');
        setAmountStr(existing.amount.toFixed(2).replace('.', ','));
      } else if (existing?.kind === 'pg' || existing?.kind === 'x' || existing?.kind === 'inactive') {
        setKind(existing.kind);
        setAmountStr('35,00');
      } else {
        setKind('value');
        setAmountStr('35,00');
      }
    }
  }, [open, defaultMonthKey, defaultMemberId, members]);

  if (!open) return null;

  const selectedMember = members.find((m) => m.id === memberId);

  const handleMemberOrMonthChange = (nextMemberId: string, nextMonthKey: string) => {
    setMemberId(nextMemberId);
    setMonthKey(nextMonthKey);
    const existing = members.find((m) => m.id === nextMemberId)?.entries[nextMonthKey];
    if (existing?.kind === 'value' && typeof existing.amount === 'number') {
      setKind('value');
      setAmountStr(existing.amount.toFixed(2).replace('.', ','));
    } else if (existing?.kind) {
      setKind(existing.kind);
    } else {
      setKind('value');
      setAmountStr('35,00');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberId || !monthKey) return;
    if (kind === 'clear') {
      onSaveDonation(memberId, monthKey, null);
      onClose();
      return;
    }
    if (kind === 'value') {
      const parsed = parseBRLInput(amountStr);
      if (parsed === null) return;
      onSaveDonation(memberId, monthKey, { kind: 'value', amount: parsed });
      onClose();
      return;
    }
    onSaveDonation(memberId, monthKey, { kind });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Lançar Doação do Mês
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Registre a contribuição ou status de um integrante no mês selecionado.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-100 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Mês de Referência
              </label>
              <select
                value={monthKey}
                onChange={(e) => handleMemberOrMonthChange(memberId, e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
              >
                {months.map((m) => (
                  <option key={m.key} value={m.key}>
                    {formatMonthTitle(m.key)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Integrante (Nome · Matrícula)
              </label>
              <select
                value={memberId}
                onChange={(e) => handleMemberOrMonthChange(e.target.value, monthKey)}
                className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.matricula ? `(${m.matricula})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Tipo de Lançamento
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  ['value', 'Valor R$'],
                  ['pg', 'pg (Antec.)'],
                  ['x', 'x (N/ Part.)'],
                  ['clear', 'Limpar'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    kind === k
                      ? 'bg-emerald-950/60 border-emerald-500 text-emerald-200'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {kind === 'value' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Valor da Doação (R$)
              </label>
              <input
                type="text"
                required
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="Ex: 35,00"
                className="w-full px-3 py-2 text-sm font-mono-num text-right bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
              />
              <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-slate-400 mr-1">Valores rápidos:</span>
                {['30,00', '35,00', '50,00', '75,00', '100,00'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountStr(preset)}
                    className="px-2 py-1 text-[11px] font-mono-num bg-slate-800 text-slate-200 border border-slate-700 rounded hover:bg-slate-700"
                  >
                    R$ {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedMember && (
            <div className="text-[11px] text-slate-400 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
              Lançamento para <span className="text-slate-200 font-medium">{selectedMember.name}</span> em{' '}
              <span className="text-slate-200 font-medium">{formatMonthTitle(monthKey)}</span>.
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-500"
            >
              Salvar Doação
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface MonthExpensesModalProps {
  open: boolean;
  isAdmin: boolean;
  monthKey: string;
  months: MonthColumn[];
  expenses: CaixinhaExpense[];
  onClose: () => void;
  onChangeMonth: (mk: string) => void;
  onAddExpense: (payload: {
    monthKey: string;
    description: string;
    amount: number;
    category: string;
  }) => void;
  onDeleteExpense: (expenseId: string) => void;
}

const CATEGORIES = ['Geral', 'Manutenção', 'Confraternização', 'Equipamentos / Eventos', 'Taxas'];

export const MonthExpensesModal: React.FC<MonthExpensesModalProps> = ({
  open,
  isAdmin,
  monthKey,
  months,
  expenses,
  onClose,
  onChangeMonth,
  onAddExpense,
  onDeleteExpense,
}) => {
  const [description, setDescription] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState('Geral');

  useEffect(() => {
    if (open) {
      setDescription('');
      setAmountStr('');
      setCategory('Geral');
    }
  }, [open, monthKey]);

  if (!open) return null;

  const monthExpenses = expenses.filter((e) => e.monthKey === monthKey);
  const monthTotal = monthExpenses.reduce((acc, e) => acc + e.amount, 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const parsed = parseBRLInput(amountStr);
    if (!description.trim() || parsed === null || parsed <= 0) return;
    onAddExpense({
      monthKey,
      description: description.trim(),
      amount: parsed,
      category,
    });
    setDescription('');
    setAmountStr('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Gastos de {formatMonthTitle(monthKey)}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Total acumulado no mês:{' '}
              <span className="font-mono-num font-semibold text-rose-400">
                {formatBRL(monthTotal)}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={monthKey}
              onChange={(e) => onChangeMonth(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-700 rounded-lg bg-slate-950 text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              {months.map((m) => (
                <option key={m.key} value={m.key}>
                  {formatMonthTitle(m.key)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-100 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Add Expense Form (ADM only) */}
          {isAdmin && (
            <form
              onSubmit={handleAdd}
              className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-3"
            >
              <div className="text-xs font-semibold text-slate-200">Novo Gasto no Mês</div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5">
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Descrição do gasto"
                    className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="sm:col-span-4">
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-slate-900 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    required
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    placeholder="Valor (ex: 75,00)"
                    className="w-full px-3 py-2 text-xs font-mono-num text-right bg-slate-900 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-500"
                >
                  Adicionar Gasto
                </button>
              </div>
            </form>
          )}

          {/* Existing Expenses */}
          {monthExpenses.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Nenhum gasto lançado em {formatMonthTitle(monthKey)}.
            </div>
          ) : (
            <div className="border border-slate-800 rounded-lg divide-y divide-slate-800">
              {monthExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-slate-800/50"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-100 truncate">{exp.description}</div>
                    <div className="text-[11px] text-slate-400">{exp.category}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono-num font-semibold text-rose-400">
                      {formatBRL(exp.amount)}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(exp.id)}
                        className="p-1 text-slate-400 hover:text-rose-400 transition-colors"
                        title="Excluir gasto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface AdminLoginModalProps {
  open: boolean;
  needsSetup: boolean;
  onClose: () => void;
  onLogin: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onSetup: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  open,
  needsSetup,
  onClose,
  onLogin,
  onSetup,
}) => {
  const [username, setUsername] = useState('ADM');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUsername('ADM');
      setPassword('');
      setConfirmPassword('');
      setError(null);
      setSubmitting(false);
    }
  }, [open, needsSetup]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (needsSetup && password !== confirmPassword) {
      setError('As senhas digitadas não coincidem.');
      return;
    }

    setSubmitting(true);
    const result = needsSetup
      ? await onSetup(username, password)
      : await onLogin(username, password);
    setSubmitting(false);

    if (result.ok) {
      onClose();
    } else {
      setError(result.error || 'Falha na autenticação.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              {needsSetup ? 'Configurar Acesso ADM' : 'Entrar como ADM'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {needsSetup
                ? 'Defina a senha inicial do usuário ADM para liberar edições online.'
                : 'Acesso exclusivo do administrador para visualizar nomes e editar a planilha.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-100 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 text-xs bg-rose-950/60 border border-rose-800 text-rose-200 rounded-lg">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Usuário</label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ADM"
              className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {needsSetup ? 'Nova Senha do ADM' : 'Senha'}
            </label>
            <input
              type="password"
              required
              autoFocus
              autoComplete={needsSetup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Digite a senha"
              className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>

          {needsSetup && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Confirmar Senha
              </label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a senha"
                className="w-full px-3 py-2 text-sm bg-slate-950 border border-slate-700 text-slate-100 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 disabled:opacity-60"
            >
              {submitting ? 'Validando...' : needsSetup ? 'Salvar e Entrar' : 'Entrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

