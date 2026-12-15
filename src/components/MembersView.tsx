import React, { useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import { MEMBER_STATUS_LABELS, computeMemberTotal } from '../lib/calculations';
import { formatBRL } from '../lib/formatters';
import { CaixinhaMember, MemberStatus, MonthColumn } from '../types/caixinha';

interface MembersViewProps {
  isAdmin: boolean;
  members: CaixinhaMember[];
  months: MonthColumn[];
  onAddMember: () => void;
  onEditMember: (member: CaixinhaMember) => void;
  onUpdateStatus: (memberId: string, status: MemberStatus) => void;
}

export const MembersView: React.FC<MembersViewProps> = ({
  isAdmin,
  members,
  months,
  onAddMember,
  onEditMember,
  onUpdateStatus,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | MemberStatus>('all');
  const monthSet = new Set(months.map((m) => m.key));

  const counts = {
    all: members.length,
    active: members.filter((m) => m.status === 'active').length,
    not_contributed: members.filter((m) => m.status === 'not_contributed').length,
    dismissed: members.filter((m) => m.status === 'dismissed').length,
  };

  const visibleMembers =
    statusFilter === 'all' ? members : members.filter((m) => m.status === statusFilter);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            {isAdmin
              ? `Cadastro de Integrantes e Matrículas (${visibleMembers.length})`
              : `Matrículas e Situação (${visibleMembers.length})`}
          </h2>
          <p className="text-xs text-slate-400">
            {isAdmin
              ? 'Ordem padrão exibida na planilha: Nome na 1ª coluna e Matrícula na 2ª coluna.'
              : 'Visualização anônima: apenas matrícula, situação e valores contribuídos.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            {(
              [
                ['all', `Todos (${counts.all})`],
                ['active', `Ativo (${counts.active})`],
                ['not_contributed', `Não contribuiu (${counts.not_contributed})`],
                ['dismissed', `Desligado do MC (${counts.dismissed})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onAddMember}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar Integrante
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-950 border-b border-slate-800 text-slate-400">
              {isAdmin && <th className="px-4 py-2.5 font-semibold">Nome</th>}
              <th className="px-4 py-2.5 font-semibold">Matrícula</th>
              <th className="px-4 py-2.5 font-semibold">Situação</th>
              <th className="px-4 py-2.5 font-semibold text-right">Meses Pagos</th>
              <th className="px-4 py-2.5 font-semibold text-right">Total no Período</th>
              {isAdmin && <th className="px-4 py-2.5 font-semibold text-right">Ações</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {visibleMembers.length === 0 ? (
              <tr>
                <td
                  colSpan={isAdmin ? 6 : 4}
                  className="px-4 py-10 text-center text-xs text-slate-400"
                >
                  Nenhum integrante nesta situação.
                </td>
              </tr>
            ) : (
              visibleMembers.map((member) => {
                const total = computeMemberTotal(member, monthSet);
                const paidMonths = months.filter((m) => {
                  const e = member.entries[m.key];
                  return e && ((e.kind === 'value' && (e.amount ?? 0) > 0) || e.kind === 'pg');
                }).length;

                const statusTextColor =
                  member.status === 'active'
                    ? 'text-emerald-300 border-emerald-800 bg-emerald-950/60'
                    : member.status === 'not_contributed'
                    ? 'text-amber-300 border-amber-800 bg-amber-950/60'
                    : 'text-slate-300 border-slate-700 bg-slate-800';

                return (
                  <tr key={member.id} className="hover:bg-slate-800/50">
                    {isAdmin && (
                      <td className="px-4 py-2.5 font-medium text-slate-100">{member.name}</td>
                    )}
                    <td className="px-4 py-2.5 font-mono-num text-slate-300">
                      {member.matricula || '—'}
                    </td>
                    <td className="px-4 py-2">
                      {isAdmin ? (
                        <select
                          value={member.status}
                          aria-label={`Situação de ${member.name}`}
                          onChange={(e) =>
                            onUpdateStatus(member.id, e.target.value as MemberStatus)
                          }
                          className={`px-2.5 py-1 text-xs font-medium border rounded-md focus:outline-none focus:border-emerald-500 ${statusTextColor}`}
                        >
                          <option value="active" className="bg-slate-900 text-slate-100">
                            {MEMBER_STATUS_LABELS.active}
                          </option>
                          <option value="not_contributed" className="bg-slate-900 text-slate-100">
                            {MEMBER_STATUS_LABELS.not_contributed}
                          </option>
                          <option value="dismissed" className="bg-slate-900 text-slate-100">
                            {MEMBER_STATUS_LABELS.dismissed}
                          </option>
                        </select>
                      ) : (
                        <span
                          className={`inline-block px-2.5 py-1 text-xs font-medium border rounded-md ${statusTextColor}`}
                        >
                          {MEMBER_STATUS_LABELS[member.status]}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-300">
                      {paidMonths}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-100">
                      {formatBRL(total)}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onEditMember(member)}
                          className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-100"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

