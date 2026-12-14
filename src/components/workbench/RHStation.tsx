import React, { useEffect, useState } from 'react';
import {
  Users,
  Clock,
  DollarSign,
  ShieldCheck,
  Calendar,
  AlertTriangle,
  FileText,
  CheckCircle2,
  Award,
  PlusCircle,
  RotateCcw,
  UserCheck,
  UserX,
  CreditCard,
  Briefcase,
  Printer,
  ChevronRight,
  TrendingUp,
  Download,
  Key,
  Lock,
  ShieldAlert,
  Laptop,
  Truck,
  Building2,
  UserPlus,
  UserMinus,
  Search,
  Copy,
  Check,
  MessageSquare,
  Eye,
  EyeOff,
  Sparkles,
  Palmtree,
  HeartPulse,
  FolderGit2,
} from 'lucide-react';
import {
  Driver,
  DriverAttendanceRecord,
  DriverPayrollRecord,
  NexxusUser,
  VacationRecord,
  MedicalRecord,
  DisciplinaryAction,
} from '../../types';
import { driverService } from '../../services/driverService';
import { employeeService, DEPARTMENT_CONFIGS, ROOT_DIRECTOR_GENERAL } from '../../services/employeeService';
import { hrService, calculateAngolaIrtLei12_23, calculateTerminationLgt, TerminationCalculationResult } from '../../services/hrService';
import { hrManagementService } from '../../services/hrManagementService';
import { VacationManagementTab } from './rh/VacationManagementTab';
import { DossierAndMedicineTab } from './rh/DossierAndMedicineTab';
import { EmployeeDossierModal } from './rh/EmployeeDossierModal';
import { printElement, downloadDocumentPdf } from '../../utils/printDocument';
import { DepartmentPurchaseBar } from './wms/PurchaseRequestTracker';

export type RHStationTab =
  | 'MOTORISTAS_COMPLIANCE'
  | 'ASSIDUIDADE'
  | 'HORAS_EXTRAS'
  | 'FOLHA_SALARIAL'
  | 'SIMULADOR_LGT'
  | 'REGISTO_COLABORADORES'
  | 'GESTAO_FERIAS'
  | 'DOSSIE_E_MEDICINA';

interface RHStationProps {
  drivers: Driver[];
  currentUser?: NexxusUser | null;
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
  initialTab?: RHStationTab;
}

