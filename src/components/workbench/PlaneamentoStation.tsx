import React, { useState, useEffect, useMemo } from 'react';
import {
  Truck,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  Send,
  Navigation,
  ShieldCheck,
  FileText,
  Wallet,
  RotateCcw,
  Gauge,
  Award,
  MapPin,
  BarChart3,
  Printer,
  Download,
  Radio,
  Wrench,
  Calendar,
} from 'lucide-react';
import { Driver, TelemetryAlert, TransportOrder, Vehicle } from '../../types';
import { orderService } from '../../services/orderService';
import { driverService } from '../../services/driverService';
import { db } from '../../services/storage';
import { TransportDocumentsModal } from '../modals/TransportDocumentsModal';
import { CashAdvanceModal } from '../modals/CashAdvanceModal';
import { printElement, downloadDocumentPdf } from '../../utils/printDocument';
import { DepartmentPurchaseBar } from './wms/PurchaseRequestTracker';

interface PlaneamentoStationProps {
  orders: TransportOrder[];
  vehicles: Vehicle[];
  drivers: Driver[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

type PlaneamentoTab = 'despacho' | 'resumo_motorista';

export const PlaneamentoStation: React.FC<PlaneamentoStationProps> = ({
  orders,
  vehicles,
  drivers,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<PlaneamentoTab>('despacho');

  // Orders eligible for planning: 'pago', 'proforma_emitida' or 'cotacao'
  const eligibleOrders = orders.filter(
    (o) => o.status === 'pago' || o.status === 'cotacao' || o.status === 'proforma_emitida'
  );
  const activeDispatchedOrders = orders.filter((o) => o.status === 'em_transito');
  const allCompletedOrders = orders.filter((o) => o.status === 'entregue' || o.status === 'faturado');
  const completedOrders = allCompletedOrders.slice(0, 6);

  const [selectedOrderId, setSelectedOrderId] = useState<string>(eligibleOrders[0]?.id || '');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [dispatching, setDispatching] = useState(false);

  // Side Fleet Panel filter & GPS Alerts
  const [fleetSideTab, setFleetSideTab] = useState<'disponivel' | 'em_rota' | 'indisponivel'>('disponivel');
  const [gpsAlerts, setGpsAlerts] = useState<TelemetryAlert[]>([]);

  useEffect(() => {
    db.getTelemetryAlerts()
      .then((list) => setGpsAlerts(list || []))
      .catch(() => {});
  }, [vehicles, orders]);

  // Active Modals state
  const [docModalOrder, setDocModalOrder] = useState<TransportOrder | null>(null);
  const [cashAdvanceOrder, setCashAdvanceOrder] = useState<TransportOrder | null>(null);

  // Telemetry & Completion Modal state
  const [completingOrder, setCompletingOrder] = useState<TransportOrder | null>(null);
  const [kmEfetivosInput, setKmEfetivosInput] = useState<number>(0);
  const [litrosConsumidosInput, setLitrosConsumidosInput] = useState<number>(0);
  const [savingCompletion, setSavingCompletion] = useState(false);

  // Resumo por Motorista state
  const [periodStart, setPeriodStart] = useState<string>('2026-01-01');
  const [periodEnd, setPeriodEnd] = useState<string>('2026-12-31');
  const [driverFilterId, setDriverFilterId] = useState<string>('TODOS');
  const [showDriverPrintModal, setShowDriverPrintModal] = useState(false);

  // Selected Order object
  const currentOrder = orders.find((o) => o.id === selectedOrderId);
  const currentVehicle = vehicles.find((v) => v.id === selectedVehicleId);
  const currentDriver = drivers.find((d) => d.id === selectedDriverId);

  // Strict 3-point Dependency Validation
  const isVehicleAvailable = currentVehicle?.status === 'disponivel';
  const isChecklistApproved = currentVehicle?.checklistApproved === true;
  const isDriverCompliant = currentDriver
    ? driverService.checkCompliance(currentDriver).isCompliant
    : false;
  const canDispatch =
    currentOrder &&
    currentVehicle &&
    currentDriver &&
    isVehicleAvailable &&
    isChecklistApproved &&
    isDriverCompliant;

  // Fleet grouped for Sidebar
  const availableVehicles = vehicles.filter((v) => v.status === 'disponivel');
  const inServiceVehicles = vehicles.filter((v) => v.status === 'em_rota');
  const unavailableVehicles = vehicles.filter(
    (v) => v.status !== 'disponivel' && v.status !== 'em_rota'
  );

  // Operations KPIs
  const totalKmEffective = useMemo(
    () =>
      allCompletedOrders.reduce((acc, o) => acc + (o.kmEfetivos || o.distanceKm || 0), 0),
    [allCompletedOrders]
  );
  const avgRealConsumption = useMemo(() => {
    const withData = allCompletedOrders.filter((o) => o.consumoEfetivoL100km && o.consumoEfetivoL100km > 0);
    if (withData.length === 0) return 34.2;
    return (
      Math.round(
        (withData.reduce((acc, o) => acc + (o.consumoEfetivoL100km || 0), 0) / withData.length) * 10
      ) / 10
    );
  }, [allCompletedOrders]);

  // Driver Summary Aggregation
  const driverSummaryRows = useMemo(() => {
    const filteredOrders = orders.filter((o) => {
      if (o.status !== 'entregue' && o.status !== 'faturado' && o.status !== 'em_transito') {
        return false;
      }
      const refDate = (o.deliveredAt || o.createdAt || '').slice(0, 10);
      if (periodStart && refDate && refDate < periodStart) return false;
      if (periodEnd && refDate && refDate > periodEnd) return false;
      if (driverFilterId !== 'TODOS' && o.assignedDriverId !== driverFilterId) return false;
      return true;
    });

    const targetDrivers =
      driverFilterId === 'TODOS' ? drivers : drivers.filter((d) => d.id === driverFilterId);

    return targetDrivers.map((drv) => {
      const drvOrders = filteredOrders.filter(
        (o) => o.assignedDriverId === drv.id || o.assignedDriverId === drv.name
      );
      const completed = drvOrders.filter((o) => o.status === 'entregue' || o.status === 'faturado');
      const loadedCount = drvOrders.filter((o) => !o.isReturnEmpty).length;
      const emptyCount = drvOrders.filter((o) => o.isReturnEmpty).length;
      const kmPlanned = drvOrders.reduce((s, o) => s + (o.distanceKm || 0), 0);
      const kmEffective = drvOrders.reduce((s, o) => s + (o.kmEfetivos || o.distanceKm || 0), 0);
      const litersUsed = drvOrders.reduce((s, o) => s + (o.litrosConsumidosEfetivos || 0), 0);
      const avgL100 =
        kmEffective > 0 && litersUsed > 0
          ? Math.round(((litersUsed / kmEffective) * 100) * 10) / 10
          : drvOrders.find((o) => o.consumoEfetivoL100km)?.consumoEfetivoL100km || 0;
      const totalRevenueAoa = drvOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
      const totalBonusAoa = drvOrders.reduce((s, o) => s + (o.driverBonusAoa || 0), 0);

      return {
        driver: drv,
        orders: drvOrders,
        totalTrips: drvOrders.length,
        completedTrips: completed.length,
        loadedCount,
        emptyCount,
        kmPlanned,
        kmEffective,
        litersUsed,
        avgL100,
        totalRevenueAoa,
        totalBonusAoa,
      };
    });
  }, [orders, drivers, periodStart, periodEnd, driverFilterId]);

  const handleDispatch = async () => {
    if (!selectedOrderId || !selectedVehicleId || !selectedDriverId) {
      showToast('Por favor selecione a carga, a viatura e o motorista.');
      return;
    }

    setDispatching(true);
    try {
      await orderService.dispatchOrder(selectedOrderId, selectedVehicleId, selectedDriverId);
      onRefresh();
      showToast(
        `Despacho efetuado com sucesso! Manifesto digital enviado para a App do Motorista (${currentDriver?.name}).`
      );
      setSelectedOrderId('');
      setSelectedVehicleId('');
      setSelectedDriverId('');
    } catch (err: any) {
      showToast(`Bloqueio Operacional: ${err.message}`);
    } finally {
      setDispatching(false);
    }
  };

  const handleCreateReturnEmpty = async (ord: TransportOrder) => {
    try {
      const emptyOrd = await orderService.createReturnEmptyOrder(ord.id);
      onRefresh();
      setSelectedOrderId(emptyOrd.id);
      showToast(
        `Volta Vazio ${emptyOrd.trackingCode} criada (${emptyOrd.originCity} → ${emptyOrd.destinationCity}) e pronta para despacho imediato!`
      );
    } catch (err: any) {
      showToast(`Erro ao gerar Volta Vazio: ${err.message}`);
    }
  };

  const handleOpenCompletionModal = (ord: TransportOrder) => {
    const expectedRate = ord.expectedConsumptionL100km || 35.0;
    const estKm = ord.distanceKm || 500;
    const estLiters = Math.round((estKm / 100) * expectedRate);
    setCompletingOrder(ord);
    setKmEfetivosInput(estKm);
    setLitrosConsumidosInput(estLiters);
  };

  const handleConfirmCompletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingOrder) return;
    setSavingCompletion(true);
    try {
      const updated = await orderService.completeOrderWithTelemetry(
        completingOrder.id,
        kmEfetivosInput,
        litrosConsumidosInput
      );
      onRefresh();
      showToast(
        `Viagem ${updated.trackingCode} concluída! Apurado ${updated.kmEfetivos} km e consumo real de ${updated.consumoEfetivoL100km} L/100km.`
      );
      setCompletingOrder(null);
    } catch (err: any) {
      showToast(`Erro ao concluir viagem: ${err.message}`);
    } finally {
      setSavingCompletion(false);
    }
  };

  const previewRealL100 =
    kmEfetivosInput > 0
      ? Math.round(((litrosConsumidosInput / kmEfetivosInput) * 100) * 10) / 10
      : 0;
  const previewExpectedL100 = completingOrder?.expectedConsumptionL100km || 35.0;
  const previewDeviationPct =
    previewExpectedL100 > 0
      ? Math.round((((previewRealL100 - previewExpectedL100) / previewExpectedL100) * 100) * 10) / 10
      : 0;

  // Dynamic GPS + Zone + Fleet Safety Alerts for Sidebar
  const combinedAlerts = useMemo(() => {
    const list: { id: string; title: string; detail: string; severity: 'critical' | 'warning' | 'info' }[] = [];
    gpsAlerts.forEach((a) => {
      list.push({
        id: a.id,
        title: `${a.plate} — ${a.title}`,
        detail: a.message,
        severity: a.severity,
      });
    });
    vehicles
      .filter((v) => v.status === 'acidentada_ald')
      .forEach((v) => {
        list.push({
          id: `ald-${v.id}`,
          title: `${v.plate} — Viatura Acidentada (ALD)`,
          detail: v.accidentDetails?.description || 'Em peritagem ALD / seguradora.',
          severity: 'critical',
        });
      });
    vehicles
      .filter((v) => v.fuelLevelPercent < 30)
      .forEach((v) => {
        list.push({
          id: `fuel-${v.id}`,
          title: `${v.plate} — Reserva de Gasóleo (${v.fuelLevelPercent}%)`,
          detail: 'Programar abastecimento antes do próximo corredor.',
          severity: 'warning',
        });
      });
    drivers
      .filter((d) => d.status === 'bloqueado_horas' || d.drivingHoursToday >= 8.5)
      .forEach((d) => {
        list.push({
          id: `drv-${d.id}`,
          title: `${d.name} — Alerta Tacógrafo`,
          detail: `${d.drivingHoursToday}h/9.0h conduzidas hoje.`,
          severity: 'warning',
        });
      });
    return list;
  }, [gpsAlerts, vehicles, drivers]);

  return (
    <div className="space-y-6">
      <DepartmentPurchaseBar
        department="OPERACOES"
        defaultVehiclePlate={currentVehicle?.plate || ''}
        defaultWorkOrderId={currentOrder?.trackingCode || ''}
        onOpenCommercial={() => onNavigateModule('comercial:compras')}
        showToast={showToast}
      />
      {/* Station Header & KPI Strip */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#6FA37A]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#6FA37A]">
                Módulo 04 · Cluster Operação
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">
              Operações, Rotas &amp; Planeamento — Despacho, Frota ao Vivo &amp; Motoristas
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Painel operacional de cargas, disponibilidade lateral de viaturas, alertas de zonas GPS, apuramento L/100km e resumo de fretes por motorista.
            </p>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('despacho')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-bold transition cursor-pointer ${
                activeTab === 'despacho'
                  ? 'bg-[#6FA37A] text-slate-950 shadow'
                  : 'bg-[#182430] text-slate-300 border border-[#26333F] hover:text-white'
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              <span>Consola de Despacho</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('resumo_motorista')}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-bold transition cursor-pointer ${
                activeTab === 'resumo_motorista'
                  ? 'bg-[#6FA37A] text-slate-950 shadow'
                  : 'bg-[#182430] text-slate-300 border border-[#26333F] hover:text-white'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Resumo por Motorista</span>
            </button>
          </div>
        </div>

        {/* Painel de Operações — KPIs Executivos */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs">
          <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3">
            <span className="text-[10px] text-slate-400 uppercase block">Cargas Elegíveis</span>
            <strong className="text-base text-white">{eligibleOrders.length}</strong>
            <span className="text-[10px] text-emerald-400 block">Prontas p/ despacho</span>
          </div>
          <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3">
            <span className="text-[10px] text-slate-400 uppercase block">Em Trânsito</span>
            <strong className="text-base text-sky-400">{activeDispatchedOrders.length}</strong>
            <span className="text-[10px] text-slate-400 block">{inServiceVehicles.length} viaturas em rota</span>
          </div>
          <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3">
            <span className="text-[10px] text-slate-400 uppercase block">Frota Disponível</span>
            <strong className="text-base text-emerald-400">
              {availableVehicles.length}/{vehicles.length}
            </strong>
            <span className="text-[10px] text-rose-400 block">
              {unavailableVehicles.length} indisponíveis
            </span>
          </div>
          <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3">
            <span className="text-[10px] text-slate-400 uppercase block">Km Efetivos Apurados</span>
            <strong className="text-base text-white tabular-nums">
              {totalKmEffective.toLocaleString('pt-AO')} km
            </strong>
            <span className="text-[10px] text-slate-400 block">{allCompletedOrders.length} viagens concluídas</span>
          </div>
          <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3">
            <span className="text-[10px] text-slate-400 uppercase block">Consumo Médio Frota</span>
            <strong className="text-base text-amber-400 tabular-nums">{avgRealConsumption} L/100</strong>
            <span className="text-[10px] text-slate-400 block">Meta 35.0 L/100km</span>
          </div>
        </div>
      </div>

      {/* ABA 1: CONSOLA DE DESPACHO + PAINEL LATERAL DE VIATURAS & ALERTAS GPS */}
      {activeTab === 'despacho' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Coluna Principal (8/9 colunas) */}
          <div className="xl:col-span-8 space-y-6">
            <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
              {/* 3 Dependencies Status Bar */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs">
                <div
                  className={`rounded-lg border p-3 flex items-center gap-3 ${
                    selectedVehicleId && isVehicleAvailable
                      ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-300'
                      : 'border-[#26333F] bg-[#182430] text-slate-400'
                  }`}
                >
                  <Truck className="h-5 w-5 flex-shrink-0" />
                  <div>
                    <span className="text-[11px] block">1. Disponibilidade de Frota</span>
                    <strong className="text-white text-xs">
                      {currentVehicle
                        ? `${currentVehicle.plate} (${currentVehicle.status})`
                        : 'Nenhuma viatura selecionada'}
                    </strong>
                  </div>
                </div>

                <div
                  className={`rounded-lg border p-3 flex items-center gap-3 ${
                    selectedVehicleId && isChecklistApproved
                      ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-300'
                      : 'border-[#26333F] bg-[#182430] text-slate-400'
                  }`}
                >
                  <ShieldCheck className="h-5 w-5 flex-shrink-0" />
                  <div>
                    <span className="text-[11px] block">2. Inspecção Pré-Viagem (Checklist)</span>
                    <strong className="text-white text-xs">
                      {currentVehicle
                        ? isChecklistApproved
                          ? 'Aprovado para circulação'
                          : 'Pendente ou reprovado'
                        : 'A aguardar viatura'}
                    </strong>
                  </div>
                </div>

                <div
                  className={`rounded-lg border p-3 flex items-center gap-3 ${
                    selectedDriverId && isDriverCompliant
                      ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-300'
                      : 'border-[#26333F] bg-[#182430] text-slate-400'
                  }`}
                >
                  <UserCheck className="h-5 w-5 flex-shrink-0" />
                  <div>
                    <span className="text-[11px] block">3. Tacógrafo Digital (Reg. CE 561)</span>
                    <strong className="text-white text-xs">
                      {currentDriver
                        ? `${currentDriver.name} (${currentDriver.drivingHoursToday}h / 9h)`
                        : 'Nenhum condutor selecionado'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Dispatch Console Form */}
              <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-4 font-sans text-xs">
                {/* Step 1: Select Eligible Order */}
                <div className="rounded-lg border border-[#26333F] bg-[#182430] p-4 space-y-3">
                  <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px] block border-b border-[#26333F] pb-2">
                    Passo 1: Carga / Volta Vazio
                  </span>

                  {eligibleOrders.length === 0 ? (
                    <div className="p-4 text-center text-slate-500 text-xs">
                      Não existem cargas pagas prontas para despacho.{' '}
                      <button
                        onClick={() => onNavigateModule('proforma')}
                        className="text-[#5B8FBF] underline block mt-1 cursor-pointer"
                      >
                        Validar pagamento na Proforma →
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1 font-mono">
                      {eligibleOrders.map((ord) => (
                        <div
                          key={ord.id}
                          onClick={() => setSelectedOrderId(ord.id)}
                          className={`rounded border p-3 cursor-pointer transition ${
                            selectedOrderId === ord.id
                              ? 'border-[#6FA37A] bg-[#6FA37A]/20 text-white font-bold'
                              : 'border-[#26333F] bg-[#131C24] text-slate-300 hover:bg-[#182430]'
                          }`}
                        >
                          <div className="flex justify-between items-center gap-1">
                            <span className="text-white font-bold">{ord.trackingCode}</span>
                            <div className="flex items-center gap-1">
                              {ord.isReturnEmpty && (
                                <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                                  VAZIO
                                </span>
                              )}
                              {ord.containerMode === 'DUPLO_20_PES' && (
                                <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold">
                                  2x 20&apos;
                                </span>
                              )}
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold ${
                                  ord.status === 'pago'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : ord.status === 'proforma_emitida'
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                    : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                }`}
                              >
                                {ord.status === 'pago'
                                  ? '✓ Aprovado'
                                  : ord.status === 'proforma_emitida'
                                  ? 'Pro-forma'
                                  : ord.status}
                              </span>
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-400 font-sans mt-1">{ord.clientName}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5 flex items-center justify-between">
                            <span>
                              {ord.originCity.split(' ')[0]} → {ord.destinationCity.split(' ')[0]} ({ord.distanceKm} km)
                            </span>
                            {ord.driverBonusAoa ? (
                              <span className="text-emerald-400 text-[10px] flex items-center gap-0.5">
                                <Award className="h-3 w-3" />
                                {Math.round(ord.driverBonusAoa).toLocaleString('pt-AO')} Kz
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Step 2: Select Vehicle */}
                <div className="rounded-lg border border-[#26333F] bg-[#182430] p-4 space-y-3">
                  <div className="flex justify-between items-center border-b border-[#26333F] pb-2">
                    <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
                      Passo 2: Viatura da Frota
                    </span>
                    <button
                      onClick={() => onNavigateModule('checklist')}
                      className="text-[10.5px] text-emerald-400 hover:underline cursor-pointer"
                    >
                      Checklist →
                    </button>
                  </div>

                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1 font-mono">
                    {vehicles.map((veh) => {
                      const isSelected = selectedVehicleId === veh.id;
                      const isOk = veh.status === 'disponivel' && veh.checklistApproved;
                      return (
                        <div
                          key={veh.id}
                          onClick={() => setSelectedVehicleId(veh.id)}
                          className={`rounded border p-3 cursor-pointer transition ${
                            isSelected
                              ? 'border-[#6FA37A] bg-[#6FA37A]/20 text-white font-bold'
                              : !isOk
                              ? 'border-rose-900/40 bg-rose-950/10 text-slate-500'
                              : 'border-[#26333F] bg-[#131C24] text-slate-300 hover:bg-[#182430]'
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <strong className="text-white">{veh.plate}</strong>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                veh.status === 'disponivel'
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : veh.status === 'em_rota'
                                  ? 'bg-sky-500/20 text-sky-400'
                                  : 'bg-rose-500/20 text-rose-400'
                              }`}
                            >
                              {veh.status === 'acidentada_ald' ? 'Acidentada ALD' : veh.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-sans mt-0.5">{veh.model}</div>
                          <div className="text-[10.5px] text-slate-400 mt-1 flex justify-between">
                            <span>Checklist: {veh.checklistApproved ? '✓ Aprovado' : '✗ Pendente'}</span>
                            <span>
                              {veh.currentFuelLiters}L ({veh.fuelLevelPercent}%)
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Step 3: Select Driver */}
                <div className="rounded-lg border border-[#26333F] bg-[#182430] p-4 space-y-3">
                  <div className="flex justify-between items-center border-b border-[#26333F] pb-2">
                    <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
                      Passo 3: Motorista Qualificado
                    </span>
                    <button
                      onClick={() => onNavigateModule('motoristas')}
                      className="text-[10.5px] text-purple-400 hover:underline cursor-pointer"
                    >
                      Tacógrafo →
                    </button>
                  </div>

                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1 font-mono">
                    {drivers.map((drv) => {
                      const isSelected = selectedDriverId === drv.id;
                      const remaining = Math.max(0, 9.0 - drv.drivingHoursToday);
                      const isCompliant =
                        drv.drivingHoursToday < 9.0 && drv.status !== 'bloqueado_horas';
                      return (
                        <div
                          key={drv.id}
                          onClick={() => setSelectedDriverId(drv.id)}
                          className={`rounded border p-3 cursor-pointer transition ${
                            isSelected
                              ? 'border-[#6FA37A] bg-[#6FA37A]/20 text-white font-bold'
                              : !isCompliant
                              ? 'border-rose-900/40 bg-rose-950/10 text-slate-500'
                              : 'border-[#26333F] bg-[#131C24] text-slate-300 hover:bg-[#182430]'
                          }`}
                        >
                          <div className="flex justify-between items-center">
                            <strong className="text-white font-sans">{drv.name}</strong>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                isCompliant
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : 'bg-rose-500/20 text-rose-400'
                              }`}
                            >
                              {isCompliant ? 'Disponível' : 'Bloqueado Horas'}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-400 mt-1 flex justify-between">
                            <span>Condução Hoje: {drv.drivingHoursToday}h / 9.0h</span>
                            <span className={remaining < 2 ? 'text-amber-400' : 'text-emerald-400'}>
                              Resta: {remaining.toFixed(1)}h
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Dispatch Action Bar */}
              <div className="mt-5 border-t border-[#26333F] pt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-xs text-slate-400 font-mono">
                  {canDispatch ? (
                    <span className="text-emerald-400 flex items-center gap-1.5 font-bold">
                      <CheckCircle2 className="h-4 w-4" />
                      Todas as 3 dependências validadas. Pronto para emitir manifesto digital.
                    </span>
                  ) : (
                    <span className="text-amber-400 flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4" />
                      Selecione uma carga válida, uma viatura disponível/aprovada e um motorista com horas legais.
                    </span>
                  )}
                </div>

                <button
                  onClick={handleDispatch}
                  disabled={!canDispatch || dispatching}
                  className={`rounded-lg px-6 py-2.5 font-bold text-xs transition flex items-center gap-2 shadow-lg cursor-pointer ${
                    canDispatch
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950'
                      : 'bg-[#26333F] text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Send className="h-4 w-4" />
                  <span>{dispatching ? 'A emitir manifesto...' : 'Despachar Carga para App do Motorista'}</span>
                </button>
              </div>
            </div>

            {/* Dispatched Live Routes Table */}
            <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
              <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                  <Navigation className="h-4 w-4 text-[#6FA37A]" />
                  Viagens em Trânsito Ativas na Estrada ({activeDispatchedOrders.length})
                </h3>
                <button
                  onClick={() => onNavigateModule('app-motorista')}
                  className="text-xs text-[#6FA37A] hover:underline font-mono cursor-pointer"
                >
                  Abrir App do Motorista →
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeDispatchedOrders.map((ord) => {
                  const veh = vehicles.find((v) => v.id === ord.assignedVehicleId);
                  const drv = drivers.find((d) => d.id === ord.assignedDriverId);
                  return (
                    <div
                      key={ord.id}
                      className="rounded-lg border border-[#26333F] bg-[#182430] p-4 text-xs font-mono space-y-3"
                    >
                      <div className="flex justify-between items-center gap-2">
                        <div className="flex items-center gap-2">
                          <strong className="text-white text-sm">{ord.trackingCode}</strong>
                          {ord.isReturnEmpty && (
                            <span className="rounded bg-amber-500/20 text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                              Volta Vazio
                            </span>
                          )}
                          {ord.containerMode === 'DUPLO_20_PES' && (
                            <span className="rounded bg-sky-500/20 text-sky-300 px-2 py-0.5 text-[10px] font-bold">
                              2x 20&apos;
                            </span>
                          )}
                        </div>
                        <span className="rounded bg-sky-500/20 text-sky-300 px-2 py-0.5 text-[10px] font-bold">
                          Em Trânsito
                        </span>
                      </div>
                      <div className="text-slate-300 font-sans">{ord.clientName}</div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] bg-[#0B1119] p-2.5 rounded border border-[#26333F]">
                        <div>
                          <span className="text-slate-500 block">Viatura:</span>
                          <strong className="text-white">
                            {veh ? veh.plate : ord.assignedVehicleId}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Motorista:</span>
                          <strong className="text-white">
                            {drv ? drv.name : ord.assignedDriverId}
                          </strong>
                        </div>
                        <div className="col-span-2 border-t border-[#26333F] pt-1">
                          <span className="text-slate-500 block">Itinerário:</span>
                          <span className="text-slate-300">
                            {ord.originCity} → {ord.destinationCity} ({ord.distanceKm} km)
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#26333F]">
                        <button
                          onClick={() => setDocModalOrder(ord)}
                          className="flex items-center justify-center gap-1.5 rounded-lg bg-[#213242] hover:bg-[#2C4257] text-white py-1.5 px-2 text-[11px] font-bold transition cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Documentos</span>
                        </button>

                        <button
                          onClick={() => setCashAdvanceOrder(ord)}
                          className="flex items-center justify-center gap-1.5 rounded-lg bg-[#262F1F] hover:bg-[#324029] text-amber-300 border border-amber-500/30 py-1.5 px-2 text-[11px] font-bold transition cursor-pointer"
                        >
                          <Wallet className="h-3.5 w-3.5 text-amber-400" />
                          <span>Fundo Maneio</span>
                        </button>

                        {!ord.isReturnEmpty && (
                          <button
                            onClick={() => handleCreateReturnEmpty(ord)}
                            className="flex items-center justify-center gap-1.5 rounded-lg bg-amber-950/30 hover:bg-amber-900/40 text-amber-300 border border-amber-500/30 py-1.5 px-2 text-[11px] font-bold transition cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                            <span>Registar Volta Vazio</span>
                          </button>
                        )}

                        <button
                          onClick={() => handleOpenCompletionModal(ord)}
                          className={`${
                            ord.isReturnEmpty ? 'col-span-2' : ''
                          } flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 py-1.5 px-2 text-[11px] font-bold transition cursor-pointer`}
                        >
                          <Gauge className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Concluir &amp; Apurar Km</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Recently Completed Trips & Real Consumption Reconciliation */}
            {completedOrders.length > 0 && (
              <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-3">
                <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                    <Gauge className="h-4 w-4 text-emerald-400" />
                    Histórico Recente de Viagens — Km Efetivos &amp; Consumo Apurado
                  </h3>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-[#26333F] bg-[#182430] text-slate-400">
                        <th className="p-2.5">Código</th>
                        <th className="p-2.5">Cliente &amp; Rota</th>
                        <th className="p-2.5 text-right">Km Prev.</th>
                        <th className="p-2.5 text-right">Km Efetivo</th>
                        <th className="p-2.5 text-right">Consumo Real</th>
                        <th className="p-2.5 text-right">Desvio</th>
                        <th className="p-2.5 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#26333F]">
                      {completedOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-[#182430]/50">
                          <td className="p-2.5 font-bold text-white">{ord.trackingCode}</td>
                          <td className="p-2.5 font-sans text-slate-300">
                            <span className="font-semibold text-white">{ord.clientName}</span> —{' '}
                            {ord.originCity.split(' ')[0]} → {ord.destinationCity.split(' ')[0]}
                          </td>
                          <td className="p-2.5 text-right tabular-nums text-slate-400">
                            {ord.distanceKm} km
                          </td>
                          <td className="p-2.5 text-right tabular-nums text-white font-bold">
                            {ord.kmEfetivos ? `${ord.kmEfetivos} km` : '—'}
                          </td>
                          <td className="p-2.5 text-right tabular-nums text-sky-300">
                            {ord.consumoEfetivoL100km ? `${ord.consumoEfetivoL100km} L/100km` : '—'}
                          </td>
                          <td className="p-2.5 text-right tabular-nums">
                            {ord.consumptionDeviationPercent !== undefined ? (
                              <span
                                className={`px-1.5 py-0.5 rounded font-bold ${
                                  ord.consumptionDeviationPercent > 5
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'bg-emerald-500/20 text-emerald-300'
                                }`}
                              >
                                {ord.consumptionDeviationPercent > 0 ? '+' : ''}
                                {ord.consumptionDeviationPercent}%
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="p-2.5 text-right">
                            {!ord.isReturnEmpty && (
                              <button
                                onClick={() => handleCreateReturnEmpty(ord)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 text-[10.5px] font-sans font-bold cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Volta Vazio</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Painel Lateral ao Vivo de Viaturas & Alertas de Zonas GPS (4 colunas) */}
          <div className="xl:col-span-4 space-y-5">
            {/* Painel Lateral de Viaturas */}
            <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-4 shadow-lg space-y-3">
              <div className="flex items-center justify-between border-b border-[#26333F] pb-2.5">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white flex items-center gap-2">
                  <Truck className="h-4 w-4 text-[#6FA37A]" />
                  Painel Lateral de Frota
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateModule('frota')}
                  className="text-[10.5px] font-mono text-amber-400 hover:underline cursor-pointer"
                >
                  Gerir Frota →
                </button>
              </div>

              {/* Tabs Disponíveis / Em Serviço / Indisponíveis */}
              <div className="grid grid-cols-3 gap-1.5 font-mono text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setFleetSideTab('disponivel')}
                  className={`rounded-lg px-2 py-1.5 font-bold text-center transition cursor-pointer ${
                    fleetSideTab === 'disponivel'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-[#182430] text-slate-400 hover:text-white'
                  }`}
                >
                  Disp. ({availableVehicles.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFleetSideTab('em_rota')}
                  className={`rounded-lg px-2 py-1.5 font-bold text-center transition cursor-pointer ${
                    fleetSideTab === 'em_rota'
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'bg-[#182430] text-slate-400 hover:text-white'
                  }`}
                >
                  Serviço ({inServiceVehicles.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFleetSideTab('indisponivel')}
                  className={`rounded-lg px-2 py-1.5 font-bold text-center transition cursor-pointer ${
                    fleetSideTab === 'indisponivel'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'bg-[#182430] text-slate-400 hover:text-white'
                  }`}
                >
                  Indisp. ({unavailableVehicles.length})
                </button>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1 font-mono text-xs">
                {(fleetSideTab === 'disponivel'
                  ? availableVehicles
                  : fleetSideTab === 'em_rota'
                  ? inServiceVehicles
                  : unavailableVehicles
                ).map((v) => {
                  const activeOrd = orders.find((o) => o.id === v.activeOrderId || o.assignedVehicleId === v.id && o.status === 'em_transito');
                  return (
                    <div
                      key={v.id}
                      onClick={() => {
                        if (v.status === 'disponivel') {
                          setSelectedVehicleId(v.id);
                          showToast(`Viatura ${v.plate} selecionada no Passo 2 do Despacho.`);
                        }
                      }}
                      className={`rounded-lg border p-3 space-y-1.5 transition ${
                        v.status === 'disponivel'
                          ? 'border-emerald-500/25 bg-[#182430] hover:border-emerald-400 cursor-pointer'
                          : v.status === 'em_rota'
                          ? 'border-sky-500/25 bg-[#182430]'
                          : 'border-rose-500/30 bg-rose-950/15'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <strong className="text-white">{v.plate}</strong>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                            v.status === 'disponivel'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : v.status === 'em_rota'
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {v.status === 'acidentada_ald'
                            ? 'Acidentada ALD'
                            : v.status === 'manutencao'
                            ? 'Oficina'
                            : v.status === 'em_rota'
                            ? 'Em Serviço'
                            : v.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 font-sans truncate">{v.model}</div>
                      {activeOrd && (
                        <div className="text-[10px] text-sky-300 bg-[#0B1119] rounded px-2 py-1">
                          {activeOrd.trackingCode}: {activeOrd.originCity.split(' ')[0]} →{' '}
                          {activeOrd.destinationCity.split(' ')[0]}
                        </div>
                      )}
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>{v.currentOdometerKm.toLocaleString('pt-AO')} km</span>
                        <span className={v.fuelLevelPercent < 30 ? 'text-rose-400 font-bold' : 'text-amber-300'}>
                          Gasóleo: {v.fuelLevelPercent}%
                        </span>
                      </div>
                    </div>
                  );
                })}
                {(fleetSideTab === 'disponivel'
                  ? availableVehicles
                  : fleetSideTab === 'em_rota'
                  ? inServiceVehicles
                  : unavailableVehicles
                ).length === 0 && (
                  <p className="text-center text-slate-500 py-4 font-sans text-xs">
                    Nenhuma viatura neste estado.
                  </p>
                )}
              </div>
            </div>

            {/* Alertas de Zonas GPS & Compliance Operacional */}
            <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-4 shadow-lg space-y-3">
              <div className="flex items-center justify-between border-b border-[#26333F] pb-2.5">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
                  <Radio className="h-4 w-4 text-amber-400" />
                  Alertas de Zonas GPS &amp; Segurança ({combinedAlerts.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateModule('gps')}
                  className="text-[10.5px] font-mono text-sky-400 hover:underline cursor-pointer"
                >
                  Mapa GPS →
                </button>
              </div>

              {combinedAlerts.length === 0 ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3 text-xs text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Sem violações de zonas GPS ou alertas críticos ativos.</span>
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs">
                  {combinedAlerts.map((al) => (
                    <div
                      key={al.id}
                      className={`rounded-lg border p-2.5 space-y-1 ${
                        al.severity === 'critical'
                          ? 'border-rose-500/40 bg-rose-950/25'
                          : 'border-amber-500/35 bg-amber-950/20'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-white text-[11px]">
                        <MapPin
                          className={`h-3.5 w-3.5 shrink-0 ${
                            al.severity === 'critical' ? 'text-rose-400' : 'text-amber-400'
                          }`}
                        />
                        <span>{al.title}</span>
                      </div>
                      <p className="text-[10.5px] text-slate-300 leading-snug">{al.detail}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#26333F] font-mono text-[10.5px]">
                <button
                  type="button"
                  onClick={() => onNavigateModule('combustivel')}
                  className="rounded-lg bg-[#182430] hover:bg-[#22303F] border border-[#26333F] py-2 px-2 text-amber-300 font-bold cursor-pointer"
                >
                  Despesas &amp; OCR →
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('manutencao')}
                  className="rounded-lg bg-[#182430] hover:bg-[#22303F] border border-[#26333F] py-2 px-2 text-sky-300 font-bold cursor-pointer flex items-center justify-center gap-1"
                >
                  <Wrench className="h-3 w-3" />
                  <span>Oficina CMMS →</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: RESUMO DE FRETES POR MOTORISTA */}
      {activeTab === 'resumo_motorista' && (
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#26333F] pb-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-[#6FA37A]" />
                Resumo Operacional por Motorista (Fretes, Km, Consumo &amp; Prémios)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Auditoria de produtividade por motorista no período selecionado, com prémios internos e eficiência de gasóleo.
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-2 text-xs font-mono">
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Data Início:</label>
                <input
                  type="date"
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Data Fim:</label>
                <input
                  type="date"
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Motorista:</label>
                <select
                  value={driverFilterId}
                  onChange={(e) => setDriverFilterId(e.target.value)}
                  className="rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-1.5 text-white"
                >
                  <option value="TODOS">Todos os Motoristas</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setShowDriverPrintModal(true)}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Imprimir / PDF A4</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-[#26333F] bg-[#182430] text-slate-400">
                  <th className="p-3">Motorista</th>
                  <th className="p-3 text-center">Fretes (Carga / Vazio)</th>
                  <th className="p-3 text-right">Km Efetivos</th>
                  <th className="p-3 text-right">Consumo Médio</th>
                  <th className="p-3 text-right">Receita Gerada (Kz)</th>
                  <th className="p-3 text-right">Prémio Interno (Kz)</th>
                  <th className="p-3 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26333F]">
                {driverSummaryRows.map((row) => (
                  <tr key={row.driver.id} className="hover:bg-[#182430]/60">
                    <td className="p-3 font-sans">
                      <div className="font-bold text-white">{row.driver.name}</div>
                      <div className="text-[10.5px] text-slate-400 font-mono">
                        Carta: {row.driver.licenseNumber}
                      </div>
                    </td>
                    <td className="p-3 text-center">
                      <span className="font-bold text-white">{row.totalTrips}</span>{' '}
                      <span className="text-[10.5px] text-slate-400">
                        ({row.loadedCount} C / {row.emptyCount} V)
                      </span>
                    </td>
                    <td className="p-3 text-right tabular-nums text-white font-bold">
                      {row.kmEffective.toLocaleString('pt-AO')} km
                    </td>
                    <td className="p-3 text-right tabular-nums text-sky-300">
                      {row.avgL100 > 0 ? `${row.avgL100} L/100km` : '—'}
                    </td>
                    <td className="p-3 text-right tabular-nums text-emerald-400 font-bold">
                      {Math.round(row.totalRevenueAoa).toLocaleString('pt-AO')} Kz
                    </td>
                    <td className="p-3 text-right tabular-nums text-amber-300 font-bold">
                      {Math.round(row.totalBonusAoa).toLocaleString('pt-AO')} Kz
                    </td>
                    <td className="p-3 text-right">
                      <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold">
                        {row.driver.safetyScore}/100
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: IMPRIMIR / PDF RESUMO POR MOTORISTA */}
      {showDriverPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-2xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-4 my-6">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3 no-print">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Calendar className="h-4 w-4 text-emerald-400" />
                Pré-visualização A4 — Resumo de Fretes por Motorista
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    printElement('printable-driver-summary', {
                      title: `Resumo_Motoristas_${periodStart}_${periodEnd}`,
                      documentType: 'report',
                    });
                  }}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadDocumentPdf('printable-driver-summary', {
                      title: `Resumo_Motoristas_${periodStart}_${periodEnd}`,
                      documentType: 'report',
                    });
                  }}
                  className="rounded-lg bg-sky-600 hover:bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDriverPrintModal(false)}
                  className="text-slate-400 hover:text-white px-2 text-base cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div
              id="printable-driver-summary"
              className="printable-document bg-white text-slate-900 rounded-lg p-6 space-y-4 text-xs"
            >
              <div className="flex justify-between items-start border-b border-slate-300 pb-3">
                <div>
                  <strong className="text-sm block">NEXXUS — LOGÍSTICA &amp; TRANSPORTE RODOVIÁRIO, S.A.</strong>
                  <span className="text-slate-600">Mapa Operacional de Produtividade &amp; Prémios por Motorista</span>
                </div>
                <div className="text-right font-mono text-[11px] text-slate-600">
                  <div>Período: {periodStart} a {periodEnd}</div>
                  <div>Emitido em: {new Date().toLocaleDateString('pt-AO')}</div>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="border-b-2 border-slate-300 bg-slate-100">
                    <th className="p-2">Motorista</th>
                    <th className="p-2 text-center">Fretes (C/V)</th>
                    <th className="p-2 text-right">Km Efetivos</th>
                    <th className="p-2 text-right">L/100km</th>
                    <th className="p-2 text-right">Receita Bruta</th>
                    <th className="p-2 text-right">Prémio Interno</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {driverSummaryRows.map((row) => (
                    <tr key={row.driver.id}>
                      <td className="p-2 font-semibold">{row.driver.name}</td>
                      <td className="p-2 text-center">
                        {row.totalTrips} ({row.loadedCount} C / {row.emptyCount} V)
                      </td>
                      <td className="p-2 text-right font-mono">{row.kmEffective.toLocaleString('pt-AO')} km</td>
                      <td className="p-2 text-right font-mono">
                        {row.avgL100 > 0 ? `${row.avgL100}` : '—'}
                      </td>
                      <td className="p-2 text-right font-mono">
                        {Math.round(row.totalRevenueAoa).toLocaleString('pt-AO')} Kz
                      </td>
                      <td className="p-2 text-right font-mono font-bold">
                        {Math.round(row.totalBonusAoa).toLocaleString('pt-AO')} Kz
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONCLUIR & APURAR KM EFETIVOS */}
      {completingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-4 font-sans">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase text-emerald-400 font-bold">
                  FECHO TELEMÉTRICO DA VIAGEM
                </span>
                <h3 className="text-base font-bold text-white">
                  Apurar Km &amp; Consumo — {completingOrder.trackingCode}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCompletingOrder(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmCompletion} className="space-y-4 text-xs">
              <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 font-mono space-y-1">
                <div className="text-slate-400">
                  Itinerário: <strong className="text-white">{completingOrder.originCity} → {completingOrder.destinationCity}</strong>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Distância Contratual: {completingOrder.distanceKm} km</span>
                  <span>Meta Consumo: {previewExpectedL100} L/100km</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">
                    Km Efetivos (Odómetro)
                  </label>
                  <input
                    type="number"
                    value={kmEfetivosInput}
                    onChange={(e) => setKmEfetivosInput(Math.max(1, Number(e.target.value)))}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">
                    Litros Consumidos (Diesel)
                  </label>
                  <input
                    type="number"
                    value={litrosConsumidosInput}
                    onChange={(e) => setLitrosConsumidosInput(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-amber-300 font-mono font-bold"
                    required
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[#26333F] bg-[#0B1119] p-3 font-mono flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 block">Consumo Real Apurado</span>
                  <strong className="text-base text-sky-300 tabular-nums">
                    {previewRealL100} L/100km
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block">Desvio vs Meta</span>
                  <strong
                    className={`text-sm tabular-nums ${
                      previewDeviationPct > 5 ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {previewDeviationPct > 0 ? '+' : ''}
                    {previewDeviationPct}%
                  </strong>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCompletingOrder(null)}
                  className="rounded-lg border border-[#26333F] bg-[#182430] px-4 py-2 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCompletion}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-5 py-2 text-white font-bold cursor-pointer"
                >
                  {savingCompletion ? 'A registar...' : 'Confirmar Conclusão & Libertar Frota'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Render Document Modal */}
      {docModalOrder && (
        <TransportDocumentsModal
          order={docModalOrder}
          vehicle={vehicles.find(
            (v) =>
              v.id === docModalOrder.assignedVehicleId ||
              v.plate === docModalOrder.assignedVehicleId
          )}
          driver={drivers.find(
            (d) =>
              d.id === docModalOrder.assignedDriverId ||
              d.name === docModalOrder.assignedDriverId
          )}
          onClose={() => setDocModalOrder(null)}
          showToast={showToast}
        />
      )}

      {/* Render Cash Advance Modal */}
      {cashAdvanceOrder && (
        <CashAdvanceModal
          order={cashAdvanceOrder}
          driverName={
            drivers.find((d) => d.id === cashAdvanceOrder.assignedDriverId)?.name ||
            cashAdvanceOrder.assignedDriverId
          }
          onClose={() => setCashAdvanceOrder(null)}
          showToast={showToast}
          userRole="operador"
        />
      )}
    </div>
  );
};
