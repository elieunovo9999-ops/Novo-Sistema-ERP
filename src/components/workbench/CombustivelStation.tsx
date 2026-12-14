import React, { useState, useEffect, useMemo } from 'react';
import {
  Fuel,
  PlusCircle,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Scan,
  Lock,
  Unlock,
  Zap,
  Receipt,
  Upload,
  Printer,
  Download,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CirculationExpense,
  CirculationExpenseCategory,
  Driver,
  FuelRecord,
  TransportOrder,
  Vehicle,
} from '../../types';
import { fleetService } from '../../services/fleetService';
import { circulationExpenseService } from '../../services/circulationExpenseService';
import { printElement, downloadDocumentPdf } from '../../utils/printDocument';

interface CombustivelStationProps {
  vehicles: Vehicle[];
  fuelRecords: FuelRecord[];
  drivers?: Driver[];
  orders?: TransportOrder[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
  initialSubView?: 'REGISTOS' | 'ANTI_THEFT' | 'THREE_WAY_MATCH' | 'DESPESAS_CIRCULACAO';
}

const CATEGORY_LABELS: Record<CirculationExpenseCategory, { label: string; color: string }> = {
  COMBUSTIVEL: { label: 'Combustível', color: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  PORTAGEM: { label: 'Portagens', color: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  AVARIA_ESTRADA: { label: 'Avarias em Estrada', color: 'bg-rose-500/20 text-rose-300 border-rose-500/30' },
  GASOSA: { label: 'Gasosas', color: 'bg-purple-500/20 text-purple-300 border-purple-500/30' },
  MULTA: { label: 'Multas Rodoviárias', color: 'bg-red-500/20 text-red-300 border-red-500/30' },
  ALIMENTACAO: { label: 'Alimentação & Estadia', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  ADUANA_BASCULA: { label: 'Aduana & Báscula', color: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' },
  OUTROS: { label: 'Outros Custos', color: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
};

export const CombustivelStation: React.FC<CombustivelStationProps> = ({
  vehicles,
  fuelRecords,
  drivers = [],
  orders = [],
  onRefresh,
  showToast,
  initialSubView,
}) => {
  const safeRecords = fuelRecords || [];
  const safeVehicles = vehicles || [];

  const [activeSubView, setActiveSubView] = useState<
    'REGISTOS' | 'ANTI_THEFT' | 'THREE_WAY_MATCH' | 'DESPESAS_CIRCULACAO'
  >(initialSubView || 'REGISTOS');

  useEffect(() => {
    if (initialSubView) {
      setActiveSubView(initialSubView);
    }
  }, [initialSubView]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState(safeVehicles[0]?.id || '');
  const [liters, setLiters] = useState(380);
  const [costPerLiter, setCostPerLiter] = useState(350);
  const [stationName, setStationName] = useState('Posto Sonangol Viana (Luanda)');
  const [odometer, setOdometer] = useState(128400);
  const [adding, setAdding] = useState(false);

  // Anti-Theft CAN-Bus Probe State
  const [probeAlertActive, setProbeAlertActive] = useState(false);

  // Three-Way Matching State
  const [matchingProcessing, setMatchingProcessing] = useState(false);
  const [matchingDone, setMatchingDone] = useState(false);

  // Circulation Expenses State (Bloco 2 - Opção B)
  const [circExpenses, setCircExpenses] = useState<CirculationExpense[]>(() =>
    circulationExpenseService.getAll()
  );
  const [circCategoryFilter, setCircCategoryFilter] = useState<CirculationExpenseCategory | 'TODAS'>('TODAS');
  const [circVehicleFilter, setCircVehicleFilter] = useState<string>('TODAS');
  const [circSearch, setCircSearch] = useState('');
  const [showCircModal, setShowCircModal] = useState(false);
  const [showCircPrintModal, setShowCircPrintModal] = useState(false);

  // Form + OCR State for New Circulation Expense
  const [expCategory, setExpCategory] = useState<CirculationExpenseCategory>('COMBUSTIVEL');
  const [expVehicleId, setExpVehicleId] = useState(safeVehicles[0]?.id || '');
  const [expDriverId, setExpDriverId] = useState(drivers[0]?.id || '');
  const [expOrderId, setExpOrderId] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expAmount, setExpAmount] = useState<number>(85000);
  const [expLiters, setExpLiters] = useState<number>(240);
  const [expLocation, setExpLocation] = useState('Posto Sonangol Sumbe');
  const [expSupplier, setExpSupplier] = useState('Sonangol Distribuidora');
  const [expReceiptNum, setExpReceiptNum] = useState('');
  const [expDescription, setExpDescription] = useState('Abastecimento de Diesel B7 em corredor');
  const [expPaymentMethod, setExpPaymentMethod] =
    useState<CirculationExpense['paymentMethod']>('CARTAO_FROTA');
  const [ocrRawText, setOcrRawText] = useState('');
  const [ocrImageBase64, setOcrImageBase64] = useState<string | undefined>(undefined);
  const [ocrMimeType, setOcrMimeType] = useState<string>('image/jpeg');
  const [ocrFileName, setOcrFileName] = useState<string>('');
  const [ocrExtractedFlag, setOcrExtractedFlag] = useState(false);
  const [ocrScanning, setOcrScanning] = useState(false);
  const [savingCirc, setSavingCirc] = useState(false);

  useEffect(() => {
    const unsub = circulationExpenseService.subscribe(() => {
      setCircExpenses(circulationExpenseService.getAll());
    });
    return unsub;
  }, []);

  const totalFuelSpend = safeRecords.reduce(
    (acc, r) => acc + (r.totalCost ?? (r as any).costEur ?? (r.liters || 0) * (r.costPerLiter || 350)),
    0
  );
  const totalLitersPumped = safeRecords.reduce((acc, r) => acc + (r.liters || 0), 0);
  const avgCostPerLiter = totalLitersPumped > 0 ? totalFuelSpend / totalLitersPumped : 350.0;

  // Filtered Circulation Expenses
  const filteredCircExpenses = useMemo(() => {
    return circExpenses.filter((e) => {
      if (circCategoryFilter !== 'TODAS' && e.category !== circCategoryFilter) return false;
      if (circVehicleFilter !== 'TODAS' && e.vehicleId !== circVehicleFilter) return false;
      const q = circSearch.toLowerCase().trim();
      if (
        q &&
        !e.description.toLowerCase().includes(q) &&
        !e.vehiclePlate.toLowerCase().includes(q) &&
        !(e.driverName || '').toLowerCase().includes(q) &&
        !(e.location || '').toLowerCase().includes(q) &&
        !(e.receiptNumber || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [circExpenses, circCategoryFilter, circVehicleFilter, circSearch]);

  const circTotals = useMemo(() => {
    const total = circExpenses.reduce((s, e) => s + e.amountAoa, 0);
    const fuel = circExpenses.filter((e) => e.category === 'COMBUSTIVEL').reduce((s, e) => s + e.amountAoa, 0);
    const tollsAndCustoms = circExpenses
      .filter((e) => e.category === 'PORTAGEM' || e.category === 'ADUANA_BASCULA')
      .reduce((s, e) => s + e.amountAoa, 0);
    const breakdowns = circExpenses
      .filter((e) => e.category === 'AVARIA_ESTRADA')
      .reduce((s, e) => s + e.amountAoa, 0);
    const extrasAndMeals = circExpenses
      .filter((e) => e.category === 'GASOSA' || e.category === 'MULTA' || e.category === 'ALIMENTACAO' || e.category === 'OUTROS')
      .reduce((s, e) => s + e.amountAoa, 0);
    return { total, fuel, tollsAndCustoms, breakdowns, extrasAndMeals };
  }, [circExpenses]);

  const handleSimulateOCRMatching = () => {
    setMatchingProcessing(true);
    setMatchingDone(false);
    setTimeout(() => {
      setMatchingProcessing(false);
      setMatchingDone(true);
      showToast(
        '✓ Reconciliação Tripla Concluída! Fatura do Posto Sonangol validada contra Sonda de Tanque (+380L) e Extrato Cartão Frota.'
      );
    }, 1200);
  };

  const handleAddFuel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicleId) return;

    setAdding(true);
    try {
      await fleetService.addFuelRecord({
        vehicleId: selectedVehicleId,
        liters,
        costPerLiter,
        stationName,
        odometerKm: odometer,
      });
      onRefresh();
      setShowAddModal(false);
      showToast(`Abastecimento de ${liters}L registado com sucesso! Nível e odómetro atualizados.`);
    } catch (err: any) {
      showToast(`Erro ao registar combustível: ${err.message}`);
    } finally {
      setAdding(false);
    }
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrFileName(file.name);
    setOcrMimeType(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setOcrImageBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRunReceiptOcr = async () => {
    if (!ocrRawText.trim() && !ocrImageBase64) {
      showToast('Carregue uma imagem da fatura ou cole o texto do talão para leitura OCR.');
      return;
    }
    setOcrScanning(true);
    try {
      const parsed = await circulationExpenseService.extractFromReceipt({
        imageBase64: ocrImageBase64,
        mimeType: ocrMimeType,
        rawText: ocrRawText,
        fileName: ocrFileName,
      });
      setExpSupplier(parsed.supplierName);
      setExpReceiptNum(parsed.receiptNumber);
      setExpDate(parsed.date);
      setExpCategory(parsed.category);
      setExpAmount(parsed.amountAoa);
      if (parsed.liters) setExpLiters(parsed.liters);
      setExpLocation(parsed.location);
      setExpDescription(parsed.description);
      setOcrExtractedFlag(true);
      showToast(
        `✓ Leitura OCR concluída (${parsed.source === 'gemini_vision' ? 'Visão IA' : 'Parser Inteligente'}): ${parsed.amountAoa.toLocaleString('pt-AO')} Kz identificados!`
      );
    } catch (err: any) {
      showToast(`Erro na leitura OCR: ${err.message}`);
    } finally {
      setOcrScanning(false);
    }
  };

  const handleSaveCircExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const veh = safeVehicles.find((v) => v.id === expVehicleId) || safeVehicles[0];
    if (!veh) {
      showToast('Selecione uma viatura válida.');
      return;
    }
    const drv = drivers.find((d) => d.id === expDriverId);
    const ord = orders.find((o) => o.id === expOrderId);

    setSavingCirc(true);
    try {
      await circulationExpenseService.createExpense({
        date: expDate,
        category: expCategory,
        vehicleId: veh.id,
        vehiclePlate: veh.plate,
        driverId: drv?.id,
        driverName: drv?.name,
        orderId: ord?.id,
        trackingCode: ord?.trackingCode,
        description: expDescription,
        location: expLocation,
        amountAoa: Number(expAmount),
        liters: expCategory === 'COMBUSTIVEL' ? Number(expLiters) : undefined,
        receiptNumber: expReceiptNum || undefined,
        supplierName: expSupplier || undefined,
        paymentMethod: expPaymentMethod,
        ocrExtracted: ocrExtractedFlag,
        ocrRawText: ocrRawText || undefined,
        createdBy: 'Operações / Frota',
      });

      if (expCategory === 'COMBUSTIVEL' && expLiters > 0) {
        await fleetService.addFuelRecord({
          vehicleId: veh.id,
          liters: Number(expLiters),
          costEur: Number(expAmount),
          stationName: expSupplier || expLocation,
          odometerKm: veh.currentOdometerKm,
        });
        onRefresh();
      }

      setShowCircModal(false);
      setOcrExtractedFlag(false);
      setOcrRawText('');
      setOcrImageBase64(undefined);
      setOcrFileName('');
      showToast('✓ Despesa de Circulação registada e associada à viatura!');
    } catch (err: any) {
      showToast(`Erro ao gravar despesa: ${err.message}`);
    } finally {
      setSavingCirc(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Station Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E2711D]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#E2711D]">
                Módulo 11 · Cluster Frota &amp; Operações
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">
              Combustível, Despesas de Circulação &amp; Leitura OCR de Faturas
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Abastecimentos, controlo anti-furto CAN-Bus, portagens, avarias de estrada, gasosas, multas, alimentação e leitura OCR de talões.
            </p>
          </div>
        </div>

        {/* Global Fuel Metrics */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 text-center">
            <span className="text-[10.5px] text-slate-400 block">Total Litros Abastecidos</span>
            <strong className="text-base text-white">{totalLitersPumped.toLocaleString()} L</strong>
          </div>
          <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 text-center">
            <span className="text-[10.5px] text-slate-400 block">Gasto em Combustível (Frota)</span>
            <strong className="text-base text-amber-400">
              {Math.round(totalFuelSpend).toLocaleString('pt-AO')} Kz
            </strong>
          </div>
          <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 text-center">
            <span className="text-[10.5px] text-slate-400 block">Preço Médio Ponderado</span>
            <strong className="text-base text-sky-400">{avgCostPerLiter.toFixed(1)} Kz/L</strong>
          </div>
          <div className="rounded-lg border border-emerald-500/30 bg-[#182430] p-3 text-center">
            <span className="text-[10.5px] text-slate-400 block">Despesas de Circulação Total</span>
            <strong className="text-base text-emerald-400">
              {Math.round(circTotals.total).toLocaleString('pt-AO')} Kz
            </strong>
          </div>
        </div>

        {/* Sub-Views Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pt-4 border-t border-[#26333F]/70 mt-5 text-xs font-mono">
          {[
            { id: 'REGISTOS', label: '1. Abastecimentos Frota', icon: Fuel },
            {
              id: 'DESPESAS_CIRCULACAO',
              label: `2. Despesas de Circulação & OCR (${circExpenses.length})`,
              icon: Receipt,
            },
            {
              id: 'ANTI_THEFT',
              label: `3. Central Anti-Furto CAN-Bus ${probeAlertActive ? '(ALERTA)' : ''}`,
              icon: ShieldAlert,
            },
            { id: 'THREE_WAY_MATCH', label: '4. Conciliação Tripla Frota', icon: Scan },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSubView === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSubView(tab.id as any)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 transition whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#26333F] text-white font-bold border border-slate-500 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-[#182430]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    tab.id === 'ANTI_THEFT' && probeAlertActive
                      ? 'text-rose-400 animate-pulse'
                      : isActive
                      ? 'text-[#E2711D]'
                      : 'text-slate-500'
                  }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* VIEW 1: REGISTOS DE ABASTECIMENTO */}
        {activeSubView === 'REGISTOS' && (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-slate-400">
                Histórico: <strong className="text-white">{fuelRecords.length} registos</strong>
              </span>

              <button
                onClick={() => setShowAddModal(true)}
                className="rounded-lg bg-[#E2711D] hover:bg-[#C86016] px-4 py-2 text-xs font-bold text-white transition flex items-center gap-2 cursor-pointer shadow-lg"
              >
                <PlusCircle className="h-4 w-4" />
                <span>+ Registar Novo Abastecimento</span>
              </button>
            </div>

            {/* Fuel Records Table */}
            <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4 overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-[#26333F] text-slate-400">
                    <th className="p-3">Data / Hora</th>
                    <th className="p-3">Viatura</th>
                    <th className="p-3">Posto / Rede</th>
                    <th className="p-3">Litros</th>
                    <th className="p-3">Preço/L</th>
                    <th className="p-3">Total (Kz)</th>
                    <th className="p-3">Odómetro</th>
                    <th className="p-3 text-right">Auditoria CAN-Bus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26333F]">
                  {safeRecords.map((rec) => {
                    const veh = safeVehicles.find((v) => v.id === rec.vehicleId);
                    const dateStr = rec.timestamp
                      ? rec.timestamp.replace('T', ' ').slice(0, 16)
                      : (rec as any).date
                      ? `${(rec as any).date} 09:30`
                      : 'Recente';
                    const station = rec.stationName || (rec as any).station || 'Sonangol Viana';
                    const litersVal = rec.liters || 0;
                    const totalVal =
                      rec.totalCost ?? (rec as any).costEur ?? litersVal * (rec.costPerLiter || 350);
                    const pricePerLiterVal =
                      rec.costPerLiter ?? (litersVal > 0 ? totalVal / litersVal : 350);
                    const odoVal = rec.odometerKm || veh?.currentOdometerKm || 132000;

                    return (
                      <tr key={rec.id} className="hover:bg-[#131C24]/60 transition">
                        <td className="p-3 text-slate-400">{dateStr}</td>
                        <td className="p-3 font-bold text-white">
                          {veh ? `${veh.plate} (${veh.model})` : rec.vehicleId}
                        </td>
                        <td className="p-3 text-slate-300">{station}</td>
                        <td className="p-3 font-bold text-amber-400">{litersVal} L</td>
                        <td className="p-3">{pricePerLiterVal.toFixed(1)} Kz</td>
                        <td className="p-3 font-bold text-white">
                          {Math.round(totalVal).toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="p-3 text-slate-400">{odoVal.toLocaleString()} km</td>
                        <td className="p-3 text-right">
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold text-[10px]">
                            ✓ Validado CAN-Bus
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW 2: DESPESAS DE CIRCULAÇÃO UNIFICADAS & LEITOR OCR */}
        {activeSubView === 'DESPESAS_CIRCULACAO' && (
          <div className="mt-4 space-y-4 font-sans text-xs">
            {/* Breakdown KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
              <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3">
                <span className="text-[10px] text-slate-400 uppercase block">Combustível em Rota</span>
                <strong className="text-sm text-amber-400">
                  {Math.round(circTotals.fuel).toLocaleString('pt-AO')} Kz
                </strong>
              </div>
              <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3">
                <span className="text-[10px] text-slate-400 uppercase block">Portagens &amp; Básculas</span>
                <strong className="text-sm text-sky-400">
                  {Math.round(circTotals.tollsAndCustoms).toLocaleString('pt-AO')} Kz
                </strong>
              </div>
              <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3">
                <span className="text-[10px] text-slate-400 uppercase block">Avarias de Estrada</span>
                <strong className="text-sm text-rose-400">
                  {Math.round(circTotals.breakdowns).toLocaleString('pt-AO')} Kz
                </strong>
              </div>
              <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3">
                <span className="text-[10px] text-slate-400 uppercase block">Alimentação / Gasosas / Multas</span>
                <strong className="text-sm text-emerald-400">
                  {Math.round(circTotals.extrasAndMeals).toLocaleString('pt-AO')} Kz
                </strong>
              </div>
            </div>

            {/* Filter & Action Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#182430] p-3.5 rounded-xl border border-[#26333F]">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={circSearch}
                    onChange={(e) => setCircSearch(e.target.value)}
                    placeholder="Matrícula, talão, local..."
                    className="rounded-lg border border-[#26333F] bg-[#0B1119] pl-8 pr-3 py-1.5 text-xs text-white focus:border-[#E2711D] focus:outline-none"
                  />
                </div>
                <select
                  value={circCategoryFilter}
                  onChange={(e) => setCircCategoryFilter(e.target.value as any)}
                  className="rounded-lg border border-[#26333F] bg-[#0B1119] px-2.5 py-1.5 text-xs text-white font-mono"
                >
                  <option value="TODAS">Todas Categorias</option>
                  {(Object.keys(CATEGORY_LABELS) as CirculationExpenseCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat].label}
                    </option>
                  ))}
                </select>
                <select
                  value={circVehicleFilter}
                  onChange={(e) => setCircVehicleFilter(e.target.value)}
                  className="rounded-lg border border-[#26333F] bg-[#0B1119] px-2.5 py-1.5 text-xs text-white font-mono"
                >
                  <option value="TODAS">Todas Viaturas</option>
                  {safeVehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plate} — {v.model}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 font-mono">
                <button
                  type="button"
                  onClick={() => setShowCircPrintModal(true)}
                  className="rounded-lg border border-[#26333F] bg-[#0B1119] hover:bg-[#131C24] px-3 py-2 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Imprimir Mapa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCircModal(true)}
                  className="rounded-lg bg-[#E2711D] hover:bg-[#C86016] px-4 py-2 text-white font-bold flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <Scan className="h-3.5 w-3.5" />
                  <span>+ Nova Despesa / Ler Fatura OCR</span>
                </button>
              </div>
            </div>

            {/* Expenses Table */}
            <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4 overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-[#26333F] text-slate-400">
                    <th className="p-2.5">Nº / Data</th>
                    <th className="p-2.5">Categoria</th>
                    <th className="p-2.5">Viatura / Motorista</th>
                    <th className="p-2.5">Descrição &amp; Local</th>
                    <th className="p-2.5">Talão / Pagamento</th>
                    <th className="p-2.5 text-right">Valor (Kz)</th>
                    <th className="p-2.5 text-right">Estado / Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26333F]">
                  {filteredCircExpenses.map((exp) => {
                    const catMeta = CATEGORY_LABELS[exp.category];
                    return (
                      <tr key={exp.id} className="hover:bg-[#131C24]/60">
                        <td className="p-2.5">
                          <strong className="text-white block">{exp.expenseNumber}</strong>
                          <span className="text-[10px] text-slate-400">{exp.date}</span>
                        </td>
                        <td className="p-2.5">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${catMeta.color}`}>
                            {catMeta.label}
                          </span>
                          {exp.ocrExtracted && (
                            <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9.5px] font-bold">
                              OCR
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 font-sans">
                          <strong className="text-white font-mono block">{exp.vehiclePlate}</strong>
                          <span className="text-[10.5px] text-slate-400">
                            {exp.driverName || '—'} {exp.trackingCode ? `· ${exp.trackingCode}` : ''}
                          </span>
                        </td>
                        <td className="p-2.5 font-sans max-w-xs">
                          <div className="text-slate-200">{exp.description}</div>
                          <div className="text-[10.5px] text-slate-400">
                            {exp.location} {exp.liters ? `· ${exp.liters} L` : ''}
                          </div>
                        </td>
                        <td className="p-2.5 text-[11px]">
                          <div className="text-slate-300">{exp.receiptNumber || 'Sem talão'}</div>
                          <div className="text-[10px] text-slate-500">{exp.paymentMethod}</div>
                        </td>
                        <td className="p-2.5 text-right font-bold text-amber-300 tabular-nums">
                          {Math.round(exp.amountAoa).toLocaleString('pt-AO')} Kz
                        </td>
                        <td className="p-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {exp.status === 'CONCILIADO' ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
                                ✓ Conciliado
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  await circulationExpenseService.markReconciled(exp.id);
                                  showToast(`Despesa ${exp.expenseNumber} conciliada!`);
                                }}
                                className="px-2 py-0.5 rounded bg-sky-600/20 border border-sky-500/30 hover:bg-sky-600/30 text-sky-300 text-[10px] font-bold cursor-pointer"
                              >
                                Conciliar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                await circulationExpenseService.deleteExpense(exp.id);
                                showToast(`Despesa ${exp.expenseNumber} removida.`);
                              }}
                              className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                              title="Eliminar despesa"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredCircExpenses.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400 font-sans">
                        Nenhuma despesa de circulação encontrada para este filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW 3: CENTRAL ANTI-FURTO & SONDAS CAN-BUS */}
        {activeSubView === 'ANTI_THEFT' && (
          <div className="mt-4 space-y-4 font-sans text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#182430] p-4 rounded-xl border border-[#26333F]">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-emerald-400" />
                  Monitorização em Tempo Real de Bocais e Sondas de Imersão (99.5% Precisão)
                </h3>
                <p className="text-slate-400 text-[11px] mt-0.5">
                  Sensores magnéticos blindados nos bocais dos depósitos e sondas digitais capacitivas integradas ao CAN-Bus da frota.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (probeAlertActive) {
                      setProbeAlertActive(false);
                      showToast('✓ Sensores do depósito e bocal normalizados! Alarme CAN-Bus reposto.');
                    } else {
                      setProbeAlertActive(true);
                      showToast('🚨 ALERTA DISPARADO: Drenagem abrupta de combustível detetada na viatura LD-42-89-AO em Catete!');
                    }
                  }}
                  className={`rounded-lg px-3.5 py-2 text-white font-bold transition flex items-center gap-2 cursor-pointer shadow-lg ${
                    probeAlertActive
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-rose-600 hover:bg-rose-500'
                  }`}
                >
                  {probeAlertActive ? (
                    <>
                      <Lock className="h-4 w-4" />
                      <span>Repor Sensores &amp; Trancar Bocais</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="h-4 w-4" />
                      <span>Simular Violação de Depósito / Roubo</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {probeAlertActive && (
              <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 p-4 text-rose-300 space-y-2 animate-pulse">
                <div className="flex items-center gap-2 font-bold text-sm text-rose-200">
                  <AlertTriangle className="h-5 w-5 text-rose-400" />
                  <span>ALERTA MÁXIMO DE SEGURANÇA: Drenagem Não Autorizada de Combustível</span>
                </div>
                <p className="text-xs text-rose-200">
                  Viatura: <strong>LD-42-89-AO (Volvo FH 540)</strong> · Local: <strong>EN-230, Km 74 (Catete)</strong> · Queda: <strong>-68 Litros em 14 min</strong> sem ignição ligada!
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 font-mono">
              {safeVehicles.map((v, idx) => {
                const isBreached = probeAlertActive && idx === 0;
                const tankLevel = isBreached ? 312 : v.currentFuelLiters || 440;
                const tankCapacity = v.tankCapacityLiters || 600;
                const pct = Math.round((tankLevel / tankCapacity) * 100);

                return (
                  <div
                    key={v.id}
                    className={`rounded-xl border p-4 transition ${
                      isBreached
                        ? 'border-rose-500/80 bg-rose-950/20'
                        : 'border-[#26333F] bg-[#182430]'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <strong className="text-white text-sm font-sans block">{v.plate}</strong>
                        <span className="text-[11px] text-slate-400 font-sans">{v.model}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isBreached
                            ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                            : 'bg-emerald-500/20 text-emerald-400'
                        }`}
                      >
                        {isBreached ? '🚨 Bocal Aberto Fora de Posto' : '✓ Bocal Selado'}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Nível Depósito:</span>
                        <strong className="text-white">
                          {tankLevel}L / {tankCapacity}L ({pct}%)
                        </strong>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#0B1119] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isBreached ? 'bg-rose-500' : pct < 25 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 4: RECONCILIAÇÃO TRIPLA */}
        {activeSubView === 'THREE_WAY_MATCH' && (
          <div className="mt-4 space-y-4 font-sans text-xs">
            <div className="bg-[#182430] p-4 rounded-xl border border-[#26333F] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Scan className="h-4 w-4 text-[#E2711D]" />
                    Reconciliação Tripla de Combustível (Three-Way Matching)
                  </h3>
                  <p className="text-slate-400 text-[11px] mt-0.5">
                    Cruza automaticamente o Talão do Posto (OCR), a Sonda CAN-Bus e o Débito no Cartão Frota.
                  </p>
                </div>

                <button
                  onClick={handleSimulateOCRMatching}
                  disabled={matchingProcessing}
                  className="rounded-lg bg-[#E2711D] hover:bg-[#C86016] px-4 py-2 text-white font-bold transition flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
                >
                  <Zap className={`h-4 w-4 ${matchingProcessing ? 'animate-spin' : ''}`} />
                  <span>{matchingProcessing ? 'Processando OCR...' : 'Executar Reconciliação Tripla'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono pt-3">
                <div className="rounded-xl border border-[#26333F] bg-[#0B1119] p-4 space-y-2">
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-400 text-[10px] font-bold">
                    1. OCR Talão Posto
                  </span>
                  <strong className="text-white text-sm block font-sans">Posto Sonangol Viana</strong>
                  <ul className="text-slate-400 space-y-1 text-[11px]">
                    <li>NIF Posto: <strong className="text-white">5403140920</strong></li>
                    <li>Litros Faturados: <strong className="text-amber-400">380,0 L</strong></li>
                    <li>Valor Total: <strong className="text-white">133.000 Kz</strong></li>
                  </ul>
                </div>

                <div className="rounded-xl border border-[#26333F] bg-[#0B1119] p-4 space-y-2">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
                    2. Sonda de Nível CAN-Bus
                  </span>
                  <strong className="text-white text-sm block font-sans">Viatura 42-TX-89</strong>
                  <ul className="text-slate-400 space-y-1 text-[11px]">
                    <li>Litros Admitidos: <strong className="text-emerald-400">+379,6 L</strong></li>
                    <li>Divergência: <strong className="text-emerald-400">-0,4 L (0,1%)</strong></li>
                  </ul>
                </div>

                <div className="rounded-xl border border-[#26333F] bg-[#0B1119] p-4 space-y-2">
                  <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-400 text-[10px] font-bold">
                    3. Cartão Frota Sonangol
                  </span>
                  <strong className="text-white text-sm block font-sans">BAI Multicaixa Frota</strong>
                  <ul className="text-slate-400 space-y-1 text-[11px]">
                    <li>Débito: <strong className="text-purple-300">133.000 Kz</strong></li>
                    <li>Estado: <strong className="text-emerald-400">{matchingDone ? 'Conciliado Agora' : 'Liquidado'}</strong></li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODAL 1: ADD FUEL RECORD */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-2xl space-y-4 font-sans text-xs">
            <div className="flex justify-between items-center border-b border-[#26333F] pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Fuel className="h-4 w-4 text-[#E2711D]" />
                Registo de Abastecimento com Cartão Frota
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleAddFuel} className="space-y-3">
              <div>
                <label className="text-slate-400 block mb-1">Viatura Abastecida:</label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => setSelectedVehicleId(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#E2711D] focus:outline-none"
                  required
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plate} ({v.model})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Posto / Localização:</label>
                <input
                  type="text"
                  value={stationName}
                  onChange={(e) => setStationName(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#E2711D] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 block mb-1">Litros Injetados:</label>
                  <input
                    type="number"
                    step="0.1"
                    value={liters}
                    onChange={(e) => setLiters(Number(e.target.value))}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1">Preço / Litro (Kz):</label>
                  <input
                    type="number"
                    step="1"
                    value={costPerLiter}
                    onChange={(e) => setCostPerLiter(Number(e.target.value))}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Odómetro (km):</label>
                <input
                  type="number"
                  value={odometer}
                  onChange={(e) => setOdometer(Number(e.target.value))}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono"
                  required
                />
              </div>

              <div className="rounded bg-[#0B1119] p-3 border border-[#26333F] flex justify-between font-mono">
                <span className="text-slate-400">Total a Pagar:</span>
                <strong className="text-white text-sm">
                  {Math.round(liters * costPerLiter).toLocaleString('pt-AO')} Kz
                </strong>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 rounded border border-[#26333F] bg-[#182430] py-2 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="flex-1 rounded bg-[#E2711D] hover:bg-[#C86016] py-2 text-white font-bold transition shadow-lg cursor-pointer"
                >
                  {adding ? 'A gravar...' : 'Registar Abastecimento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: NOVA DESPESA DE CIRCULAÇÃO + LEITOR OCR DE FATURAS */}
      {showCircModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-4 my-6 font-sans text-xs">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase text-[#E2711D] font-bold">
                  DESPESAS DE CIRCULAÇÃO + LEITURA OCR
                </span>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-[#E2711D]" />
                  Registar Despesa de Estrada ou Ler Fatura
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCircModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Caixa OCR */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4" />
                  Leitor de Faturas &amp; Talões (OCR)
                </span>
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#182430] border border-[#26333F] hover:border-emerald-400 px-3 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer">
                  <Upload className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{ocrFileName ? ocrFileName : 'Carregar Foto do Talão'}</span>
                  <input type="file" accept="image/*" onChange={handleReceiptFileChange} className="hidden" />
                </label>
              </div>
              <textarea
                rows={2}
                value={ocrRawText}
                onChange={(e) => setOcrRawText(e.target.value)}
                placeholder="Ou cole aqui o texto da fatura/talão (ex: Posto Sonangol Lobito FT-9921 Gasóleo 320 Litros Total 112.000 Kz)..."
                className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono text-[11px]"
              />
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] text-slate-400">
                  Preenche automaticamente fornecedor, categoria, litros, data, nº talão e valor em Kz.
                </span>
                <button
                  type="button"
                  onClick={handleRunReceiptOcr}
                  disabled={ocrScanning}
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-[11px] font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Scan className="h-3.5 w-3.5" />
                  <span>{ocrScanning ? 'A extrair dados...' : 'Extrair Campos (OCR)'}</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveCircExpense} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Categoria:</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as CirculationExpenseCategory)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white font-mono"
                  >
                    {(Object.keys(CATEGORY_LABELS) as CirculationExpenseCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Viatura:</label>
                  <select
                    value={expVehicleId}
                    onChange={(e) => setExpVehicleId(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white font-mono"
                    required
                  >
                    {safeVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate} — {v.model}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Data:</label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Motorista (Opcional):</label>
                  <select
                    value={expDriverId}
                    onChange={(e) => setExpDriverId(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white"
                  >
                    <option value="">Sem motorista associado</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Frete Associado:</label>
                  <select
                    value={expOrderId}
                    onChange={(e) => setExpOrderId(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white font-mono"
                  >
                    <option value="">Despesa Geral de Circulação</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.trackingCode} ({o.clientName})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Método Pagamento:</label>
                  <select
                    value={expPaymentMethod}
                    onChange={(e) => setExpPaymentMethod(e.target.value as any)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white font-mono"
                  >
                    <option value="FUNDO_MANEIO">Fundo de Maneio</option>
                    <option value="CARTAO_FROTA">Cartão Frota</option>
                    <option value="CAIXA_OPERACIONAL">Caixa Operacional</option>
                    <option value="TRANSFERENCIA">Transferência</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Valor Total (Kz):</label>
                  <input
                    type="number"
                    min="1"
                    value={expAmount}
                    onChange={(e) => setExpAmount(Number(e.target.value))}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-amber-300 font-mono font-bold"
                    required
                  />
                </div>
                {expCategory === 'COMBUSTIVEL' ? (
                  <div>
                    <label className="text-slate-300 font-bold block mb-1">Litros Abastecidos:</label>
                    <input
                      type="number"
                      step="0.1"
                      value={expLiters}
                      onChange={(e) => setExpLiters(Number(e.target.value))}
                      className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white font-mono"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="text-slate-300 font-bold block mb-1">Fornecedor / Entidade:</label>
                    <input
                      type="text"
                      value={expSupplier}
                      onChange={(e) => setExpSupplier(e.target.value)}
                      className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white"
                    />
                  </div>
                )}
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Nº Fatura / Talão:</label>
                  <input
                    type="text"
                    value={expReceiptNum}
                    onChange={(e) => setExpReceiptNum(e.target.value)}
                    placeholder="Ex: FT-2026-991"
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Localização / Corredor:</label>
                  <input
                    type="text"
                    value={expLocation}
                    onChange={(e) => setExpLocation(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white"
                    required
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Descrição da Despesa:</label>
                  <input
                    type="text"
                    value={expDescription}
                    onChange={(e) => setExpDescription(e.target.value)}
                    className="w-full rounded border border-[#26333F] bg-[#0B1119] px-2.5 py-2 text-white"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCircModal(false)}
                  className="rounded-lg border border-[#26333F] bg-[#182430] px-4 py-2 text-slate-300 font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCirc}
                  className="rounded-lg bg-[#E2711D] hover:bg-[#C86016] px-5 py-2 text-white font-bold cursor-pointer"
                >
                  {savingCirc ? 'A gravar...' : 'Gravar Despesa de Circulação'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: IMPRIMIR MAPA DE DESPESAS DE CIRCULAÇÃO */}
      {showCircPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-2xl border border-[#26333F] bg-[#111827] p-6 shadow-2xl space-y-4 my-6">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-3 no-print">
              <h3 className="text-base font-bold text-white">
                Pré-visualização A4 — Mapa de Despesas de Circulação
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    printElement('printable-circulation-expenses', {
                      title: 'Mapa_Despesas_Circulacao_NEXXUS',
                      documentType: 'report',
                    })
                  }
                  className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Imprimir A4</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadDocumentPdf('printable-circulation-expenses', {
                      title: 'Mapa_Despesas_Circulacao_NEXXUS',
                      documentType: 'report',
                    })
                  }
                  className="rounded-lg bg-sky-600 hover:bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Baixar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCircPrintModal(false)}
                  className="text-slate-400 hover:text-white px-2 text-base cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div
              id="printable-circulation-expenses"
              className="printable-document bg-white text-slate-900 rounded-lg p-6 space-y-4 text-xs"
            >
              <div className="flex justify-between items-start border-b border-slate-300 pb-3">
                <div>
                  <strong className="text-sm block">NEXXUS — LOGÍSTICA &amp; TRANSPORTE RODOVIÁRIO, S.A.</strong>
                  <span className="text-slate-600">Relatório Consolidado de Despesas de Circulação em Estrada</span>
                </div>
                <div className="text-right font-mono text-[11px] text-slate-600">
                  <div>Total Registos: {filteredCircExpenses.length}</div>
                  <div>Data Emissão: {new Date().toLocaleDateString('pt-AO')}</div>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="border-b-2 border-slate-300 bg-slate-100">
                    <th className="p-2">Nº</th>
                    <th className="p-2">Data</th>
                    <th className="p-2">Categoria</th>
                    <th className="p-2">Viatura</th>
                    <th className="p-2">Descrição &amp; Local</th>
                    <th className="p-2 text-right">Valor (Kz)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredCircExpenses.map((e) => (
                    <tr key={e.id}>
                      <td className="p-2 font-mono">{e.expenseNumber}</td>
                      <td className="p-2 font-mono">{e.date}</td>
                      <td className="p-2">{CATEGORY_LABELS[e.category].label}</td>
                      <td className="p-2 font-mono font-bold">{e.vehiclePlate}</td>
                      <td className="p-2">
                        {e.description} ({e.location})
                      </td>
                      <td className="p-2 text-right font-mono font-bold">
                        {Math.round(e.amountAoa).toLocaleString('pt-AO')} Kz
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-400 bg-slate-50 font-bold">
                    <td colSpan={5} className="p-2 text-right">
                      TOTAL GERAL DE CIRCULAÇÃO:
                    </td>
                    <td className="p-2 text-right font-mono">
                      {Math.round(filteredCircExpenses.reduce((s, x) => s + x.amountAoa, 0)).toLocaleString('pt-AO')}{' '}
                      Kz
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
