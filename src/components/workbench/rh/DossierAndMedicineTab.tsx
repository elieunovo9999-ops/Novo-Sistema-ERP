import React, { useState } from 'react';
import {
  NexxusUser,
  MedicalRecord,
  DisciplinaryAction,
  HrAlertItem,
} from '../../../types';
import { hrManagementService } from '../../../services/hrManagementService';
import {
  calculateSeniority,
  getEmployeeSupervisor,
  getEmployeeSector,
} from '../../../services/employeeService';
import { printElement, downloadDocumentPdf } from '../../../utils/printDocument';
import {
  Download,
  HeartPulse,
  ShieldAlert,
  AlertTriangle,
  Clock,
  PlusCircle,
  FileCheck,
  CheckCircle2,
  Calendar,
  Building2,
  User,
  Scale,
  Search,
  Filter,
  Trash2,
  X,
  Stethoscope,
  BadgeAlert,
  FileText,
  UserCheck,
  Briefcase,
  Printer,
  CreditCard,
  Phone,
  Mail,
  MapPin,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Award,
} from 'lucide-react';

interface DossierAndMedicineTabProps {
  employees: NexxusUser[];
  medicalRecords: MedicalRecord[];
  disciplinaryActions: DisciplinaryAction[];
  onRefresh: () => void;
  onOpenEmployeeDossier: (emp: NexxusUser) => void;
  showToast: (msg: string) => void;
}