export const RHStation: React.FC<RHStationProps> = ({
  drivers,
  currentUser,
  onRefresh,
  onNavigateModule,
  showToast,
  initialTab,
}) => {
  const [activeTab, setActiveTab] = useState<RHStationTab>(initialTab || 'REGISTO_COLABORADORES');

  // Enterprise HR Domain Workspaces
  type RHWorkspace = 'quadro_pessoal' | 'operacao_tempo' | 'remuneracao_legal';

  const getRHWorkspaceForTab = (tab: RHStationTab): RHWorkspace => {
    if (['REGISTO_COLABORADORES', 'DOSSIE_E_MEDICINA', 'MOTORISTAS_COMPLIANCE'].includes(tab)) return 'quadro_pessoal';
    if (['ASSIDUIDADE', 'HORAS_EXTRAS', 'GESTAO_FERIAS'].includes(tab)) return 'operacao_tempo';
    return 'remuneracao_legal';
  };

  const [activeWorkspace, setActiveWorkspace] = useState<RHWorkspace>(() => getRHWorkspaceForTab(initialTab || 'REGISTO_COLABORADORES'));

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      setActiveWorkspace(getRHWorkspaceForTab(initialTab));
    }
  }, [initialTab]);

  useEffect(() => {
    setActiveWorkspace(getRHWorkspaceForTab(activeTab));
  }, [activeTab]);
  const [attendances, setAttendances] = useState<DriverAttendanceRecord[]>([]);
  const [payrolls, setPayrolls] = useState<DriverPayrollRecord[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(drivers[0] || null);
  const [selectedPayroll, setSelectedPayroll] = useState<DriverPayrollRecord | null>(null);
  const [showAddDriverModal, setShowAddDriverModal] = useState(false);
  const [showPaySlipModal, setShowPaySlipModal] = useState(false);
  const [showOrderLetterModal, setShowOrderLetterModal] = useState(false);
  const [processingPayroll, setProcessingPayroll] = useState(false);

  // Extended HR Modules State (Férias LGT 12/23, Medicina & Disciplinar)
  const [vacations, setVacations] = useState<VacationRecord[]>(() => hrManagementService.getVacations());
  const [medicalRecords, setMedicalRecords] = useState<MedicalRecord[]>(() => hrManagementService.getMedicalRecords());
  const [disciplinaryActions, setDisciplinaryActions] = useState<DisciplinaryAction[]>(() => hrManagementService.getDisciplinaryActions());
  const [selectedDossierEmployee, setSelectedDossierEmployee] = useState<NexxusUser | null>(null);

  const refreshExtendedHrData = () => {
    setVacations(hrManagementService.getVacations());
    setMedicalRecords(hrManagementService.getMedicalRecords());
    setDisciplinaryActions(hrManagementService.getDisciplinaryActions());
    setEmployees(employeeService.getAll());
  };

  // Employee Registry State (Qualquer Área & Divisão de Acesso)
  const [employees, setEmployees] = useState<NexxusUser[]>(() => employeeService.getAll());
  const [showAddEmployeeModal, setShowAddEmployeeModal] = useState(false);
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [editingPinEmployee, setEditingPinEmployee] = useState<NexxusUser | null>(null);
  const [newPinValue, setNewPinValue] = useState('123456');
  const [showResetPinModal, setShowResetPinModal] = useState(false);
  const [isHiringRhMode, setIsHiringRhMode] = useState(false);
  const [filterAccessType, setFilterAccessType] = useState<'all' | 'with_access' | 'no_access'>('all');
  const [copiedCredentialNotice, setCopiedCredentialNotice] = useState(false);
  const [resetMustChangePassword, setResetMustChangePassword] = useState(true);
  const [newEmpPinRevealed, setNewEmpPinRevealed] = useState(true);
  const isRhOperator = employeeService.canManageCredentials(currentUser);

  // Form State for New Collaborator
  const [newEmpName, setNewEmpName] = useState('');
  const [newEmpNumber, setNewEmpNumber] = useState(() => employeeService.suggestNextEmployeeNumber('motorista'));
  const [newEmpRoleKey, setNewEmpRoleKey] = useState<string>('motorista');
  const [newEmpRoleTitle, setNewEmpRoleTitle] = useState('Motorista de Pesados C+E');
  const [newEmpEmail, setNewEmpEmail] = useState('');
  const [newEmpPhone, setNewEmpPhone] = useState('+244 923 000 000');
  const [newEmpBaseSalary, setNewEmpBaseSalary] = useState<number>(450000);
  const [newEmpPin, setNewEmpPin] = useState('123456');
  const [newEmpHasSystemAccess, setNewEmpHasSystemAccess] = useState<boolean>(true);
  const [newEmpAccessLevel, setNewEmpAccessLevel] = useState<'sem_acesso' | 'parcial' | 'pleno'>('parcial');
  // Motorista specific
  const [newEmpLicense, setNewEmpLicense] = useState('AO-00000-C+E');
  const [newEmpCamDate, setNewEmpCamDate] = useState('2028-12-31');
  const [newEmpTachoCard, setNewEmpTachoCard] = useState('');
  const [newEmpVehicleId, setNewEmpVehicleId] = useState('veh-01');
  const [addingEmployee, setAddingEmployee] = useState(false);

  // Old driver form state (maintained for fallback)
  const [driverName, setDriverName] = useState('Tiago Manuel Ferreira');
  const [driverLicense, setDriverLicense] = useState('AO-8849204-C+E');
  const [driverCamDate, setDriverCamDate] = useState('2028-11-20');
  const [driverTachoCard, setDriverTachoCard] = useState('AO10009482939000');
  const [driverBaseSalary, setDriverBaseSalary] = useState(450000);
  const [addingDriver, setAddingDriver] = useState(false);

  // Attendance quick check-in state
  const [attendanceStatus, setAttendanceStatus] = useState<DriverAttendanceRecord['status']>('PRESENTE');
  const [workHours, setWorkHours] = useState(8);
  const [overtimeHours, setOvertimeHours] = useState(2);
  const [nightHours, setNightHours] = useState(1.5);
  const [dailyAllowanceType, setDailyAllowanceType] = useState<'NENHUMA' | 'NACIONAL' | 'INTERNACIONAL_TIR'>('NACIONAL');

  // LGT 12/23 Salary Simulation State
  const [simBase, setSimBase] = useState<number>(350000);
  const [simIsentos, setSimIsentos] = useState<number>(60000);
  const [simDiarias, setSimDiarias] = useState<number>(120000);
  const [simExtras, setSimExtras] = useState<number>(45000);

  // LGT 12/23 Termination / Rescisão State
  const [rescMotivo, setRescMotivo] = useState<'JUSTA_CAUSA' | 'DEMISSAO' | 'ABANDONO'>('JUSTA_CAUSA');
  const [rescAnos, setRescAnos] = useState<number>(4);
  const [rescBase, setRescBase] = useState<number>(350000);

  // Download helper
  const downloadTextFile = (filename: string, content: string) => {
    const element = document.createElement('a');
    const file = new Blob([content], { type: 'text/plain;charset=utf-8' });
    element.href = URL.createObjectURL(file);
    element.download = filename;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const loadHrData = async () => {
    try {
      const [att, pay] = await Promise.all([
        hrService.getAttendanceRecords(),
        hrService.getPayrolls(),
      ]);
      setAttendances(att);
      setPayrolls(pay);
      if (pay.length > 0 && !selectedPayroll) {
        setSelectedPayroll(pay[0]);
      }
    } catch (e) {
      console.error('Failed to load HR data:', e);
    }
  };

  useEffect(() => {
    loadHrData();
  }, [drivers]);

  // HR Metrics
  const compliantDrivers = drivers.filter((d) => d.status === 'disponivel').length;
  const blockedDrivers = drivers.filter((d) => d.status === 'em_descanso' || d.status === 'bloqueado').length;
  const totalPayrollGross = payrolls.reduce((acc, p) => acc + p.grossTotal, 0);
  const totalPayrollNet = payrolls.reduce((acc, p) => acc + p.netSalary, 0);
  const totalOvertimeEur = payrolls.reduce((acc, p) => acc + p.overtimePay, 0);

  const handleRegisterRest = async (driverId: string, name: string) => {
    try {
      await driverService.recordRestPeriod(driverId, 11);
      onRefresh();
      showToast(`✓ Descanso regulamentar de 11h registado para ${name}! Tacógrafo zerado e condutor disponível.`);
    } catch (err: any) {
      showToast(`Erro ao registar descanso: ${err.message}`);
    }
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingDriver(true);
    try {
      await driverService.registerDriver({
        name: driverName,
        licenseNumber: driverLicense,
        camExpiryDate: driverCamDate,
        tachographCardNumber: driverTachoCard,
        baseSalaryEur: driverBaseSalary,
      });
      onRefresh();
      setShowAddDriverModal(false);
      showToast(`Motorista ${driverName} registado com sucesso no quadro de pessoal do RH!`);
    } catch (err: any) {
      showToast(`Erro ao registar motorista: ${err.message}`);
    } finally {
      setAddingDriver(false);
    }
  };

  const handleDepartmentChange = (roleKey: string) => {
    setNewEmpRoleKey(roleKey);
    const suggestedNum = employeeService.suggestNextEmployeeNumber(roleKey);
    setNewEmpNumber(suggestedNum);
    const cfg = DEPARTMENT_CONFIGS[roleKey];
    if (cfg) {
      setNewEmpRoleTitle(cfg.roleTitle);
      if (roleKey === 'motorista') {
        setNewEmpBaseSalary(450000);
      } else if (roleKey === 'rh') {
        setNewEmpBaseSalary(650000);
      } else if (roleKey === 'comercial') {
        setNewEmpBaseSalary(600000);
      } else if (roleKey === 'operacoes') {
        setNewEmpBaseSalary(720000);
      } else if (roleKey === 'chefe_oficina') {
        setNewEmpBaseSalary(550000);
      } else if (roleKey === 'diretor_geral') {
        setNewEmpBaseSalary(1800000);
      }
    }
  };

  const handleOpenHireRh = () => {
    if (currentUser && currentUser.role !== 'diretor_geral' && currentUser.role !== 'administrador') {
      showToast('Ação Soberana: Apenas o Diretor Geral pode contratar e credenciar novos Técnicos de Recursos Humanos.');
      return;
    }
    setIsHiringRhMode(true);
    setNewEmpHasSystemAccess(true);
    setNewEmpAccessLevel('parcial');
    setNewEmpRoleKey('rh');
    const nextNum = employeeService.suggestNextEmployeeNumber('rh');
    setNewEmpNumber(nextNum);
    setNewEmpRoleTitle('Técnico de Recursos Humanos & Pessoal');
    setNewEmpBaseSalary(650000);
    setNewEmpPin(employeeService.generateUniqueSecureCode('rh', nextNum));
    setNewEmpName('');
    setNewEmpEmail('');
    setShowAddEmployeeModal(true);
  };

  const handleOpenHireGeneral = () => {
    if (currentUser && !employeeService.canManageCredentials(currentUser)) {
      showToast('Acesso Restrito: Apenas utilizadores com perfil de Recursos Humanos (RH) ou Direção Geral podem registar novos colaboradores.');
      return;
    }
    setIsHiringRhMode(false);
    setNewEmpHasSystemAccess(true);
    setNewEmpAccessLevel('parcial');
    handleDepartmentChange('motorista');
    setNewEmpPin(employeeService.generateUniqueSecureCode('motorista', 'MOT-001'));
    setShowAddEmployeeModal(true);
  };

  const handleResetToFounderMode = () => {
    const updated = employeeService.resetToFounderMode();
    setEmployees(updated);
    onRefresh();
    showToast('✓ Sistema reposto no Modo Fundador: apenas o Director Geral ativo.');
  };

  const handleLoadDemoStaff = () => {
    const updated = employeeService.loadDemoPreset();
    setEmployees(updated);
    onRefresh();
    showToast('✓ Demonstração carregada: quadro completo de colaboradores ativo.');
  };

  const handleTogglePinVisibility = (id: string) => {
    setRevealedPins((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyCredentialsSheet = (emp: NexxusUser, pinCode: string) => {
    const text = `=============================================
NEXXUS ENTERPRISE ERP - CREDENCIAIS DE ACESSO
=============================================
Colaborador: ${emp.name}
Cargo / Função: ${emp.roleTitle}
Departamento: ${emp.department}

1º PONTO DE ACESSO (ID de Funcionário): ${emp.employeeNumber || emp.id}
2º PONTO DE ACESSO (Código Único / Senha): ${pinCode}

Nível de Acesso: ${emp.accessLevel === 'pleno' ? 'Pleno (Soberano · 15 Módulos)' : `Parcial (${emp.scopeLabel || 'Módulo do Posto'})`}
Credencial Atribuída por: ${currentUser?.name || 'Recursos Humanos'} (${currentUser?.employeeNumber || currentUser?.roleTitle || 'RH'})
Data de Emissão: ${new Date().toLocaleString('pt-AO')}
*Aviso de Segurança: Esta credencial é estritamente pessoal e individual. No primeiro início de sessão será solicitada a criação da sua palavra-passe definitiva.
=============================================`;
    try {
      navigator.clipboard.writeText(text);
      setCopiedCredentialNotice(true);
      setTimeout(() => setCopiedCredentialNotice(false), 3500);
      showToast('✓ Ficha de credenciais copiada com sucesso para entrega ao colaborador!');
    } catch {
      showToast(`Código Único: ${pinCode} | ID: ${emp.employeeNumber || emp.id}`);
    }
  };

  const handleOpenResetPinModal = (emp: NexxusUser) => {
    if (currentUser && !employeeService.canManageCredentials(currentUser)) {
      showToast('Acesso Restrito: Apenas o Gabinete de Recursos Humanos (RH) ou a Direção Geral têm autorização legal para emitir ou restaurar palavras-passe.');
      return;
    }
    setEditingPinEmployee(emp);
    const generatedPin = employeeService.generateUniqueSecureCode(emp.role, emp.employeeNumber);
    setNewPinValue(generatedPin);
    setResetMustChangePassword(true);
    setCopiedCredentialNotice(false);
    setShowResetPinModal(true);
  };

  const handleConfirmResetPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPinEmployee) return;
    if (currentUser && !employeeService.canManageCredentials(currentUser)) {
      showToast('Acesso Negado: Apenas o Gabinete de RH ou a Direção Geral têm autorização para restaurar palavras-passe.');
      return;
    }
    if (!newPinValue.trim()) {
      showToast('Por favor introduza a nova palavra-passe.');
      return;
    }
    try {
      employeeService.resetEmployeePassword({
        employeeId: editingPinEmployee.id,
        newPin: newPinValue.trim(),
        operator: currentUser,
        mustChangePassword: resetMustChangePassword,
      });
      setEmployees(employeeService.getAll());
      showToast(`✓ Código Único de ${editingPinEmployee.name} (${editingPinEmployee.employeeNumber}) restaurado com sucesso: ${newPinValue.trim()}`);
      setShowResetPinModal(false);
      setEditingPinEmployee(null);
    } catch (err: any) {
      showToast(`Erro ao atualizar palavra-passe: ${err.message}`);
    }
  };

  const handleToggleAccess = (emp: NexxusUser, targetAccess: boolean) => {
    if (currentUser && !employeeService.canManageCredentials(currentUser)) {
      showToast('Acesso Restrito: Apenas o Gestor de Recursos Humanos ou a Direção Geral podem alterar o estatuto de acesso ao sistema.');
      return;
    }
    try {
      employeeService.toggleEmployeeSystemAccess({
        employeeId: emp.id,
        hasAccess: targetAccess,
        operator: currentUser,
      });
      setEmployees(employeeService.getAll());
      if (targetAccess) {
        showToast(`✓ Acesso ao sistema concedido a ${emp.name} (${emp.employeeNumber}). Código único gerado e ativado.`);
      } else {
        showToast(`✓ Acesso ao sistema revogado para ${emp.name}. Colaborador mantido apenas para registo de pessoal.`);
      }
    } catch (err: any) {
      showToast(`Erro ao alterar estatuto: ${err.message}`);
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser && !employeeService.canManageCredentials(currentUser)) {
      showToast('Acesso Restrito: Apenas colaboradores do RH ou Direção Geral podem registar novos colaboradores.');
      return;
    }
    if (!newEmpName.trim()) {
      showToast('Por favor introduza o nome completo do colaborador.');
      return;
    }
    if (!newEmpNumber.trim()) {
      showToast('Por favor introduza o Número de Funcionário (ID de Acesso).');
      return;
    }

    setAddingEmployee(true);
    try {
      const hiredByStr = currentUser
        ? `${currentUser.name} (${currentUser.employeeNumber || currentUser.roleTitle || currentUser.department})`
        : 'Gabinete de Recursos Humanos';

      const created = await employeeService.registerEmployee({
        name: newEmpName.trim(),
        employeeNumber: newEmpNumber.trim().toUpperCase(),
        roleKey: newEmpRoleKey,
        roleTitle: newEmpRoleTitle,
        email: newEmpEmail.trim() || `${newEmpNumber.trim().toLowerCase()}@nexxus.ao`,
        phone: newEmpPhone.trim(),
        baseSalary: newEmpBaseSalary,
        hasSystemAccess: newEmpHasSystemAccess,
        accessLevel: newEmpHasSystemAccess ? newEmpAccessLevel : 'sem_acesso',
        pin: newEmpHasSystemAccess ? (newEmpPin.trim() || employeeService.generateUniqueSecureCode(newEmpRoleKey, newEmpNumber)) : '',
        hiredBy: hiredByStr,
        driverDetails: newEmpRoleKey === 'motorista' ? {
          licenseNumber: newEmpLicense,
          tachographCardNumber: newEmpTachoCard || `AO-${newEmpNumber.trim().toUpperCase()}`,
          camExpiryDate: newEmpCamDate,
          assignedVehicleId: newEmpVehicleId,
        } : undefined,
      });

      const updated = employeeService.getAll();
      setEmployees(updated);
      onRefresh();
      setShowAddEmployeeModal(false);
      setIsHiringRhMode(false);
      if (created.hasSystemAccess) {
        showToast(`✓ Colaborador ${created.name} credenciado com sucesso! ID: ${created.employeeNumber} | Código: ${created.pin}`);
      } else {
        showToast(`✓ Colaborador ${created.name} registado apenas para arquivo e RH (sem acesso ao sistema).`);
      }
      
      // Reset form
      setNewEmpName('');
      setNewEmpNumber(employeeService.suggestNextEmployeeNumber(newEmpRoleKey));
    } catch (err: any) {
      showToast(`Erro ao registar colaborador: ${err.message}`);
    } finally {
      setAddingEmployee(false);
    }
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard?.writeText(id);
    setCopiedId(id);
    showToast(`✓ ID de Funcionário ${id} copiado para a área de transferência!`);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleRecordAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDriver) return;
    try {
      const rec = await hrService.recordDailyAttendance({
        driverId: selectedDriver.id,
        driverName: selectedDriver.name,
        date: new Date().toISOString().slice(0, 10),
        status: attendanceStatus,
        standardHours: workHours,
        totalWorkingHours: workHours + overtimeHours,
        drivingHours: workHours,
        overtimeHours,
        nightHours,
        dailyAllowanceType,
        notes: `Registo via Estação de RH — Turno Operacional`,
      });
      await loadHrData();
      showToast(`Assiduidade registada para ${selectedDriver.name}: ${workHours}h normais + ${overtimeHours}h extras.`);
    } catch (err: any) {
      showToast(`Erro no registo de assiduidade: ${err.message}`);
    }
  };

  const handleProcessAllPayrolls = async () => {
    setProcessingPayroll(true);
    try {
      const generated = await hrService.processMonthlyPayrolls('2026-09');
      setPayrolls(generated);
      if (generated.length > 0) setSelectedPayroll(generated[0]);
      showToast(`✓ Folha salarial de ${generated.length} motoristas processada com sucesso! Total Líquido: ${Math.round(generated.reduce((a, p) => a + p.netTotalEur, 0)).toLocaleString('pt-AO')} Kz`);
    } catch (err: any) {
      showToast(`Erro no processamento salarial: ${err.message}`);
    } finally {
      setProcessingPayroll(false);
    }
  };

  return (
    <div className="space-y-6">
      <DepartmentPurchaseBar
        department="RH"
        onOpenCommercial={() => onNavigateModule('comercial:compras')}
        showToast={showToast}
      />
      {/* Enterprise HR Header */}
      <div className="rounded-xl border border-[#222731] bg-[#12151B] p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1E232B] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400">
                Módulo 12 · Recursos Humanos, Pessoal &amp; LGT Angola
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1 flex items-center gap-2 font-mono">
              <Users className="h-5 w-5 text-amber-400" />
              Recursos Humanos (RH), Motoristas, Assiduidade &amp; Salários
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Gestão integrada de pessoal: controlo de tempos de condução, picagem de ponto, apuramento de horas extraordinárias, diárias e fecho da folha de vencimentos com IRT e INSS.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                handleDepartmentChange('motorista');
                setShowAddEmployeeModal(true);
              }}
              className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-mono font-bold text-slate-950 transition flex items-center gap-2 cursor-pointer shadow-sm shadow-amber-500/20"
            >
              <UserPlus className="h-4 w-4" />
              <span>+ Novo Colaborador (Qualquer Área)</span>
            </button>
          </div>
        </div>

        {/* Global HR & Payroll KPIs */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs">
          <div className="rounded-lg border border-[#222731] bg-[#151820] p-3 text-center">
            <span className="text-[10px] text-slate-400 block uppercase">Total Colaboradores</span>
            <strong className="text-base text-white">{employees.length} registados</strong>
            <span className="text-[9.5px] text-slate-400 block mt-0.5">Todas as Áreas</span>
          </div>

          <div className="rounded-lg border border-[#222731] bg-[#151820] p-3 text-center">
            <span className="text-[10px] text-slate-400 block uppercase">Efetivo de Motoristas</span>
            <strong className="text-base text-white">{drivers.length} ativos</strong>
            <span className="text-[9.5px] text-emerald-400 block mt-0.5">{compliantDrivers} aptos p/ escala</span>
          </div>

          <div className="rounded-lg border border-[#222731] bg-[#151820] p-3 text-center">
            <span className="text-[10px] text-slate-400 block uppercase">Massa Salarial Ilíquida</span>
            <strong className="text-base text-amber-300">{Math.round(totalPayrollGross).toLocaleString('pt-AO')} Kz</strong>
            <span className="text-[9.5px] text-slate-400 block mt-0.5">Líquido: {Math.round(totalPayrollNet).toLocaleString('pt-AO')} Kz</span>
          </div>

          <div className="rounded-lg border border-[#222731] bg-[#151820] p-3 text-center">
            <span className="text-[10px] text-slate-400 block uppercase">Horas Extras &amp; Noturnas</span>
            <strong className="text-base text-amber-400">{Math.round(totalOvertimeEur).toLocaleString('pt-AO')} Kz</strong>
            <span className="text-[9.5px] text-amber-400/80 block mt-0.5">Acordo Coletivo Transp.</span>
          </div>

          <div className="rounded-lg border border-[#222731] bg-[#151820] p-3 text-center">
            <span className="text-[10px] text-slate-400 block uppercase">Divisão de Acesso</span>
            <strong className="text-base text-emerald-400">100% RBAC</strong>
            <span className="text-[9.5px] text-emerald-400/80 block mt-0.5">ID de Funcionário</span>
          </div>
        </div>

        {/* Enterprise HR Domain Navigation (Tier 1: Macro-Workspaces) */}
        <div className="mt-5 pt-4 border-t border-[#1E232B] space-y-3 font-mono">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="uppercase tracking-wider font-bold text-slate-300">DOMÍNIOS DE GESTÃO DE CAPITAL HUMANO:</span>
            <span className="text-[10px] text-slate-400">Selecione o espaço funcional de trabalho</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {[
              {
                id: 'quadro_pessoal' as const,
                title: '1. Quadro de Pessoal & Dossiês',
                desc: 'Registo Mestre, Ficha Médica OMT e Motoristas',
                badge: `${employees.length} colaboradores`,
                badgeColor: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
                icon: UserCheck,
                defaultTab: 'REGISTO_COLABORADORES' as const,
              },
              {
                id: 'operacao_tempo' as const,
                title: '2. Assiduidade, Turnos & Férias',
                desc: 'Registo de Ponto, Horas Extras ACT e Férias',
                badge: `${attendances.length} registos ponto`,
                badgeColor: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
                icon: Calendar,
                defaultTab: 'ASSIDUIDADE' as const,
              },
              {
                id: 'remuneracao_legal' as const,
                title: '3. Salários, Encargos & LGT',
                desc: 'Folha Salarial, IRT/INSS e Simulador LGT 12/23',
                badge: `${Math.round(totalPayrollNet).toLocaleString('pt-AO')} Kz líquido`,
                badgeColor: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
                icon: DollarSign,
                defaultTab: 'FOLHA_SALARIAL' as const,
              },
            ].map((ws) => {
              const Icon = ws.icon;
              const isSelected = activeWorkspace === ws.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    setActiveWorkspace(ws.id);
                    if (getRHWorkspaceForTab(activeTab) !== ws.id) {
                      setActiveTab(ws.defaultTab);
                    }
                  }}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-[#181E29] border-amber-500/60 shadow-md shadow-amber-500/10'
                      : 'bg-[#14171F] border-[#222834] hover:bg-[#1A1F29] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className={`h-4 w-4 ${isSelected ? 'text-amber-400' : 'text-slate-500'}`} />
                      <span className={`text-xs font-bold ${isSelected ? 'text-white' : 'text-slate-300'}`}>
                        {ws.title}
                      </span>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border font-bold ${ws.badgeColor}`}>
                      {ws.badge}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-400 mt-1.5 leading-snug">
                    {ws.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Tier 2: Contextual Toolstrip for Active Workspace */}
          <div className="flex items-center gap-1.5 overflow-x-auto pt-2 text-xs border-t border-[#1A1F2A] scrollbar-thin">
            <span className="text-[10.5px] uppercase text-slate-400 mr-1">Vistas:</span>

            {/* Sub-tabs for Quadro de Pessoal */}
            {activeWorkspace === 'quadro_pessoal' && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('REGISTO_COLABORADORES')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'REGISTO_COLABORADORES'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Registo &amp; Credenciais ({employees.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('DOSSIE_E_MEDICINA')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'DOSSIE_E_MEDICINA'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <HeartPulse className="h-3.5 w-3.5" />
                  <span>Dossiê Individual, Medicina &amp; Disciplinar</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('MOTORISTAS_COMPLIANCE')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'MOTORISTAS_COMPLIANCE'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Motoristas &amp; Tacógrafo CE 561 ({drivers.length})</span>
                </button>
              </>
            )}

            {/* Sub-tabs for Assiduidade & Turnos */}
            {activeWorkspace === 'operacao_tempo' && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('ASSIDUIDADE')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'ASSIDUIDADE'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Controlo de Assiduidade &amp; Ponto ({attendances.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('HORAS_EXTRAS')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'HORAS_EXTRAS'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>Banco de Horas Extras &amp; Diárias TIR</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('GESTAO_FERIAS')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'GESTAO_FERIAS'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <Palmtree className="h-3.5 w-3.5" />
                  <span>Gestor de Férias &amp; Subsídios ({vacations.length})</span>
                </button>
              </>
            )}

            {/* Sub-tabs for Salários & Encargos */}
            {activeWorkspace === 'remuneracao_legal' && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('FOLHA_SALARIAL')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'FOLHA_SALARIAL'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <DollarSign className="h-3.5 w-3.5" />
                  <span>Processamento Salarial &amp; Folha ({payrolls.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('SIMULADOR_LGT')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition whitespace-nowrap cursor-pointer ${
                    activeTab === 'SIMULADOR_LGT'
                      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-[#161A22] border border-[#232936] text-slate-300 hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>Simulador LGT Angola (IRT 12/23 &amp; Rescisão)</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* TAB 1: MOTORISTAS & COMPLIANCE TACÓGRAFO */}
        {activeTab === 'MOTORISTAS_COMPLIANCE' && (
          <div className="mt-5 space-y-4">
            <div className="flex justify-between items-center text-xs font-mono text-slate-400">
              <span>Auditoria em tempo real de tempos de condução e repouso:</span>
              <span className="text-white font-bold">{drivers.length} condutores monitorizados</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 font-mono text-xs">
              {drivers.map((drv) => {
                const isBlocked = drv.status === 'em_descanso' || drv.status === 'bloqueado';
                const hoursLeft = Math.max(0, 9 - drv.drivingHoursToday);
                const score = drv.safetyScore ?? 92;

                return (
                  <div
                    key={drv.id}
                    className={`rounded-xl border p-4 space-y-3 transition ${
                      isBlocked
                        ? 'border-rose-500/40 bg-rose-950/15'
                        : 'border-[#26333F] bg-[#182430] hover:border-slate-500'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <strong className="text-white text-sm font-sans block">{drv.name}</strong>
                        <span className="text-[10.5px] text-slate-400">
                          Carta: {drv.licenseNumber} | CAM: {drv.camExpiryDate}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          drv.status === 'disponivel'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-rose-500/20 text-rose-400'
                        }`}
                      >
                        {drv.status.toUpperCase()}
                      </span>
                    </div>

                    <div className="rounded-lg bg-[#131C24] p-3 space-y-2 border border-[#26333F]">
                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-slate-400">Tacógrafo Diário (Máx 9h):</span>
                        <strong className={drv.drivingHoursToday >= 9 ? 'text-rose-400' : 'text-sky-300'}>
                          {drv.drivingHoursToday}h / 9h
                        </strong>
                      </div>
                      <div className="w-full bg-[#0B1119] rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full ${drv.drivingHoursToday >= 9 ? 'bg-rose-500' : 'bg-sky-500'}`}
                          style={{ width: `${Math.min(100, (drv.drivingHoursToday / 9) * 100)}%` }}
                        />
                      </div>

                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-slate-400">Tacógrafo Semanal (Máx 56h):</span>
                        <strong className="text-slate-200">{drv.weeklyDrivingHours || 34.5}h / 56h</strong>
                      </div>

                      <div className="flex justify-between items-center text-[11px] pt-1 border-t border-[#26333F]">
                        <span className="text-slate-400">Score Condução / Eco:</span>
                        <strong className="text-emerald-400 flex items-center gap-1">
                          <Award className="h-3.5 w-3.5" /> {score}/100
                        </strong>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-slate-400 font-mono">
                        Base: {(drv.baseSalaryEur || 450000).toLocaleString('pt-AO')} Kz/mês
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            window.dispatchEvent(
                              new CustomEvent('nexxus-open-messenger', {
                                detail: {
                                  recipientId: drv.id,
                                  contextRef: {
                                    type: 'motorista',
                                    id: drv.id,
                                    label: `Motorista ${drv.name} (Carta: ${drv.licenseNumber})`,
                                  },
                                },
                              })
                            );
                          }}
                          className="p-1.5 rounded-lg bg-[#202E3D] hover:bg-[#283A4C] text-slate-300 hover:text-white border border-[#2D3F52] transition cursor-pointer"
                          title={`Enviar Mensagem Interna a ${drv.name}`}
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-emerald-400" />
                        </button>

                        {isBlocked ? (
                          <button
                            onClick={() => handleRegisterRest(drv.id, drv.name)}
                            className="rounded bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white transition flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Registar Descanso 11h</span>
                          </button>
                        ) : (
                          <span className="text-emerald-400 text-[11px] font-bold">
                            ✓ {hoursLeft.toFixed(1)}h disponíveis hoje
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: ASSIDUIDADE & PONTO */}
        {activeTab === 'ASSIDUIDADE' && (
          <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Quick Check-in Form */}
            <div className="lg:col-span-4 rounded-xl border border-[#26333F] bg-[#182430] p-4 space-y-4 font-sans text-xs">
              <div className="border-b border-[#26333F] pb-2">
                <h3 className="font-bold text-white text-sm flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-[#9381FF]" />
                  Registar Picagem de Ponto Diário
                </h3>
                <p className="text-slate-400 text-[11px] mt-0.5">
                  Apuramento para controlo de presença e cálculo de folha.
                </p>
              </div>

              <form onSubmit={handleRecordAttendance} className="space-y-3">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Selecionar Motorista:</label>
                  <select
                    value={selectedDriver?.id || ''}
                    onChange={(e) => setSelectedDriver(drivers.find((d) => d.id === e.target.value) || null)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#9381FF] focus:outline-none"
                    required
                  >
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.licenseNumber})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-slate-300 font-bold block mb-1">Estado de Presença:</label>
                  <select
                    value={attendanceStatus}
                    onChange={(e) => setAttendanceStatus(e.target.value as any)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#9381FF] focus:outline-none"
                  >
                    <option value="PRESENTE">Presente (Em Serviço Local/Nacional)</option>
                    <option value="EM_VIAGEM">Em Viagem Internacional TIR</option>
                    <option value="DESCANSO_REGULAMENTAR">Descanso Regulamentar (Folga)</option>
                    <option value="FERIAS">Férias Aprovadas</option>
                    <option value="BAIXA_MEDICA">Baixa Médica / Licença</option>
                    <option value="FALTA_JUSTIFICADA">Falta Justificada</option>
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-slate-400 block mb-1 text-[10.5px]">Horas Normais:</label>
                    <input
                      type="number"
                      step="0.5"
                      value={workHours}
                      onChange={(e) => setWorkHours(Number(e.target.value))}
                      className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2 py-1.5 text-white font-mono text-center"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1 text-[10.5px]">Horas Extras:</label>
                    <input
                      type="number"
                      step="0.5"
                      value={overtimeHours}
                      onChange={(e) => setOvertimeHours(Number(e.target.value))}
                      className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2 py-1.5 text-amber-400 font-mono text-center font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1 text-[10.5px]">Horas Noturnas:</label>
                    <input
                      type="number"
                      step="0.5"
                      value={nightHours}
                      onChange={(e) => setNightHours(Number(e.target.value))}
                      className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2 py-1.5 text-purple-300 font-mono text-center"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-slate-300 font-bold block mb-1">Diária / Ajuda de Custo:</label>
                  <select
                    value={dailyAllowanceType}
                    onChange={(e) => setDailyAllowanceType(e.target.value as any)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                  >
                    <option value="NACIONAL">Diária Nacional (25.000 Kz)</option>
                    <option value="INTERNACIONAL_TIR">Diária Interprovincial / Longo Curso (45.000 Kz)</option>
                    <option value="NENHUMA">Sem Diária (Em Base / Oficina)</option>
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full rounded bg-[#9381FF] hover:bg-[#7D6AE6] py-2 text-white font-bold transition shadow-lg shadow-[#9381FF]/20 cursor-pointer"
                >
                  Registar Ponto &amp; Assiduidade
                </button>
              </form>
            </div>

            {/* Attendance Records Table */}
            <div className="lg:col-span-8 rounded-xl border border-[#26333F] bg-[#182430] p-4 font-mono text-xs overflow-x-auto space-y-3">
              <div className="flex justify-between items-center border-b border-[#26333F] pb-2">
                <span className="font-bold text-white uppercase text-[11px]">
                  Folha Diária de Ponto e Picagens ({attendances.length} registos)
                </span>
                <span className="text-slate-400 text-[11px]">Mês Corrente: Setembro 2026</span>
              </div>

              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#26333F] text-slate-400 text-[11px]">
                    <th className="p-2">Data</th>
                    <th className="p-2">Motorista</th>
                    <th className="p-2">Estado</th>
                    <th className="p-2 text-center">Normais</th>
                    <th className="p-2 text-center">Extras</th>
                    <th className="p-2 text-center">Noturnas</th>
                    <th className="p-2 text-right">Diária</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26333F]/50">
                  {attendances.map((att) => (
                    <tr key={att.id} className="hover:bg-[#131C24]/60">
                      <td className="p-2 text-slate-300">{att.date}</td>
                      <td className="p-2 font-bold text-white">{att.driverName}</td>
                      <td className="p-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            att.status === 'PRESENTE' || att.status === 'EM_VIAGEM'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-amber-500/20 text-amber-400'
                          }`}
                        >
                          {att.status}
                        </span>
                      </td>
                      <td className="p-2 text-center text-slate-300">{att.standardHours}h</td>
                      <td className="p-2 text-center font-bold text-amber-400">
                        {att.overtimeHours > 0 ? `+${att.overtimeHours}h` : '—'}
                      </td>
                      <td className="p-2 text-center text-purple-300">
                        {att.nightHours > 0 ? `${att.nightHours}h` : '—'}
                      </td>
                      <td className="p-2 text-right font-bold text-white">
                        {att.dailyAllowanceEur > 0 ? `${Math.round(att.dailyAllowanceEur).toLocaleString('pt-AO')} Kz` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: HORAS EXTRAS & BANCO DE HORAS */}
        {activeTab === 'HORAS_EXTRAS' && (
          <div className="mt-5 space-y-4 font-mono text-xs">
            <div className="rounded-lg border border-[#26333F] bg-[#182430] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-white text-sm">
                  Regime de Horas Extraordinárias &amp; Compensação
                </h3>
                <p className="text-slate-400 text-[11px] mt-0.5 font-sans">
                  Aplicável conforme Legislação Laboral e Acordo Coletivo de Trabalho em Angola.
                </p>
              </div>
              <div className="flex gap-2">
                <span className="rounded bg-amber-500/20 text-amber-300 px-3 py-1 font-bold">
                  Hora Extra: 150% do valor hora base
                </span>
                <span className="rounded bg-purple-500/20 text-purple-300 px-3 py-1 font-bold">
                  Trabalho Noturno: +25%
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {payrolls.map((p) => (
                <div key={p.id} className="rounded-xl border border-[#26333F] bg-[#182430] p-4 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <strong className="text-white text-sm font-sans block">{p.driverName}</strong>
                      <span className="text-[10px] text-slate-400">Período: {p.monthPeriod}</span>
                    </div>
                    <span className="text-amber-400 font-bold text-sm">
                      +{Math.round(p.overtimePay + p.nightBonus + p.allowanceTotal).toLocaleString('pt-AO')} Kz
                    </span>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-[#26333F] text-xs">
                    <div className="flex justify-between text-slate-300">
                      <span>Horas Normais (160h):</span>
                      <strong className="text-white">{Math.round(p.baseSalary).toLocaleString('pt-AO')} Kz</strong>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>Horas Extras ({p.overtimeHours}h a 150%):</span>
                      <strong className="text-amber-400">{Math.round(p.overtimePay).toLocaleString('pt-AO')} Kz</strong>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>Adicional Noturno ({p.nightHours}h a 25%):</span>
                      <strong className="text-purple-300">{Math.round(p.nightBonus).toLocaleString('pt-AO')} Kz</strong>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>Diárias &amp; Ajudas de Custo ({p.dailyAllowancesCount} dias):</span>
                      <strong className="text-sky-300">{Math.round(p.allowanceTotal).toLocaleString('pt-AO')} Kz</strong>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>Bónus Eco-driving (Score):</span>
                      <strong className="text-emerald-400">+{Math.round(p.ecoBonus).toLocaleString('pt-AO')} Kz</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: PROCESSAMENTO SALARIAL & FOLHA */}
        {activeTab === 'FOLHA_SALARIAL' && (
          <div className="mt-5 space-y-4 font-mono text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#26333F] bg-[#182430] p-4">
              <div>
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-emerald-400" />
                  Processamento Salarial Mensal — Mês de Referência 2026-09
                </h3>
                <p className="text-slate-400 text-[11px] mt-0.5 font-sans">
                  Total apurado incluindo impostos legais (Segurança Social 11% e Retenção na Fonte de IRS).
                </p>
              </div>

              <button
                onClick={handleProcessAllPayrolls}
                disabled={processingPayroll}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-white font-bold text-xs transition flex items-center gap-2 cursor-pointer shadow-lg shadow-emerald-950"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{processingPayroll ? 'A processar...' : 'Reprocessar Toda a Folha'}</span>
              </button>
            </div>

            <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4 overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#26333F] text-slate-400 text-[11px]">
                    <th className="p-3">Motorista</th>
                    <th className="p-3 text-right">Salário Base</th>
                    <th className="p-3 text-right">Extras &amp; Noturno</th>
                    <th className="p-3 text-right">Diárias TIR</th>
                    <th className="p-3 text-right">Total Bruto</th>
                    <th className="p-3 text-right text-rose-400">SS + IRS</th>
                    <th className="p-3 text-right text-emerald-400">Líquido a Pagar</th>
                    <th className="p-3 text-center">Recibo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26333F]">
                  {payrolls.map((pay) => (
                    <tr key={pay.id} className="hover:bg-[#131C24]/60 transition">
                      <td className="p-3 font-bold text-white">{pay.driverName}</td>
                      <td className="p-3 text-right text-slate-300">{Math.round(pay.baseSalary).toLocaleString('pt-AO')} Kz</td>
                      <td className="p-3 text-right text-amber-400 font-bold">
                        {Math.round(pay.overtimePay + pay.nightBonus).toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="p-3 text-right text-sky-300 font-bold">{Math.round(pay.allowanceTotal).toLocaleString('pt-AO')} Kz</td>
                      <td className="p-3 text-right font-bold text-white">{Math.round(pay.grossTotal).toLocaleString('pt-AO')} Kz</td>
                      <td className="p-3 text-right text-rose-400">
                        -{Math.round(pay.socialSecurityDiscount + pay.irsWithholding).toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="p-3 text-right font-extrabold text-emerald-400 text-sm">
                        {Math.round(pay.netSalary).toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="p-3 text-center">
                        <button
                          onClick={() => {
                            setSelectedPayroll(pay);
                            setShowPaySlipModal(true);
                          }}
                          className="rounded bg-[#0B1119] border border-[#26333F] hover:border-slate-400 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white transition flex items-center gap-1 mx-auto"
                        >
                          <FileText className="h-3.5 w-3.5 text-[#9381FF]" />
                          <span>Ver Recibo</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* SEGREGAÇÃO BANCÁRIA DE SALÁRIOS (REDUÇÃO DE COMISSÕES INTERBANCÁRIAS) */}
            <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#26333F] pb-3">
                <div>
                  <h4 className="text-white font-bold text-xs flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-sky-400" />
                    <span>Segregação de Ficheiros Salariais por Banco de Destino (Zero Comissões BNA)</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 font-sans mt-0.5">
                    Gera lotes de transferência direta intra-bancária para o Banco Angolano de Investimentos (BAI 0040), Banco Fomento Angola (BFA 0006) e Banco BIC (0055).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOrderLetterModal(true)}
                  className="rounded-lg bg-[#9381FF] hover:bg-[#7D6AE6] px-3.5 py-1.5 text-white font-bold text-xs transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-[#9381FF]/20"
                >
                  <FileText className="h-4 w-4" />
                  <span>✉️ Gerar Carta de Ordem Bancária</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const content = hrService.generateBaiBatch(payrolls);
                    downloadTextFile(`Ficheiro_BAI_Salarios_${new Date().toISOString().slice(0, 10)}.ps2`, content);
                    showToast('✓ Lote BAI (0040) gerado em formato PS2 para upload no Portal BAI Empresas!');
                  }}
                  className="rounded-lg border border-sky-500/40 bg-sky-950/20 hover:bg-sky-900/30 p-3 text-left transition cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-xs">📄 Exportar Lote BAI (0040)</span>
                    <Download className="h-3.5 w-3.5 text-sky-400" />
                  </div>
                  <p className="text-[10px] text-slate-400">Formato: PS2 / CNAB 240 Angola</p>
                  <span className="inline-block px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-mono">
                    Banco de Origem: 0040
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const content = hrService.generateBfaBatch(payrolls);
                    downloadTextFile(`Ficheiro_BFA_Salarios_${new Date().toISOString().slice(0, 10)}.txt`, content);
                    showToast('✓ Lote BFA (0006) gerado em formato TXT compatível com NetBFA Corporativo!');
                  }}
                  className="rounded-lg border border-amber-500/40 bg-amber-950/20 hover:bg-amber-900/30 p-3 text-left transition cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-xs">📄 Exportar Lote BFA (0006)</span>
                    <Download className="h-3.5 w-3.5 text-amber-400" />
                  </div>
                  <p className="text-[10px] text-slate-400">Formato: TXT / NetBFA Pagamentos</p>
                  <span className="inline-block px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-mono">
                    Banco de Origem: 0006
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const content = hrService.generateBicBatch(payrolls);
                    downloadTextFile(`Ficheiro_BIC_Salarios_${new Date().toISOString().slice(0, 10)}.csv`, content);
                    showToast('✓ Lote BIC / Keve (0055) gerado em formato CSV!');
                  }}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-950/20 hover:bg-emerald-900/30 p-3 text-left transition cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-xs">📄 Exportar Lote BIC (0055)</span>
                    <Download className="h-3.5 w-3.5 text-emerald-400" />
                  </div>
                  <p className="text-[10px] text-slate-400">Formato: CSV Delimitado por Vírgulas</p>
                  <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono">
                    Banco de Origem: 0055
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: SIMULADOR LGT ANGOLA (LEI 12/23: IRT GRUPO A & RESCISÃO / FECHO DE CONTAS) */}
        {activeTab === 'SIMULADOR_LGT' && (
          <div className="mt-5 space-y-6 font-mono text-xs">
            <div className="rounded-xl border border-emerald-500/40 bg-gradient-to-r from-[#131C24] to-[#182430] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold text-[10px] border border-emerald-500/30">
                  Legislação Laboral &amp; Tributária Oficial de Angola
                </span>
                <h3 className="text-white font-bold text-sm mt-1 flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-emerald-400" />
                  <span>Motor de Simulação: Lei Geral do Trabalho n.º 12/23 &amp; IRT Grupo A (AGT)</span>
                </h3>
                <p className="text-slate-400 text-[11px] font-sans mt-0.5">
                  Calculadora interativa dos escalões progressivos de IRT, deduções de INSS e simulação de cessação de contrato de trabalho.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded bg-[#0B1119] border border-[#26333F] text-slate-300 text-[11px]">
                  INSS: <strong>3% Trab</strong> / <strong>8% Patronal</strong>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 font-sans">
              {/* CARD 1: SIMULADOR SALARIAL PROGRESSIVO IRT LEI 12/23 */}
              {(() => {
                const inssTrab = Math.round(simBase * 0.03);
                const inssPatro = Math.round(simBase * 0.08);
                const coletavel = Math.max(0, (simBase + simExtras) - inssTrab);
                const irtVal = calculateAngolaIrtLei12_23(coletavel);
                const liquido = Math.round((simBase + simIsentos + simDiarias + simExtras) - inssTrab - irtVal);

                return (
                  <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-4 shadow-lg">
                    <div className="flex justify-between items-center border-b border-[#26333F] pb-3">
                      <div>
                        <h4 className="font-bold text-white text-sm flex items-center gap-2">
                          <DollarSign className="h-4 w-4 text-emerald-400" />
                          <span>Simulação de Salário Mensal &amp; Descontos</span>
                        </h4>
                        <span className="text-[10px] text-slate-400 font-mono">Tabela de Escalões AGT — Grupo A</span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold">
                        LGT 12/23
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="text-slate-400 block mb-1 font-bold text-[11px]">Salário Base (Kz):</label>
                        <input
                          type="number"
                          step="5000"
                          value={simBase}
                          onChange={(e) => setSimBase(Math.max(0, Number(e.target.value)))}
                          className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] p-2 text-white font-mono font-bold focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-slate-400 block mb-1 font-bold text-[11px]">Subsídios Isentos (Alim/Transp):</label>
                        <input
                          type="number"
                          step="5000"
                          value={simIsentos}
                          onChange={(e) => setSimIsentos(Math.max(0, Number(e.target.value)))}
                          className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] p-2 text-slate-300 font-mono focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-slate-400 block mb-1 font-bold text-[11px]">Diárias de Rota (Isentas):</label>
                        <input
                          type="number"
                          step="5000"
                          value={simDiarias}
                          onChange={(e) => setSimDiarias(Math.max(0, Number(e.target.value)))}
                          className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] p-2 text-sky-300 font-mono focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-slate-400 block mb-1 font-bold text-[11px]">Horas Extras / Prémios Tributáveis:</label>
                        <input
                          type="number"
                          step="5000"
                          value={simExtras}
                          onChange={(e) => setSimExtras(Math.max(0, Number(e.target.value)))}
                          className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] p-2 text-amber-400 font-mono focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#26333F] bg-[#0B1119] p-4 space-y-2 font-mono text-xs">
                      <div className="flex justify-between items-center text-slate-300">
                        <span>Rendimento Coletável IRT:</span>
                        <strong className="text-white text-sm">{coletavel.toLocaleString('pt-AO')} Kz</strong>
                      </div>
                      <div className="flex justify-between items-center text-rose-400">
                        <span>IRT Retido (Tabela Progressiva AGT):</span>
                        <strong>-{irtVal.toLocaleString('pt-AO')} Kz</strong>
                      </div>
                      <div className="flex justify-between items-center text-rose-400">
                        <span>INSS Trabalhador (3%):</span>
                        <strong>-{inssTrab.toLocaleString('pt-AO')} Kz</strong>
                      </div>
                      <div className="flex justify-between items-center text-sky-400 text-[11px]">
                        <span>INSS Patronal Empresa (8% - Custo da Empresa):</span>
                        <strong>+{inssPatro.toLocaleString('pt-AO')} Kz</strong>
                      </div>
                      <div className="border-t border-[#26333F] pt-2 flex justify-between items-center text-sm font-bold">
                        <span className="text-emerald-400">LÍQUIDO A RECEBER PELO MOTORISTA:</span>
                        <span className="text-emerald-400 text-lg">{liquido.toLocaleString('pt-AO')} Kz</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* CARD 2: SIMULADOR DE RESCISÃO E FECHO DE CONTAS (LGT 12/23) */}
              {(() => {
                const term = calculateTerminationLgt(rescBase, rescAnos, rescMotivo);

                return (
                  <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-4 shadow-lg">
                    <div className="flex justify-between items-center border-b border-[#26333F] pb-3">
                      <div>
                        <h4 className="font-bold text-white text-sm flex items-center gap-2">
                          <UserX className="h-4 w-4 text-rose-400" />
                          <span>Fecho de Contas / Rescisão Contratual</span>
                        </h4>
                        <span className="text-[10px] text-slate-400 font-mono">Cálculo de Indemnização e Direitos Adquiridos</span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-mono font-bold">
                        Art.º 236.º LGT
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="text-slate-400 block mb-1 font-bold text-[11px]">Motivo da Cessação:</label>
                        <select
                          value={rescMotivo}
                          onChange={(e) => setRescMotivo(e.target.value as any)}
                          className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] p-2 text-white font-sans text-xs focus:border-rose-500 focus:outline-none"
                        >
                          <option value="JUSTA_CAUSA">Justa Causa (Iniciativa da Empresa)</option>
                          <option value="DEMISSAO">Despedimento Voluntário (Demissão)</option>
                          <option value="ABANDONO">Abandono de Trabalho (Sem Justificação)</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-slate-400 block mb-1 font-bold text-[11px]">Anos de Serviço na NEXXUS:</label>
                        <input
                          type="number"
                          min="1"
                          max="40"
                          value={rescAnos}
                          onChange={(e) => setRescAnos(Math.max(1, Number(e.target.value)))}
                          className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] p-2 text-white font-mono text-center font-bold focus:border-rose-500 focus:outline-none"
                        />
                      </div>

                      <div className="col-span-2">
                        <label className="text-slate-400 block mb-1 font-bold text-[11px]">Salário Base de Referência (Kz):</label>
                        <input
                          type="number"
                          step="5000"
                          value={rescBase}
                          onChange={(e) => setRescBase(Math.max(50000, Number(e.target.value)))}
                          className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] p-2 text-white font-mono font-bold focus:border-rose-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#26333F] bg-[#0B1119] p-4 space-y-2 font-mono text-xs">
                      <div className="flex justify-between items-center text-slate-300">
                        <span>Férias Vencidas + Subs. Férias:</span>
                        <strong className="text-emerald-400">
                          {term.hasVacationRights ? `${(term.vacationPay + term.vacationBonus).toLocaleString('pt-AO')} Kz` : '0 Kz'}
                        </strong>
                      </div>
                      <div className="flex justify-between items-center text-slate-300">
                        <span>Proporcional Subsídio de Natal:</span>
                        <strong className={term.hasChristmasRights ? 'text-emerald-400' : 'text-slate-500'}>
                          {term.hasChristmasRights ? `${term.christmasBonus.toLocaleString('pt-AO')} Kz` : '0 Kz (Não Elegível)'}
                        </strong>
                      </div>
                      <div className="flex justify-between items-center text-slate-300">
                        <span>Indemnização Legal LGT 12/23:</span>
                        <strong className={term.severancePay > 0 ? 'text-rose-400' : 'text-slate-500'}>
                          {term.severanceExplanation}
                        </strong>
                      </div>
                      <div className="border-t border-[#26333F] pt-2 flex justify-between items-center text-sm font-bold">
                        <span className="text-white">TOTAL LÍQUIDO DE FECHO DE CONTAS:</span>
                        <span className="text-amber-400 text-lg">{term.totalSettlement.toLocaleString('pt-AO')} Kz</span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* TAB 6: REGISTO DE COLABORADORES & DIVISÃO DE ACESSO */}
        {activeTab === 'REGISTO_COLABORADORES' && (
          <div className="mt-5 space-y-5">
            {/* Header / Intro Card */}
            <div className="rounded-xl border border-purple-500/30 bg-gradient-to-r from-purple-950/30 via-[#131C24] to-[#131C24] p-5 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-purple-400 animate-pulse" />
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-purple-400">
                    Registo Central de Pessoal · RBAC NEXXUS &amp; Credenciação Soberana
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mt-1 flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-purple-400" />
                  Credenciamento de Funcionários &amp; Delimitação de Acesso ao Sistema
                </h3>
                <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                  O <strong>Diretor Geral</strong> credencia diretamente o pessoal de <strong>Recursos Humanos</strong> com ID e Palavra-passe própria (sem obrigatoriedade de e-mail corporativo). O RH atua com acesso estritamente circunscrito ao <strong>Módulo 12 (RH &amp; Pessoal)</strong> e procede à contratação dos motoristas e técnicos operacionais.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenHireRh}
                  className="rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-500 hover:to-indigo-500 text-white font-bold px-4 py-2.5 text-xs transition flex items-center gap-2 shadow-lg shadow-purple-950/50 cursor-pointer border border-purple-400/30"
                >
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  <span>+ Credenciar Técnico de RH</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenHireGeneral}
                  className="rounded-xl bg-[#182430] hover:bg-[#26333F] border border-[#26333F] text-slate-200 hover:text-white font-bold px-3.5 py-2.5 text-xs transition flex items-center gap-2 cursor-pointer"
                >
                  <UserPlus className="h-4 w-4 text-emerald-400" />
                  <span>+ Registar Outro Colaborador</span>
                </button>
              </div>
            </div>

            {/* Founder Mode Notice / Quick Switcher */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <strong className="text-white font-bold">
                      {employees.length === 1 ? '⚡ Modo Fundador Ativo (1 Colaborador Inicial)' : `Hierarquia de Credenciação NEXXUS (${employees.length} Colaboradores)`}
                    </strong>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-mono font-bold">
                      {employees.length === 1 ? '1 / 1 Fundador' : `${employees.length} Utilizadores Ativos`}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-300 mt-0.5 leading-relaxed">
                    {employees.length === 1
                      ? 'Neste momento existe apenas o Diretor Geral (Eliseu Makai · NX-001). Utilize "+ Credenciar Técnico de RH" para contratar o responsável de RH com ID e Palavra-passe própria.'
                      : 'O Diretor Geral contratou o RH, que por sua vez credenciou a equipa operacional com acessos segregados por módulo.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={handleResetToFounderMode}
                  title="Repor apenas o Director Geral como único colaborador do sistema"
                  className="px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-950/40 text-amber-200 hover:bg-amber-900/50 hover:text-white transition font-mono text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Repor Modo Fundador (1 Pessoa)</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadDemoStaff}
                  title="Carregar equipa completa de demonstração (Motoristas, RH, Comercial, Operações)"
                  className="px-3 py-1.5 rounded-lg border border-[#26333F] bg-[#182430] text-slate-300 hover:text-white hover:bg-[#26333F] transition font-mono text-[11px] cursor-pointer"
                >
                  Carregar Preset Demo
                </button>
              </div>
            </div>

            {/* Area Distribution Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5 space-y-1">
                <div className="flex items-center justify-between text-emerald-400">
                  <span className="text-[10px] font-bold uppercase">Motoristas</span>
                  <Truck className="h-4 w-4" />
                </div>
                <strong className="text-xl text-white block">
                  {employees.filter((e) => e.role === 'motorista').length}
                </strong>
                <span className="text-[10px] text-emerald-300 block">
                  Acesso Restrito: App Motorista
                </span>
              </div>

              <div className="rounded-xl border border-purple-500/30 bg-purple-950/20 p-3.5 space-y-1">
                <div className="flex items-center justify-between text-purple-400">
                  <span className="text-[10px] font-bold uppercase">Recursos Humanos</span>
                  <Users className="h-4 w-4" />
                </div>
                <strong className="text-xl text-white block">
                  {employees.filter((e) => e.role === 'rh').length}
                </strong>
                <span className="text-[10px] text-purple-300 block">
                  Acesso Restrito: Módulo 12 (RH)
                </span>
              </div>

              <div className="rounded-xl border border-blue-500/30 bg-blue-950/20 p-3.5 space-y-1">
                <div className="flex items-center justify-between text-blue-400">
                  <span className="text-[10px] font-bold uppercase">Comercial &amp; Vendas</span>
                  <DollarSign className="h-4 w-4" />
                </div>
                <strong className="text-xl text-white block">
                  {employees.filter((e) => e.role === 'comercial').length}
                </strong>
                <span className="text-[10px] text-blue-300 block">
                  Acesso: Comercial &amp; AGT
                </span>
              </div>

              <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-3.5 space-y-1">
                <div className="flex items-center justify-between text-sky-400">
                  <span className="text-[10px] font-bold uppercase">Operações &amp; Tráfego</span>
                  <Briefcase className="h-4 w-4" />
                </div>
                <strong className="text-xl text-white block">
                  {employees.filter((e) => e.role === 'operacoes' || e.role === 'chefe_oficina').length}
                </strong>
                <span className="text-[10px] text-sky-300 block">
                  Acesso: Tráfego, Frota &amp; GPS
                </span>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5 space-y-1">
                <div className="flex items-center justify-between text-amber-400">
                  <span className="text-[10px] font-bold uppercase">Direção Geral</span>
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <strong className="text-xl text-white block">
                  {employees.filter((e) => e.role === 'diretor_geral' || e.role === 'administrador').length}
                </strong>
                <span className="text-[10px] text-amber-300 block">
                  Acesso Soberano: 100% ERP
                </span>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="rounded-xl border border-[#26333F] bg-[#182430] p-3.5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={employeeSearchQuery}
                    onChange={(e) => setEmployeeSearchQuery(e.target.value)}
                    placeholder="Pesquisar por ID, Nome, Cargo..."
                    className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-purple-500 focus:outline-none font-sans"
                  />
                </div>

                {/* Filtro por Estatuto de Acesso ao Sistema */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setFilterAccessType('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer transition shrink-0 ${
                      filterAccessType === 'all'
                        ? 'bg-purple-600 text-white shadow'
                        : 'bg-[#0B1119] border border-[#26333F] text-slate-400 hover:text-white'
                    }`}
                  >
                    Todos ({employees.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterAccessType('with_access')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer transition shrink-0 flex items-center gap-1 ${
                      filterAccessType === 'with_access'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'bg-[#0B1119] border border-[#26333F] text-slate-400 hover:text-emerald-300'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                    <span>Com Acesso ({employees.filter((e) => e.hasSystemAccess !== false).length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterAccessType('no_access')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer transition shrink-0 flex items-center gap-1 ${
                      filterAccessType === 'no_access'
                        ? 'bg-amber-600 text-white shadow'
                        : 'bg-[#0B1119] border border-[#26333F] text-slate-400 hover:text-amber-300'
                    }`}
                  >
                    <UserX className="h-3 w-3" />
                    <span>Apenas Registo RH ({employees.filter((e) => e.hasSystemAccess === false).length})</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono text-slate-400 justify-between lg:justify-end">
                <span>{employees.filter((e) => e.hasSystemAccess !== false).length} com login ERP</span>
                <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 text-[10px] font-bold">
                  2 Pontos: Nº ID + Código Único
                </span>
              </div>
            </div>

            {/* Collaborators List Table */}
            <div className="rounded-xl border border-[#26333F] bg-[#131C24] overflow-hidden shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-sans">
                  <thead className="border-b border-[#26333F] bg-[#182430] font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">1º Ponto: Nº / ID</th>
                      <th className="px-4 py-3">Colaborador</th>
                      <th className="px-4 py-3">2º Ponto: Palavra-passe / Código</th>
                      <th className="px-4 py-3">Estatuto &amp; Nível de Acesso</th>
                      <th className="px-4 py-3">Módulos Autorizados</th>
                      <th className="px-4 py-3">Credenciado Por</th>
                      <th className="px-4 py-3">Salário Base (Kz)</th>
                      <th className="px-4 py-3 text-right">Gestão &amp; Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#26333F]/60 text-slate-300">
                    {employees
                      .filter((e) => {
                        if (filterAccessType === 'with_access' && e.hasSystemAccess === false) return false;
                        if (filterAccessType === 'no_access' && e.hasSystemAccess !== false) return false;
                        if (!employeeSearchQuery.trim()) return true;
                        const q = employeeSearchQuery.toLowerCase();
                        return (
                          e.name.toLowerCase().includes(q) ||
                          (e.employeeNumber && e.employeeNumber.toLowerCase().includes(q)) ||
                          e.roleTitle.toLowerCase().includes(q) ||
                          e.department.toLowerCase().includes(q) ||
                          e.email.toLowerCase().includes(q) ||
                          (e.hiredBy && e.hiredBy.toLowerCase().includes(q))
                        );
                      })
                      .map((emp) => {
                        const isCopied = copiedId === emp.employeeNumber;
                        const isPinRevealed = !!revealedPins[emp.id];
                        const hasAccess = emp.hasSystemAccess !== false;

                        return (
                          <tr key={emp.id} className="hover:bg-[#182430]/60 transition">
                            {/* 1º Ponto: Número de Funcionário */}
                            <td className="px-4 py-3 font-mono">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2.5 py-1 rounded-lg border font-bold text-xs tracking-wider ${
                                    hasAccess
                                      ? 'bg-[#0B1119] border-[#26333F] text-white'
                                      : 'bg-amber-950/20 border-amber-500/40 text-amber-200'
                                  }`}
                                >
                                  {emp.employeeNumber || emp.id}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyId(emp.employeeNumber || emp.id)}
                                  title="Copiar ID de Acesso / Registo"
                                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#26333F] transition cursor-pointer"
                                >
                                  {isCopied ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                              <span className="text-[10px] text-slate-500 block mt-0.5 font-sans">
                                {emp.role === 'diretor_geral'
                                  ? 'Fundador Soberano'
                                  : hasAccess
                                  ? '1º Ponto de Acesso'
                                  : 'Ficha de Pessoal (Sem Login)'}
                              </span>
                            </td>

                            {/* Colaborador */}
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div
                                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono font-bold text-xs border ${
                                    !hasAccess
                                      ? 'bg-slate-800/80 text-slate-400 border-slate-700'
                                      : emp.role === 'motorista'
                                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/30'
                                      : emp.role === 'rh'
                                      ? 'bg-purple-950/60 text-purple-300 border-purple-500/30'
                                      : emp.role === 'comercial'
                                      ? 'bg-blue-950/60 text-blue-300 border-blue-500/30'
                                      : emp.role === 'operacoes'
                                      ? 'bg-sky-950/60 text-sky-300 border-sky-500/30'
                                      : 'bg-amber-950/60 text-amber-300 border-amber-500/30'
                                  }`}
                                >
                                  {emp.avatarInitials}
                                </div>
                                <div>
                                  <strong className="text-white font-medium block">{emp.name}</strong>
                                  <span className="text-[11px] text-slate-400 block">{emp.roleTitle}</span>
                                  <span className="text-[10px] text-slate-500 font-mono block">
                                    {emp.department} · {emp.email && !emp.email.includes('@nexxus.ao') ? emp.email : `${emp.employeeNumber || emp.id}`}
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* 2º Ponto: Palavra-passe / Código Único */}
                            <td className="px-4 py-3 font-mono">
                              {hasAccess ? (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs px-2 py-0.5 rounded bg-[#0B1119] border border-[#26333F] text-slate-200 font-bold tracking-wider">
                                      {isPinRevealed ? (emp.pin || '123456') : '••••••••'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePinVisibility(emp.id)}
                                      title={isPinRevealed ? 'Ocultar Palavra-passe' : 'Revelar Palavra-passe'}
                                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#26333F] transition cursor-pointer"
                                    >
                                      {isPinRevealed ? (
                                        <EyeOff className="h-3.5 w-3.5 text-amber-400" />
                                      ) : (
                                        <Eye className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                    {isRhOperator && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenResetPinModal(emp)}
                                        title="Restaurar Palavra-passe / Código Único (Apenas RH)"
                                        className="p-1 rounded text-slate-400 hover:text-purple-300 hover:bg-[#26333F] transition cursor-pointer"
                                      >
                                        <Key className="h-3.5 w-3.5 text-purple-400" />
                                      </button>
                                    )}
                                  </div>
                                  {emp.mustChangePassword && (
                                    <span className="text-[9.5px] text-amber-400 block font-sans">
                                      Troca no 1º login
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <span className="text-[11px] text-slate-400 italic block font-sans">
                                    Sem credencial de login
                                  </span>
                                  {isRhOperator ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenResetPinModal(emp)}
                                      className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/60 cursor-pointer"
                                    >
                                      <Key className="h-3 w-3" />
                                      <span>+ Atribuir Senha &amp; Acesso</span>
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-slate-500 font-sans">
                                      Apenas RH pode atribuir
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* Estatuto & Permissão de Acesso */}
                            <td className="px-4 py-3 max-w-xs">
                              {hasAccess ? (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold border ${
                                        emp.accessLevel === 'pleno' || emp.role === 'diretor_geral'
                                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                      }`}
                                    >
                                      {emp.accessLevel === 'pleno' || emp.role === 'diretor_geral'
                                        ? 'Acesso Pleno'
                                        : 'Acesso Parcial'}
                                    </span>
                                    <span className="font-bold text-white text-xs truncate">
                                      {emp.scopeLabel}
                                    </span>
                                  </div>
                                  <p className="text-[10.5px] text-slate-400 leading-tight">
                                    {emp.role === 'motorista' &&
                                      '🔒 Acesso restrito à App do Motorista (Módulo 5).'}
                                    {emp.role === 'rh' &&
                                      '🔒 Acesso restrito ao Módulo 12 (Recursos Humanos, Salários IRT e LGT).'}
                                    {emp.role === 'comercial' &&
                                      '🔒 Acesso restrito aos Módulos 1, 2, 3 (Comercial & Faturação AGT).'}
                                    {emp.role === 'operacoes' &&
                                      '🔒 Acesso restrito a Tráfego, Frota, CMMS e Telemetria.'}
                                    {emp.role === 'chefe_oficina' &&
                                      '🔒 Acesso restrito a Frota, Oficina Mecânica e Pneus.'}
                                    {(emp.role === 'diretor_geral' || emp.role === 'administrador') &&
                                      '👑 Acesso Soberano Total aos 15 módulos do sistema.'}
                                  </p>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-mono font-bold flex items-center gap-1">
                                      <UserX className="h-3 w-3" />
                                      <span>Apenas Registo RH</span>
                                    </span>
                                  </div>
                                  <p className="text-[10.5px] text-slate-400 leading-tight">
                                    Colaborador sem acesso ao sistema ERP. Ficha de pessoal, medicina no trabalho e folha salarial IRT 12/23.
                                  </p>
                                </div>
                              )}
                            </td>

                            {/* Módulos Autorizados */}
                            <td className="px-4 py-3">
                              {hasAccess ? (
                                <div className="flex flex-wrap gap-1 max-w-xs">
                                  {emp.allowedModules.includes('*') ? (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[10px] font-mono font-bold">
                                      Todos (15 Módulos)
                                    </span>
                                  ) : emp.allowedModules.length === 0 ? (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-500 text-[10px] font-mono">
                                      Nenhum
                                    </span>
                                  ) : (
                                    emp.allowedModules.map((m) => (
                                      <span
                                        key={m}
                                        className="px-1.5 py-0.5 rounded bg-[#0B1119] border border-[#26333F] text-slate-300 text-[10px] font-mono"
                                      >
                                        {m}
                                      </span>
                                    ))
                                  )}
                                </div>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700 text-slate-400 text-[10px] font-mono">
                                  0 Módulos (Sem Login)
                                </span>
                              )}
                            </td>

                            {/* Credenciado Por (Auditoria) */}
                            <td className="px-4 py-3">
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 text-[11px] text-amber-300 font-medium">
                                  <ShieldCheck className="h-3 w-3 text-amber-400 shrink-0" />
                                  <span>
                                    {emp.credentialAssignedBy ||
                                      emp.hiredBy ||
                                      (emp.role === 'diretor_geral'
                                        ? 'Fundador Soberano'
                                        : 'Gabinete de RH')}
                                  </span>
                                </span>
                                <span className="text-[10px] text-slate-500 block font-mono">
                                  {emp.credentialAssignedAt
                                    ? new Date(emp.credentialAssignedAt).toLocaleDateString('pt-AO')
                                    : emp.hiredAt
                                    ? new Date(emp.hiredAt).toLocaleDateString('pt-AO')
                                    : 'Admissão Inicial'}
                                </span>
                              </div>
                            </td>

                            {/* Salário Base */}
                            <td className="px-4 py-3 font-mono font-bold text-white">
                              {(emp.baseSalary || 450000).toLocaleString('pt-AO')} Kz
                            </td>

                            {/* Gestão & Ações */}
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedDossierEmployee(emp)}
                                  title={`Abrir Dossiê Individual & Conformidade LGT de ${emp.name}`}
                                  className="p-1.5 rounded bg-sky-950/40 hover:bg-sky-800/40 border border-sky-500/30 text-sky-300 transition cursor-pointer flex items-center gap-1 text-[11px]"
                                >
                                  <FolderGit2 className="h-3.5 w-3.5" />
                                  <span className="hidden xl:inline">Dossiê</span>
                                </button>

                                {hasAccess ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenResetPinModal(emp)}
                                      title={
                                        isRhOperator
                                          ? `Restaurar Palavra-passe / Código Único de ${emp.name}`
                                          : 'Apenas Técnicos de RH ou Diretor Geral podem restaurar palavras-passe'
                                      }
                                      disabled={!isRhOperator}
                                      className={`p-1.5 rounded border transition flex items-center gap-1 text-[11px] ${
                                        isRhOperator
                                          ? 'bg-purple-950/40 hover:bg-purple-800/40 border-purple-500/30 text-purple-300 cursor-pointer'
                                          : 'bg-slate-800/40 border-slate-700 text-slate-500 cursor-not-allowed'
                                      }`}
                                    >
                                      <Key className="h-3.5 w-3.5" />
                                      <span className="hidden xl:inline">Restaurar Senha</span>
                                    </button>

                                    {isRhOperator && emp.role !== 'diretor_geral' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (confirm(`Tem a certeza que deseja revogar o acesso ao sistema de ${emp.name}? O colaborador passará a ser mantido apenas para registo administrativo de RH.`)) {
                                            handleToggleAccess(emp, false);
                                          }
                                        }}
                                        title="Revogar Acesso ao Sistema (Tornar apenas Registo RH)"
                                        className="p-1.5 rounded bg-rose-950/30 hover:bg-rose-900/40 border border-rose-500/30 text-rose-300 transition cursor-pointer flex items-center gap-1 text-[11px]"
                                      >
                                        <UserMinus className="h-3.5 w-3.5" />
                                        <span className="hidden xl:inline">Revogar</span>
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  isRhOperator && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenResetPinModal(emp)}
                                      title={`Atribuir Palavra-passe e Conceder Acesso ao Sistema a ${emp.name}`}
                                      className="p-1.5 rounded bg-emerald-950/40 hover:bg-emerald-800/40 border border-emerald-500/30 text-emerald-300 transition cursor-pointer flex items-center gap-1 text-[11px]"
                                    >
                                      <Key className="h-3.5 w-3.5" />
                                      <span className="hidden xl:inline">Atribuir Senha</span>
                                    </button>
                                  )
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    window.dispatchEvent(
                                      new CustomEvent('nexxus-open-messenger', {
                                        detail: {
                                          recipientId: emp.id,
                                          contextRef: {
                                            type: 'rh',
                                            id: emp.employeeNumber || emp.id,
                                            label: `Colaborador: ${emp.name} (${emp.roleTitle})`,
                                          },
                                        },
                                      })
                                    );
                                  }}
                                  title={`Enviar Mensagem Direta a ${emp.name}`}
                                  className="p-1.5 rounded bg-emerald-950/40 hover:bg-emerald-800/40 border border-emerald-500/30 text-emerald-300 transition cursor-pointer flex items-center gap-1 text-[11px]"
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  <span className="hidden xl:inline">Mensagem</span>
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
          </div>
        )}

        {/* TAB 7: GESTÃO DE FÉRIAS & SUBSÍDIOS (LGT 12/23) */}
        {activeTab === 'GESTAO_FERIAS' && (
          <div className="mt-5">
            <VacationManagementTab
              vacations={vacations}
              employees={employees}
              onRefresh={refreshExtendedHrData}
              showToast={showToast}
            />
          </div>
        )}

        {/* TAB 8: DOSSIÊ DO COLABORADOR, MEDICINA NO TRABALHO & AÇÃO DISCIPLINAR */}
        {activeTab === 'DOSSIE_E_MEDICINA' && (
          <div className="mt-5">
            <DossierAndMedicineTab
              employees={employees}
              medicalRecords={medicalRecords}
              disciplinaryActions={disciplinaryActions}
              onRefresh={refreshExtendedHrData}
              onOpenEmployeeDossier={(emp) => setSelectedDossierEmployee(emp)}
              showToast={showToast}
            />
          </div>
        )}
      </div>

      {/* MODAL 3: CARTA DE ORDEM BANCÁRIA TIMBRADA NEXXUS */}
      {showOrderLetterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-5 font-sans text-xs">
            <div className="flex justify-between items-center border-b border-[#26333F] pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold text-sky-400 uppercase tracking-widest">
                  DOCUMENTO CORPORATIVO OFICIAL
                </span>
                <h3 className="text-base font-bold text-white flex items-center gap-2 mt-0.5">
                  <CreditCard className="h-5 w-5 text-sky-400" />
                  Carta de Ordem de Transferência de Salários em Lote
                </h3>
              </div>
              <button onClick={() => setShowOrderLetterModal(false)} className="text-slate-400 hover:text-white text-base">
                ✕
              </button>
            </div>

            {/* Timbre da Carta */}
            <div
              id="official-bank-order-letter"
              className="printable-document rounded-lg border border-slate-300 bg-white text-slate-900 p-6 font-mono text-[11px] leading-relaxed space-y-3"
            >
              <div className="border-b border-slate-300 pb-3 flex justify-between items-start">
                <div>
                  <strong className="text-slate-900 text-xs block">NEXXUS — LOGÍSTICA &amp; TRANSPORTE RODOVIÁRIO, S.A.</strong>
                  <span className="text-slate-600">NIF: 5417088921 · Registo Comercial de Luanda n.º 4892-22</span><br />
                  <span className="text-slate-600">Sede: Polo Industrial de Viana, Km 25, Luanda — Angola</span>
                </div>
                <div className="text-right text-[10px] text-slate-500">
                  <span>Data: {new Date().toLocaleDateString('pt-AO')}</span><br />
                  <span>Ref: NEX/RH-ORD/{new Date().getFullYear()}/09</span>
                </div>
              </div>

              <div>
                <strong className="text-slate-900">Ao Exmo. Senhor Gerente da Agência Corporate,</strong><br />
                <span className="text-slate-700">Banco Angolano de Investimentos (BAI) / Banco Fomento Angola (BFA) / Banco BIC</span><br />
                <span className="text-slate-700">Luanda — República de Angola</span>
              </div>

              <p className="font-sans text-xs text-slate-800">
                <strong>Assunto:</strong> Ordem Irrevogável de Transferência em Lote para Pagamento de Vencimentos do Mês de Setembro de 2026.
              </p>

              <p className="text-slate-700 font-sans text-xs">
                Vimos por este meio solicitar o débito da nossa conta corrente corporativa <strong>AO06.0040.0000.9876.5432.1010.1</strong> e o respetivo crédito nas contas individuais dos colaboradores conforme ficheiro em anexo:
              </p>

              <div className="border border-slate-300 rounded bg-slate-50 p-3 text-xs space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>Total de Colaboradores Processados:</span>
                  <strong className="text-slate-900">{payrolls.length} Motoristas</strong>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Montante Total Líquido a Transferir:</span>
                  <strong className="text-emerald-700 text-sm">
                    {payrolls.reduce((acc, p) => acc + p.netSalary, 0).toLocaleString('pt-AO')} Kz
                  </strong>
                </div>
              </div>

              {/* Assinaturas */}
              <div className="grid grid-cols-2 gap-6 pt-6 text-center text-xs font-sans text-slate-700">
                <div className="border-t border-slate-400 pt-2">
                  <strong className="text-slate-900 block">Eliseu Makai</strong>
                  <span className="text-[10px] text-slate-500">Diretor Geral · NEXXUS S.A.</span>
                </div>
                <div className="border-t border-slate-400 pt-2">
                  <strong className="text-slate-900 block">Direção Financeira &amp; RH</strong>
                  <span className="text-[10px] text-slate-500">Pelouro de Tesouraria &amp; Compliance</span>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowOrderLetterModal(false)}
                className="flex-1 rounded-lg bg-[#182430] border border-[#26333F] py-2 text-slate-300 hover:text-white transition cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  printElement('official-bank-order-letter', {
                    title: 'Carta_Ordem_Bancaria_NEXXUS',
                    documentType: 'order_letter',
                  });
                  showToast('✓ A preparar impressão da Carta de Ordem Bancária...');
                }}
                className="flex-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2 text-white font-bold transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950 cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir Carta</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  showToast('A gerar e descarregar PDF da Carta de Ordem...');
                  const ok = await downloadDocumentPdf('official-bank-order-letter', {
                    title: 'Carta_Ordem_Bancaria_NEXXUS',
                    documentType: 'order_letter',
                  });
                  if (ok) showToast('✓ PDF da Carta de Ordem descarregado com sucesso!');
                }}
                className="flex-1 rounded-lg bg-[#192736] hover:bg-[#25394E] border border-emerald-500/40 py-2 text-emerald-200 hover:text-white font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="h-4 w-4 text-emerald-400" />
                <span>Descarregar PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: REGISTO / CREDENCIAÇÃO DE COLABORADOR */}
      {(showAddDriverModal || showAddEmployeeModal) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl border border-purple-500/40 bg-[#131C24] p-6 shadow-2xl space-y-4 font-sans text-xs my-8">
            <div className="flex justify-between items-start border-b border-[#26333F] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-purple-400" />
                  <span className="text-[10px] font-mono font-bold text-purple-400 uppercase tracking-widest">
                    {isHiringRhMode ? 'Credenciação Soberana pela Direção Geral' : 'Módulo 12 · Gestão Central de Pessoal & Acessos'}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white flex items-center gap-2 mt-1">
                  {isHiringRhMode ? (
                    <>
                      <Sparkles className="h-5 w-5 text-amber-300" />
                      <span>Contratar &amp; Credenciar Técnico de Recursos Humanos</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-5 w-5 text-purple-400" />
                      <span>Registar Novo Colaborador</span>
                    </>
                  )}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {isHiringRhMode
                    ? 'Atribuição de credencial de entrada com ID (ex: RH-001) e Palavra-passe própria. O acesso fica delimitado ao Módulo 12 (RH & Pessoal).'
                    : 'Atribua o Número de Funcionário (ID de Acesso) e vincule o perfil estrito às permissões do sistema.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddDriverModal(false);
                  setShowAddEmployeeModal(false);
                  setIsHiringRhMode(false);
                }}
                className="text-slate-400 hover:text-white text-lg p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Aviso especial de credenciação RH */}
            {isHiringRhMode && (
              <div className="rounded-xl border border-purple-500/40 bg-purple-950/30 p-3.5 space-y-1.5 font-sans">
                <div className="flex items-center gap-2 text-purple-300 font-bold text-xs">
                  <ShieldCheck className="h-4 w-4 text-purple-400 shrink-0" />
                  <span>Diretiva de Uniformidade na Contratação do RH:</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  ✓ <strong>Identificação de Login:</strong> O técnico acede com o <strong>ID de Funcionário</strong> e uma <strong>Palavra-passe individual</strong>.<br />
                  ✓ <strong>Sem Exigência de E-mail:</strong> Não é obrigatório possuir e-mail corporativo para autenticação.<br />
                  ✓ <strong>Acesso Delimitado:</strong> O técnico de RH tem acesso <strong>exclusivo ao Módulo 12</strong> (Recursos Humanos, Faltas, Processamento Salarial IRT 12/23 e LGT). Não acede à Direção Geral nem ao Tráfego Operacional.
                </p>
              </div>
            )}

            <form onSubmit={handleCreateEmployee} className="space-y-4">
              {/* 1. Escolha de Estatuto de Acesso ao Sistema & Política de Segurança */}
              <div className="rounded-xl border border-[#26333F] bg-[#0E141D] p-3.5 space-y-2.5">
                <label className="text-slate-200 block font-bold text-xs flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Key className="h-4 w-4 text-amber-400" />
                    <span>1. Estatuto de Acesso ao Sistema &amp; Política de Segurança:</span>
                  </span>
                  <span className="text-[10px] font-mono text-purple-300 bg-purple-950/40 px-2 py-0.5 rounded border border-purple-500/30">
                    Apenas Gestor de RH / Diretor
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNewEmpHasSystemAccess(true);
                      if (newEmpAccessLevel === 'sem_acesso') setNewEmpAccessLevel('parcial');
                      if (!newEmpPin) setNewEmpPin(employeeService.generateUniqueSecureCode(newEmpRoleKey, newEmpNumber));
                    }}
                    className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                      newEmpHasSystemAccess
                        ? 'bg-gradient-to-br from-emerald-950/40 to-[#142328] border-emerald-500/80 text-white shadow ring-1 ring-emerald-500/50'
                        : 'bg-[#131B24] border-[#222E3B] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div
                      className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                        newEmpHasSystemAccess
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      <Key className="h-4 w-4" />
                    </div>
                    <div>
                      <strong className="text-xs block font-bold text-white flex items-center gap-1.5">
                        <span>Com Acesso ao Sistema ERP</span>
                        {newEmpHasSystemAccess && (
                          <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-mono font-bold">
                            Ativo
                          </span>
                        )}
                      </strong>
                      <p className="text-[10.5px] text-slate-300 mt-1 leading-snug">
                        Terá credenciais de entrada com <strong>2 Pontos de Acesso</strong>: Número de Funcionário + Código Único / Palavra-passe individual criada unicamente para ele.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewEmpHasSystemAccess(false);
                      setNewEmpAccessLevel('sem_acesso');
                    }}
                    className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                      !newEmpHasSystemAccess
                        ? 'bg-gradient-to-br from-amber-950/30 to-[#221A14] border-amber-500/80 text-white shadow ring-1 ring-amber-500/50'
                        : 'bg-[#131B24] border-[#222E3B] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div
                      className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                        !newEmpHasSystemAccess
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      <UserX className="h-4 w-4" />
                    </div>
                    <div>
                      <strong className="text-xs block font-bold text-white flex items-center gap-1.5">
                        <span>Apenas Registo RH (Sem Acesso)</span>
                        {!newEmpHasSystemAccess && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] font-mono font-bold">
                            Sem Login
                          </span>
                        )}
                      </strong>
                      <p className="text-[10.5px] text-slate-300 mt-1 leading-snug">
                        Cadastrado apenas para arquivo de pessoal, medicina no trabalho, assiduidade manual e folha salarial IRT 12/23. <strong>Não terá palavra-passe nem login informático.</strong>
                      </p>
                    </div>
                  </button>
                </div>

                {/* Sub-opções de Nível se tiver Acesso ao Sistema */}
                {newEmpHasSystemAccess && (
                  <div className="pt-2 border-t border-[#1F2937] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                      <Lock className="h-3.5 w-3.5 text-purple-400" />
                      <span>Nível de Acesso no ERP:</span>
                    </span>
                    <div className="flex gap-2 font-mono text-[11px]">
                      <button
                        type="button"
                        onClick={() => setNewEmpAccessLevel('parcial')}
                        className={`px-2.5 py-1 rounded-lg border cursor-pointer font-bold transition ${
                          newEmpAccessLevel === 'parcial'
                            ? 'bg-purple-950/60 border-purple-500 text-purple-200 shadow'
                            : 'bg-[#131C24] border-[#26333F] text-slate-400 hover:text-white'
                        }`}
                      >
                        ✓ Acesso Parcial (Apenas Posto de Trabalho)
                      </button>
                      {(currentUser?.role === 'diretor_geral' || currentUser?.role === 'administrador') && (
                        <button
                          type="button"
                          onClick={() => setNewEmpAccessLevel('pleno')}
                          className={`px-2.5 py-1 rounded-lg border cursor-pointer font-bold transition ${
                            newEmpAccessLevel === 'pleno'
                              ? 'bg-amber-950/60 border-amber-500 text-amber-200 shadow'
                              : 'bg-[#131C24] border-[#26333F] text-slate-400 hover:text-white'
                          }`}
                        >
                          👑 Acesso Pleno (15 Módulos)
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Seleção da Área / Departamento */}
              <div>
                <label className="text-slate-300 block mb-1.5 font-bold text-[11px] flex items-center justify-between">
                  <span>2. Selecionar Área / Departamento do Colaborador:</span>
                  <span className="text-purple-400 font-mono text-[10px]">Define a limitação de acesso</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { key: 'motorista', label: 'Motoristas', icon: Truck, color: 'border-emerald-500/40 text-emerald-300' },
                    { key: 'rh', label: 'Recursos Humanos', icon: Users, color: 'border-purple-500/40 text-purple-300' },
                    { key: 'comercial', label: 'Comercial & Vendas', icon: DollarSign, color: 'border-blue-500/40 text-blue-300' },
                    { key: 'operacoes', label: 'Operações / Tráfego', icon: Briefcase, color: 'border-sky-500/40 text-sky-300' },
                    { key: 'chefe_oficina', label: 'Oficina / Mecânica', icon: ShieldCheck, color: 'border-cyan-500/40 text-cyan-300' },
                    ...(currentUser?.role === 'diretor_geral' || currentUser?.role === 'administrador'
                      ? [{ key: 'diretor_geral', label: 'Direção Geral', icon: ShieldCheck, color: 'border-amber-500/40 text-amber-300' }]
                      : []),
                  ].map((dept) => {
                    const isSelected = newEmpRoleKey === dept.key;
                    const Icon = dept.icon;
                    return (
                      <button
                        key={dept.key}
                        type="button"
                        onClick={() => handleDepartmentChange(dept.key)}
                        className={`p-2.5 rounded-xl border text-left transition flex items-center gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-purple-600/20 border-purple-500 text-white shadow ring-1 ring-purple-500'
                            : 'bg-[#182430] border-[#26333F] text-slate-400 hover:text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${isSelected ? 'text-purple-400' : 'text-slate-500'}`} />
                        <span className="font-bold text-xs">{dept.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Informação Principal e Número de Funcionário */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-slate-300 block mb-1 font-bold text-[11px]">
                    Nome Completo do Colaborador:
                  </label>
                  <input
                    type="text"
                    value={newEmpName}
                    onChange={(e) => setNewEmpName(e.target.value)}
                    placeholder={newEmpRoleKey === 'rh' ? 'Ex: Paula Cristina Santos (Técnica de RH)' : 'Ex: João Baptista da Silva'}
                    className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-purple-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="text-purple-300 block mb-1 font-bold text-[11px] flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Key className="h-3.5 w-3.5 text-purple-400" />
                      <span>{newEmpHasSystemAccess ? '1º Ponto: Número / ID de Acesso:' : '1º Ponto: Nº Registo de Pessoal:'}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{newEmpHasSystemAccess ? 'Login' : 'Arquivo RH'}</span>
                  </label>
                  <input
                    type="text"
                    value={newEmpNumber}
                    onChange={(e) => setNewEmpNumber(e.target.value.toUpperCase())}
                    placeholder="Ex: RH-001 ou MOT-001"
                    className="w-full rounded-lg border-2 border-purple-500/50 bg-[#0B1119] px-3 py-2 text-white font-mono font-bold tracking-wider uppercase focus:border-purple-400 focus:outline-none shadow-inner"
                    required
                  />
                  <span className="text-[10px] text-slate-400 block mt-1">
                    {newEmpHasSystemAccess
                      ? 'Credencial de identificação no ecrã de login do sistema.'
                      : 'Identificador para ficha de pessoal e folha salarial IRT.'}
                  </span>
                </div>

                <div>
                  <label className="text-slate-300 block mb-1 font-bold text-[11px]">
                    Cargo / Categoria Profissional:
                  </label>
                  <input
                    type="text"
                    value={newEmpRoleTitle}
                    onChange={(e) => setNewEmpRoleTitle(e.target.value)}
                    className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-purple-500 focus:outline-none"
                    required
                  />
                </div>

                {/* 2º Ponto: Palavra-passe OU Aviso de Sem Acesso */}
                {newEmpHasSystemAccess ? (
                  <div>
                    <label className="text-purple-300 block mb-1 font-bold text-[11px] flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Lock className="h-3.5 w-3.5 text-amber-400" />
                        <span>2º Ponto: Palavra-passe Individual:</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setNewEmpPin(
                            employeeService.generateUniqueSecureCode(newEmpRoleKey, newEmpNumber)
                          )
                        }
                        className="text-[10px] text-amber-300 hover:text-amber-200 underline font-mono cursor-pointer flex items-center gap-1"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Gerar Código Único</span>
                      </button>
                    </label>
                    <div className="relative">
                      <input
                        type={newEmpPinRevealed ? 'text' : 'password'}
                        value={newEmpPin}
                        onChange={(e) => setNewEmpPin(e.target.value)}
                        placeholder="Ex: 582914"
                        className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] px-3 py-2 pr-10 text-white font-mono text-center tracking-widest focus:border-purple-500 focus:outline-none font-bold"
                        required={newEmpHasSystemAccess}
                      />
                      <button
                        type="button"
                        onClick={() => setNewEmpPinRevealed(!newEmpPinRevealed)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        {newEmpPinRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-1 leading-snug">
                      Código exclusivo deste colaborador. Apenas o RH pode atribuir ou restaurar esta palavra-passe.
                    </span>
                  </div>
                ) : (
                  <div className="rounded-lg bg-[#0B1119] border border-amber-500/30 p-2.5 space-y-1">
                    <label className="text-amber-300 font-bold text-[11px] flex items-center gap-1">
                      <UserX className="h-3.5 w-3.5 text-amber-400" />
                      <span>Sem Credenciais de Entrada:</span>
                    </label>
                    <p className="text-[10.5px] text-slate-400 leading-snug">
                      Este colaborador não terá palavra-passe nem login informático. Qualquer tentativa de login com o seu ID será bloqueada.
                    </p>
                  </div>
                )}

                <div>
                  <label className="text-slate-300 block mb-1 font-bold text-[11px]">
                    Vencimento Base Mensal (Kz):
                  </label>
                  <input
                    type="number"
                    value={newEmpBaseSalary}
                    onChange={(e) => setNewEmpBaseSalary(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono font-bold focus:border-purple-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="text-slate-400 block mb-1 font-bold text-[11px]">
                    E-mail Corporativo <span className="text-slate-500 font-normal">(Opcional)</span>:
                  </label>
                  <input
                    type="email"
                    value={newEmpEmail}
                    onChange={(e) => setNewEmpEmail(e.target.value)}
                    placeholder="Opcional (login é feito por ID)"
                    className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-purple-500 focus:outline-none placeholder-slate-600"
                  />
                </div>

                <div>
                  <label className="text-slate-400 block mb-1 font-bold text-[11px]">
                    Telefone de Contacto <span className="text-slate-500 font-normal">(Opcional)</span>:
                  </label>
                  <input
                    type="text"
                    value={newEmpPhone}
                    onChange={(e) => setNewEmpPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-purple-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Informação de quem está a credenciar */}
              <div className="rounded-lg bg-[#0B1119] border border-[#26333F] p-2.5 flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                  <span>Admissão &amp; Atribuição por:</span>
                </span>
                <strong className="text-amber-300 font-medium">
                  {currentUser?.name || 'Eliseu Makai'} ({currentUser?.roleTitle || 'Diretor Geral'})
                </strong>
              </div>

              {/* Campos Específicos se for Motorista */}
              {newEmpRoleKey === 'motorista' && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3.5 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
                    <Truck className="h-4 w-4" />
                    <span>Dados Complementares do Motorista de Pesados:</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-slate-300 block mb-1 text-[11px]">Carta de Condução C+E:</label>
                      <input
                        type="text"
                        value={newEmpLicense}
                        onChange={(e) => setNewEmpLicense(e.target.value)}
                        className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-1.5 text-white font-mono"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-slate-300 block mb-1 text-[11px]">Validade do CAM:</label>
                      <input
                        type="date"
                        value={newEmpCamDate}
                        onChange={(e) => setNewEmpCamDate(e.target.value)}
                        className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-1.5 text-white font-mono"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-slate-300 block mb-1 text-[11px]">Nº Cartão Tacógrafo:</label>
                      <input
                        type="text"
                        value={newEmpTachoCard}
                        onChange={(e) => setNewEmpTachoCard(e.target.value)}
                        placeholder="AO-TAC-..."
                        className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-1.5 text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-slate-300 block mb-1 text-[11px]">Viatura Atribuída Inicial:</label>
                      <select
                        value={newEmpVehicleId}
                        onChange={(e) => setNewEmpVehicleId(e.target.value)}
                        className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-1.5 text-white font-mono text-xs"
                      >
                        <option value="veh-01">Scania R500 V8 (LD-24-90-AA)</option>
                        <option value="veh-02">Volvo FH16 750 (LD-88-12-BB)</option>
                        <option value="veh-03">Mercedes Actros 1845 (LD-44-33-CC)</option>
                        <option value="veh-04">MAN TGX 18.500 (LD-55-77-DD)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* RBAC Divisão de Acesso Preview Box */}
              <div className="rounded-xl border border-[#26333F] bg-[#0B1119] p-3.5 space-y-2 font-mono text-xs">
                <div className="flex items-center justify-between text-slate-300">
                  <span className="flex items-center gap-1.5 font-bold text-white">
                    <Lock className="h-3.5 w-3.5 text-purple-400" />
                    Divisão de Acesso Vinculada ao Colaborador:
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${newEmpHasSystemAccess ? 'bg-purple-500/20 text-purple-300' : 'bg-amber-500/20 text-amber-300'}`}>
                    {newEmpHasSystemAccess ? `ID: ${newEmpNumber || 'PENDENTE'}` : 'SEM LOGIN'}
                  </span>
                </div>

                <div className="text-[11px] text-slate-400 leading-relaxed font-sans">
                  {!newEmpHasSystemAccess ? (
                    <span className="text-amber-300">
                      🔒 <strong>Apenas Registo Administrativo de RH:</strong> O colaborador não terá acesso ao sistema informático nem módulos ativos. Registado para efeitos de ficheiro de pessoal, medicina no trabalho e folha salarial IRT 12/23.
                    </span>
                  ) : (
                    <>
                      {newEmpRoleKey === 'motorista' && (
                        <span className="text-emerald-300">
                          ✓ <strong>Acesso Exclusivo à App do Motorista (Módulo 5).</strong> Todos os restantes 14 módulos do ERP permanecerão estritamente bloqueados com ecrã de segurança.
                        </span>
                      )}
                      {newEmpRoleKey === 'rh' && (
                        <span className="text-purple-300">
                          ✓ <strong>Acesso Exclusivo ao Módulo 12 (Recursos Humanos, Pessoal, Assiduidade, Salários IRT 12/23 e Simulador LGT).</strong> O utilizador não possui acesso à Direção Geral, Faturação ou Tráfego.
                        </span>
                      )}
                      {newEmpRoleKey === 'comercial' && (
                        <span className="text-blue-300">
                          ✓ <strong>Acesso Exclusivo ao Comercial:</strong> Módulo 1 (Portal do Cliente), Módulo 2 (Cotações e Propostas) e Módulo 3 (Faturação AGT).
                        </span>
                      )}
                      {newEmpRoleKey === 'operacoes' && (
                        <span className="text-sky-300">
                          ✓ <strong>Acesso às Operações:</strong> Planeamento, Despacho, GPS, Frota, CMMS Oficina, Checklists, Pneus e Combustível.
                        </span>
                      )}
                      {newEmpRoleKey === 'chefe_oficina' && (
                        <span className="text-cyan-300">
                          ✓ <strong>Acesso à Manutenção e Frota:</strong> CMMS, Manutenção Preditiva, Checklists, Pneus e Abastecimentos.
                        </span>
                      )}
                      {newEmpRoleKey === 'diretor_geral' && (
                        <span className="text-amber-300">
                          👑 <strong>Acesso Soberano Total:</strong> Permissão integral a 100% dos 15 módulos do sistema NEXXUS.
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Botões de Ação */}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddDriverModal(false);
                    setShowAddEmployeeModal(false);
                    setIsHiringRhMode(false);
                  }}
                  className="flex-1 rounded-xl border border-[#26333F] bg-[#182430] py-2.5 text-slate-300 hover:text-white font-bold transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={addingEmployee}
                  className="flex-1 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 py-2.5 text-white font-bold transition shadow-lg shadow-purple-900/40 cursor-pointer"
                >
                  {addingEmployee
                    ? 'A processar...'
                    : !newEmpHasSystemAccess
                    ? 'Registar Colaborador (Apenas Registo RH)'
                    : isHiringRhMode
                    ? 'Credenciar Técnico de RH & Ativar Acesso'
                    : 'Registar Colaborador & Ativar Credenciais'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REDEFINIR / RESTAURAR PALAVRA-PASSE / CÓDIGO ÚNICO DO COLABORADOR */}
      {showResetPinModal && editingPinEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-purple-500/40 bg-[#131C24] p-6 shadow-2xl space-y-4 font-sans text-xs">
            <div className="flex justify-between items-start border-b border-[#26333F] pb-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold text-purple-400 uppercase tracking-widest">
                  <ShieldCheck className="h-3.5 w-3.5 text-purple-400" />
                  <span>Gestão Segura de Credenciais · Política de RH</span>
                </div>
                <h3 className="text-base font-bold text-white flex items-center gap-2 mt-0.5">
                  <Key className="h-5 w-5 text-purple-400" />
                  <span>Restaurar Palavra-passe / Código Único</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Prerrogativa exclusiva do Gabinete de Recursos Humanos e Direção Geral.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowResetPinModal(false);
                  setEditingPinEmployee(null);
                }}
                className="text-slate-400 hover:text-white text-lg cursor-pointer p-1"
              >
                ✕
              </button>
            </div>

            {/* Aviso se o operador não for do RH */}
            {!isRhOperator && (
              <div className="rounded-xl border border-rose-500/50 bg-rose-950/30 p-3 text-rose-300 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="text-[11.5px] leading-snug">
                  <strong>Ação Não Autorizada:</strong> O seu utilizador ({currentUser?.name || 'Desconhecido'} · {currentUser?.roleTitle || 'Utilizador'}) não pertence ao Gabinete de Recursos Humanos nem à Direção Geral. Apenas o RH tem autoridade para atribuir e restaurar palavras-passe.
                </div>
              </div>
            )}

            {/* Aviso se o colaborador era apenas registo e vai receber credencial */}
            {editingPinEmployee.hasSystemAccess === false && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3 text-amber-200 flex items-start gap-2.5">
                <Sparkles className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-[11.5px] leading-snug">
                  <strong>Ativação de Acesso ao Sistema:</strong> Este colaborador está atualmente no estatuto de <em>Apenas Registo RH</em>. Ao atribuir-lhe este código, o seu acesso ao sistema ERP será formalmente ativado com permissões do seu posto de trabalho.
                </div>
              </div>
            )}

            {/* Dados do Colaborador */}
            <div className="rounded-xl border border-[#26333F] bg-[#0B1119] p-3.5 space-y-2">
              <div className="flex justify-between text-slate-300">
                <span className="text-slate-400">Nome do Colaborador:</span>
                <strong className="text-white text-xs">{editingPinEmployee.name}</strong>
              </div>
              <div className="flex justify-between text-slate-300 font-mono">
                <span className="text-slate-400 font-sans">1º Ponto (ID de Funcionário):</span>
                <strong className="text-purple-300 bg-purple-950/40 px-2 py-0.5 rounded border border-purple-500/40 text-xs">
                  {editingPinEmployee.employeeNumber || editingPinEmployee.id}
                </strong>
              </div>
              <div className="flex justify-between text-slate-300">
                <span className="text-slate-400">Posto / Categoria:</span>
                <span className="text-slate-200 font-medium">{editingPinEmployee.roleTitle}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span className="text-slate-400">Departamento / Setor:</span>
                <span className="text-slate-300">{editingPinEmployee.department}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span className="text-slate-400">Nível de Acesso:</span>
                <span className="text-emerald-300 font-mono text-[11px] font-bold">
                  {editingPinEmployee.accessLevel === 'pleno' ? 'Pleno (Soberano · 15 Módulos)' : 'Parcial (Módulo do Posto)'}
                </span>
              </div>
            </div>

            <form onSubmit={handleConfirmResetPin} className="space-y-4">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-slate-300 font-bold text-[11px] flex items-center gap-1.5">
                    <Key className="h-3.5 w-3.5 text-amber-400" />
                    <span>2º Ponto: Novo Código Único / Palavra-passe:</span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setNewPinValue(
                        employeeService.generateUniqueSecureCode(
                          editingPinEmployee.role,
                          editingPinEmployee.employeeNumber
                        )
                      )
                    }
                    className="text-[10px] text-amber-300 hover:text-amber-200 underline font-mono cursor-pointer flex items-center gap-1"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Gerar Código Único Exclusivo</span>
                  </button>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    value={newPinValue}
                    onChange={(e) => setNewPinValue(e.target.value)}
                    placeholder="Introduza o novo código único"
                    disabled={!isRhOperator}
                    className="w-full rounded-lg border-2 border-purple-500/60 bg-[#0B1119] px-4 py-2.5 text-white font-mono font-bold tracking-widest text-center text-base focus:border-purple-400 focus:outline-none shadow-inner"
                    required
                  />
                </div>
                <span className="text-[10.5px] text-slate-400 block mt-1.5 leading-snug">
                  Este código é individual e gerado unicamente para o colaborador. Poderá entregar-lho em mãos ou via ficha de credenciais.
                </span>
              </div>

              {/* Botão de Cópia da Ficha Completa */}
              <div className="rounded-lg bg-[#0E141D] border border-[#222E3B] p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <strong className="text-slate-200 text-xs block truncate">Ficha de Credenciais de Entrada</strong>
                  <span className="text-[10.5px] text-slate-400 block">
                    Formato pronto com ID, Código Único e diretrizes de login.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCredentialsSheet(editingPinEmployee, newPinValue)}
                  className="px-3 py-1.5 rounded-lg bg-[#182430] hover:bg-[#26333F] border border-[#26333F] text-slate-200 hover:text-white transition font-mono text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copiedCredentialNotice ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-emerald-300">Copiada!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copiar Ficha</span>
                    </>
                  )}
                </button>
              </div>

              {/* Checkbox: Forçar troca de palavra-passe no 1º login */}
              <label className="flex items-start gap-2.5 text-slate-300 text-[11px] cursor-pointer bg-[#0B1119] p-2.5 rounded-lg border border-[#222E3B]">
                <input
                  type="checkbox"
                  checked={resetMustChangePassword}
                  onChange={(e) => setResetMustChangePassword(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-purple-600 focus:ring-purple-500 mt-0.5"
                />
                <span className="leading-snug">
                  <strong>Obrigar alteração de palavra-passe no primeiro login:</strong> O colaborador terá de criar a sua própria senha secreta assim que autenticar o ID e este código.
                </span>
              </label>

              {/* Nota de Auditoria */}
              <div className="text-[10px] text-slate-400 font-mono bg-[#0B1119] p-2 rounded border border-[#222E3B] flex items-center justify-between">
                <span>Responsável pelo Restauro:</span>
                <strong className="text-amber-300">
                  {currentUser?.name || 'Recursos Humanos'} ({currentUser?.employeeNumber || currentUser?.roleTitle || 'RH'})
                </strong>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowResetPinModal(false);
                    setEditingPinEmployee(null);
                  }}
                  className="flex-1 rounded-xl border border-[#26333F] bg-[#182430] py-2.5 text-slate-300 hover:text-white font-bold transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!isRhOperator}
                  className={`flex-1 rounded-xl py-2.5 text-white font-bold transition shadow-lg cursor-pointer ${
                    isRhOperator
                      ? 'bg-purple-600 hover:bg-purple-500 shadow-purple-950'
                      : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  Gravar &amp; Restaurar Código
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: RECIBO DE VENCIMENTO DETALHADO */}
      {showPaySlipModal && selectedPayroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div
            id="official-payslip-sheet"
            className="printable-document w-full max-w-lg rounded-xl border border-slate-700 bg-white text-slate-900 p-6 shadow-2xl space-y-4 font-mono text-xs"
          >
            <div className="flex justify-between items-center border-b border-slate-300 pb-3">
              <div>
                <span className="text-[10px] text-purple-700 font-bold uppercase tracking-wider block">
                  NEXXUS TRANSPORTES E LOGÍSTICA S.A. · ANGOLA
                </span>
                <h3 className="text-base font-bold text-slate-900">Recibo de Vencimento Oficial</h3>
              </div>
              <button onClick={() => setShowPaySlipModal(false)} className="text-slate-400 hover:text-slate-900 text-base no-print cursor-pointer">
                ✕
              </button>
            </div>

            <div className="rounded-lg bg-[#182430] p-3 border border-[#26333F] space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Colaborador:</span>
                <strong className="text-white">{selectedPayroll.driverName}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Mês de Processamento:</span>
                <strong className="text-slate-200">{selectedPayroll.monthPeriod}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Categoria Profissional:</span>
                <strong className="text-slate-200">Motorista de Pesados C+E (Longo Curso)</strong>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between py-1 border-b border-[#26333F]/60">
                <span className="text-slate-300">Vencimento Base (160h):</span>
                <strong className="text-white">{Math.round(selectedPayroll.baseSalary).toLocaleString('pt-AO')} Kz</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-[#26333F]/60">
                <span className="text-slate-300">Horas Extraordinárias ({selectedPayroll.overtimeHours}h a 150%):</span>
                <strong className="text-amber-400">{Math.round(selectedPayroll.overtimePay).toLocaleString('pt-AO')} Kz</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-[#26333F]/60">
                <span className="text-slate-300">Adicional Noturno ({selectedPayroll.nightHours}h a 25%):</span>
                <strong className="text-purple-300">{Math.round(selectedPayroll.nightBonus).toLocaleString('pt-AO')} Kz</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-[#26333F]/60">
                <span className="text-slate-300">Diárias &amp; Ajudas de Custo ({selectedPayroll.dailyAllowancesCount} dias):</span>
                <strong className="text-sky-300">{Math.round(selectedPayroll.allowanceTotal).toLocaleString('pt-AO')} Kz</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-[#26333F]/60">
                <span className="text-slate-300">Prémio de Condução Eficiente (Eco-driving):</span>
                <strong className="text-emerald-400">+{Math.round(selectedPayroll.ecoBonus).toLocaleString('pt-AO')} Kz</strong>
              </div>

              <div className="flex justify-between py-1 font-bold text-white pt-2">
                <span>Total Remunerações Ilíquidas:</span>
                <span>{Math.round(selectedPayroll.grossTotal).toLocaleString('pt-AO')} Kz</span>
              </div>

              <div className="pt-2 border-t border-[#26333F] text-rose-300 space-y-1">
                <div className="flex justify-between">
                  <span>INSS (3% Trabalhador):</span>
                  <span>-{Math.round(selectedPayroll.socialSecurityDiscount).toLocaleString('pt-AO')} Kz</span>
                </div>
                <div className="flex justify-between">
                  <span>Retenção na Fonte IRT:</span>
                  <span>-{Math.round(selectedPayroll.irsWithholding).toLocaleString('pt-AO')} Kz</span>
                </div>
              </div>

              <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/40 p-3 flex justify-between items-center text-sm font-bold text-white mt-3">
                <span className="text-emerald-300">Valor Líquido a Transferir:</span>
                <span className="text-emerald-400 text-base">{Math.round(selectedPayroll.netSalary).toLocaleString('pt-AO')} Kz</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  showToast(`Recibo de ${selectedPayroll.driverName} enviado para o portal do colaborador.`);
                  setShowPaySlipModal(false);
                }}
                className="flex-1 rounded bg-[#182430] border border-[#26333F] py-2 text-slate-300 hover:text-white transition"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => {
                  printElement('official-payslip-sheet', {
                    title: `Recibo_Vencimento_${selectedPayroll.driverName}`,
                    documentType: 'payslip',
                  });
                  showToast(`A preparar impressão do Recibo de Vencimento de ${selectedPayroll.driverName}...`);
                }}
                className="flex-1 rounded bg-emerald-600 hover:bg-emerald-500 py-2 text-white font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir Recibo</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  showToast(`A gerar e descarregar PDF do Recibo de ${selectedPayroll.driverName}...`);
                  const ok = await downloadDocumentPdf('official-payslip-sheet', {
                    title: `Recibo_Vencimento_${selectedPayroll.driverName}`,
                    documentType: 'payslip',
                  });
                  if (ok) showToast('✓ PDF do Recibo de Vencimento descarregado com sucesso!');
                }}
                className="flex-1 rounded bg-[#192736] hover:bg-[#25394E] border border-emerald-500/40 py-2 text-emerald-200 hover:text-white font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="h-4 w-4 text-emerald-400" />
                <span>Descarregar PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DOSSIÊ INDIVIDUAL DO COLABORADOR */}
      {selectedDossierEmployee && (
        <EmployeeDossierModal
          employee={selectedDossierEmployee}
          onClose={() => setSelectedDossierEmployee(null)}
          onScheduleVacation={(emp) => {
            setSelectedDossierEmployee(null);
            setActiveTab('GESTAO_FERIAS');
          }}
          onSave={(updated) => {
            refreshExtendedHrData();
            showToast(`Dossiê de ${updated.name} atualizado com sucesso!`);
          }}
          showToast={showToast}
        />
      )}
    </div>
  );
};
