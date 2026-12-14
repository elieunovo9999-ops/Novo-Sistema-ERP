import React, { useMemo, useState } from 'react';
import {
  Truck,
  PlusCircle,
  Wrench,
  ShieldCheck,
  AlertTriangle,
  FileText,
  Edit3,
  Receipt,
  Search,
  CheckCircle2,
  XCircle,
  Building2,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';
import {
  MaintenanceRecord,
  Vehicle,
  VehicleAccidentDetails,
  VehicleStatus,
} from '../../types';
import { fleetService } from '../../services/fleetService';
import { db } from '../../services/storage';
import { supplierPayablesService } from '../../services/supplierPayablesService';
import { DepartmentPurchaseBar } from './wms/PurchaseRequestTracker';

interface FrotaStationProps {
  vehicles: Vehicle[];
  maintenances?: MaintenanceRecord[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

function getDaysUntil(dateStr?: string): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function formatDeadlineBadge(dateStr?: string) {
  if (!dateStr) {
    return { label: 'Não definido', cls: 'text-slate-500' };
  }
  const days = getDaysUntil(dateStr);
  if (days === null) {
    return { label: dateStr, cls: 'text-slate-300' };
  }
  if (days < 0) {
    return { label: `${dateStr} (Vencido há ${Math.abs(days)}d)`, cls: 'text-rose-400 font-bold' };
  }
  if (days <= 30) {
    return { label: `${dateStr} (${days}d)`, cls: 'text-amber-400 font-bold' };
  }
  return { label: `${dateStr} (${days}d)`, cls: 'text-emerald-400' };
}

const STATUS_LABELS: Record<VehicleStatus, { label: string; cls: string }> = {
  disponivel: {
    label: 'Disponível',
    cls: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25',
  },
  em_rota: {
    label: 'Em Rota',
    cls: 'bg-amber-500/10 text-amber-400 border border-amber-500/25',
  },
  manutencao: {
    label: 'Em Oficina',
    cls: 'bg-sky-500/10 text-sky-400 border border-sky-500/25',
  },
  acidentada_ald: {
    label: 'Acidentada (ALD)',
    cls: 'bg-rose-500/15 text-rose-300 border border-rose-500/40',
  },
  imobilizada: {
    label: 'Imobilizada',
    cls: 'bg-slate-600/20 text-slate-300 border border-slate-500/30',
  },
  checklist_pendente: {
    label: 'Checklist Pendente',
    cls: 'bg-orange-500/10 text-orange-300 border border-orange-500/25',
  },
};

const SURVEY_STATUS_LABELS: Record<VehicleAccidentDetails['surveyStatus'], string> = {
  AGUARDA_PERITAGEM: 'Aguarda Peritagem ALD / Seguradora',
  EM_REPARACAO_ALD: 'Em Reparação Autorizada (ALD)',
  CONCLUIDO: 'Sinistro Encerrado / Peritagem Concluída',
};

export const FrotaStation: React.FC<FrotaStationProps> = ({
  vehicles,
  maintenances = [],
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('TODOS');
  const [filterStatus, setFilterStatus] = useState<string>('TODOS');

  // Modal: Adicionar Viatura
  const [showAddModal, setShowAddModal] = useState(false);
  const [plate, setPlate] = useState('LD-55-99-ZZ');
  const [model, setModel] = useState('DAF XF 530 Super Space Cab');
  const [type, setType] = useState<Vehicle['type']>('Trator');
  const [year, setYear] = useState(2025);
  const [odometer, setOdometer] = useState(12500);
  const [tankCapacity, setTankCapacity] = useState(700);
  const [ownershipType, setOwnershipType] = useState<'PROPRIA' | 'ALD' | 'FINANCIAMENTO'>('ALD');
  const [leasingEntity, setLeasingEntity] = useState('BFA Leasing / ALD Automotive Angola');
  const [leasingContractRef, setLeasingContractRef] = useState('ALD-2026-094');
  const [leasingMonthlyAoa, setLeasingMonthlyAoa] = useState(2450000);
  const [leasingDueDate, setLeasingDueDate] = useState('2028-12-31');
  const [transportLicenseNumber, setTransportLicenseNumber] = useState('DNTT-AO-2026-0194');
  const [transportLicenseDueDate, setTransportLicenseDueDate] = useState('2027-06-30');
  const [insuranceCompany, setInsuranceCompany] = useState('ENSA Seguros de Angola');
  const [insurancePolicyNumber, setInsurancePolicyNumber] = useState('AP-FRT-2026-881');
  const [insuranceAnnualAoa, setInsuranceAnnualAoa] = useState(1850000);
  const [insuranceDueDate, setInsuranceDueDate] = useState('2027-05-15');
  const [inspectionDueDate, setInspectionDueDate] = useState('2027-04-20');
  const [adding, setAdding] = useState(false);

  // Modal: Editar / ALD / Sinistro
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [editStatus, setEditStatus] = useState<VehicleStatus>('disponivel');
  const [editOdometer, setEditOdometer] = useState(0);
  const [editOwnershipType, setEditOwnershipType] = useState<'PROPRIA' | 'ALD' | 'FINANCIAMENTO'>('PROPRIA');
  const [editLeasingEntity, setEditLeasingEntity] = useState('');
  const [editLeasingContractRef, setEditLeasingContractRef] = useState('');
  const [editLeasingMonthlyAoa, setEditLeasingMonthlyAoa] = useState(0);
  const [editLeasingDueDate, setEditLeasingDueDate] = useState('');
  const [editLicenseNumber, setEditLicenseNumber] = useState('');
  const [editLicenseDueDate, setEditLicenseDueDate] = useState('');
  const [editInsuranceCompany, setEditInsuranceCompany] = useState('');
  const [editInsurancePolicyNumber, setEditInsurancePolicyNumber] = useState('');
  const [editInsuranceAnnualAoa, setEditInsuranceAnnualAoa] = useState(0);
  const [editInsuranceDueDate, setEditInsuranceDueDate] = useState('');
  const [editInspectionDueDate, setEditInspectionDueDate] = useState('');
  const [editAccidentDate, setEditAccidentDate] = useState('');
  const [editAccidentDesc, setEditAccidentDesc] = useState('');
  const [editAccidentClaim, setEditAccidentClaim] = useState('');
  const [editAccidentEntity, setEditAccidentEntity] = useState('');
  const [editAccidentSurveyStatus, setEditAccidentSurveyStatus] =
    useState<VehicleAccidentDetails['surveyStatus']>('AGUARDA_PERITAGEM');
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal: Gerar Obrigação Fornecedor (ALD / Seguro)
  const [payableVehicle, setPayableVehicle] = useState<Vehicle | null>(null);
  const [payableKind, setPayableKind] = useState<'ALD_MENSAL' | 'SEGURO_ANUAL'>('ALD_MENSAL');
  const [payableInvoiceRef, setPayableInvoiceRef] = useState('');
  const [payableAmountAoa, setPayableAmountAoa] = useState(0);
  const [payableEntityName, setPayableEntityName] = useState('');
  const [creatingPayable, setCreatingPayable] = useState(false);

  const openEditModal = (veh: Vehicle) => {
    setEditingVehicle(veh);
    setEditStatus(veh.status);
    setEditOdometer(veh.currentOdometerKm);
    setEditOwnershipType(veh.ownershipType || 'PROPRIA');
    setEditLeasingEntity(veh.leasingEntity || '');
    setEditLeasingContractRef(veh.leasingContractRef || '');
    setEditLeasingMonthlyAoa(veh.leasingMonthlyAoa || 0);
    setEditLeasingDueDate(veh.leasingDueDate || '');
    setEditLicenseNumber(veh.transportLicenseNumber || '');
    setEditLicenseDueDate(veh.transportLicenseDueDate || '');
    setEditInsuranceCompany(veh.insuranceCompany || '');
    setEditInsurancePolicyNumber(veh.insurancePolicyNumber || '');
    setEditInsuranceAnnualAoa(veh.insuranceAnnualAoa || 0);
    setEditInsuranceDueDate(veh.insuranceDueDate || '');
    setEditInspectionDueDate(veh.inspectionDueDate || '');

    const acc = veh.accidentDetails;
    setEditAccidentDate(acc?.date || new Date().toISOString().slice(0, 10));
    setEditAccidentDesc(acc?.description || '');
    setEditAccidentClaim(acc?.claimNumber || '');
    setEditAccidentEntity(acc?.insurerOrAld || veh.leasingEntity || veh.insuranceCompany || '');
    setEditAccidentSurveyStatus(acc?.surveyStatus || 'AGUARDA_PERITAGEM');
  };

  const openPayableModal = (veh: Vehicle) => {
    const hasLeasing = (veh.leasingMonthlyAoa || 0) > 0;
    const defaultKind: 'ALD_MENSAL' | 'SEGURO_ANUAL' = hasLeasing ? 'ALD_MENSAL' : 'SEGURO_ANUAL';
    setPayableVehicle(veh);
    setPayableKind(defaultKind);
    if (defaultKind === 'ALD_MENSAL') {
      setPayableAmountAoa(veh.leasingMonthlyAoa || 0);
      setPayableEntityName(veh.leasingEntity || 'Entidade Locadora / ALD');
      setPayableInvoiceRef(
        `${veh.leasingContractRef || 'ALD'}-${new Date().toISOString().slice(0, 7)}`
      );
    } else {
      setPayableAmountAoa(veh.insuranceAnnualAoa || 0);
      setPayableEntityName(veh.insuranceCompany || 'Seguradora de Frota');
      setPayableInvoiceRef(
        `AP-${veh.insurancePolicyNumber || veh.plate}-${new Date().getFullYear()}`
      );
    }
  };

  const handlePayableKindSwitch = (kind: 'ALD_MENSAL' | 'SEGURO_ANUAL') => {
    setPayableKind(kind);
    if (!payableVehicle) return;
    if (kind === 'ALD_MENSAL') {
      setPayableAmountAoa(payableVehicle.leasingMonthlyAoa || 0);
      setPayableEntityName(payableVehicle.leasingEntity || 'Entidade Locadora / ALD');
      setPayableInvoiceRef(
        `${payableVehicle.leasingContractRef || 'ALD'}-${new Date().toISOString().slice(0, 7)}`
      );
    } else {
      setPayableAmountAoa(payableVehicle.insuranceAnnualAoa || 0);
      setPayableEntityName(payableVehicle.insuranceCompany || 'Seguradora de Frota');
      setPayableInvoiceRef(
        `AP-${payableVehicle.insurancePolicyNumber || payableVehicle.plate}-${new Date().getFullYear()}`
      );
    }
  };

  const handleCreatePayable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payableVehicle) return;
    if (payableAmountAoa <= 0) {
      showToast('O valor da obrigação deve ser superior a zero.');
      return;
    }
    setCreatingPayable(true);
    try {
      const record = await supplierPayablesService.registerPayable({
        supplierId: `sup-frota-${payableVehicle.id}`,
        supplierName: payableEntityName.trim() || 'Locadora / Seguradora',
        supplierTaxId: '5400099123',
        invoiceNumber: payableInvoiceRef.trim() || `FRT-${payableVehicle.plate}`,
        sourceModule: 'OPERACOES_FROTA',
        totalAmountAoa: payableAmountAoa,
        paymentTermsDays: 15,
        notes:
          payableKind === 'ALD_MENSAL'
            ? `Prestação ALD / Financiamento da viatura ${payableVehicle.plate} (${payableVehicle.model}).`
            : `Prémio de Seguro Frota da viatura ${payableVehicle.plate} (Apólice ${payableVehicle.insurancePolicyNumber || 'N/D'}).`,
      });
      setPayableVehicle(null);
      showToast(
        `✓ Obrigação ${record.payableNumber} registada em Contas a Pagar (${Math.round(record.totalAmountAoa).toLocaleString('pt-AO')} Kz).`
      );
    } catch (err: any) {
      showToast(`Erro ao gerar obrigação: ${err.message}`);
    } finally {
      setCreatingPayable(false);
    }
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      await fleetService.addVehicle({
        plate: plate.toUpperCase().trim(),
        model: model.trim(),
        type,
        year,
        currentOdometerKm: odometer,
        tankCapacityLiters: tankCapacity,
        currentFuelLiters: Math.round(tankCapacity * 0.75),
        ownershipType,
        leasingEntity: ownershipType !== 'PROPRIA' ? leasingEntity : undefined,
        leasingContractRef: ownershipType !== 'PROPRIA' ? leasingContractRef : undefined,
        leasingMonthlyAoa: ownershipType !== 'PROPRIA' ? leasingMonthlyAoa : undefined,
        leasingDueDate: ownershipType !== 'PROPRIA' ? leasingDueDate : undefined,
        transportLicenseNumber: transportLicenseNumber || undefined,
        transportLicenseDueDate: transportLicenseDueDate || undefined,
        insuranceCompany: insuranceCompany || undefined,
        insurancePolicyNumber: insurancePolicyNumber || undefined,
        insuranceAnnualAoa: insuranceAnnualAoa || undefined,
        insuranceDueDate,
        inspectionDueDate,
      });
      onRefresh();
      setShowAddModal(false);
      showToast(`Viatura ${plate.toUpperCase()} registada com sucesso na frota!`);
    } catch (err: any) {
      showToast(`Erro ao adicionar viatura: ${err.message}`);
    } finally {
      setAdding(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVehicle) return;
    setSavingEdit(true);
    try {
      const accidentPayload: VehicleAccidentDetails | undefined =
        editStatus === 'acidentada_ald' || editAccidentDesc.trim()
          ? {
              date: editAccidentDate || new Date().toISOString().slice(0, 10),
              description: editAccidentDesc.trim() || 'Sinistro registado para peritagem ALD/Seguro.',
              claimNumber: editAccidentClaim.trim() || undefined,
              insurerOrAld: editAccidentEntity.trim() || undefined,
              surveyStatus: editAccidentSurveyStatus,
            }
          : undefined;

      await fleetService.updateVehicle(editingVehicle.id, {
        status: editStatus,
        currentOdometerKm: editOdometer,
        ownershipType: editOwnershipType,
        leasingEntity: editOwnershipType !== 'PROPRIA' ? editLeasingEntity : undefined,
        leasingContractRef: editOwnershipType !== 'PROPRIA' ? editLeasingContractRef : undefined,
        leasingMonthlyAoa: editOwnershipType !== 'PROPRIA' ? editLeasingMonthlyAoa : undefined,
        leasingDueDate: editOwnershipType !== 'PROPRIA' ? editLeasingDueDate : undefined,
        transportLicenseNumber: editLicenseNumber || undefined,
        transportLicenseDueDate: editLicenseDueDate || undefined,
        insuranceCompany: editInsuranceCompany || undefined,
        insurancePolicyNumber: editInsurancePolicyNumber || undefined,
        insuranceAnnualAoa: editInsuranceAnnualAoa || undefined,
        insuranceDueDate: editInsuranceDueDate,
        inspectionDueDate: editInspectionDueDate,
        accidentDetails: accidentPayload,
      });
      onRefresh();
      setEditingVehicle(null);
      showToast(`✓ Ficha técnica e contratos da viatura ${editingVehicle.plate} atualizados!`);
    } catch (err: any) {
      showToast(`Erro ao atualizar viatura: ${err.message}`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSendToMaintenance = async (veh: Vehicle) => {
    try {
      veh.status = 'manutencao';
      veh.checklistApproved = false;
      await db.saveVehicle(veh);

      const os = {
        id: `os-${Date.now()}`,
        vehicleId: veh.id,
        type: 'PREVENTIVA' as const,
        description: `Manutenção Preventiva Programada do Ativo (${veh.model}).`,
        estimatedCost: 245000,
        status: 'SOLICITADA' as const,
        openedAt: new Date().toISOString(),
      };
      await db.saveMaintenance(os);
      onRefresh();
      showToast(`Viatura ${veh.plate} imobilizada e enviada para Ordem de Serviço na Manutenção!`);
    } catch (err: any) {
      showToast(`Erro ao enviar para manutenção: ${err.message}`);
    }
  };

  // KPIs & Alertas de Vencimento
  const kpis = useMemo(() => {
    let available = 0;
    let inRoute = 0;
    let maintenance = 0;
    let accidentOrImmobilized = 0;
    let complianceAlerts = 0;

    vehicles.forEach((v) => {
      if (v.status === 'disponivel') available++;
      else if (v.status === 'em_rota') inRoute++;
      else if (v.status === 'manutencao') maintenance++;
      else if (v.status === 'acidentada_ald' || v.status === 'imobilizada') accidentOrImmobilized++;

      const dates = [
        v.inspectionDueDate,
        v.insuranceDueDate,
        v.transportLicenseDueDate,
        v.leasingDueDate,
      ];
      const hasUrgent = dates.some((d) => {
        const diff = getDaysUntil(d);
        return diff !== null && diff <= 30;
      });
      if (hasUrgent) complianceAlerts++;
    });

    return {
      total: vehicles.length,
      available,
      inRoute,
      maintenance,
      accidentOrImmobilized,
      complianceAlerts,
    };
  }, [vehicles]);

  const filteredVehicles = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return vehicles.filter((v) => {
      if (filterType !== 'TODOS' && v.type !== filterType) return false;
      if (filterStatus !== 'TODOS' && v.status !== filterStatus) return false;
      if (!q) return true;
      return (
        v.plate.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        (v.leasingEntity || '').toLowerCase().includes(q) ||
        (v.transportLicenseNumber || '').toLowerCase().includes(q) ||
        (v.insuranceCompany || '').toLowerCase().includes(q)
      );
    });
  }, [vehicles, searchTerm, filterType, filterStatus]);

  return (
    <div className="space-y-6">
      <DepartmentPurchaseBar
        department="FROTA"
        defaultVehiclePlate={
          editingVehicle?.plate ||
          payableVehicle?.plate ||
          filteredVehicles[0]?.plate ||
          vehicles[0]?.plate ||
          ''
        }
        onOpenCommercial={() => onNavigateModule('comercial:compras')}
        showToast={showToast}
      />
      {/* Station Header */}
      <div className="rounded-xl border border-[#222731] bg-[#12151B] p-5 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#1E232B] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400">
                Módulo 07 · Gestão de Frota, ALD, Licenças &amp; Conformidade Técnica
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1 font-mono">
              Frota &amp; Equipamentos — Ativos, Contratos ALD, Seguros &amp; Sinistros
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Controlo patrimonial de tratores, cisternas e reboques com alertas de IPO, licenças DNTT, apólices de seguro, ALD e viaturas acidentadas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigateModule('proforma')}
              className="rounded-lg border border-[#2A3240] bg-[#161B23] hover:bg-[#1E2531] px-3 py-2 text-xs font-mono font-bold text-sky-300 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Receipt className="h-3.5 w-3.5" />
              <span>Contas a Pagar / ALD</span>
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-mono font-bold text-slate-950 transition flex items-center gap-2 cursor-pointer shadow-sm shadow-amber-500/20"
            >
              <PlusCircle className="h-4 w-4" />
              <span>+ Adicionar Viatura / Reboque</span>
            </button>
          </div>
        </div>

        {/* Compliance KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono text-xs">
          <div className="rounded-lg border border-[#222731] bg-[#151820] p-3">
            <span className="text-[10px] text-slate-400 block uppercase">Total Ativos</span>
            <strong className="text-base text-white">{kpis.total} un</strong>
          </div>
          <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/15 p-3">
            <span className="text-[10px] text-emerald-300 block uppercase">Disponíveis</span>
            <strong className="text-base text-emerald-400">{kpis.available} un</strong>
          </div>
          <div className="rounded-lg border border-amber-500/25 bg-amber-950/15 p-3">
            <span className="text-[10px] text-amber-300 block uppercase">Em Serviço / Rota</span>
            <strong className="text-base text-amber-400">{kpis.inRoute} un</strong>
          </div>
          <div className="rounded-lg border border-sky-500/25 bg-sky-950/15 p-3">
            <span className="text-[10px] text-sky-300 block uppercase">Em Oficina CMMS</span>
            <strong className="text-base text-sky-400">{kpis.maintenance} un</strong>
          </div>
          <div className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-3">
            <span className="text-[10px] text-rose-300 block uppercase">Acidentadas ALD / Imob.</span>
            <strong className="text-base text-rose-400">{kpis.accidentOrImmobilized} un</strong>
          </div>
          <div className="rounded-lg border border-orange-500/30 bg-orange-950/20 p-3">
            <span className="text-[10px] text-orange-300 block uppercase">Alertas Prazo ≤ 30d</span>
            <strong className="text-base text-orange-400">{kpis.complianceAlerts} alertas</strong>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs font-mono">
          <div className="md:col-span-6 relative">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar matrícula, modelo, locadora ALD, apólice ou licença DNTT..."
              className="w-full rounded-lg border border-[#222731] bg-[#0E1116] pl-9 pr-3 py-2 text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full rounded-lg border border-[#222731] bg-[#0E1116] px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
            >
              <option value="TODOS">Todos os Equipamentos ({vehicles.length})</option>
              <option value="Trator">Tratores Rodoviários</option>
              <option value="Cisterna">Cisternas ADR</option>
              <option value="Reboque Frigo">Reboques Frigo</option>
              <option value="Semi-Reboque">Semi-Reboques</option>
              <option value="Reboque">Reboques</option>
              <option value="Rígido">Rígidos</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full rounded-lg border border-[#222731] bg-[#0E1116] px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
            >
              <option value="TODOS">Todos os Estados</option>
              <option value="disponivel">Disponível</option>
              <option value="em_rota">Em Rota</option>
              <option value="manutencao">Em Oficina</option>
              <option value="acidentada_ald">Acidentada (ALD)</option>
              <option value="imobilizada">Imobilizada</option>
              <option value="checklist_pendente">Checklist Pendente</option>
            </select>
          </div>
        </div>

        {/* Fleet Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 font-mono text-xs">
          {filteredVehicles.length === 0 ? (
            <div className="xl:col-span-2 rounded-xl border border-dashed border-[#2A3240] p-10 text-center text-slate-400">
              Nenhuma viatura encontrada para os filtros selecionados.
            </div>
          ) : (
            filteredVehicles.map((veh) => {
              const statusMeta = STATUS_LABELS[veh.status] || STATUS_LABELS.disponivel;
              const ipoBadge = formatDeadlineBadge(veh.inspectionDueDate);
              const insuranceBadge = formatDeadlineBadge(veh.insuranceDueDate);
              const licenseBadge = formatDeadlineBadge(veh.transportLicenseDueDate);
              const leasingBadge = formatDeadlineBadge(veh.leasingDueDate);
              const vehMaintenances = maintenances.filter((m) => m.vehicleId === veh.id);
              const canGeneratePayable =
                (veh.leasingMonthlyAoa || 0) > 0 || (veh.insuranceAnnualAoa || 0) > 0;

              return (
                <div
                  key={veh.id}
                  className={`rounded-xl border p-4 space-y-3 transition ${
                    veh.status === 'acidentada_ald'
                      ? 'border-rose-500/45 bg-[#191318]'
                      : 'border-[#222731] bg-[#151820]'
                  }`}
                >
                  {/* Card Top */}
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-base text-white font-mono">{veh.plate}</strong>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusMeta.cls}`}>
                          {statusMeta.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            veh.ownershipType === 'ALD'
                              ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                              : veh.ownershipType === 'FINANCIAMENTO'
                              ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                              : 'bg-slate-700/30 text-slate-300 border-slate-600/40'
                          }`}
                        >
                          {veh.ownershipType || 'PROPRIA'}
                        </span>
                      </div>
                      <span className="text-slate-300 font-sans block mt-0.5 font-medium">
                        {veh.model}
                      </span>
                    </div>

                    <span className="rounded bg-[#0E1116] px-2.5 py-1 text-[11px] text-slate-300 border border-[#222731]">
                      {veh.type} · {veh.year}
                    </span>
                  </div>

                  {/* Technical Specs */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] bg-[#0E1116] p-3 rounded-lg border border-[#222731]">
                    <div>
                      <span className="text-slate-500 block">Odómetro:</span>
                      <strong className="text-white">{veh.currentOdometerKm.toLocaleString('pt-AO')} km</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Combustível:</span>
                      <strong className="text-amber-400">
                        {veh.currentFuelLiters}L / {veh.tankCapacityLiters}L ({veh.fuelLevelPercent}%)
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Intervenções CMMS:</span>
                      <strong className="text-sky-300">{vehMaintenances.length} OTs</strong>
                    </div>
                  </div>

                  {/* Legal & Compliance Dates */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-[#0E1116] p-3 rounded-lg border border-[#222731]">
                    <div>
                      <span className="text-slate-500 block">Inspecção IPO:</span>
                      <span className={ipoBadge.cls}>{ipoBadge.label}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        Seguro {veh.insuranceCompany ? `(${veh.insuranceCompany.split(' ')[0]})` : ''}:
                      </span>
                      <span className={insuranceBadge.cls}>{insuranceBadge.label}</span>
                      {veh.insurancePolicyNumber && (
                        <span className="text-[10px] text-slate-400 block">
                          Apólice: {veh.insurancePolicyNumber}
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        Licença DNTT {veh.transportLicenseNumber ? `(${veh.transportLicenseNumber})` : ''}:
                      </span>
                      <span className={licenseBadge.cls}>{licenseBadge.label}</span>
                    </div>
                  </div>

                  {/* ALD / Financiamento Block */}
                  {(veh.ownershipType === 'ALD' ||
                    veh.ownershipType === 'FINANCIAMENTO' ||
                    veh.leasingEntity) && (
                    <div className="rounded-lg border border-purple-500/25 bg-purple-950/15 p-3 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="text-purple-300 font-bold flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5" />
                          {veh.leasingEntity || 'Contrato ALD / Financiamento'}
                          {veh.leasingContractRef ? ` · Ref: ${veh.leasingContractRef}` : ''}
                        </span>
                        <span className="text-slate-400 block mt-0.5">
                          Fim contrato: <span className={leasingBadge.cls}>{leasingBadge.label}</span>
                        </span>
                      </div>
                      {veh.leasingMonthlyAoa ? (
                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 block">Renda / Prestação Mensal</span>
                          <strong className="text-purple-200 text-xs">
                            {Math.round(veh.leasingMonthlyAoa).toLocaleString('pt-AO')} Kz/mês
                          </strong>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* Sinistro ALD Card */}
                  {(veh.status === 'acidentada_ald' || veh.accidentDetails) && (
                    <div className="rounded-lg border border-rose-500/40 bg-rose-950/25 p-3 text-[11px] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-rose-300 flex items-center gap-1.5">
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                          Registo de Sinistro / Peritagem ALD
                        </span>
                        {veh.accidentDetails?.claimNumber && (
                          <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">
                            Proc: {veh.accidentDetails.claimNumber}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-200 font-sans">
                        {veh.accidentDetails?.description ||
                          'Viatura sinistrada a aguardar validação técnica e peritagem.'}
                      </p>
                      <div className="flex flex-wrap justify-between text-[10px] text-rose-200/80 pt-1">
                        <span>Data: {veh.accidentDetails?.date || 'N/D'}</span>
                        <span>
                          Estado:{' '}
                          <strong>
                            {veh.accidentDetails?.surveyStatus
                              ? SURVEY_STATUS_LABELS[veh.accidentDetails.surveyStatus]
                              : 'Aguarda Peritagem'}
                          </strong>
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Card Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E232B] pt-2.5">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      {veh.checklistApproved ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-rose-400" />
                      )}
                      Checklist: {veh.checklistApproved ? 'Válido' : 'Bloqueado / Pendente'}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => openEditModal(veh)}
                        className="rounded-lg border border-[#2C3544] bg-[#10141B] hover:bg-[#1B222E] px-2.5 py-1 text-[11px] font-bold text-slate-200 transition cursor-pointer flex items-center gap-1"
                      >
                        <Edit3 className="h-3 w-3 text-amber-400" />
                        <span>Editar / ALD / Sinistro</span>
                      </button>

                      {canGeneratePayable && (
                        <button
                          onClick={() => openPayableModal(veh)}
                          className="rounded-lg border border-purple-500/35 bg-purple-500/10 hover:bg-purple-500/20 px-2.5 py-1 text-[11px] font-bold text-purple-200 transition cursor-pointer flex items-center gap-1"
                          title="Gerar título em Contas a Pagar a Fornecedores"
                        >
                          <Receipt className="h-3 w-3" />
                          <span>Gerar Obrigação</span>
                        </button>
                      )}

                      {veh.status !== 'manutencao' ? (
                        <button
                          onClick={() => handleSendToMaintenance(veh)}
                          className="rounded-lg bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-300 transition cursor-pointer flex items-center gap-1"
                        >
                          <Wrench className="h-3 w-3" />
                          <span>Enviar p/ Oficina</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => onNavigateModule('manutencao')}
                          className="rounded-lg bg-sky-500/15 border border-sky-500/30 hover:bg-sky-500/25 px-2.5 py-1 text-[11px] font-bold text-sky-300 transition cursor-pointer flex items-center gap-1"
                        >
                          <span>Ver na Oficina CMMS</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Modal: Adicionar Nova Viatura / Reboque */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-[#222731] bg-[#12151B] p-5 shadow-2xl space-y-4 font-sans text-xs my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-[#1E232B] pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2 font-mono">
                <Truck className="h-4 w-4 text-amber-400" />
                Registar Novo Equipamento na Frota (Trator / Cisterna / Reboque)
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleAddVehicle} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Matrícula:</label>
                  <input
                    type="text"
                    value={plate}
                    onChange={(e) => setPlate(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono uppercase focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Tipo de Equipamento:</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as Vehicle['type'])}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono focus:border-amber-500 focus:outline-none"
                  >
                    <option value="Trator">Trator Rodoviário</option>
                    <option value="Cisterna">Cisterna ADR</option>
                    <option value="Reboque Frigo">Reboque Frigorífico</option>
                    <option value="Semi-Reboque">Semi-Reboque</option>
                    <option value="Reboque">Reboque</option>
                    <option value="Rígido">Rígido de Distribuição</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Ano:</label>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-slate-400 block mb-1">Marca e Modelo:</label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Regime Patrimonial:</label>
                  <select
                    value={ownershipType}
                    onChange={(e) => setOwnershipType(e.target.value as any)}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono focus:border-amber-500 focus:outline-none"
                  >
                    <option value="PROPRIA">Frota Própria</option>
                    <option value="ALD">Contrato ALD (Aluguer Longa Duração)</option>
                    <option value="FINANCIAMENTO">Financiamento Bancário / Leasing</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Odómetro (km):</label>
                  <input
                    type="number"
                    value={odometer}
                    onChange={(e) => setOdometer(Number(e.target.value))}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Depósito (Litros):</label>
                  <input
                    type="number"
                    value={tankCapacity}
                    onChange={(e) => setTankCapacity(Number(e.target.value))}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Validade Inspecção IPO:</label>
                  <input
                    type="date"
                    value={inspectionDueDate}
                    onChange={(e) => setInspectionDueDate(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono focus:border-amber-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {ownershipType !== 'PROPRIA' && (
                <div className="rounded-lg border border-purple-500/30 bg-purple-950/15 p-3 space-y-3">
                  <span className="text-[11px] font-mono font-bold text-purple-300 block">
                    Dados Contratuais ({ownershipType})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-slate-400 block mb-1">Locadora / Banco:</label>
                      <input
                        type="text"
                        value={leasingEntity}
                        onChange={(e) => setLeasingEntity(e.target.value)}
                        className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-1.5 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-slate-400 block mb-1">Ref. Contrato:</label>
                      <input
                        type="text"
                        value={leasingContractRef}
                        onChange={(e) => setLeasingContractRef(e.target.value)}
                        className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-1.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-slate-400 block mb-1">Renda Mensal (Kz):</label>
                      <input
                        type="number"
                        value={leasingMonthlyAoa}
                        onChange={(e) => setLeasingMonthlyAoa(Number(e.target.value))}
                        className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-1.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-slate-400 block mb-1">Termo do Contrato:</label>
                      <input
                        type="date"
                        value={leasingDueDate}
                        onChange={(e) => setLeasingDueDate(e.target.value)}
                        className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-1.5 text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#222731] bg-[#0E1116] p-3">
                <div>
                  <label className="text-slate-400 block mb-1">Licença Transporte (DNTT):</label>
                  <input
                    type="text"
                    value={transportLicenseNumber}
                    onChange={(e) => setTransportLicenseNumber(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#151820] px-3 py-1.5 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Validade Licença DNTT:</label>
                  <input
                    type="date"
                    value={transportLicenseDueDate}
                    onChange={(e) => setTransportLicenseDueDate(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#151820] px-3 py-1.5 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Seguradora &amp; Apólice:</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={insuranceCompany}
                      onChange={(e) => setInsuranceCompany(e.target.value)}
                      placeholder="Seguradora"
                      className="w-1/2 rounded border border-[#222731] bg-[#151820] px-2.5 py-1.5 text-white"
                    />
                    <input
                      type="text"
                      value={insurancePolicyNumber}
                      onChange={(e) => setInsurancePolicyNumber(e.target.value)}
                      placeholder="Nº Apólice"
                      className="w-1/2 rounded border border-[#222731] bg-[#151820] px-2.5 py-1.5 text-white font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-400 block mb-1">Prémio Anual (Kz):</label>
                    <input
                      type="number"
                      value={insuranceAnnualAoa}
                      onChange={(e) => setInsuranceAnnualAoa(Number(e.target.value))}
                      className="w-full rounded border border-[#222731] bg-[#151820] px-2.5 py-1.5 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Validade Seguro:</label>
                    <input
                      type="date"
                      value={insuranceDueDate}
                      onChange={(e) => setInsuranceDueDate(e.target.value)}
                      className="w-full rounded border border-[#222731] bg-[#151820] px-2.5 py-1.5 text-white font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 rounded-lg border border-[#222731] bg-[#151820] py-2 text-slate-300 font-mono font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="flex-1 rounded-lg bg-amber-500 hover:bg-amber-400 py-2 text-slate-950 font-mono font-bold transition shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {adding ? 'A registar...' : 'Gravar Equipamento na Frota'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar Viatura / ALD / Sinistro */}
      {editingVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-[#222731] bg-[#12151B] p-5 shadow-2xl space-y-4 font-sans text-xs my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-[#1E232B] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2 font-mono">
                  <Edit3 className="h-4 w-4 text-amber-400" />
                  Gestão de Contrato, Licenças &amp; Sinistro — {editingVehicle.plate}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">{editingVehicle.model}</p>
              </div>
              <button onClick={() => setEditingVehicle(null)} className="text-slate-400 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Estado Operacional:</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as VehicleStatus)}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono focus:border-amber-500 focus:outline-none"
                  >
                    <option value="disponivel">Disponível</option>
                    <option value="em_rota">Em Rota</option>
                    <option value="manutencao">Em Oficina</option>
                    <option value="acidentada_ald">🚨 Acidentada (ALD)</option>
                    <option value="imobilizada">Imobilizada</option>
                    <option value="checklist_pendente">Checklist Pendente</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Odómetro Atual (km):</label>
                  <input
                    type="number"
                    value={editOdometer}
                    onChange={(e) => setEditOdometer(Number(e.target.value))}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Propriedade / Regime:</label>
                  <select
                    value={editOwnershipType}
                    onChange={(e) => setEditOwnershipType(e.target.value as any)}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono"
                  >
                    <option value="PROPRIA">Própria</option>
                    <option value="ALD">ALD</option>
                    <option value="FINANCIAMENTO">Financiamento</option>
                  </select>
                </div>
              </div>

              {editOwnershipType !== 'PROPRIA' && (
                <div className="rounded-lg border border-purple-500/30 bg-purple-950/15 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-400 block mb-1">Entidade Locadora / Financiadora:</label>
                    <input
                      type="text"
                      value={editLeasingEntity}
                      onChange={(e) => setEditLeasingEntity(e.target.value)}
                      className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Referência do Contrato:</label>
                    <input
                      type="text"
                      value={editLeasingContractRef}
                      onChange={(e) => setEditLeasingContractRef(e.target.value)}
                      className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-1.5 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Mensalidade ALD (Kz):</label>
                    <input
                      type="number"
                      value={editLeasingMonthlyAoa}
                      onChange={(e) => setEditLeasingMonthlyAoa(Number(e.target.value))}
                      className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-1.5 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Vencimento Contrato:</label>
                    <input
                      type="date"
                      value={editLeasingDueDate}
                      onChange={(e) => setEditLeasingDueDate(e.target.value)}
                      className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-1.5 text-white font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-[#222731] bg-[#0E1116] p-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Licença DNTT Nº:</label>
                  <input
                    type="text"
                    value={editLicenseNumber}
                    onChange={(e) => setEditLicenseNumber(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#151820] px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Validade Licença:</label>
                  <input
                    type="date"
                    value={editLicenseDueDate}
                    onChange={(e) => setEditLicenseDueDate(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#151820] px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Validade IPO:</label>
                  <input
                    type="date"
                    value={editInspectionDueDate}
                    onChange={(e) => setEditInspectionDueDate(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#151820] px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Seguradora:</label>
                  <input
                    type="text"
                    value={editInsuranceCompany}
                    onChange={(e) => setEditInsuranceCompany(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#151820] px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Nº Apólice / Prémio (Kz):</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={editInsurancePolicyNumber}
                      onChange={(e) => setEditInsurancePolicyNumber(e.target.value)}
                      className="w-1/2 rounded border border-[#222731] bg-[#151820] px-2 py-1.5 text-white font-mono"
                    />
                    <input
                      type="number"
                      value={editInsuranceAnnualAoa}
                      onChange={(e) => setEditInsuranceAnnualAoa(Number(e.target.value))}
                      className="w-1/2 rounded border border-[#222731] bg-[#151820] px-2 py-1.5 text-white font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Validade Seguro:</label>
                  <input
                    type="date"
                    value={editInsuranceDueDate}
                    onChange={(e) => setEditInsuranceDueDate(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#151820] px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
              </div>

              {(editStatus === 'acidentada_ald' || editAccidentDesc.trim() !== '') && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-950/20 p-3 space-y-3">
                  <span className="text-[11px] font-mono font-bold text-rose-300 flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-rose-400" />
                    Dossiê de Viatura Acidentada (Sinistro ALD / Seguro)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-slate-400 block mb-1">Data do Sinistro:</label>
                      <input
                        type="date"
                        value={editAccidentDate}
                        onChange={(e) => setEditAccidentDate(e.target.value)}
                        className="w-full rounded border border-[#222731] bg-[#0E1116] px-2.5 py-1.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-slate-400 block mb-1">Nº Processo / Sinistro:</label>
                      <input
                        type="text"
                        value={editAccidentClaim}
                        onChange={(e) => setEditAccidentClaim(e.target.value)}
                        placeholder="SIN-2026-041"
                        className="w-full rounded border border-[#222731] bg-[#0E1116] px-2.5 py-1.5 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-slate-400 block mb-1">Estado Peritagem ALD:</label>
                      <select
                        value={editAccidentSurveyStatus}
                        onChange={(e) =>
                          setEditAccidentSurveyStatus(
                            e.target.value as VehicleAccidentDetails['surveyStatus']
                          )
                        }
                        className="w-full rounded border border-[#222731] bg-[#0E1116] px-2.5 py-1.5 text-white font-mono"
                      >
                        <option value="AGUARDA_PERITAGEM">Aguarda Peritagem</option>
                        <option value="EM_REPARACAO_ALD">Em Reparação ALD</option>
                        <option value="CONCLUIDO">Concluído</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-slate-400 block mb-1">Locadora / Seguradora Gestora:</label>
                      <input
                        type="text"
                        value={editAccidentEntity}
                        onChange={(e) => setEditAccidentEntity(e.target.value)}
                        className="w-full rounded border border-[#222731] bg-[#0E1116] px-2.5 py-1.5 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-slate-400 block mb-1">Descrição dos Danos:</label>
                      <input
                        type="text"
                        value={editAccidentDesc}
                        onChange={(e) => setEditAccidentDesc(e.target.value)}
                        placeholder="Ex: Colisão frontal ligeira na EN100, aguarda substituição de para-choques."
                        className="w-full rounded border border-[#222731] bg-[#0E1116] px-2.5 py-1.5 text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingVehicle(null)}
                  className="flex-1 rounded-lg border border-[#222731] bg-[#151820] py-2 text-slate-300 font-mono font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="flex-1 rounded-lg bg-amber-500 hover:bg-amber-400 py-2 text-slate-950 font-mono font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? 'A guardar...' : 'Guardar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Gerar Obrigação em Contas a Pagar a Fornecedores */}
      {payableVehicle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-purple-500/40 bg-[#12151B] p-5 shadow-2xl space-y-4 font-sans text-xs">
            <div className="flex justify-between items-center border-b border-[#1E232B] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-purple-400" />
                  Gerar Obrigação a Fornecedor — {payableVehicle.plate}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Lança prestação ALD ou apólice de seguro diretamente em Contas a Pagar.
                </p>
              </div>
              <button onClick={() => setPayableVehicle(null)} className="text-slate-400 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleCreatePayable} className="space-y-3">
              <div className="grid grid-cols-2 gap-2 font-mono">
                <button
                  type="button"
                  onClick={() => handlePayableKindSwitch('ALD_MENSAL')}
                  className={`py-2 rounded border text-[11px] font-bold cursor-pointer ${
                    payableKind === 'ALD_MENSAL'
                      ? 'bg-purple-500/20 border-purple-500 text-purple-200'
                      : 'bg-[#0E1116] border-[#222731] text-slate-400'
                  }`}
                >
                  Mensalidade ALD / Leasing
                </button>
                <button
                  type="button"
                  onClick={() => handlePayableKindSwitch('SEGURO_ANUAL')}
                  className={`py-2 rounded border text-[11px] font-bold cursor-pointer ${
                    payableKind === 'SEGURO_ANUAL'
                      ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                      : 'bg-[#0E1116] border-[#222731] text-slate-400'
                  }`}
                >
                  Prémio Seguro Frota
                </button>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Entidade Credora:</label>
                <input
                  type="text"
                  value={payableEntityName}
                  onChange={(e) => setPayableEntityName(e.target.value)}
                  className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Nº Fatura / Nota Débito:</label>
                  <input
                    type="text"
                    value={payableInvoiceRef}
                    onChange={(e) => setPayableInvoiceRef(e.target.value)}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-white font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Valor a Pagar (Kz):</label>
                  <input
                    type="number"
                    value={payableAmountAoa}
                    onChange={(e) => setPayableAmountAoa(Number(e.target.value))}
                    className="w-full rounded border border-[#222731] bg-[#0E1116] px-3 py-2 text-amber-300 font-mono font-bold"
                    required
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayableVehicle(null)}
                  className="flex-1 rounded-lg border border-[#222731] bg-[#151820] py-2 text-slate-300 font-mono font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingPayable}
                  className="flex-1 rounded-lg bg-purple-600 hover:bg-purple-500 py-2 text-white font-mono font-bold cursor-pointer disabled:opacity-50"
                >
                  {creatingPayable ? 'A lançar...' : 'Lançar em Contas a Pagar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
