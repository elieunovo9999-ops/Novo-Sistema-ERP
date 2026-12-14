import React, { useState } from 'react';
import { VacationRecord, NexxusUser } from '../../../types';
import { hrManagementService } from '../../../services/hrManagementService';
import {
  Calendar,
  DollarSign,
  Users,
  CheckCircle2,
  Clock,
  Printer,
  PlusCircle,
  Search,
  Filter,
  AlertCircle,
  FileText,
  ChevronRight,
  ShieldCheck,
  Palmtree,
  CalendarDays,
  Trash2,
} from 'lucide-react';
import { VacationGuideModal } from './VacationGuideModal';
import { printElement, downloadDocumentPdf } from '../../../utils/printDocument';

interface VacationManagementTabProps {
  vacations: VacationRecord[];
  employees: NexxusUser[];
  onRefresh: () => void;
  showToast: (msg: string) => void;
}

export const VacationManagementTab: React.FC<VacationManagementTabProps> = ({
  vacations,
  employees,
  onRefresh,
  showToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedVacationForPrint, setSelectedVacationForPrint] = useState<VacationRecord | null>(null);
  const [showNewVacationModal, setShowNewVacationModal] = useState(false);

  // Form State for new Vacation
  const [newEmpId, setNewEmpId] = useState(employees[0]?.id || '');
  const [newStartDate, setNewStartDate] = useState('2026-10-05');
  const [newEndDate, setNewEndDate] = useState('2026-10-23');
  const [newBusinessDays, setNewBusinessDays] = useState(15);
  const [newSubstitute, setNewSubstitute] = useState('');
  const [newNotes, setNewNotes] = useState('Férias regulamentares anuais.');

  // Find selected employee in form
  const selectedEmpInForm = employees.find((e) => e.id === newEmpId) || employees[0];
  const calculatedAllowance = selectedEmpInForm ? Math.round((selectedEmpInForm.baseSalary || 450000) * 0.5) : 225000;

  // Metrics
  const activeVacations = vacations.filter((v) => v.status === 'EM_GOZO').length;
  const approvedVacations = vacations.filter((v) => v.status === 'APROVADAS').length;
  const totalAllowancePaid = vacations
    .filter((v) => v.allowancePaid)
    .reduce((sum, v) => sum + v.allowanceAmountAoa, 0);
  const totalAllowancePending = vacations
    .filter((v) => !v.allowancePaid && v.status !== 'CANCELADAS')
    .reduce((sum, v) => sum + v.allowanceAmountAoa, 0);

  // Filtered Vacations
  const filteredVacations = vacations.filter((v) => {
    const matchesSearch =
      v.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.employeeNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.department.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || v.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleCreateVacation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpInForm) return;

    hrManagementService.saveVacation({
      employeeId: selectedEmpInForm.id,
      employeeNumber: selectedEmpInForm.employeeNumber,
      employeeName: selectedEmpInForm.name,
      roleTitle: selectedEmpInForm.roleTitle,
      department: selectedEmpInForm.department,
      year: 2026,
      startDate: newStartDate,
      endDate: newEndDate,
      businessDays: Number(newBusinessDays),
      allowanceAmountAoa: calculatedAllowance,
      allowancePaid: false,
      substituteEmployeeName: newSubstitute || 'Não atribuído',
      status: 'PLANEADAS',
      approvedBy: 'Dra. Nair Cassoma (RH-001)',
      notes: newNotes,
    });

    onRefresh();
    setShowNewVacationModal(false);
    showToast(`✓ Férias de ${selectedEmpInForm.name} agendadas com sucesso! Saldo atualizado.`);
  };

  const handleApprove = (id: string, name: string) => {
    hrManagementService.updateVacationStatus(id, 'APROVADAS', 'Dra. Nair Cassoma (RH-001)');
    onRefresh();
    showToast(`✓ Férias de ${name} aprovadas pelo RH.`);
  };

  const handlePayAllowance = (id: string, name: string, amount: number) => {
    hrManagementService.markAllowancePaid(id);
    onRefresh();
    showToast(`✓ Subsídio de Férias de ${amount.toLocaleString('pt-AO')} Kz pago a ${name}.`);
  };

  const handleDelete = (id: string, name: string) => {
    if (window.confirm(`Tem a certeza que deseja eliminar o agendamento de férias de ${name}?`)) {
      hrManagementService.deleteVacation(id);
      onRefresh();
      showToast(`Registo de férias eliminado.`);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Banner & Métricas Superiores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        
        {/* Métrica 1 */}
        <div className="rounded-xl border border-sky-500/30 bg-[#182430] p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>DIREITO LEGAL ANUAL</span>
            <Palmtree className="h-4 w-4 text-sky-400" />
          </div>
          <div className="text-xl font-bold text-white font-mono flex items-baseline gap-1.5">
            <span>22</span>
            <span className="text-xs font-sans text-sky-300">Dias Úteis / Ano</span>
          </div>
          <p className="text-[10px] text-slate-400">Lei n.º 12/23 (Artigo de Férias LGT Angola)</p>
        </div>

        {/* Métrica 2 */}
        <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>EM GOZO ATUALMENTE</span>
            <CalendarDays className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-xl font-bold text-emerald-400 font-mono flex items-baseline gap-1.5">
            <span>{activeVacations}</span>
            <span className="text-xs font-sans text-slate-300">Colaboradores</span>
          </div>
          <p className="text-[10px] text-slate-400">{approvedVacations} períodos aprovados a iniciar</p>
        </div>

        {/* Métrica 3 */}
        <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>SUBSÍDIOS PAGOS (50%)</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-xl font-bold text-emerald-400 font-mono">
            {totalAllowancePaid.toLocaleString('pt-AO')} <span className="text-xs font-sans">Kz</span>
          </div>
          <p className="text-[10px] text-slate-400">Liquidados antes do início das férias</p>
        </div>

        {/* Métrica 4 */}
        <div className="rounded-xl border border-amber-500/30 bg-[#182430] p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
            <span>PROVISÃO PENDENTE</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-xl font-bold text-amber-300 font-mono">
            {totalAllowancePending.toLocaleString('pt-AO')} <span className="text-xs font-sans">Kz</span>
          </div>
          <p className="text-[10px] text-slate-400">Subsídios agendados a liquidar</p>
        </div>

      </div>

      {/* Barra de Ações & Filtros */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          
          {/* Caixa de Pesquisa */}
          <div className="relative min-w-[240px]">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Pesquisar por colaborador, ID ou departamento..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg bg-[#182430] border border-[#26333F] pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          {/* Filtro de Estado */}
          <div className="flex items-center gap-1 bg-[#182430] p-1 rounded-lg border border-[#26333F] text-xs">
            {['ALL', 'PLANEADAS', 'APROVADAS', 'EM_GOZO', 'CONCLUIDAS'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {st === 'ALL' ? 'Todas' : st}
              </button>
            ))}
          </div>
        </div>

        {/* Botão de Adicionar Férias */}
        <button
          type="button"
          onClick={() => setShowNewVacationModal(true)}
          className="px-4 py-2 rounded-lg bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-sky-600/30 transition cursor-pointer shrink-0"
        >
          <PlusCircle className="h-4 w-4" />
          <span>+ Marcar / Agendar Férias LGT</span>
        </button>
      </div>

      {/* Tabela de Plano de Férias */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] overflow-hidden shadow">
        <div className="p-4 border-b border-[#26333F] flex justify-between items-center bg-[#182430]/50">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Calendar className="h-4 w-4 text-sky-400" />
              <span>Mapa Anual de Férias &amp; Guia de Gozo (Exercício 2026)</span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Controlo de ausências regulamentares e pagamento antecipado do subsídio de férias (50%)
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {filteredVacations.length} registos encontrados
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-sans text-xs">
            <thead className="bg-[#10171E] text-slate-400 border-b border-[#26333F] uppercase text-[10px] font-mono tracking-wider">
              <tr>
                <th className="py-3 px-4">Guia / Ref</th>
                <th className="py-3 px-4">Colaborador</th>
                <th className="py-3 px-4">Período de Ausência</th>
                <th className="py-3 px-4">Dias Úteis</th>
                <th className="py-3 px-4">Subsídio de Férias (50%)</th>
                <th className="py-3 px-4">Substituto</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Ações Oficiais</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26333F]/60 text-slate-200">
              {filteredVacations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500 font-mono">
                    Nenhum período de férias registado para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredVacations.map((v) => {
                  const emp = employees.find((e) => e.id === v.employeeId);
                  return (
                    <tr key={v.id} className="hover:bg-[#182430]/60 transition">
                      <td className="py-3 px-4 font-mono text-[11px] text-sky-400 font-bold">
                        {v.guideNumber || `GZF/2026/${v.id.slice(-3)}`}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-white text-xs">{v.employeeName}</div>
                        <div className="text-[10.5px] text-slate-400">
                          {v.employeeNumber} · {v.roleTitle}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-slate-200 text-xs">
                          {v.startDate} <span className="text-slate-500">→</span> {v.endDate}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-white bg-[#10171E] px-2 py-0.5 rounded border border-[#26333F]">
                          {v.businessDays} dias
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-emerald-400">
                          {v.allowanceAmountAoa.toLocaleString('pt-AO')} Kz
                        </div>
                        <div className="text-[10px]">
                          {v.allowancePaid ? (
                            <span className="text-emerald-400 font-medium flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Pago a {v.allowancePaymentDate || 'Processamento'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handlePayAllowance(v.id, v.employeeName, v.allowanceAmountAoa)}
                              className="text-amber-400 hover:text-amber-300 font-bold underline cursor-pointer"
                            >
                              Pagar Agora
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-300 text-[11px]">
                        {v.substituteEmployeeName || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            v.status === 'APROVADAS'
                              ? 'bg-sky-500/20 text-sky-400 border border-sky-500/30'
                              : v.status === 'EM_GOZO'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : v.status === 'CONCLUIDAS'
                              ? 'bg-slate-500/20 text-slate-400 border border-slate-500/30'
                              : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {v.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {v.status === 'PLANEADAS' && (
                            <button
                              type="button"
                              onClick={() => handleApprove(v.id, v.employeeName)}
                              className="px-2 py-1 rounded bg-sky-600/30 hover:bg-sky-600/50 text-sky-300 text-[10.5px] font-bold border border-sky-500/40 transition cursor-pointer"
                              title="Aprovar Férias"
                            >
                              Aprovar
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedVacationForPrint(v)}
                            className="p-1.5 rounded-lg bg-[#202E3D] hover:bg-[#283A4C] text-slate-300 hover:text-white border border-[#2D3F52] transition cursor-pointer"
                            title="Emitir Guia Oficial Timbrada LGT"
                          >
                            <Printer className="h-3.5 w-3.5 text-sky-400" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(v.id, v.employeeName)}
                            className="p-1.5 rounded-lg hover:bg-rose-950/40 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                            title="Eliminar Período"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CRONOGRAMA VISUAL / TIMELINE DE FÉRIAS (EVITAR GARGALOS OPERACIONAIS) */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider font-mono">
              Cronograma &amp; Escala Visual Anual da Equipa (Prevenção de Faltas Simultâneas)
            </h4>
            <p className="text-[11px] text-slate-400">
              Distribuição de ausências ao longo dos 12 meses do ano para garantir continuidade da frota
            </p>
          </div>
          <span className="text-[10px] text-emerald-400 font-mono bg-emerald-950/30 px-2 py-1 rounded border border-emerald-500/30">
            ✓ Frota com Cobertura Mínima Garantida (85%)
          </span>
        </div>

        {/* Meses do Ano */}
        <div className="grid grid-cols-12 gap-1 text-center font-mono text-[9.5px] text-slate-400 border-b border-[#26333F] pb-2">
          {['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'].map((m) => (
            <span key={m} className="font-bold">{m}</span>
          ))}
        </div>

        {/* Barras de férias por colaborador */}
        <div className="space-y-3">
          {employees.slice(0, 5).map((emp) => {
            const empVacations = vacations.filter((v) => v.employeeId === emp.id && v.status !== 'CANCELADAS');
            return (
              <div key={emp.id} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-bold text-white">{emp.name} ({emp.employeeNumber})</span>
                  <span className="text-slate-400 font-mono text-[10px]">
                    Saldo: <strong className="text-emerald-400">{emp.vacationDaysRemaining ?? 22}</strong> / 22 dias
                  </span>
                </div>
                
                {/* Linha dos 12 meses */}
                <div className="grid grid-cols-12 gap-1 h-5 bg-[#10171E] rounded p-0.5 border border-[#26333F]/60">
                  {Array.from({ length: 12 }).map((_, idx) => {
                    const monthNum = idx + 1;
                    const hasVacationInMonth = empVacations.some((v) => {
                      const startMonth = parseInt(v.startDate.split('-')[1], 10);
                      const endMonth = parseInt(v.endDate.split('-')[1], 10);
                      return monthNum >= startMonth && monthNum <= endMonth;
                    });

                    return (
                      <div
                        key={idx}
                        className={`rounded-sm transition ${
                          hasVacationInMonth
                            ? 'bg-gradient-to-r from-sky-500 to-indigo-500 shadow-sm shadow-sky-500/20'
                            : 'bg-transparent'
                        }`}
                        title={hasVacationInMonth ? `Férias programadas em ${idx + 1}/2026` : undefined}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MODAL: MARCAR / AGENDAR FÉRIAS */}
      {showNewVacationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-sky-500/40 bg-[#131C24] p-6 shadow-2xl space-y-4 font-sans text-xs my-8 text-slate-200">
            
            <div className="flex justify-between items-start border-b border-[#26333F] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Palmtree className="h-4 w-4 text-sky-400" />
                  <span>Marcar Período de Férias Regulamentares (LGT 12/23)</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Direito a 22 dias úteis anuais com cálculo de 50% de subsídio
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewVacationModal(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateVacation} className="space-y-4">
              
              {/* Seleção do Colaborador */}
              <div>
                <label className="text-slate-300 block mb-1 font-bold">1. Selecionar Colaborador:</label>
                <select
                  value={newEmpId}
                  onChange={(e) => setNewEmpId(e.target.value)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-sky-500"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeNumber} — {e.name} ({e.roleTitle}) · Saldo: {e.vacationDaysRemaining ?? 22} dias
                    </option>
                  ))}
                </select>
              </div>

              {/* Datas de Início e Fim */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Data de Início:</label>
                  <input
                    type="date"
                    value={newStartDate}
                    onChange={(e) => setNewStartDate(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs font-mono focus:outline-none focus:border-sky-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Data de Fim:</label>
                  <input
                    type="date"
                    value={newEndDate}
                    onChange={(e) => setNewEndDate(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs font-mono focus:outline-none focus:border-sky-500"
                    required
                  />
                </div>
              </div>

              {/* Dias Úteis Concedidos */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Dias Úteis de Gozo:</label>
                  <input
                    type="number"
                    min="1"
                    max="22"
                    value={newBusinessDays}
                    onChange={(e) => setNewBusinessDays(Number(e.target.value))}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs font-mono focus:outline-none focus:border-sky-500"
                    required
                  />
                  <span className="text-[10px] text-slate-400">Máximo legal: 22 dias úteis/ano</span>
                </div>

                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Subsídio de Férias Calculado:</label>
                  <div className="p-2 rounded-lg bg-[#10171E] border border-emerald-500/30 font-mono font-bold text-emerald-400 text-xs">
                    {calculatedAllowance.toLocaleString('pt-AO')} Kz
                  </div>
                  <span className="text-[10px] text-slate-400">50% do vencimento base ({selectedEmpInForm?.baseSalary?.toLocaleString('pt-AO') || 450000} Kz)</span>
                </div>
              </div>

              {/* Substituto Designado */}
              <div>
                <label className="text-slate-300 block mb-1 font-bold">Substituto Operacional Designado:</label>
                <input
                  type="text"
                  placeholder="Ex: Manuel Santos (MOT-002)"
                  value={newSubstitute}
                  onChange={(e) => setNewSubstitute(e.target.value)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* Notas de Instrução */}
              <div>
                <label className="text-slate-300 block mb-1 font-bold">Notas / Justificação do Período:</label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* Botões */}
              <div className="flex justify-end gap-2 pt-2 border-t border-[#26333F]">
                <button
                  type="button"
                  onClick={() => setShowNewVacationModal(false)}
                  className="px-4 py-2 rounded-lg bg-[#182430] hover:bg-[#202E3D] text-slate-300 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold transition flex items-center gap-1.5 shadow-lg shadow-sky-600/30 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Gravar Agendamento &amp; Atualizar Saldo</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* MODAL: GUIA OFICIAL DE GOZO DE FÉRIAS (IMPRESSÃO TIMBRADA) */}
      {selectedVacationForPrint && (
        <VacationGuideModal
          vacation={selectedVacationForPrint}
          employee={employees.find((e) => e.id === selectedVacationForPrint.employeeId)}
          onClose={() => setSelectedVacationForPrint(null)}
          onPrint={() => {
            showToast(`A gerar documento timbrado da Guia de Férias ${selectedVacationForPrint.guideNumber}...`);
            printElement('vacation-guide-printable', {
              title: `Guia_Ferias_${selectedVacationForPrint.employeeName}`,
              documentType: 'vacation',
            });
          }}
          onDownloadPdf={async () => {
            showToast(`A gerar e descarregar PDF da Guia de Férias de ${selectedVacationForPrint.employeeName}...`);
            const ok = await downloadDocumentPdf('vacation-guide-printable', {
              title: `Guia_Ferias_${selectedVacationForPrint.employeeName}`,
              documentType: 'vacation',
            });
            if (ok) showToast('✓ PDF da Guia de Férias descarregado com sucesso!');
          }}
        />
      )}

    </div>
  );
};
