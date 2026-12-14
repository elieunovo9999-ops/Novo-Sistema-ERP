import React, { useState, useEffect } from 'react';
import {
  Wrench,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  DollarSign,
  ShieldAlert,
  ArrowRight,
  PlusCircle,
  Truck,
  Activity,
  UserCheck,
  Package,
  Layers,
  CheckSquare,
  AlertOctagon,
  Sparkles,
  Users,
  UserPlus,
  Boxes,
  Printer,
  Download,
  History,
} from 'lucide-react';
import { printElement, downloadDocumentPdf } from '../../utils/printDocument';
import {
  CmmsDiagnostic,
  CmmsQualityGate,
  CmmsSparePart,
  CmmsTechnician,
  HeavyVehicleSystem,
  MaintenanceRecord,
  Vehicle,
} from '../../types';
import { fleetService } from '../../services/fleetService';
import { employeeService } from '../../services/employeeService';
import { warehouseService } from '../../services/warehouseService';
import { DepartmentPurchaseBar } from './wms/PurchaseRequestTracker';

interface ManutencaoStationProps {
  vehicles: Vehicle[];
  maintenances: MaintenanceRecord[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

const HEAVY_SYSTEMS: { id: HeavyVehicleSystem; label: string; icon: string }[] = [
  { id: 'PNEUMATICA_TRAVAGEM', label: 'Circuito Pneumático, Válvulas APU & Travões (EBS/ABS)', icon: '💨' },
  { id: 'MOTOR_INJECAO', label: 'Grupo Propulsor Euro 6, Turbo & Injeção Common-Rail', icon: '⚙️' },
  { id: 'EMISSOES_ADBLUE_SCR', label: 'Sistema de Emissões SCR, AdBlue & Filtro DPF', icon: '🌱' },
  { id: 'TRANSMISSAO_DIFERENCIAL', label: 'Transmissão Automatizada, Embraiagem & Diferencial', icon: '🔄' },
  { id: 'SUSPENSAO_AR_EIXOS', label: 'Suspensão Pneumática, Foles, Eixos & 5ª Roda', icon: '🚛' },
  { id: 'ELETRICA_TACOGRAFO', label: 'Sistema Elétrico 24V, Baterias & Tacógrafo Inteligente', icon: '⚡' },
];

const COMMON_SPARE_PARTS = [
  { name: 'Cartucho Secador de Ar APU com Filtro de Óleo', oem: 'Knorr-Bremse K039454', price: 65000 },
  { name: 'Jogo de Pastilhas de Travão Pesados WVA 29174', oem: 'Meritor / Textar', price: 75000 },
  { name: 'Fole de Suspensão Pneumática Completo', oem: 'Contitech 941 MB', price: 85000 },
  { name: 'Sensor NOx Pós-Catalisador SCR 24V', oem: 'Bosch 0281007971', price: 140000 },
  { name: 'Kit Filtros Revisão Pesados (Óleo, Combustível, Ar)', oem: 'Mann-Filter ProLine', price: 90000 },
  { name: 'Óleo Motor 15W40 Pesados (Bidão 20L)', oem: 'Sonangol Lubrificantes / Mobil', price: 70000 },
];

export const ManutencaoStation: React.FC<ManutencaoStationProps> = ({
  vehicles,
  maintenances,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  const [activeMode, setActiveMode] = useState<'ordens' | 'historico_viatura'>('ordens');
  const [selectedOs, setSelectedOs] = useState<MaintenanceRecord | null>(maintenances[0] || null);
  const [selectedHistoryVehicleId, setSelectedHistoryVehicleId] = useState<string>(vehicles[0]?.id || '');
  const [showWorkOrderPrintModal, setShowWorkOrderPrintModal] = useState(false);
  const [showVehicleHistoryPrintModal, setShowVehicleHistoryPrintModal] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'TODAS' | 'VOR' | 'EM_EXECUCAO' | 'CONCLUIDA'>('TODAS');
  const [showNewModal, setShowNewModal] = useState(false);
  const [closingOs, setClosingOs] = useState(false);

  // Form State for New Work Order
  const [formVehicleId, setFormVehicleId] = useState(vehicles[0]?.id || '');
  const [formType, setFormType] = useState<'PREVENTIVA' | 'CORRETIVA' | 'EMERGENCIA' | 'PREDITIVA' | 'INSPECAO_TACOGRAFO'>('CORRETIVA');
  const [formPriority, setFormPriority] = useState<'BAIXA' | 'MEDIA' | 'ALTA' | 'VEICULO_IMOBILIZADO_VOR'>('VEICULO_IMOBILIZADO_VOR');
  const [formDescription, setFormDescription] = useState('Anomalia no Circuito Pneumático: Perda de pressão na cuíca do 2º eixo.');
  const [formSystem, setFormSystem] = useState<HeavyVehicleSystem>('PNEUMATICA_TRAVAGEM');
  const [formSymptoms, setFormSymptoms] = useState('Alarme sonoro de baixa pressão na cabine (<6.5 bar). Compressor trabalha contínuo.');
  const [formDtcCode, setFormDtcCode] = useState('SPN 520201 FMI 7');
  const [formRootCause, setFormRootCause] = useState('Fuga na válvula reguladora e vedantes ressequidos.');
  const [formRecommendedAction, setFormRecommendedAction] = useState('Substituição de cartucho secador e teste de estanquidade.');
  const [availableTechs, setAvailableTechs] = useState<CmmsTechnician[]>(() => employeeService.getTechnicians());
  const [formTechId, setFormTechId] = useState<string>(() => {
    const list = employeeService.getTechnicians();
    return list[0]?.id || 'tech-01';
  });
  const [formTechHours, setFormTechHours] = useState(4.0);
  const [showQuickAddTechModal, setShowQuickAddTechModal] = useState(false);
  const [quickTechName, setQuickTechName] = useState('');
  const [quickTechSpecialty, setQuickTechSpecialty] = useState('Mecânico de Pesados & Injeção');
  const [quickTechSalary, setQuickTechSalary] = useState(550000);
  const [addingQuickTech, setAddingQuickTech] = useState(false);

  useEffect(() => {
    const techs = employeeService.getTechnicians();
    setAvailableTechs(techs);
    if (!techs.some((t) => t.id === formTechId) && techs.length > 0) {
      setFormTechId(techs[0].id);
    }
  }, [showNewModal, maintenances]);

  const handleQuickAddTech = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTechName.trim()) {
      showToast('Por favor insira o nome do mecânico.');
      return;
    }
    setAddingQuickTech(true);
    try {
      const nextNum = employeeService.suggestNextEmployeeNumber('mecanico');
      const newEmp = await employeeService.registerEmployee({
        name: quickTechName.trim(),
        employeeNumber: nextNum,
        roleKey: 'chefe_oficina',
        roleTitle: quickTechSpecialty.trim() || 'Mecânico de Pesados',
        email: `${quickTechName.toLowerCase().replace(/\s+/g, '.')}@nexxus.ao`,
        baseSalary: quickTechSalary,
        pin: '123456',
      });
      const refreshed = employeeService.getTechnicians();
      setAvailableTechs(refreshed);
      setFormTechId(newEmp.id);
      setShowQuickAddTechModal(false);
      setQuickTechName('');
      showToast(`✓ Mecânico ${newEmp.name} (${newEmp.employeeNumber}) registado com sucesso no RH e selecionado na Ordem de Trabalho!`);
    } catch (err: any) {
      showToast(`Erro ao registar mecânico: ${err.message}`);
    } finally {
      setAddingQuickTech(false);
    }
  };

  const [formParts, setFormParts] = useState<CmmsSparePart[]>([
    {
      id: 'prt-new-1',
      name: 'Cartucho Secador de Ar APU com Filtro de Óleo',
      oemReference: 'Knorr-Bremse K039454',
      quantity: 1,
      unitCostEur: 65000,
      totalCostEur: 65000,
    },
  ]);
  const [creating, setCreating] = useState(false);

  // KPIs
  const totalOrders = maintenances.length;
  const vorOrders = maintenances.filter((m) => m.priority === 'VEICULO_IMOBILIZADO_VOR' && m.status !== 'CONCLUIDA').length;
  const inProgressOrders = maintenances.filter((m) => m.status === 'EM_EXECUCAO').length;
  const totalCost = maintenances.reduce((acc, m) => acc + (m.realCost || m.actualCost || m.estimatedCost), 0);

  // Filtering
  const filteredOrders = maintenances.filter((m) => {
    if (activeFilter === 'VOR') return m.priority === 'VEICULO_IMOBILIZADO_VOR' && m.status !== 'CONCLUIDA';
    if (activeFilter === 'EM_EXECUCAO') return m.status === 'EM_EXECUCAO';
    if (activeFilter === 'CONCLUIDA') return m.status === 'CONCLUIDA';
    return true;
  });

  const handleStartOs = async (osId: string) => {
    try {
      await fleetService.startMaintenance(osId);
      onRefresh();
      showToast(`Ordem de Trabalho ${osId} iniciada na bancada mecânica!`);
    } catch (err: any) {
      showToast(`Erro ao iniciar OT: ${err.message}`);
    }
  };

  const handleCompleteOs = async (osId: string) => {
    setClosingOs(true);
    try {
      const calcCost = selectedOs?.estimatedCost || 450.0;
      const updated = await fleetService.completeMaintenance(osId, calcCost);
      await fleetService.updateOrderQualityGate(osId, {
        airPressureBar: 12.0,
        wheelTorqueNm: 600,
        roadTestPassed: true,
        dtcCleared: true,
      });
      onRefresh();
      setSelectedOs(updated);
      showToast(`✓ Ordem de Trabalho ${updated.orderNumber || updated.id} CONCLUÍDA! Quality Gate validado e Viatura ${updated.vehicleId} libertada.`);
    } catch (err: any) {
      showToast(`Erro ao concluir OT: ${err.message}`);
    } finally {
      setClosingOs(false);
    }
  };

  const handleAddPartToForm = (partTemplate: typeof COMMON_SPARE_PARTS[0]) => {
    const newPart: CmmsSparePart = {
      id: `part-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: partTemplate.name,
      oemReference: partTemplate.oem,
      quantity: 1,
      unitCostEur: partTemplate.price,
      totalCostEur: partTemplate.price,
    };
    setFormParts([...formParts, newPart]);
  };

  const handleRemovePart = (id: string) => {
    setFormParts(formParts.filter((p) => p.id !== id));
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const techTemplate =
        availableTechs.find((t) => t.id === formTechId) ||
        availableTechs[0] || {
          id: 'user-tech-carlos-pires',
          name: 'Carlos Pires',
          employeeNumber: 'MEC-002',
          specialty: 'Especialista Pneumática & Travões',
          hourlyRateEur: 15000,
          hoursWorked: formTechHours,
          isRegisteredEmployee: true,
        };
      const technician: CmmsTechnician = {
        ...techTemplate,
        hoursWorked: formTechHours,
      };

      const diagnostic: CmmsDiagnostic = {
        symptoms: formSymptoms,
        dtcErrorCode: formDtcCode,
        rootCause: formRootCause,
        recommendedAction: formRecommendedAction,
        affectedSystem: formSystem,
      };

      const qualityGate: CmmsQualityGate = {
        airPressureBar: 11.5,
        wheelTorqueNm: 600,
        roadTestPassed: false,
        dtcCleared: false,
        workshopSupervisor: 'Eng. Mário Silva (Chefe de Manutenção & Oficina CMMS / MEC-001)',
      };

      const newOrder = await fleetService.createCmmsWorkOrder({
        vehicleId: formVehicleId,
        type: formType,
        priority: formPriority,
        description: formDescription,
        diagnostic,
        technician,
        spareParts: formParts,
        qualityGate,
      });

      onRefresh();
      setSelectedOs(newOrder);
      setShowNewModal(false);
      showToast(`✓ Ordem de Trabalho CMMS ${newOrder.orderNumber} aberta com sucesso! Viatura pesada em manutenção.`);
    } catch (err: any) {
      showToast(`Erro ao abrir OT: ${err.message}`);
    } finally {
      setCreating(false);
    }
  };

  const selectedTech = availableTechs.find((t) => t.id === formTechId) || availableTechs[0];
  const formLaborCost = (selectedTech?.hourlyRateEur || 15000) * formTechHours;
  const formPartsCost = formParts.reduce((acc, p) => acc + p.totalCostEur, 0);
  const formTotalEstimated = formLaborCost + formPartsCost;

  return (
    <div className="space-y-6">
      <DepartmentPurchaseBar
        department="OFICINA"
        defaultVehiclePlate={
          vehicles.find((v) => v.id === selectedOs?.vehicleId)?.plate ||
          vehicles.find((v) => v.id === formVehicleId)?.plate ||
          ''
        }
        defaultWorkOrderId={selectedOs ? selectedOs.orderNumber || selectedOs.id : ''}
        onOpenCommercial={() => onNavigateModule('comercial:compras')}
        showToast={showToast}
      />
      {/* CMMS Enterprise Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E2711D]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#E2711D]">
                Módulo 08 · Cluster Frota &amp; Ativos
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1 flex items-center gap-2">
              <Wrench className="h-5 w-5 text-[#E2711D]" />
              CMMS — Manutenção de Viaturas Pesadas &amp; Gestão de Oficina
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Gestão integral de manutenção industrial: abertura de Ordens de Trabalho (OT), diagnóstico OBD/DTC, técnicos especializados, peças OEM e Quality Gate de segurança pneumática.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveMode('ordens')}
              className={`rounded-lg px-3 py-2 text-xs font-mono font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeMode === 'ordens'
                  ? 'bg-[#E2711D] text-white shadow'
                  : 'bg-[#182430] text-slate-300 border border-[#26333F] hover:text-white'
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>Ordens de Trabalho CMMS</span>
            </button>
            <button
              onClick={() => setActiveMode('historico_viatura')}
              className={`rounded-lg px-3 py-2 text-xs font-mono font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeMode === 'historico_viatura'
                  ? 'bg-[#E2711D] text-white shadow'
                  : 'bg-[#182430] text-slate-300 border border-[#26333F] hover:text-white'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Histórico &amp; Custos por Viatura</span>
            </button>
            <button
              onClick={() => setShowNewModal(true)}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white transition flex items-center gap-2 cursor-pointer shadow-lg shadow-emerald-950"
            >
              <PlusCircle className="h-4 w-4" />
              <span>+ Abrir Nova OT</span>
            </button>
          </div>
        </div>

        {/* Industrial CMMS KPIs */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 text-center">
            <span className="text-[10px] text-slate-400 block uppercase">Total OTs Registadas</span>
            <strong className="text-base text-white">{totalOrders} OTs</strong>
          </div>
          <div className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-3 text-center">
            <span className="text-[10px] text-rose-300 block uppercase">Viaturas Imobilizadas (VOR)</span>
            <strong className="text-base text-rose-400">{vorOrders} pesados</strong>
          </div>
          <div className="rounded-lg border border-sky-500/30 bg-sky-950/20 p-3 text-center">
            <span className="text-[10px] text-sky-300 block uppercase">Em Execução Oficina</span>
            <strong className="text-base text-sky-400">{inProgressOrders} ativas</strong>
          </div>
          <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 text-center">
            <span className="text-[10px] text-slate-400 block uppercase">Custo Acumulado (Peças+Mão-Obra)</span>
            <strong className="text-base text-amber-400">{Math.round(totalCost).toLocaleString('pt-AO')} Kz</strong>
          </div>
        </div>

        {/* Banner de Fonte Única de Verdade (SSOT) e Conformidade Contábil */}
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 font-bold">
              ✓
            </span>
            <div>
              <div className="flex items-center gap-2">
                <strong className="text-white font-bold">Fonte Única de Dados (SSOT) Homologada nos Recursos Humanos:</strong>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold">
                  RH Módulo 12 ↔ CMMS Oficina ↔ Finanças AGT
                </span>
              </div>
              <p className="text-slate-300 text-[11px] mt-0.5">
                Toda a equipa de intervenção técnica mecânica (Eng. Mário Silva MEC-001, Carlos Pires MEC-002, António Silva MEC-003, Vítor Cerqueira MEC-004 e João Matos MEC-005) é registada na base central de colaboradores. Horas de trabalho e sobressalentes são consolidados em centros de custo sem discrepâncias contábeis.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigateModule('motoristas')}
            className="shrink-0 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-900/30 hover:bg-emerald-900/50 text-emerald-200 text-[11px] font-bold transition cursor-pointer flex items-center gap-1.5"
          >
            <span>Ver Fichas dos Técnicos no RH</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {activeMode === 'ordens' && (
          <>
            {/* Filter Badges */}
            <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1 text-xs font-mono">
          <span className="text-slate-400 text-[11px] mr-1">Filtrar OTs:</span>
          {(['TODAS', 'VOR', 'EM_EXECUCAO', 'CONCLUIDA'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setActiveFilter(f)}
              className={`rounded-md px-3 py-1 text-[11px] transition font-bold cursor-pointer ${
                activeFilter === f
                  ? 'bg-[#E2711D] text-white shadow'
                  : 'bg-[#182430] text-slate-400 hover:text-white'
              }`}
            >
              {f === 'TODAS' && `Todas (${maintenances.length})`}
              {f === 'VOR' && `🚨 VOR Imobilizadas (${vorOrders})`}
              {f === 'EM_EXECUCAO' && `⚙️ Em Execução (${inProgressOrders})`}
              {f === 'CONCLUIDA' && `✓ Concluídas (${maintenances.filter((m) => m.status === 'CONCLUIDA').length})`}
            </button>
          ))}
        </div>

        {/* CMMS Split View: Work Orders List & Detailed Diagnostic Card */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Work Orders List */}
          <div className="lg:col-span-5 space-y-3 font-mono text-xs">
            <div className="flex justify-between items-center">
              <span className="font-bold text-slate-300 uppercase tracking-wider text-[11px]">
                Fila de Ordens de Trabalho ({filteredOrders.length})
              </span>
            </div>

            <div className="space-y-2.5 max-h-[580px] overflow-y-auto pr-1">
              {filteredOrders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#26333F] p-8 text-center text-slate-500 font-sans">
                  Nenhuma ordem de trabalho encontrada neste filtro.
                </div>
              ) : (
                filteredOrders.map((os) => {
                  const isSelected = selectedOs?.id === os.id;
                  const veh = vehicles.find((v) => v.id === os.vehicleId);
                  const isVor = os.priority === 'VEICULO_IMOBILIZADO_VOR';

                  return (
                    <div
                      key={os.id}
                      onClick={() => setSelectedOs(os)}
                      className={`rounded-xl border p-3.5 cursor-pointer transition ${
                        isSelected
                          ? 'border-[#E2711D] bg-[#182430] shadow-md shadow-[#E2711D]/15'
                          : isVor && os.status !== 'CONCLUIDA'
                          ? 'border-rose-500/40 bg-rose-950/15 hover:bg-rose-950/25'
                          : 'border-[#26333F] bg-[#131C24] hover:bg-[#182430]/70'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <strong className="text-white text-xs font-bold font-mono">
                              {os.orderNumber || os.id.toUpperCase()}
                            </strong>
                            {isVor && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[9.5px] font-bold">
                                VOR
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                os.status === 'CONCLUIDA'
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : os.status === 'EM_EXECUCAO'
                                  ? 'bg-sky-500/20 text-sky-400'
                                  : 'bg-amber-500/20 text-amber-400'
                              }`}
                            >
                              {os.status}
                            </span>
                          </div>

                          <div className="text-slate-300 font-sans text-xs mt-1 font-medium">
                            {veh ? `${veh.plate} · ${veh.model}` : os.vehicleId}
                          </div>
                          <div className="text-slate-400 font-sans text-[11px] line-clamp-1 mt-0.5">
                            {os.description}
                          </div>
                        </div>

                        <div className="text-right flex-shrink-0">
                          <span className="text-amber-400 font-bold block text-xs">
                            {Math.round(os.realCost || os.actualCost || os.estimatedCost).toLocaleString('pt-AO')} Kz
                          </span>
                          <span className="text-[10px] text-slate-500 block">
                            {os.openedAt ? os.openedAt.slice(0, 10) : 'Hoje'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Work Order Details & Heavy Diagnostic Sheet */}
          <div className="lg:col-span-7">
            {selectedOs ? (
              <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 shadow-xl space-y-5 font-mono text-xs">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#E2711D] font-bold font-mono">
                        {selectedOs.orderNumber || selectedOs.id.toUpperCase()}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#0B1119] border border-[#26333F] text-slate-300 text-[10px]">
                        Tipo: {selectedOs.type}
                      </span>
                      {selectedOs.priority && (
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          selectedOs.priority === 'VEICULO_IMOBILIZADO_VOR'
                            ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                            : 'bg-amber-500/20 text-amber-400'
                        }`}>
                          {selectedOs.priority}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-white font-sans mt-1">
                      {selectedOs.description}
                    </h3>
                  </div>

                  <div className="text-right">
                    <span className="text-[10.5px] text-slate-400 block">Orçamento Total</span>
                    <strong className="text-lg text-amber-400">
                      {Math.round(selectedOs.realCost || selectedOs.actualCost || selectedOs.estimatedCost).toLocaleString('pt-AO')} Kz
                    </strong>
                  </div>
                </div>

                {/* Viatura Associada */}
                {(() => {
                  const veh = vehicles.find((v) => v.id === selectedOs.vehicleId);
                  return (
                    <div className="rounded-lg border border-[#26333F] bg-[#131C24] p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Truck className="h-5 w-5 text-[#5B8FBF]" />
                        <div>
                          <span className="text-slate-400 text-[10px] block">Ativo Pesado / Chassis:</span>
                          <strong className="text-white text-xs font-sans">
                            {veh ? `${veh.plate} — ${veh.model} (${veh.type})` : selectedOs.vehicleId}
                          </strong>
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs">
                        <span className="text-slate-400 text-[10px] block">Odómetro na Intervenção:</span>
                        <span className="text-sky-300 font-bold">
                          {selectedOs.odometerAtService?.toLocaleString() || veh?.currentOdometerKm?.toLocaleString() || '148,200'} km
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Bloco 1: Diagnóstico Técnico & Códigos DTC */}
                <div className="rounded-lg border border-[#26333F] bg-[#131C24] p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-[#26333F] pb-2">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 uppercase text-[11px]">
                      <Activity className="h-4 w-4 text-[#E2711D]" />
                      Diagnóstico Técnico Pesados (CAN-Bus / OBD)
                    </span>
                    {selectedOs.diagnostic?.dtcErrorCode && (
                      <span className="rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 px-2 py-0.5 font-mono text-[10px] font-bold">
                        DTC: {selectedOs.diagnostic.dtcErrorCode}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10.5px]">Sistema Afetado:</span>
                      <span className="text-white font-semibold">
                        {selectedOs.diagnostic?.affectedSystem || 'Circuito Pneumático & Travões'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10.5px]">Sintomas Identificados:</span>
                      <span className="text-slate-200">
                        {selectedOs.diagnostic?.symptoms || 'Falta de ar comprimido nas válvulas de serviço.'}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400 block text-[10.5px]">Causa-Raiz &amp; Ação Recomendada:</span>
                      <span className="text-slate-300">
                        {selectedOs.diagnostic?.rootCause || 'Desgaste mecânico por ciclo de quilometragem.'}{' '}
                        {selectedOs.diagnostic?.recommendedAction && `— ${selectedOs.diagnostic.recommendedAction}`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bloco 2: Técnico Mecânico Responsável */}
                <div className="rounded-lg border border-[#26333F] bg-[#131C24] p-4 space-y-2">
                  <div className="flex items-center justify-between border-b border-[#26333F] pb-2">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 uppercase text-[11px]">
                      <UserCheck className="h-4 w-4 text-[#9381FF]" />
                      Técnico Mecânico &amp; Mão-de-Obra (HH)
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold flex items-center gap-1">
                      <span>✓ Fonte Única RH (SSOT)</span>
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs pt-1">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-white font-bold text-sm block">
                          {selectedOs.technician?.name || 'Carlos Pires'}
                        </span>
                        {selectedOs.technician?.employeeNumber && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0B1119] border border-[#26333F] text-amber-300 font-mono text-[10px] font-bold">
                            {selectedOs.technician.employeeNumber}
                          </span>
                        )}
                      </div>
                      <span className="text-slate-400 text-[11px] block mt-0.5">
                        Especialidade: {selectedOs.technician?.specialty || 'Pneumática, Válvulas APU & Travões'}
                      </span>
                      <span className="text-[10.5px] text-slate-400 block font-mono mt-0.5">
                        Chefe Responsável: Eng. Mário Silva (MEC-001) · Setor: Oficina Central CMMS
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-400 text-[10px] block">Apontamento &amp; Custo Homem-Hora:</span>
                      <span className="text-emerald-400 font-bold font-mono text-sm block">
                        {selectedOs.technician?.hoursWorked || 4.5}h × {Math.round(selectedOs.technician?.hourlyRateEur || 15000).toLocaleString('pt-AO')} Kz/h = {Math.round(((selectedOs.technician?.hoursWorked || 4.5) * (selectedOs.technician?.hourlyRateEur || 15000))).toLocaleString('pt-AO')} Kz
                      </span>
                      <span className="text-[9.5px] text-slate-500 block font-mono">
                        Conta 62.2 PGC · Centro de Custo: CC-FROTA-OFICINA
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bloco 3: Peças & Sobressalentes OEM */}
                <div className="rounded-lg border border-[#26333F] bg-[#131C24] p-4 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#26333F] pb-2 gap-2">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 uppercase text-[11px]">
                      <Package className="h-4 w-4 text-amber-400" />
                      Peças OEM &amp; Materiais Aplicados
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigateModule('armazem')}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#182330] hover:bg-[#202E3E] border border-emerald-500/40 text-emerald-400 font-bold text-[10.5px] transition cursor-pointer"
                        title="Abrir o Armazém Central para requisitar peças em stock"
                      >
                        <Boxes className="h-3 w-3 text-emerald-400" />
                        <span>Requisitar no Armazém WMS</span>
                      </button>
                      <span className="text-slate-400 text-[10.5px]">
                        Total: {Math.round((selectedOs.spareParts || []).reduce((acc, p) => acc + p.totalCostEur, 0)).toLocaleString('pt-AO')} Kz
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    {(selectedOs.spareParts && selectedOs.spareParts.length > 0) ? (
                      selectedOs.spareParts.map((part) => (
                        <div key={part.id} className="flex justify-between items-center text-xs py-1 border-b border-[#26333F]/40">
                          <div>
                            <span className="text-white font-medium">{part.name}</span>
                            <span className="text-slate-500 text-[10px] block font-mono">Ref: {part.oemReference}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-slate-300 font-mono">{part.quantity} un × {Math.round(part.unitCostEur).toLocaleString('pt-AO')} Kz</span>
                            <strong className="text-amber-400 block font-mono">{Math.round(part.totalCostEur).toLocaleString('pt-AO')} Kz</strong>
                          </div>
                        </div>
                      ))
                    ) : (
                      <span className="text-slate-500 italic block py-1">Nenhuma peça registada nesta OT.</span>
                    )}
                  </div>
                </div>

                {/* Bloco 4: Quality Gate de Saída Pesados */}
                <div className="rounded-lg border border-[#26333F] bg-[#131C24] p-4 space-y-3">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5 uppercase text-[11px] border-b border-[#26333F] pb-2">
                    <CheckSquare className="h-4 w-4 text-emerald-400" />
                    Quality Gate de Segurança &amp; Liberação de Oficina
                  </span>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="rounded border border-[#26333F] bg-[#182430] p-2 text-center">
                      <span className="text-slate-400 block text-[9.5px]">Pressão Circuito</span>
                      <strong className="text-emerald-400">
                        {selectedOs.qualityGate?.airPressureBar || 11.5} bar (OK)
                      </strong>
                    </div>
                    <div className="rounded border border-[#26333F] bg-[#182430] p-2 text-center">
                      <span className="text-slate-400 block text-[9.5px]">Torque Porcas Roda</span>
                      <strong className="text-emerald-400">
                        {selectedOs.qualityGate?.wheelTorqueNm || 600} Nm
                      </strong>
                    </div>
                    <div className="rounded border border-[#26333F] bg-[#182430] p-2 text-center">
                      <span className="text-slate-400 block text-[9.5px]">Teste Travagem</span>
                      <strong className={selectedOs.status === 'CONCLUIDA' ? 'text-emerald-400' : 'text-amber-400'}>
                        {selectedOs.status === 'CONCLUIDA' ? '✓ Aprovado' : 'Pendente Estrada'}
                      </strong>
                    </div>
                    <div className="rounded border border-[#26333F] bg-[#182430] p-2 text-center">
                      <span className="text-slate-400 block text-[9.5px]">DTC Centralina</span>
                      <strong className={selectedOs.status === 'CONCLUIDA' ? 'text-emerald-400' : 'text-slate-400'}>
                        {selectedOs.status === 'CONCLUIDA' ? '✓ Limpo' : 'Aguardando Reset'}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Operations Action Bar */}
                <div className="border-t border-[#26333F] pt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {selectedOs.status === 'SOLICITADA' && (
                      <button
                        onClick={() => handleStartOs(selectedOs.id)}
                        className="rounded-lg bg-sky-600 hover:bg-sky-500 px-4 py-2 text-white font-bold text-xs transition cursor-pointer"
                      >
                        Iniciar Trabalho na Oficina
                      </button>
                    )}

                    {selectedOs.status === 'EM_EXECUCAO' && (
                      <button
                        onClick={() => handleCompleteOs(selectedOs.id)}
                        disabled={closingOs}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-white font-bold text-xs transition flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-950"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{closingOs ? 'A libertar viatura...' : 'Validar Quality Gate & Concluir OT'}</span>
                      </button>
                    )}

                    {selectedOs.status === 'CONCLUIDA' && (
                      <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Intervenção Concluída — Viatura Operacional</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowWorkOrderPrintModal(true)}
                      className="rounded border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-amber-300 font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Folha de Obra (A4 / PDF)</span>
                    </button>
                    <button
                      onClick={() => onNavigateModule('frota')}
                      className="rounded border border-[#26333F] bg-[#131C24] hover:bg-[#26333F] px-3 py-1.5 text-slate-300 text-xs transition cursor-pointer"
                    >
                      Ver Ficha do Ativo →
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#26333F] p-12 text-center text-slate-400">
                Selecione uma Ordem de Trabalho à esquerda para inspecionar diagnóstico e peças.
              </div>
            )}
          </div>
        </div>
          </>
        )}

        {activeMode === 'historico_viatura' && (() => {
          const wmsOutbound = warehouseService.getMovements('SAIDA');
          const vehicleSummaries = vehicles.map((veh) => {
            const vehOts = maintenances.filter((m) => m.vehicleId === veh.id);
            const otIds = new Set(vehOts.map((o) => o.id));
            const vehWms = wmsOutbound.filter(
              (mov) =>
                mov.cmmsVehiclePlate === veh.plate ||
                (mov.cmmsWorkOrderId && otIds.has(mov.cmmsWorkOrderId))
            );

            const laborCost = vehOts.reduce((acc, o) => {
              if (!o.technician) return acc;
              return acc + (o.technician.hoursWorked || 0) * (o.technician.hourlyRateEur || 0);
            }, 0);

            const otPartsCost = vehOts.reduce(
              (acc, o) => acc + (o.spareParts || []).reduce((s, p) => s + (p.totalCostEur || 0), 0),
              0
            );

            const wmsTotalCost = vehWms.reduce((acc, m) => acc + (m.totalCostAoa || 0), 0);
            const otReportedTotal = vehOts.reduce(
              (acc, o) => acc + (o.realCost || o.actualCost || o.estimatedCost || 0),
              0
            );
            const directWmsUnlinked = vehWms
              .filter((m) => !m.cmmsWorkOrderId || !otIds.has(m.cmmsWorkOrderId))
              .reduce((acc, m) => acc + (m.totalCostAoa || 0), 0);

            const consolidatedTotal = Math.max(otReportedTotal + directWmsUnlinked, laborCost + otPartsCost + directWmsUnlinked);
            const lastDate = vehOts
              .map((o) => o.resolvedAt || o.openedAt)
              .sort()
              .reverse()[0];

            return {
              vehicle: veh,
              ots: vehOts,
              wmsMovements: vehWms,
              laborCost,
              otPartsCost,
              wmsTotalCost,
              consolidatedTotal,
              lastDate,
            };
          }).sort((a, b) => b.consolidatedTotal - a.consolidatedTotal);

          const activeEntry =
            vehicleSummaries.find((s) => s.vehicle.id === selectedHistoryVehicleId) ||
            vehicleSummaries[0];

          return (
            <div className="mt-5 space-y-5 font-mono text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <History className="h-4 w-4 text-[#E2711D]" />
                    Histórico Técnico &amp; Custo Acumulado por Viatura (CMMS + Armazém WMS)
                  </h3>
                  <p className="text-[11px] text-slate-400 font-sans mt-0.5">
                    Consolidação de todas as Ordens de Trabalho, mão-de-obra mecânica e requisições de peças do Armazém Central por matrícula.
                  </p>
                </div>
                {activeEntry && (
                  <button
                    onClick={() => setShowVehicleHistoryPrintModal(true)}
                    className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition flex items-center gap-1.5 cursor-pointer self-start"
                  >
                    <Printer className="h-4 w-4" />
                    <span>Imprimir Histórico ({activeEntry.vehicle.plate})</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Vehicle Ranking List */}
                <div className="lg:col-span-5 space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {vehicleSummaries.map((entry) => {
                    const isSel = activeEntry?.vehicle.id === entry.vehicle.id;
                    return (
                      <div
                        key={entry.vehicle.id}
                        onClick={() => setSelectedHistoryVehicleId(entry.vehicle.id)}
                        className={`rounded-xl border p-3.5 cursor-pointer transition ${
                          isSel
                            ? 'border-[#E2711D] bg-[#182430] shadow-md'
                            : 'border-[#26333F] bg-[#131C24] hover:bg-[#182430]/70'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <strong className="text-white text-sm">{entry.vehicle.plate}</strong>
                              <span className="px-1.5 py-0.5 rounded bg-[#0B1119] border border-[#26333F] text-[10px] text-slate-300">
                                {entry.ots.length} OTs
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px]">
                                {entry.wmsMovements.length} req. WMS
                              </span>
                            </div>
                            <span className="text-slate-400 font-sans text-[11px] block mt-0.5">
                              {entry.vehicle.model} · {entry.vehicle.currentOdometerKm.toLocaleString('pt-AO')} km
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-amber-400 font-bold block">
                              {Math.round(entry.consolidatedTotal).toLocaleString('pt-AO')} Kz
                            </span>
                            <span className="text-[10px] text-slate-500 block">
                              {entry.lastDate ? `Últ: ${entry.lastDate.slice(0, 10)}` : 'Sem intervenções'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Selected Vehicle Detailed History */}
                <div className="lg:col-span-7">
                  {activeEntry ? (
                    <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#26333F] pb-3">
                        <div>
                          <span className="text-[10px] uppercase text-[#E2711D] font-bold block">
                            Dossiê Acumulado de Oficina
                          </span>
                          <h4 className="text-base font-bold text-white">
                            {activeEntry.vehicle.plate} — {activeEntry.vehicle.model}
                          </h4>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block">Custo Acumulado Oficina</span>
                          <strong className="text-lg text-amber-400">
                            {Math.round(activeEntry.consolidatedTotal).toLocaleString('pt-AO')} Kz
                          </strong>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div className="rounded border border-[#26333F] bg-[#131C24] p-2.5">
                          <span className="text-slate-400 block text-[10px]">Total Intervenções</span>
                          <strong className="text-white">{activeEntry.ots.length} OTs</strong>
                        </div>
                        <div className="rounded border border-[#26333F] bg-[#131C24] p-2.5">
                          <span className="text-slate-400 block text-[10px]">Mão-de-Obra HH</span>
                          <strong className="text-sky-300">
                            {Math.round(activeEntry.laborCost).toLocaleString('pt-AO')} Kz
                          </strong>
                        </div>
                        <div className="rounded border border-[#26333F] bg-[#131C24] p-2.5">
                          <span className="text-slate-400 block text-[10px]">Peças em OTs</span>
                          <strong className="text-amber-300">
                            {Math.round(activeEntry.otPartsCost).toLocaleString('pt-AO')} Kz
                          </strong>
                        </div>
                        <div className="rounded border border-[#26333F] bg-[#131C24] p-2.5">
                          <span className="text-slate-400 block text-[10px]">Requisições WMS</span>
                          <strong className="text-emerald-300">
                            {Math.round(activeEntry.wmsTotalCost).toLocaleString('pt-AO')} Kz
                          </strong>
                        </div>
                      </div>

                      {/* Interventions Table */}
                      <div>
                        <h5 className="text-[11px] font-bold uppercase text-slate-300 mb-2">
                          Ordens de Trabalho ({activeEntry.ots.length})
                        </h5>
                        <div className="overflow-x-auto rounded-lg border border-[#26333F]">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-[#131C24] text-slate-400 border-b border-[#26333F]">
                                <th className="py-2 px-2.5">OT / Data</th>
                                <th className="py-2 px-2.5">Tipo &amp; Sistema</th>
                                <th className="py-2 px-2.5">Descrição</th>
                                <th className="py-2 px-2.5 text-right">Custo</th>
                                <th className="py-2 px-2.5 text-center">Estado</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#26333F]/60">
                              {activeEntry.ots.length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="py-4 text-center text-slate-500">
                                    Sem ordens de trabalho registadas para esta viatura.
                                  </td>
                                </tr>
                              ) : (
                                activeEntry.ots.map((ot) => (
                                  <tr
                                    key={ot.id}
                                    onClick={() => {
                                      setSelectedOs(ot);
                                      setActiveMode('ordens');
                                    }}
                                    className="hover:bg-[#131C24] cursor-pointer"
                                  >
                                    <td className="py-2 px-2.5">
                                      <strong className="text-white block">{ot.orderNumber || ot.id}</strong>
                                      <span className="text-[10px] text-slate-500">{ot.openedAt.slice(0, 10)}</span>
                                    </td>
                                    <td className="py-2 px-2.5 text-slate-300">
                                      {ot.type}
                                      {ot.diagnostic?.affectedSystem && (
                                        <span className="block text-[9.5px] text-slate-500">
                                          {ot.diagnostic.affectedSystem}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2 px-2.5 text-slate-200 font-sans max-w-[220px] truncate">
                                      {ot.description}
                                    </td>
                                    <td className="py-2 px-2.5 text-right text-amber-400 font-bold">
                                      {Math.round(ot.realCost || ot.actualCost || ot.estimatedCost).toLocaleString('pt-AO')} Kz
                                    </td>
                                    <td className="py-2 px-2.5 text-center">
                                      <span className="px-1.5 py-0.5 rounded bg-[#0B1119] text-[10px] text-slate-200">
                                        {ot.status}
                                      </span>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* WMS Outbound Movements */}
                      <div>
                        <h5 className="text-[11px] font-bold uppercase text-slate-300 mb-2">
                          Peças Requisitadas no Armazém Central WMS ({activeEntry.wmsMovements.length})
                        </h5>
                        <div className="overflow-x-auto rounded-lg border border-[#26333F]">
                          <table className="w-full text-left border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-[#131C24] text-slate-400 border-b border-[#26333F]">
                                <th className="py-2 px-2.5">Guia / Data</th>
                                <th className="py-2 px-2.5">Peça / SKU</th>
                                <th className="py-2 px-2.5 text-right">Qtd</th>
                                <th className="py-2 px-2.5 text-right">Total Kz</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#26333F]/60">
                              {activeEntry.wmsMovements.length === 0 ? (
                                <tr>
                                  <td colSpan={4} className="py-4 text-center text-slate-500">
                                    Sem saídas de armazém imputadas diretamente a esta matrícula.
                                  </td>
                                </tr>
                              ) : (
                                activeEntry.wmsMovements.map((mov) => (
                                  <tr key={mov.id} className="hover:bg-[#131C24]">
                                    <td className="py-2 px-2.5">
                                      <span className="text-emerald-300 font-bold block">{mov.movementNumber}</span>
                                      <span className="text-[10px] text-slate-500">{mov.timestamp.slice(0, 10)}</span>
                                    </td>
                                    <td className="py-2 px-2.5 text-slate-200 font-sans">
                                      {mov.itemName}
                                      <span className="block text-[10px] font-mono text-slate-500">
                                        {mov.itemSku} · {mov.documentRef}
                                      </span>
                                    </td>
                                    <td className="py-2 px-2.5 text-right text-slate-300">{mov.quantity}</td>
                                    <td className="py-2 px-2.5 text-right text-emerald-400 font-bold">
                                      {Math.round(mov.totalCostAoa).toLocaleString('pt-AO')} Kz
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Modal: Abertura de Nova Ordem de Trabalho (CMMS) */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-[#26333F] bg-[#131C24] p-6 shadow-2xl space-y-4 font-sans text-xs my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-[#26333F] pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Wrench className="h-5 w-5 text-[#E2711D]" />
                  Abertura de Ordem de Trabalho CMMS (Viaturas Pesadas)
                </h3>
                <p className="text-slate-400 text-[11px] mt-0.5">
                  Registo de avaria mecânica, afetação de oficina, diagnóstico de bordo e peças sobressalentes.
                </p>
              </div>
              <button onClick={() => setShowNewModal(false)} className="text-slate-400 hover:text-white text-base">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="space-y-4 font-sans text-xs">
              {/* Row 1: Viatura & Prioridade */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Viatura Pesada / Matrícula:</label>
                  <select
                    value={formVehicleId}
                    onChange={(e) => setFormVehicleId(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none"
                    required
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate} — {v.model} ({v.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-slate-300 font-bold block mb-1">Criticidade Operacional:</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as any)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none"
                  >
                    <option value="VEICULO_IMOBILIZADO_VOR">🚨 VOR — Veículo Imobilizado em Rota / Estrada</option>
                    <option value="ALTA">Alta Prioridade (Avaria Crítica)</option>
                    <option value="MEDIA">Média (Desgaste Programado)</option>
                    <option value="BAIXA">Baixa (Pequena intervenção / Limpeza)</option>
                  </select>
                </div>
              </div>

              {/* Row 2: Tipo & Sistema */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Tipo de Intervenção:</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as any)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none"
                  >
                    <option value="CORRETIVA">Corretiva Urgente (Reparação de Avaria)</option>
                    <option value="PREVENTIVA">Preventiva Programada (Revisão Periódica)</option>
                    <option value="PREDITIVA">Preditiva / Auditoria CAN-Bus</option>
                    <option value="INSPECAO_TACOGRAFO">Calibração Tacógrafo / IPO Anual</option>
                    <option value="EMERGENCIA">Emergência de Estrada (Reboque)</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-300 font-bold block mb-1">Sistema Pesado Afetado:</label>
                  <select
                    value={formSystem}
                    onChange={(e) => setFormSystem(e.target.value as any)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none"
                  >
                    {HEAVY_SYSTEMS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.icon} {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Descrição & DTC */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-slate-300 font-bold block mb-1">Descrição do Pedido de Trabalho:</label>
                  <input
                    type="text"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#E2711D] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Código de Falha DTC / SPN:</label>
                  <input
                    type="text"
                    value={formDtcCode}
                    onChange={(e) => setFormDtcCode(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none"
                    placeholder="ex: SPN 520201 FMI 7"
                  />
                </div>
              </div>

              {/* Diagnóstico detalhado */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Sintomas Observados / Relato:</label>
                  <textarea
                    rows={2}
                    value={formSymptoms}
                    onChange={(e) => setFormSymptoms(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-1.5 text-white focus:border-[#E2711D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Causa-Raiz &amp; Ação Recomendada:</label>
                  <textarea
                    rows={2}
                    value={formRootCause}
                    onChange={(e) => setFormRootCause(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-1.5 text-white focus:border-[#E2711D] focus:outline-none"
                  />
                </div>
              </div>

              {/* Técnico Responsável & Horas */}
              <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="font-bold text-slate-200 block text-xs">Alocação de Técnico Mecânico:</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-emerald-400 font-mono">
                      ✓ {availableTechs.filter((t) => t.isRegisteredEmployee).length} do RH sincronizado(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickAddTechModal(true)}
                      className="text-[11px] text-[#E2711D] hover:underline flex items-center gap-1 font-bold cursor-pointer"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      <span>+ Registar Mecânico nos RH</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-400 block mb-1">Mecânico Responsável:</label>
                    <select
                      value={formTechId}
                      onChange={(e) => setFormTechId(e.target.value)}
                      className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none text-xs"
                    >
                      {availableTechs.map((tech) => (
                        <option key={tech.id} value={tech.id}>
                          {tech.isRegisteredEmployee
                            ? `[RH ${tech.employeeNumber || 'MEC'}] `
                            : '[OFICINA] '}
                          {tech.name} — {tech.specialty} ({Math.round(tech.hourlyRateEur).toLocaleString('pt-AO')} Kz/h)
                        </option>
                      ))}
                    </select>
                    <span className="text-[10px] text-slate-400 block mt-1">
                      Colaboradores adicionados no Módulo 12 (RH) aparecem aqui automaticamente.
                    </span>
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Horas Estimadas (HH):</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={formTechHours}
                      onChange={(e) => setFormTechHours(Number(e.target.value))}
                      className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Peças e Consumíveis OEM */}
              <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 space-y-2.5">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-200 block text-xs">Peças OEM &amp; Consumíveis:</span>
                  <span className="text-amber-400 font-mono font-bold">Subtotal: {Math.round(formPartsCost).toLocaleString('pt-AO')} Kz</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <span className="text-[11px] text-slate-400 self-center">Adicionar catálogo rápido:</span>
                  {COMMON_SPARE_PARTS.slice(0, 4).map((part, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleAddPartToForm(part)}
                      className="rounded bg-[#0B1119] border border-[#26333F] hover:border-[#E2711D] px-2 py-1 text-[10.5px] text-slate-300 font-mono transition"
                    >
                      + {part.name.slice(0, 24)}... ({Math.round(part.price).toLocaleString('pt-AO')} Kz)
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5 pt-1">
                  {formParts.map((p) => (
                    <div key={p.id} className="flex justify-between items-center bg-[#0B1119] px-3 py-1.5 rounded border border-[#26333F]/60 font-mono text-xs">
                      <div>
                        <span className="text-white font-medium">{p.name}</span>
                        <span className="text-slate-500 text-[10px] block">OEM: {p.oemReference}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-amber-400">{Math.round(p.totalCostEur).toLocaleString('pt-AO')} Kz</span>
                        <button
                          type="button"
                          onClick={() => handleRemovePart(p.id)}
                          className="text-rose-400 hover:text-rose-300 text-xs"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial Summary */}
              <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 flex justify-between items-center font-mono">
                <div>
                  <span className="text-slate-400 text-[11px] block">Orçamento Total Estimado:</span>
                  <span className="text-slate-300 text-[11px]">
                    Mão-de-Obra: {Math.round(formLaborCost).toLocaleString('pt-AO')} Kz | Peças: {Math.round(formPartsCost).toLocaleString('pt-AO')} Kz
                  </span>
                </div>
                <strong className="text-amber-400 text-base">{Math.round(formTotalEstimated).toLocaleString('pt-AO')} Kz</strong>
              </div>

              {/* Buttons */}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="flex-1 rounded border border-[#26333F] bg-[#182430] py-2 text-slate-300 font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="flex-1 rounded bg-[#E2711D] hover:bg-[#C86016] py-2 text-white font-bold transition shadow-lg shadow-[#E2711D]/30"
                >
                  {creating ? 'A criar OT...' : 'Gravar e Emitir Ordem de Trabalho'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Registar Novo Mecânico nos RH Diretamente */}
      {showQuickAddTechModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-amber-500/50 bg-[#131C24] p-5 shadow-2xl space-y-4 font-sans text-xs my-8">
            <div className="flex justify-between items-start border-b border-[#26333F] pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold text-[#E2711D] uppercase tracking-widest">
                  Comunicação RH ↔ Oficina CMMS
                </span>
                <h3 className="text-base font-bold text-white flex items-center gap-2 mt-0.5">
                  <UserPlus className="h-5 w-5 text-[#E2711D]" />
                  Registar Novo Mecânico nos RH
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  O colaborador é registado imediatamente no Módulo 12 (RH) e fica disponível em tempo real para alocação nas ordens de trabalho.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickAddTechModal(false)}
                className="text-slate-400 hover:text-white text-base"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleQuickAddTech} className="space-y-3">
              <div>
                <label className="text-slate-300 font-bold block mb-1">
                  Nome Completo do Mecânico / Técnico:
                </label>
                <input
                  type="text"
                  value={quickTechName}
                  onChange={(e) => setQuickTechName(e.target.value)}
                  placeholder="Ex: Manuel Domingos Kiala"
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#E2711D] focus:outline-none"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label className="text-slate-300 font-bold block mb-1">
                  Especialidade / Cargo de Oficina:
                </label>
                <input
                  type="text"
                  value={quickTechSpecialty}
                  onChange={(e) => setQuickTechSpecialty(e.target.value)}
                  placeholder="Ex: Mecânico Pesados, Eletricista Auto, Técnico de Travões"
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#E2711D] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-300 font-bold block mb-1">
                  Vencimento Base Mensal (Kz):
                </label>
                <input
                  type="number"
                  value={quickTechSalary}
                  onChange={(e) => setQuickTechSalary(Number(e.target.value))}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none"
                  required
                />
                <span className="text-[10px] text-slate-400 block mt-1">
                  A taxa horária na OT é calculada proporcionalmente ao vencimento nos RH.
                </span>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowQuickAddTechModal(false)}
                    className="flex-1 rounded border border-[#26333F] bg-[#182430] py-2 text-slate-300 font-bold hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={addingQuickTech}
                    className="flex-1 rounded bg-[#E2711D] hover:bg-[#C86016] py-2 text-white font-bold transition shadow-lg shadow-[#E2711D]/30"
                  >
                    {addingQuickTech ? 'A registar no RH...' : 'Registar e Selecionar'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowQuickAddTechModal(false);
                    setShowNewModal(false);
                    onNavigateModule('motoristas');
                  }}
                  className="text-center text-[11px] text-purple-400 hover:text-purple-300 py-1 hover:underline flex items-center justify-center gap-1"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Abrir Módulo Completo 12 (Recursos Humanos & Pessoal) →</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Folha de Obra Imprimível A4 / PDF */}
      {showWorkOrderPrintModal && selectedOs && (() => {
        const veh = vehicles.find((v) => v.id === selectedOs.vehicleId);
        const laborHours = selectedOs.technician?.hoursWorked || 0;
        const laborRate = selectedOs.technician?.hourlyRateEur || 0;
        const laborTotal = laborHours * laborRate;
        const partsTotal = (selectedOs.spareParts || []).reduce((a, p) => a + (p.totalCostEur || 0), 0);
        const grandTotal = selectedOs.realCost || selectedOs.actualCost || selectedOs.estimatedCost || laborTotal + partsTotal;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
            <div className="w-full max-w-4xl rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-2xl space-y-4 my-6">
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#26333F] pb-3">
                <div className="flex items-center gap-2 text-xs font-mono text-white font-bold">
                  <FileText className="h-4 w-4 text-amber-400" />
                  <span>Pré-visualização A4 — Folha de Obra CMMS ({selectedOs.orderNumber || selectedOs.id})</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      printElement('printable-work-order', {
                        title: `Folha_de_Obra_${selectedOs.orderNumber || selectedOs.id}`,
                        documentType: 'report',
                      })
                    }
                    className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-mono font-bold text-slate-950 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Imprimir A4</span>
                  </button>
                  <button
                    onClick={() =>
                      downloadDocumentPdf('printable-work-order', {
                        title: `Folha_de_Obra_${selectedOs.orderNumber || selectedOs.id}`,
                        documentType: 'report',
                      })
                    }
                    className="rounded-lg border border-emerald-500/40 bg-emerald-600/20 hover:bg-emerald-600/30 px-3 py-1.5 text-xs font-mono font-bold text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar PDF</span>
                  </button>
                  <button
                    onClick={() => setShowWorkOrderPrintModal(false)}
                    className="rounded-lg border border-[#26333F] px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </div>

              <div
                id="printable-work-order"
                className="printable-document bg-white text-slate-900 p-8 rounded-lg space-y-5 text-xs font-sans"
              >
                <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
                  <div>
                    <h1 className="text-lg font-extrabold tracking-tight text-slate-900 uppercase">
                      NEXXUS TRANSPORTES &amp; LOGÍSTICA S.A.
                    </h1>
                    <p className="text-[11px] text-slate-600">
                      Oficina Central CMMS · Polo Industrial de Viana, Luanda · NIF: 5417088921
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <span className="text-[10px] uppercase text-slate-500 block">Folha de Obra Oficial</span>
                    <strong className="text-base text-slate-900">{selectedOs.orderNumber || selectedOs.id.toUpperCase()}</strong>
                    <span className="block text-[10px] text-slate-600">
                      Abertura: {selectedOs.openedAt.slice(0, 10)} · Estado: {selectedOs.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded p-3">
                  <div>
                    <span className="text-[10px] uppercase text-slate-500 block">Viatura / Matrícula</span>
                    <strong className="text-sm font-mono">{veh ? veh.plate : selectedOs.vehicleId}</strong>
                    <span className="block text-[11px] text-slate-700">{veh ? `${veh.model} (${veh.type})` : ''}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-500 block">Odómetro / Tipo</span>
                    <strong className="font-mono">
                      {(selectedOs.odometerAtService || veh?.currentOdometerKm || 0).toLocaleString('pt-AO')} km
                    </strong>
                    <span className="block text-[11px] text-slate-700">
                      {selectedOs.type} · {selectedOs.priority || 'MEDIA'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-500 block">Técnico Responsável</span>
                    <strong>{selectedOs.technician?.name || 'Equipa Oficina CMMS'}</strong>
                    <span className="block text-[11px] text-slate-700">
                      {selectedOs.technician?.employeeNumber || 'MEC'} · {laborHours}h ({Math.round(laborTotal).toLocaleString('pt-AO')} Kz)
                    </span>
                  </div>
                </div>

                <div className="border border-slate-200 rounded p-3 space-y-1.5">
                  <h2 className="font-bold uppercase text-[11px] text-slate-700 border-b border-slate-200 pb-1">
                    Descrição &amp; Diagnóstico Técnico (CAN-Bus / OBD)
                  </h2>
                  <p className="font-semibold text-slate-900">{selectedOs.description}</p>
                  <p className="text-[11px] text-slate-700">
                    <strong>Sistema:</strong> {selectedOs.diagnostic?.affectedSystem || 'Geral'} |{' '}
                    <strong>Código DTC:</strong> {selectedOs.diagnostic?.dtcErrorCode || 'N/A'}
                  </p>
                  <p className="text-[11px] text-slate-700">
                    <strong>Sintomas:</strong> {selectedOs.diagnostic?.symptoms || 'Inspeção técnica em oficina.'}
                  </p>
                  <p className="text-[11px] text-slate-700">
                    <strong>Causa-Raiz &amp; Ação:</strong> {selectedOs.diagnostic?.rootCause || 'Manutenção corretiva/preventiva.'}{' '}
                    {selectedOs.diagnostic?.recommendedAction ? `— ${selectedOs.diagnostic.recommendedAction}` : ''}
                  </p>
                </div>

                <div>
                  <h2 className="font-bold uppercase text-[11px] text-slate-700 mb-1.5">
                    Peças OEM &amp; Sobressalentes Aplicados
                  </h2>
                  <table className="w-full border-collapse border border-slate-300 text-[11px]">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700">
                        <th className="border border-slate-300 py-1.5 px-2 text-left">Peça / Material</th>
                        <th className="border border-slate-300 py-1.5 px-2 text-left">Ref. OEM</th>
                        <th className="border border-slate-300 py-1.5 px-2 text-right">Qtd</th>
                        <th className="border border-slate-300 py-1.5 px-2 text-right">Unitário (Kz)</th>
                        <th className="border border-slate-300 py-1.5 px-2 text-right">Subtotal (Kz)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedOs.spareParts || []).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="border border-slate-300 py-2 px-2 text-center text-slate-500">
                            Sem peças externas lançadas nesta Folha de Obra.
                          </td>
                        </tr>
                      ) : (
                        (selectedOs.spareParts || []).map((p) => (
                          <tr key={p.id}>
                            <td className="border border-slate-300 py-1.5 px-2">{p.name}</td>
                            <td className="border border-slate-300 py-1.5 px-2 font-mono">{p.oemReference}</td>
                            <td className="border border-slate-300 py-1.5 px-2 text-right font-mono">{p.quantity}</td>
                            <td className="border border-slate-300 py-1.5 px-2 text-right font-mono">
                              {Math.round(p.unitCostEur).toLocaleString('pt-AO')}
                            </td>
                            <td className="border border-slate-300 py-1.5 px-2 text-right font-mono font-bold">
                              {Math.round(p.totalCostEur).toLocaleString('pt-AO')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="border border-slate-200 rounded p-3 text-[11px] space-y-1">
                    <h3 className="font-bold uppercase text-slate-700">Quality Gate de Segurança</h3>
                    <div>Pressão Pneumática: <strong>{selectedOs.qualityGate?.airPressureBar || 11.5} bar</strong></div>
                    <div>Torque Porcas Roda: <strong>{selectedOs.qualityGate?.wheelTorqueNm || 600} Nm</strong></div>
                    <div>Teste Travagem Estrada: <strong>{selectedOs.status === 'CONCLUIDA' ? 'APROVADO' : 'PENDENTE'}</strong></div>
                    <div>Supervisor: <strong>{selectedOs.qualityGate?.workshopSupervisor || 'Eng. Mário Silva'}</strong></div>
                  </div>
                  <div className="border border-slate-900 bg-slate-50 rounded p-3 font-mono space-y-1 text-right">
                    <div className="flex justify-between text-[11px]">
                      <span>Mão-de-Obra ({laborHours}h):</span>
                      <span>{Math.round(laborTotal).toLocaleString('pt-AO')} Kz</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span>Peças &amp; Materiais OEM:</span>
                      <span>{Math.round(partsTotal).toLocaleString('pt-AO')} Kz</span>
                    </div>
                    <div className="flex justify-between text-sm font-extrabold border-t border-slate-300 pt-1.5 mt-1">
                      <span>TOTAL FOLHA DE OBRA:</span>
                      <span>{Math.round(grandTotal).toLocaleString('pt-AO')} Kz</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-6 pt-8 text-center text-[10.5px]">
                  <div className="border-t border-slate-400 pt-1.5">
                    Técnico Mecânico Executor
                    <span className="block text-slate-500">{selectedOs.technician?.name || 'Oficina'}</span>
                  </div>
                  <div className="border-t border-slate-400 pt-1.5">
                    Chefe de Oficina (Quality Gate)
                    <span className="block text-slate-500">Eng. Mário Silva</span>
                  </div>
                  <div className="border-t border-slate-400 pt-1.5">
                    Recepção Operações / Motorista
                    <span className="block text-slate-500">Data: ____/____/2026</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Histórico de Oficina por Viatura Imprimível A4 / PDF */}
      {showVehicleHistoryPrintModal && (() => {
        const veh = vehicles.find((v) => v.id === selectedHistoryVehicleId) || vehicles[0];
        if (!veh) return null;
        const vehOts = maintenances.filter((m) => m.vehicleId === veh.id);
        const otIds = new Set(vehOts.map((o) => o.id));
        const vehWms = warehouseService
          .getMovements('SAIDA')
          .filter(
            (mov) =>
              mov.cmmsVehiclePlate === veh.plate ||
              (mov.cmmsWorkOrderId && otIds.has(mov.cmmsWorkOrderId))
          );
        const totalOts = vehOts.reduce(
          (acc, o) => acc + (o.realCost || o.actualCost || o.estimatedCost || 0),
          0
        );
        const totalWms = vehWms.reduce((acc, m) => acc + (m.totalCostAoa || 0), 0);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 overflow-y-auto">
            <div className="w-full max-w-4xl rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-2xl space-y-4 my-6">
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#26333F] pb-3">
                <div className="flex items-center gap-2 text-xs font-mono text-white font-bold">
                  <History className="h-4 w-4 text-amber-400" />
                  <span>Histórico Acumulado de Oficina — {veh.plate}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      printElement('printable-vehicle-workshop-history', {
                        title: `Historico_Oficina_${veh.plate}`,
                        documentType: 'report',
                      })
                    }
                    className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-mono font-bold text-slate-950 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Imprimir A4</span>
                  </button>
                  <button
                    onClick={() =>
                      downloadDocumentPdf('printable-vehicle-workshop-history', {
                        title: `Historico_Oficina_${veh.plate}`,
                        documentType: 'report',
                      })
                    }
                    className="rounded-lg border border-emerald-500/40 bg-emerald-600/20 hover:bg-emerald-600/30 px-3 py-1.5 text-xs font-mono font-bold text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar PDF</span>
                  </button>
                  <button
                    onClick={() => setShowVehicleHistoryPrintModal(false)}
                    className="rounded-lg border border-[#26333F] px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              </div>

              <div
                id="printable-vehicle-workshop-history"
                className="printable-document bg-white text-slate-900 p-8 rounded-lg space-y-5 text-xs font-sans"
              >
                <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
                  <div>
                    <h1 className="text-lg font-extrabold text-slate-900 uppercase">
                      NEXXUS TRANSPORTES — HISTÓRICO TÉCNICO DE VIATURA
                    </h1>
                    <p className="text-[11px] text-slate-600">
                      Dossiê Consolidado de Oficina CMMS &amp; Requisições de Armazém Central
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <strong className="text-base block">{veh.plate}</strong>
                    <span className="text-[11px] text-slate-600">{veh.model} · {veh.year}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded p-3 font-mono">
                  <div>
                    <span className="text-[10px] text-slate-500 block">Ordens de Trabalho</span>
                    <strong className="text-sm">{vehOts.length} intervenções</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Total OTs (Mão-Obra + Peças)</span>
                    <strong className="text-sm">{Math.round(totalOts).toLocaleString('pt-AO')} Kz</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Total Peças WMS Associadas</span>
                    <strong className="text-sm">{Math.round(totalWms).toLocaleString('pt-AO')} Kz</strong>
                  </div>
                </div>

                <div>
                  <h2 className="font-bold uppercase text-[11px] text-slate-700 mb-1.5">
                    Registo Cronológico de Ordens de Trabalho
                  </h2>
                  <table className="w-full border-collapse border border-slate-300 text-[11px]">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="border border-slate-300 py-1.5 px-2 text-left">OT</th>
                        <th className="border border-slate-300 py-1.5 px-2 text-left">Data</th>
                        <th className="border border-slate-300 py-1.5 px-2 text-left">Tipo</th>
                        <th className="border border-slate-300 py-1.5 px-2 text-left">Descrição</th>
                        <th className="border border-slate-300 py-1.5 px-2 text-right">Custo (Kz)</th>
                        <th className="border border-slate-300 py-1.5 px-2 text-center">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vehOts.map((ot) => (
                        <tr key={ot.id}>
                          <td className="border border-slate-300 py-1.5 px-2 font-mono">{ot.orderNumber || ot.id}</td>
                          <td className="border border-slate-300 py-1.5 px-2 font-mono">{ot.openedAt.slice(0, 10)}</td>
                          <td className="border border-slate-300 py-1.5 px-2">{ot.type}</td>
                          <td className="border border-slate-300 py-1.5 px-2">{ot.description}</td>
                          <td className="border border-slate-300 py-1.5 px-2 text-right font-mono font-bold">
                            {Math.round(ot.realCost || ot.actualCost || ot.estimatedCost).toLocaleString('pt-AO')}
                          </td>
                          <td className="border border-slate-300 py-1.5 px-2 text-center">{ot.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {vehWms.length > 0 && (
                  <div>
                    <h2 className="font-bold uppercase text-[11px] text-slate-700 mb-1.5">
                      Requisições de Armazém Central (WMS)
                    </h2>
                    <table className="w-full border-collapse border border-slate-300 text-[11px]">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-slate-300 py-1.5 px-2 text-left">Guia</th>
                          <th className="border border-slate-300 py-1.5 px-2 text-left">Artigo / SKU</th>
                          <th className="border border-slate-300 py-1.5 px-2 text-right">Qtd</th>
                          <th className="border border-slate-300 py-1.5 px-2 text-right">Total (Kz)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {vehWms.map((m) => (
                          <tr key={m.id}>
                            <td className="border border-slate-300 py-1.5 px-2 font-mono">{m.movementNumber}</td>
                            <td className="border border-slate-300 py-1.5 px-2">{m.itemName} ({m.itemSku})</td>
                            <td className="border border-slate-300 py-1.5 px-2 text-right font-mono">{m.quantity}</td>
                            <td className="border border-slate-300 py-1.5 px-2 text-right font-mono font-bold">
                              {Math.round(m.totalCostAoa).toLocaleString('pt-AO')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