export const DossierAndMedicineTab: React.FC<DossierAndMedicineTabProps> = ({
  employees,
  medicalRecords,
  disciplinaryActions,
  onRefresh,
  onOpenEmployeeDossier,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<'FICHAS' | 'ALERTAS' | 'MEDICINA' | 'DISCIPLINAR'>('FICHAS');
  const [selectedEmpId, setSelectedEmpId] = useState<string>(employees[0]?.id || '');
  const [searchEmpQuery, setSearchEmpQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState<'TODOS' | 'OFICINA_CMMS' | 'MOTORISTAS' | 'GESTAO_ADM'>('TODOS');
  
  // Real-time alerts
  const hrAlerts = hrManagementService.getHrAlerts(employees);

  // New Medical Exam Modal State
  const [showNewMedicalModal, setShowNewMedicalModal] = useState(false);
  const [medEmpId, setMedEmpId] = useState(employees[0]?.id || '');
  const [medExamType, setMedExamType] = useState<MedicalRecord['examType']>('PERIODICO_ANUAL');
  const [medClinic, setMedClinic] = useState('Clínica Sagrada Esperança (Luanda)');
  const [medDoctor, setMedDoctor] = useState('Dr. Manuel Domingos (OM 4120)');
  const [medExamDate, setMedExamDate] = useState('2026-06-15');
  const [medExpiryDate, setMedExpiryDate] = useState('2027-06-15');
  const [medFitness, setMedFitness] = useState<MedicalRecord['fitnessStatus']>('APTO');
  const [medRestrictions, setMedRestrictions] = useState('Sem restrições para trabalho operacional em pesados.');

  // New Disciplinary Modal State
  const [showNewDisciplinaryModal, setShowNewDisciplinaryModal] = useState(false);
  const [discEmpId, setDiscEmpId] = useState(employees[0]?.id || '');
  const [discIncidentDate, setDiscIncidentDate] = useState('2026-09-18');
  const [discTitle, setDiscTitle] = useState('Ausência injustificada no turno de despacho');
  const [discDesc, setDiscDesc] = useState('O colaborador não compareceu ao posto de trabalho e não apresentou justificação legal.');
  const [discMeasure, setDiscMeasure] = useState<DisciplinaryAction['measureType']>('CENSURA_REGISTADA');
  const [discDeadlineDays, setDiscDeadlineDays] = useState(8);
  const [discInstructor, setDiscInstructor] = useState('Dra. Nair Cassoma (RH-001)');

  const activeEmp = employees.find((e) => e.id === selectedEmpId) || employees[0];
  const selectedMedEmp = employees.find((e) => e.id === medEmpId) || employees[0];
  const selectedDiscEmp = employees.find((e) => e.id === discEmpId) || employees[0];

  const workshopCount = employees.filter(
    (e) =>
      e.role === 'chefe_oficina' ||
      (e.department || '').toLowerCase().includes('oficina') ||
      (e.employeeNumber || '').startsWith('MEC')
  ).length;

  const driversCount = employees.filter((e) => e.role === 'motorista').length;
  const mgmtCount = employees.filter(
    (e) => e.role === 'diretor_geral' || e.role === 'rh' || e.role === 'comercial' || e.role === 'operacoes'
  ).length;

  const filteredEmployees = employees.filter((e) => {
    // Dept filter
    if (deptFilter === 'OFICINA_CMMS') {
      const isWorkshop =
        e.role === 'chefe_oficina' ||
        (e.department || '').toLowerCase().includes('oficina') ||
        (e.employeeNumber || '').startsWith('MEC');
      if (!isWorkshop) return false;
    } else if (deptFilter === 'MOTORISTAS') {
      if (e.role !== 'motorista') return false;
    } else if (deptFilter === 'GESTAO_ADM') {
      const isMgmt = e.role === 'diretor_geral' || e.role === 'rh' || e.role === 'comercial' || e.role === 'operacoes';
      if (!isMgmt) return false;
    }

    const q = searchEmpQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      e.name.toLowerCase().includes(q) ||
      e.employeeNumber?.toLowerCase().includes(q) ||
      e.roleTitle.toLowerCase().includes(q) ||
      e.department.toLowerCase().includes(q) ||
      (e.workSector || '').toLowerCase().includes(q)
    );
  });

  const handleCreateMedical = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMedEmp) return;

    hrManagementService.saveMedicalRecord({
      employeeId: selectedMedEmp.id,
      employeeNumber: selectedMedEmp.employeeNumber,
      employeeName: selectedMedEmp.name,
      roleTitle: selectedMedEmp.roleTitle,
      department: selectedMedEmp.department,
      examType: medExamType,
      clinicName: medClinic,
      doctorName: medDoctor,
      examDate: medExamDate,
      expiryDate: medExpiryDate,
      fitnessStatus: medFitness,
      restrictionsNotes: medRestrictions,
      registeredBy: 'Dra. Nair Cassoma (RH)',
    });

    onRefresh();
    setShowNewMedicalModal(false);
    showToast(`✓ Exame médico ocupacional de ${selectedMedEmp.name} registado com sucesso!`);
  };

  const handleCreateDisciplinary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDiscEmp) return;

    const deadline = new Date(discIncidentDate);
    deadline.setDate(deadline.getDate() + Number(discDeadlineDays));
    const deadlineStr = deadline.toISOString().slice(0, 10);

    hrManagementService.saveDisciplinaryAction({
      employeeId: selectedDiscEmp.id,
      employeeNumber: selectedDiscEmp.employeeNumber,
      employeeName: selectedDiscEmp.name,
      roleTitle: selectedDiscEmp.roleTitle,
      department: selectedDiscEmp.department,
      incidentDate: discIncidentDate,
      infractionTitle: discTitle,
      infractionDescription: discDesc,
      measureType: discMeasure,
      defenseDeadlineDays: Number(discDeadlineDays),
      defenseDeadlineDate: deadlineStr,
      status: 'NOTA_DE_CULPA_EMITIDA',
      instructorName: discInstructor,
    });

    onRefresh();
    setShowNewDisciplinaryModal(false);
    showToast(`✓ Processo disciplinar instaurado para ${selectedDiscEmp.name} com prazo de defesa legal até ${deadlineStr}.`);
  };

  const handleDeleteMedical = (id: string) => {
    if (window.confirm('Eliminar registo de exame médico?')) {
      hrManagementService.deleteMedicalRecord(id);
      onRefresh();
      showToast('Exame médico eliminado.');
    }
  };

  const handleDeleteDisciplinary = (id: string) => {
    if (window.confirm('Eliminar registo disciplinar?')) {
      hrManagementService.deleteDisciplinaryAction(id);
      onRefresh();
      showToast('Registo disciplinar eliminado.');
    }
  };

  // Seniority, supervisor and sector for active employee
  const activeSeniority = calculateSeniority(activeEmp?.hireDate);
  const activeSupervisor = activeEmp ? getEmployeeSupervisor(activeEmp) : null;
  const activeSector = activeEmp ? getEmployeeSector(activeEmp) : null;
  const activeMedRecord = activeEmp
    ? medicalRecords.find((m) => m.employeeId === activeEmp.id || m.employeeNumber === activeEmp.employeeNumber)
    : null;
  const activeDiscActions = activeEmp
    ? disciplinaryActions.filter((d) => d.employeeId === activeEmp.id || d.employeeNumber === activeEmp.employeeNumber)
    : [];

  return (
    <div className="space-y-6">
      
      {/* Navegação entre Sub-Secções */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E232B] pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto font-mono text-xs">
          
          <button
            type="button"
            onClick={() => setSubTab('FICHAS')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition cursor-pointer whitespace-nowrap ${
              subTab === 'FICHAS'
                ? 'bg-[#1C2028] text-amber-300 border border-amber-500/60 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-[#161A22] border border-transparent'
            }`}
          >
            <UserCheck className="h-4 w-4 text-amber-400" />
            <span>1. Ficha do Colaborador &amp; Prontuário LGT ({employees.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('ALERTAS')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition cursor-pointer whitespace-nowrap ${
              subTab === 'ALERTAS'
                ? 'bg-[#1C2028] text-amber-300 border border-amber-500/60 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-[#161A22] border border-transparent'
            }`}
          >
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <span>2. Alertas &amp; Prazos LGT ({hrAlerts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('MEDICINA')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition cursor-pointer whitespace-nowrap ${
              subTab === 'MEDICINA'
                ? 'bg-[#1C2028] text-rose-300 border border-rose-500/60 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-[#161A22] border border-transparent'
            }`}
          >
            <HeartPulse className="h-4 w-4 text-rose-400" />
            <span>3. Medicina do Trabalho &amp; HST ({medicalRecords.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('DISCIPLINAR')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition cursor-pointer whitespace-nowrap ${
              subTab === 'DISCIPLINAR'
                ? 'bg-[#1C2028] text-purple-300 border border-purple-500/60 shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-[#161A22] border border-transparent'
            }`}
          >
            <Scale className="h-4 w-4 text-purple-400" />
            <span>4. Ação Disciplinar &amp; Processos ({disciplinaryActions.length})</span>
          </button>
        </div>

        {subTab === 'MEDICINA' && (
          <button
            type="button"
            onClick={() => setShowNewMedicalModal(true)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs font-mono flex items-center gap-1.5 transition cursor-pointer shadow-sm shadow-rose-600/30"
          >
            <PlusCircle className="h-4 w-4" />
            <span>+ Registar Exame Médico</span>
          </button>
        )}

        {subTab === 'DISCIPLINAR' && (
          <button
            type="button"
            onClick={() => setShowNewDisciplinaryModal(true)}
            className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs font-mono flex items-center gap-1.5 transition cursor-pointer shadow-sm shadow-purple-600/30"
          >
            <PlusCircle className="h-4 w-4" />
            <span>+ Instaurar Processo Disciplinar</span>
          </button>
        )}
      </div>

      {/* =========================================================================
          SUB-ABA 0: FICHA DO COLABORADOR & PRONTUÁRIO INDIVIDUAL (SOLICITADO)
          ========================================================================= */}
      {subTab === 'FICHAS' && (
        <div className="space-y-5">
          {/* Seletor Rápido de Colaborador */}
          <div className="rounded-xl border border-[#222731] bg-[#12151B] p-4 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2 font-mono">
                  <UserCheck className="h-4 w-4 text-amber-400" />
                  <span>Ficha Cadastral do Colaborador · Prontuário LGT 12/23</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Consulte a data em que começou a trabalhar, a função oficial, o setor operacional e o chefe responsável direto.
                </p>
              </div>

              {/* Input de Pesquisa */}
              <div className="relative w-full sm:w-72">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Pesquisar por nome, ID ou cargo..."
                  value={searchEmpQuery}
                  onChange={(e) => setSearchEmpQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0E1116] border border-[#222731] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>
            </div>

            {/* Filtros de Setor / Categoria (Fonte Única SSOT) */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#1E232B] font-mono text-[11px]">
              <span className="text-slate-400 mr-1 text-[10px] uppercase">Setor:</span>
              <button
                type="button"
                onClick={() => setDeptFilter('TODOS')}
                className={`px-2.5 py-1 rounded-md transition font-bold cursor-pointer ${
                  deptFilter === 'TODOS'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-[#151820] text-slate-300 hover:text-white border border-[#222731]'
                }`}
              >
                Todos ({employees.length})
              </button>

              <button
                type="button"
                onClick={() => setDeptFilter('OFICINA_CMMS')}
                className={`px-2.5 py-1 rounded-md transition font-bold cursor-pointer flex items-center gap-1.5 ${
                  deptFilter === 'OFICINA_CMMS'
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'bg-[#151820] text-cyan-300 hover:text-cyan-200 border border-cyan-500/30'
                }`}
              >
                <span>🔧 Oficina CMMS &amp; Técnicos ({workshopCount})</span>
                <span className="px-1 py-0.2 rounded bg-cyan-950/60 text-cyan-200 text-[9px] font-bold">
                  SSOT
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDeptFilter('MOTORISTAS')}
                className={`px-2.5 py-1 rounded-md transition font-bold cursor-pointer ${
                  deptFilter === 'MOTORISTAS'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'bg-[#151820] text-emerald-300 hover:text-emerald-200 border border-emerald-500/30'
                }`}
              >
                🚛 Motoristas TIR ({driversCount})
              </button>

              <button
                type="button"
                onClick={() => setDeptFilter('GESTAO_ADM')}
                className={`px-2.5 py-1 rounded-md transition font-bold cursor-pointer ${
                  deptFilter === 'GESTAO_ADM'
                    ? 'bg-purple-500 text-slate-950 shadow-sm'
                    : 'bg-[#151820] text-purple-300 hover:text-purple-200 border border-purple-500/30'
                }`}
              >
                👔 Direção, Coordenação &amp; RH ({mgmtCount})
              </button>
            </div>

            {/* Carrossel de Seleção Rápida */}
            <div className="flex gap-2 overflow-x-auto pt-1 pb-1 font-mono text-xs">
              {filteredEmployees.map((emp) => {
                const isSelected = (activeEmp?.id || '') === emp.id;
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => setSelectedEmpId(emp.id)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left transition shrink-0 cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-[#1C1A14] text-white ring-1 ring-amber-500/50 shadow-sm'
                        : 'border-[#222731] bg-[#151820] text-slate-300 hover:border-slate-600 hover:bg-[#181C25]'
                    }`}
                  >
                    <div className="h-7 w-7 rounded bg-[#1C2028] border border-[#2A313E] flex items-center justify-center font-bold text-[10px] text-amber-400 shrink-0">
                      {emp.avatarInitials || emp.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <strong className="text-xs truncate text-white">{emp.name.split(' ')[0]}</strong>
                        <span className="text-[10px] text-amber-400 font-bold">{emp.employeeNumber}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 truncate block max-w-[140px]">
                        {emp.roleTitle}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* FICHA COMPLETA DO COLABORADOR SELECIONADO */}
          {activeEmp ? (
            <div id="employee-individual-file-sheet" className="printable-document space-y-4 animate-in fade-in duration-200">
              {/* Cabeçalho da Ficha */}
              <div className="rounded-xl border border-[#222731] bg-[#12151B] p-5 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#1E232B] pb-4">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 font-bold text-2xl font-mono shadow-sm shrink-0">
                      {activeEmp.avatarInitials || activeEmp.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10.5px] font-bold border border-amber-500/30">
                          {activeEmp.employeeNumber}
                        </span>
                        <span className="text-slate-400 text-xs font-mono">{activeEmp.department}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                          SITUAÇÃO: ATIVO NO QUADRO
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-white mt-1 font-mono">{activeEmp.name}</h2>
                      <p className="text-xs text-amber-400 font-medium">{activeEmp.roleTitle}</p>
                    </div>
                  </div>

                  {/* Ações Rápidas da Ficha */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenEmployeeDossier(activeEmp)}
                      className="px-3.5 py-2 rounded-lg bg-[#151820] hover:bg-[#1E232B] text-slate-200 border border-[#222731] font-mono font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                    >
                      <FileText className="h-4 w-4 text-amber-400" />
                      <span>Abrir Dossiê Modal</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        showToast(`A imprimir ficha individual de ${activeEmp.name}...`);
                        printElement('employee-individual-file-sheet', {
                          title: `Ficha_${activeEmp.name}`,
                          documentType: 'dossier',
                        });
                      }}
                      className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono font-bold text-xs transition cursor-pointer flex items-center gap-1.5 shadow-sm shadow-amber-500/20"
                    >
                      <Printer className="h-4 w-4" />
                      <span>Imprimir Ficha</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        showToast(`A gerar e descarregar PDF da ficha de ${activeEmp.name}...`);
                        const ok = await downloadDocumentPdf('employee-individual-file-sheet', {
                          title: `Ficha_${activeEmp.name}`,
                          documentType: 'dossier',
                        });
                        if (ok) showToast('✓ PDF da Ficha Individual descarregado com sucesso!');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#1B202B] hover:bg-[#252C3B] border border-amber-500/30 text-amber-200 hover:text-white font-mono font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                      title="Descarregar ficheiro PDF oficial"
                    >
                      <Download className="h-4 w-4 text-amber-400" />
                      <span>Descarregar PDF</span>
                    </button>
                  </div>
                </div>

                {/* =====================================================================
                    OS 4 PILARES DA FICHA (TEMPO, FUNÇÃO, SETOR, CHEFE RESPONSÁVEL)
                    ===================================================================== */}
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
                  {/* PILAR 1: TEMPO EM QUE COMEÇOU A TRABALHAR */}
                  <div className="rounded-lg bg-[#151820] border border-[#222731] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-slate-400 text-[10.5px] uppercase">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-amber-400" /> Início de Trabalho
                      </span>
                      <span className="text-amber-400 font-bold">LGT Art. 12</span>
                    </div>
                    <div className="text-sm font-bold text-white tracking-tight">
                      {activeSeniority.text}
                    </div>
                    <div className="text-[11px] text-amber-300/90 font-medium">
                      Admissão: {activeEmp.hireDate || '2023-01-10'}
                    </div>
                    <span className="text-[10px] text-slate-400 block pt-1 border-t border-[#1E232B]">
                      Vínculo: {activeEmp.contractType === 'TERMO_CERTO' ? 'Termo Certo' : 'Tempo Indeterminado'}
                    </span>
                  </div>

                  {/* PILAR 2: FUNÇÃO QUE OCUPA */}
                  <div className="rounded-lg bg-[#151820] border border-[#222731] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-slate-400 text-[10.5px] uppercase">
                      <span className="flex items-center gap-1">
                        <Briefcase className="h-3.5 w-3.5 text-amber-400" /> Função / Cargo
                      </span>
                      <span className="text-slate-400 font-bold">Profissional</span>
                    </div>
                    <div className="text-sm font-bold text-white truncate" title={activeEmp.roleTitle}>
                      {activeEmp.roleTitle}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Escopo: {activeEmp.scopeLabel || activeEmp.department}
                    </div>
                    <span className="text-[10px] text-emerald-400 block pt-1 border-t border-[#1E232B]">
                      Perfil RBAC: {activeEmp.role}
                    </span>
                  </div>

                  {/* PILAR 3: SETOR DE TRABALHO */}
                  <div className="rounded-lg bg-[#151820] border border-[#222731] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-slate-400 text-[10.5px] uppercase">
                      <span className="flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5 text-amber-400" /> Setor / Polo
                      </span>
                      <span className="text-slate-400 font-bold">Instalações</span>
                    </div>
                    <div className="text-sm font-bold text-white truncate" title={activeSector?.sector}>
                      {activeSector?.sector}
                    </div>
                    <div className="text-[11px] text-slate-300 truncate" title={activeSector?.baseLocation}>
                      Base: {activeSector?.baseLocation}
                    </div>
                    <span className="text-[10px] text-slate-400 block pt-1 border-t border-[#1E232B] truncate">
                      Cluster: {activeEmp.department}
                    </span>
                  </div>

                  {/* PILAR 4: CHEFE RESPONSÁVEL DIRETO */}
                  <div className="rounded-lg bg-[#151820] border border-[#222731] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-slate-400 text-[10.5px] uppercase">
                      <span className="flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-emerald-400" /> Chefe Responsável
                      </span>
                      <span className="text-emerald-400 font-bold">Linha Direta</span>
                    </div>
                    <div className="text-sm font-bold text-emerald-300 truncate" title={activeSupervisor?.name}>
                      {activeSupervisor?.name}
                    </div>
                    <div className="text-[11px] text-slate-300 truncate" title={activeSupervisor?.role}>
                      {activeSupervisor?.role}
                    </div>
                    <span className="text-[10px] text-slate-400 block pt-1 border-t border-[#1E232B] truncate">
                      Contacto: {activeSupervisor?.contact || 'Gabinete Executivo'}
                    </span>
                  </div>
                </div>

                {/* Painéis Complementares da Ficha */}
                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs">
                  {/* Subcard 1: Identificação Civil & Documentação */}
                  <div className="rounded-lg bg-[#0E1116] border border-[#222731] p-3.5 space-y-2">
                    <span className="text-[10.5px] uppercase text-slate-400 font-bold block border-b border-[#1E232B] pb-1">
                      Identificação Civil &amp; Fiscal
                    </span>
                    <div className="space-y-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Bilhete Identidade (BI):</span>
                        <strong className="text-white">{activeEmp.idDocumentNumber || '004928104LA032'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">NIF Contribuinte:</span>
                        <strong className="text-white">{activeEmp.nifNumber || '5001928412'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">N.º de INSS:</span>
                        <strong className="text-amber-300">{activeEmp.inssNumber || 'INSS-884920-01'}</strong>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-[#1E232B]">
                        <span className="text-slate-400">Telefone:</span>
                        <span className="text-slate-200">{activeEmp.phone || '+244 923 000 000'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">E-mail:</span>
                        <span className="text-slate-300 truncate max-w-[150px]">{activeEmp.email}</span>
                      </div>
                    </div>
                  </div>

                  {/* Subcard 2: Vencimento & Dados Bancários */}
                  <div className="rounded-lg bg-[#0E1116] border border-[#222731] p-3.5 space-y-2">
                    <span className="text-[10.5px] uppercase text-slate-400 font-bold block border-b border-[#1E232B] pb-1">
                      Enquadramento Salarial &amp; IBAN
                    </span>
                    <div className="space-y-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Vencimento Base:</span>
                        <strong className="text-emerald-400 text-xs">
                          {(activeEmp.baseSalary || 450000).toLocaleString('pt-AO')} Kz
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Banco:</span>
                        <span className="text-slate-200">{activeEmp.bankName || 'Banco BAI Angola'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] block">IBAN Oficial:</span>
                        <div className="p-1 rounded bg-[#151820] border border-[#222731] text-[9.5px] text-emerald-300 font-mono select-all break-all">
                          {activeEmp.iban || 'AO06.0040.0000.1829.4019.2019.2'}
                        </div>
                      </div>
                      <div className="pt-1 border-t border-[#1E232B] flex justify-between text-[10px]">
                        <span className="text-slate-400">Retenção IRT:</span>
                        <span className="text-emerald-400 font-bold">Tabela Lei 12/23</span>
                      </div>
                    </div>
                  </div>

                  {/* Subcard 3: Saúde HST & Férias */}
                  <div className="rounded-lg bg-[#0E1116] border border-[#222731] p-3.5 space-y-2">
                    <span className="text-[10.5px] uppercase text-slate-400 font-bold block border-b border-[#1E232B] pb-1">
                      Saúde Ocupacional &amp; Férias
                    </span>
                    <div className="space-y-1 text-[11px]">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-400">Aptidão Médica:</span>
                        <span className={`px-2 py-0.2 rounded text-[10px] font-bold ${
                          activeEmp.medicalExamStatus === 'APTO'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}>
                          {activeEmp.medicalExamStatus || 'APTO'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Validade Exame:</span>
                        <span className="text-rose-300">{activeEmp.medicalExamExpiryDate || '2027-02-10'}</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-[#1E232B]">
                        <span className="text-slate-400">Saldo de Férias:</span>
                        <strong className="text-amber-300">
                          {activeEmp.vacationDaysRemaining ?? 22} dias restantes
                        </strong>
                      </div>
                      {activeEmp.driverDetails && (
                        <div className="pt-1 text-[10px] text-slate-400">
                          Carta: <strong className="text-white">{activeEmp.driverDetails.licenseNumber}</strong> · CAM: <span className="text-amber-300">{activeEmp.driverDetails.camExpiryDate}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Subcard 4: Checklist Documental */}
                <div className="mt-3 rounded-lg bg-[#0E1116] border border-[#222731] p-3.5 space-y-2 font-mono">
                  <div className="flex items-center justify-between border-b border-[#1E232B] pb-1.5">
                    <span className="text-[10.5px] uppercase text-slate-400 font-bold flex items-center gap-1.5">
                      <FileCheck className="h-3.5 w-3.5 text-emerald-400" />
                      Prontuário Documental de Admissão (Arquivado no RH)
                    </span>
                    <span className="text-[10px] text-emerald-400">Conformidade Legal 100%</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 text-[10px]">
                    {[
                      { key: 'bi', label: 'BI Autenticado' },
                      { key: 'nif', label: 'Cartão de NIF' },
                      { key: 'academicCertificate', label: 'Habilitações' },
                      { key: 'criminalRecord', label: 'Registo Criminal' },
                      { key: 'medicalAptitude', label: 'Atestado Médico' },
                      { key: 'signedContract', label: 'Contrato Assinado' },
                      { key: 'inssRegistered', label: 'Inscrição INSS' },
                    ].map((doc) => {
                      const checked = (activeEmp.documentsChecklist as any)?.[doc.key] ?? true;
                      return (
                        <div
                          key={doc.key}
                          className={`p-1.5 rounded border flex items-center gap-1 ${
                            checked
                              ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                              : 'bg-rose-950/20 border-rose-500/30 text-rose-300'
                          }`}
                        >
                          {checked ? (
                            <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" />
                          ) : (
                            <AlertTriangle className="h-3 w-3 text-rose-400 shrink-0" />
                          )}
                          <span className="truncate">{doc.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#222731] bg-[#12151B] p-8 text-center text-slate-400 font-mono text-xs">
              Nenhum colaborador encontrado com os critérios de pesquisa.
            </div>
          )}
        </div>
      )}

      {/* SUB-ABA 1: CENTRAL DE ALERTAS & CADUCIDADE */}
      {subTab === 'ALERTAS' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 space-y-1">
            <div className="flex items-center gap-2 text-amber-300 font-bold text-xs">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <span>Monitorização Preventiva de Riscos Trabalhistas &amp; Compliance Laboral</span>
            </div>
            <p className="text-[11px] text-slate-300">
              O sistema calcula em tempo real o vencimento de contratos a termo certo, prazos de períodos experimentais, caducidade de cartas e exames ocupacionais obrigatórios.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {hrAlerts.length === 0 ? (
              <div className="col-span-3 py-12 text-center text-slate-500 font-mono text-xs">
                ✓ Excelente! Não existem alertas de caducidade ou inconformidades pendentes.
              </div>
            ) : (
              hrAlerts.map((alt) => {
                const emp = employees.find((e) => e.employeeNumber === alt.employeeNumber);
                return (
                  <div
                    key={alt.id}
                    className={`rounded-xl border p-4 space-y-3 transition ${
                      alt.urgency === 'critica'
                        ? 'bg-rose-950/25 border-rose-500/50'
                        : alt.urgency === 'moderada'
                        ? 'bg-amber-950/20 border-amber-500/40'
                        : 'bg-[#182430] border-[#26333F]'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                          alt.urgency === 'critica'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : alt.urgency === 'moderada'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                        }`}
                      >
                        {alt.type.replace(/_/g, ' ')}
                      </span>
                      <span className="font-mono text-[10.5px] text-slate-400">
                        {alt.daysRemaining < 0
                          ? `Venceu há ${Math.abs(alt.daysRemaining)}d`
                          : `Vence em ${alt.daysRemaining}d`}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-white text-xs">{alt.employeeName}</h4>
                      <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{alt.title}</p>
                      <p className="text-[10px] text-slate-500 font-mono mt-1">Data Limite: {alt.dueDate}</p>
                    </div>

                    <div className="pt-2 border-t border-[#26333F]/60 flex justify-between items-center">
                      <span className="text-[10px] text-slate-400 font-mono">{alt.employeeNumber}</span>
                      {emp && (
                        <button
                          type="button"
                          onClick={() => onOpenEmployeeDossier(emp)}
                          className="px-2.5 py-1 rounded bg-[#202E3D] hover:bg-[#283A4C] text-slate-200 text-[10.5px] font-bold border border-[#2D3F52] transition cursor-pointer"
                        >
                          Abrir Prontuário →
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUB-ABA 2: MEDICINA DO TRABALHO & SAÚDE OCUPACIONAL */}
      {subTab === 'MEDICINA' && (
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] overflow-hidden shadow">
          <div className="p-4 border-b border-[#26333F] flex justify-between items-center bg-[#182430]/50">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-rose-400" />
                <span>Registo de Exames Médicos Ocupacionais &amp; Aptidão (HST - Art. 135 LGT)</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Vigilância médica obrigatória anual para motoristas de pesados e operadores de manutenção
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {medicalRecords.length} exames arquivados
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left font-sans text-xs">
              <thead className="bg-[#10171E] text-slate-400 border-b border-[#26333F] uppercase text-[10px] font-mono tracking-wider">
                <tr>
                  <th className="py-3 px-4">Ref</th>
                  <th className="py-3 px-4">Colaborador</th>
                  <th className="py-3 px-4">Tipo de Exame</th>
                  <th className="py-3 px-4">Entidade Médica</th>
                  <th className="py-3 px-4">Data Exame</th>
                  <th className="py-3 px-4">Validade</th>
                  <th className="py-3 px-4">Parecer de Aptidão</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26333F]/60 text-slate-200">
                {medicalRecords.map((m) => {
                  const emp = employees.find((e) => e.id === m.employeeId);
                  return (
                    <tr key={m.id} className="hover:bg-[#182430]/60 transition">
                      <td className="py-3 px-4 font-mono text-[11px] text-rose-400 font-bold">
                        {m.id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-white text-xs">{m.employeeName}</div>
                        <div className="text-[10.5px] text-slate-400">{m.employeeNumber} · {m.department}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#182430] border border-[#26333F]">
                          {m.examType.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-300 text-[11px]">
                        <div>{m.clinicName}</div>
                        <div className="text-[10px] text-slate-500">{m.doctorName}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">{m.examDate}</td>
                      <td className="py-3 px-4 font-mono text-rose-300 font-bold">{m.expiryDate}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            m.fitnessStatus === 'APTO'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : m.fitnessStatus === 'APTO_COM_RESTRICOES'
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                              : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          }`}
                        >
                          {m.fitnessStatus.replace(/_/g, ' ')}
                        </span>
                        {m.restrictionsNotes && (
                          <div className="text-[9.5px] text-slate-400 mt-1 max-w-[200px] truncate" title={m.restrictionsNotes}>
                            {m.restrictionsNotes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {emp && (
                            <button
                              type="button"
                              onClick={() => onOpenEmployeeDossier(emp)}
                              className="px-2 py-1 rounded bg-[#202E3D] hover:bg-[#283A4C] text-slate-300 text-[10.5px] font-bold border border-[#2D3F52] transition cursor-pointer"
                            >
                              Dossiê
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteMedical(m.id)}
                            className="p-1 rounded text-slate-500 hover:text-rose-400 transition cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-ABA 3: AÇÃO DISCIPLINAR & LGT 12/23 */}
      {subTab === 'DISCIPLINAR' && (
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] overflow-hidden shadow">
          <div className="p-4 border-b border-[#26333F] flex justify-between items-center bg-[#182430]/50">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Scale className="h-4 w-4 text-purple-400" />
                <span>Processos Disciplinares &amp; Notas de Culpa (Garantias da Lei n.º 12/23)</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Prazos rigorosos de audição prévia (5 a 10 dias úteis) e histórico de medidas sancionatórias
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400">
              {disciplinaryActions.length} processos registados
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left font-sans text-xs">
              <thead className="bg-[#10171E] text-slate-400 border-b border-[#26333F] uppercase text-[10px] font-mono tracking-wider">
                <tr>
                  <th className="py-3 px-4">Proc. ID</th>
                  <th className="py-3 px-4">Colaborador</th>
                  <th className="py-3 px-4">Data Ocorrência</th>
                  <th className="py-3 px-4">Infração / Descrição</th>
                  <th className="py-3 px-4">Medida Proposta</th>
                  <th className="py-3 px-4">Prazo de Defesa LGT</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26333F]/60 text-slate-200">
                {disciplinaryActions.map((d) => (
                  <tr key={d.id} className="hover:bg-[#182430]/60 transition">
                    <td className="py-3 px-4 font-mono text-[11px] text-purple-400 font-bold">
                      {d.id}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-white text-xs">{d.employeeName}</div>
                      <div className="text-[10.5px] text-slate-400">{d.employeeNumber} · {d.department}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-300">{d.incidentDate}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-200 text-[11px]">{d.infractionTitle}</div>
                      <div className="text-[10px] text-slate-400 max-w-[260px] truncate" title={d.infractionDescription}>
                        {d.infractionDescription}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                        {d.measureType.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-amber-300 font-bold">{d.defenseDeadlineDate}</div>
                      <div className="text-[9.5px] text-slate-500">{d.defenseDeadlineDays} dias úteis</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#182430] border border-[#26333F] text-slate-300">
                        {d.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteDisciplinary(d.id)}
                        className="p-1 rounded text-slate-500 hover:text-rose-400 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: NOVO EXAME MÉDICO */}
      {showNewMedicalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-[#131C24] p-6 shadow-2xl space-y-4 font-sans text-xs my-8 text-slate-200">
            <div className="flex justify-between items-start border-b border-[#26333F] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Stethoscope className="h-4 w-4 text-rose-400" />
                  <span>Registar Exame Médico Ocupacional (HST)</span>
                </h3>
                <p className="text-[11px] text-slate-400">Emissão de parecer de aptidão física e psicotécnica</p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewMedicalModal(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateMedical} className="space-y-4">
              <div>
                <label className="text-slate-300 block mb-1 font-bold">Colaborador Avaliado:</label>
                <select
                  value={medEmpId}
                  onChange={(e) => setMedEmpId(e.target.value)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-rose-500"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeNumber} — {e.name} ({e.roleTitle})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Tipo de Exame:</label>
                  <select
                    value={medExamType}
                    onChange={(e) => setMedExamType(e.target.value as any)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-rose-500"
                  >
                    <option value="ADMISSIONAL">Admissional</option>
                    <option value="PERIODICO_ANUAL">Periódico Anual</option>
                    <option value="RETORNO_TRABALHO">Retorno ao Trabalho</option>
                    <option value="MUDANCA_FUNCAO">Mudança de Função</option>
                    <option value="DEMISSIONAL">Demissional</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Parecer de Aptidão:</label>
                  <select
                    value={medFitness}
                    onChange={(e) => setMedFitness(e.target.value as any)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-rose-500"
                  >
                    <option value="APTO">Apto sem Restrições</option>
                    <option value="APTO_COM_RESTRICOES">Apto com Restrições</option>
                    <option value="INAPTO_TEMPORARIO">Inapto Temporário</option>
                    <option value="INAPTO_DEFINITIVO">Inapto Definitivo</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Clínica / Entidade Médica:</label>
                  <input
                    type="text"
                    value={medClinic}
                    onChange={(e) => setMedClinic(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-rose-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Médico do Trabalho:</label>
                  <input
                    type="text"
                    value={medDoctor}
                    onChange={(e) => setMedDoctor(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-rose-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Data de Realização:</label>
                  <input
                    type="date"
                    value={medExamDate}
                    onChange={(e) => setMedExamDate(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs font-mono focus:outline-none focus:border-rose-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Data de Validade (12 meses):</label>
                  <input
                    type="date"
                    value={medExpiryDate}
                    onChange={(e) => setMedExpiryDate(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs font-mono focus:outline-none focus:border-rose-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-bold">Observações / Restrições Médicas:</label>
                <textarea
                  rows={2}
                  value={medRestrictions}
                  onChange={(e) => setMedRestrictions(e.target.value)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#26333F]">
                <button
                  type="button"
                  onClick={() => setShowNewMedicalModal(false)}
                  className="px-4 py-2 rounded-lg bg-[#182430] hover:bg-[#202E3D] text-slate-300 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold transition flex items-center gap-1.5 shadow-lg shadow-rose-600/30 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Gravar Exame no Prontuário</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NOVA AÇÃO DISCIPLINAR */}
      {showNewDisciplinaryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-purple-500/40 bg-[#131C24] p-6 shadow-2xl space-y-4 font-sans text-xs my-8 text-slate-200">
            <div className="flex justify-between items-start border-b border-[#26333F] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Scale className="h-4 w-4 text-purple-400" />
                  <span>Instaurar Processo Disciplinar (LGT n.º 12/23)</span>
                </h3>
                <p className="text-[11px] text-slate-400">Garantia do contraditório e prazos de resposta do trabalhador</p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewDisciplinaryModal(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateDisciplinary} className="space-y-4">
              <div>
                <label className="text-slate-300 block mb-1 font-bold">Colaborador em Processo:</label>
                <select
                  value={discEmpId}
                  onChange={(e) => setDiscEmpId(e.target.value)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-purple-500"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeNumber} — {e.name} ({e.roleTitle})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Data da Infração:</label>
                  <input
                    type="date"
                    value={discIncidentDate}
                    onChange={(e) => setDiscIncidentDate(e.target.value)}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs font-mono focus:outline-none focus:border-purple-500"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-300 block mb-1 font-bold">Prazo de Resposta (Dias Úteis):</label>
                  <input
                    type="number"
                    min="5"
                    max="15"
                    value={discDeadlineDays}
                    onChange={(e) => setDiscDeadlineDays(Number(e.target.value))}
                    className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs font-mono focus:outline-none focus:border-purple-500"
                    required
                  />
                  <span className="text-[10px] text-slate-400">Padrão legal LGT: 8 dias úteis</span>
                </div>
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-bold">Medida Proposta / Sanção:</label>
                <select
                  value={discMeasure}
                  onChange={(e) => setDiscMeasure(e.target.value as any)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-purple-500"
                >
                  <option value="ADMOESTACAO_VERBAL">Admoestação Verbal</option>
                  <option value="CENSURA_REGISTADA">Censura Registada</option>
                  <option value="SUSPENSAO_TRABALHO">Suspensão de Trabalho com Perda de Retribuição</option>
                  <option value="DESPEDIMENTO_JUSTA_CAUSA">Despedimento com Justa Causa</option>
                </select>
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-bold">Título da Ocorrência:</label>
                <input
                  type="text"
                  value={discTitle}
                  onChange={(e) => setDiscTitle(e.target.value)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-purple-500"
                  required
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-bold">Descrição dos Factos (Nota de Culpa):</label>
                <textarea
                  rows={3}
                  value={discDesc}
                  onChange={(e) => setDiscDesc(e.target.value)}
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2 text-white text-xs focus:outline-none focus:border-purple-500"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#26333F]">
                <button
                  type="button"
                  onClick={() => setShowNewDisciplinaryModal(false)}
                  className="px-4 py-2 rounded-lg bg-[#182430] hover:bg-[#202E3D] text-slate-300 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold transition flex items-center gap-1.5 shadow-lg shadow-purple-600/30 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Emitir Nota de Culpa &amp; Notificar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
