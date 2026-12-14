import React, { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  Truck,
  ShieldCheck,
  Fuel,
  Wrench,
  DollarSign,
  Sparkles,
  AlertCircle,
  ArrowUpRight,
  AlertTriangle,
  Clock,
  Activity,
  Scale,
  Boxes,
} from 'lucide-react';
import {
  Driver,
  DriverPayrollRecord,
  FuelRecord,
  IncidentRecord,
  Invoice,
  MaintenanceRecord,
  TransportOrder,
  Vehicle,
} from '../../types';
import { financialConsolidationService } from '../../services/financialConsolidationService';
import { agtBillingService } from '../../services/agtBillingService';
import { supplierPayablesService } from '../../services/supplierPayablesService';
import { subcontractorService } from '../../services/subcontractorService';
import { circulationExpenseService } from '../../services/circulationExpenseService';
import { cashAdvanceService } from '../../services/cashAdvanceService';
import { warehouseService } from '../../services/warehouseService';
import { db } from '../../services/storage';

interface DashboardStationProps {
  orders: TransportOrder[];
  invoices: Invoice[];
  vehicles: Vehicle[];
  drivers: Driver[];
  maintenances: MaintenanceRecord[];
  fuelRecords: FuelRecord[];
  incidents: IncidentRecord[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

const fmtKz = (v: number) => `${Math.round(v).toLocaleString('pt-AO')} Kz`;

export const DashboardStation: React.FC<DashboardStationProps> = ({
  orders,
  invoices,
  vehicles,
  drivers,
  maintenances,
  fuelRecords,
  incidents,
  onNavigateModule,
}) => {
  const [tick, setTick] = useState(0);
  const [payrolls, setPayrolls] = useState<DriverPayrollRecord[]>([]);

  useEffect(() => {
    let mounted = true;
    db.getPayrolls()
      .then((list) => {
        if (mounted) setPayrolls(list);
      })
      .catch(() => {});

    const bump = () => setTick((t) => t + 1);
    const unsubs = [
      agtBillingService.subscribe(bump),
      supplierPayablesService.subscribe(bump),
      subcontractorService.subscribe(bump),
      circulationExpenseService.subscribe(bump),
      cashAdvanceService.subscribe(bump),
      warehouseService.subscribe(bump),
    ];

    return () => {
      mounted = false;
      unsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
    };
  }, []);

  // Consolidação financeira dinâmica 100% real (A.1 + B.1 + B.3)
  const finance = useMemo(
    () =>
      financialConsolidationService.computeSnapshot({
        orders,
        legacyInvoices: invoices,
        vehicles,
        maintenances,
        fuelRecords,
        payrolls,
      }),
    [orders, invoices, vehicles, maintenances, fuelRecords, payrolls, tick]
  );

  const fleetInRoute = vehicles.filter((v) => v.status === 'em_rota').length;
  const fleetOccupancyRate = vehicles.length > 0 ? Math.round((fleetInRoute / vehicles.length) * 100) : 0;

  const totalFuelLiters = fuelRecords.reduce((acc, f) => acc + f.liters, 0);
  const totalFuelAndCircCost = finance.costs.fuelDirectAoa + finance.costs.circulationExpensesTotalAoa;
  const maintenanceAndWmsCost = finance.costs.cmmsMaintenanceTotalAoa + finance.costs.wmsDirectUnlinkedAoa;

  const avgDriverScore =
    drivers.length > 0
      ? Math.round(drivers.reduce((acc, d) => acc + d.safetyScore, 0) / drivers.length)
      : 100;

  const activeIncidentsCount = incidents.filter((i) => i.status !== 'RESOLVIDO').length;
  const radar = finance.workingCapitalRadar;
  const realLiq = finance.realLiquidation;

  const warehouseItems = useMemo(() => warehouseService.getItems(), [tick]);
  const warehouseSummary = useMemo(() => warehouseService.getFinancialSummary(), [tick]);
  const warehouseAlertsCount = useMemo(
    () => warehouseItems.filter((i) => i.status === 'STOCK_BAIXO' || i.status === 'RUPTURA').length,
    [warehouseItems]
  );

  return (
    <div className="space-y-6">
      {/* Station Header */}
      <div className="rounded-xl border border-[#222731] bg-[#12151B] p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1E232B] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400">
                Torre de Controlo Geral
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">Dashboard Executivo — Panorama Corporativo</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Consolidação analítica em tempo real de Facturação AGT, Liquidação de Caixa, Frota, Oficina CMMS, Armazém WMS e Operações.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigateModule('proforma:liquidacao_real')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-mono font-bold transition cursor-pointer"
            >
              <Scale className="h-3.5 w-3.5 text-emerald-400" />
              <span>Liquidação Real &amp; DRE</span>
            </button>
            <button
              onClick={() => onNavigateModule('director-ai')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-mono font-bold transition cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>Gabinete de IA</span>
            </button>
          </div>
        </div>

        {/* 6 Vital Executive KPIs (100% consolidados com AGT + Operações) */}
        <div className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 font-mono text-center">
          {/* KPI 1 */}
          <div
            onClick={() => onNavigateModule('proforma:liquidacao_real')}
            className="rounded-lg border border-[#222731] bg-[#151820] p-4 flex flex-col justify-between hover:border-emerald-500/40 transition cursor-pointer"
          >
            <div className="flex items-center justify-center gap-1.5 text-slate-400 text-[10.5px] uppercase tracking-wider">
              <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
              <span>Faturação AGT</span>
            </div>
            <div className="my-2 text-lg font-bold text-white tracking-tight">
              {fmtKz(finance.revenue.finalReceivableNetAoa)}
            </div>
            <span className="text-[10px] text-emerald-400 font-bold">
              {fmtKz(finance.revenue.cashReceivedAoa)} Recebido ({finance.revenue.collectionRatePercent}%)
            </span>
          </div>

          {/* KPI 2 */}
          <div className="rounded-lg border border-[#222731] bg-[#151820] p-4 flex flex-col justify-between hover:border-[#2E3543] transition">
            <div className="flex items-center justify-center gap-1.5 text-slate-400 text-[10.5px] uppercase tracking-wider">
              <Truck className="h-3.5 w-3.5 text-amber-400" />
              <span>Ocupação Frota</span>
            </div>
            <div className="my-2 text-lg font-bold text-white tracking-tight">{fleetOccupancyRate}%</div>
            <span className="text-[10px] text-amber-400 font-semibold">
              {fleetInRoute} de {vehicles.length} em rota
            </span>
          </div>

          {/* KPI 3 */}
          <div
            onClick={() => onNavigateModule('combustivel:despesas')}
            className="rounded-lg border border-[#222731] bg-[#151820] p-4 flex flex-col justify-between hover:border-amber-500/40 transition cursor-pointer"
          >
            <div className="flex items-center justify-center gap-1.5 text-slate-400 text-[10.5px] uppercase tracking-wider">
              <Fuel className="h-3.5 w-3.5 text-amber-400" />
              <span>Comb. &amp; Circul.</span>
            </div>
            <div className="my-2 text-lg font-bold text-white tracking-tight">
              {fmtKz(totalFuelAndCircCost)}
            </div>
            <span className="text-[10px] text-slate-400">
              {totalFuelLiters} L + {fmtKz(finance.costs.circulationExpensesTotalAoa)} estrada
            </span>
          </div>

          {/* KPI 4 */}
          <div
            onClick={() => onNavigateModule('manutencao')}
            className="rounded-lg border border-[#222731] bg-[#151820] p-4 flex flex-col justify-between hover:border-orange-500/40 transition cursor-pointer"
          >
            <div className="flex items-center justify-center gap-1.5 text-slate-400 text-[10.5px] uppercase tracking-wider">
              <Wrench className="h-3.5 w-3.5 text-orange-400" />
              <span>Oficina &amp; WMS</span>
            </div>
            <div className="my-2 text-lg font-bold text-white tracking-tight">
              {fmtKz(maintenanceAndWmsCost)}
            </div>
            <span className="text-[10px] text-orange-400">{maintenances.length} OS registadas</span>
          </div>

          {/* KPI 5 */}
          <div className="rounded-lg border border-[#222731] bg-[#151820] p-4 flex flex-col justify-between hover:border-[#2E3543] transition">
            <div className="flex items-center justify-center gap-1.5 text-slate-400 text-[10.5px] uppercase tracking-wider">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Score Segurança</span>
            </div>
            <div className="my-2 text-lg font-bold text-emerald-300 tracking-tight">{avgDriverScore}/100</div>
            <span className="text-[10px] text-slate-400">Frota {drivers.length} motoristas</span>
          </div>

          {/* KPI 6 */}
          <div className="rounded-lg border border-[#222731] bg-[#151820] p-4 flex flex-col justify-between hover:border-[#2E3543] transition">
            <div className="flex items-center justify-center gap-1.5 text-slate-400 text-[10.5px] uppercase tracking-wider">
              <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
              <span>Crises Ativas</span>
            </div>
            <div className="my-2 text-lg font-bold text-rose-400 tracking-tight">{activeIncidentsCount}</div>
            <span className="text-[10px] text-rose-300">Aguardando Resolução</span>
          </div>
        </div>

        {/* Resumo Sintético de Saúde dos Departamentos */}
        <div className="mt-6 pt-5 border-t border-[#1E232B]">
          <div className="flex items-center justify-between mb-3">
            <span className="font-bold text-slate-300 uppercase tracking-wider text-[11px] font-mono">
              Status Operacional dos Polos
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              Clique para acesso direto
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 font-sans text-xs">
            {/* Dept 1 */}
            <div
              onClick={() => onNavigateModule('comercial')}
              className="rounded-lg border border-[#222731] bg-[#151820] p-3.5 cursor-pointer hover:border-amber-500/50 hover:bg-[#181C25] transition space-y-1.5"
            >
              <div className="flex justify-between items-center">
                <strong className="text-white text-xs">Comercial</strong>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </div>
              <p className="text-slate-400 text-[11px]">
                {orders.length} pedidos · {finance.revenue.activeInvoicesCount} faturas AGT
              </p>
            </div>

            {/* Dept 2 */}
            <div
              onClick={() => onNavigateModule('planeamento')}
              className="rounded-lg border border-[#222731] bg-[#151820] p-3.5 cursor-pointer hover:border-amber-500/50 hover:bg-[#181C25] transition space-y-1.5"
            >
              <div className="flex justify-between items-center">
                <strong className="text-white text-xs">Operações / Rotas</strong>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </div>
              <p className="text-slate-400 text-[11px]">
                {orders.filter((o) => o.status === 'em_transito').length} viagens ativas com GPS
              </p>
            </div>

            {/* Dept 3 */}
            <div
              onClick={() => onNavigateModule('frota')}
              className="rounded-lg border border-[#222731] bg-[#151820] p-3.5 cursor-pointer hover:border-amber-500/50 hover:bg-[#181C25] transition space-y-1.5"
            >
              <div className="flex justify-between items-center">
                <strong className="text-white text-xs">Frota &amp; Oficina</strong>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </div>
              <p className="text-slate-400 text-[11px]">
                {vehicles.length} viaturas, {maintenances.filter((m) => m.status !== 'CONCLUIDA').length} em oficina
              </p>
            </div>

            {/* Dept 4 — Armazém & WMS (Pólo Independente) */}
            <div
              onClick={() => onNavigateModule('armazem')}
              className="rounded-lg border border-cyan-500/30 bg-cyan-950/15 p-3.5 cursor-pointer hover:border-cyan-400 hover:bg-cyan-950/30 transition space-y-1.5"
            >
              <div className="flex justify-between items-center">
                <strong className="text-cyan-300 text-xs flex items-center gap-1.5">
                  <Boxes className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Armazém &amp; WMS</span>
                </strong>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    warehouseAlertsCount > 0 ? 'bg-amber-400 animate-pulse' : 'bg-cyan-400'
                  }`}
                />
              </div>
              <p className="text-slate-300 text-[11px] font-mono">
                {warehouseItems.length} SKUs · {warehouseAlertsCount > 0 ? `${warehouseAlertsCount} alerta(s)` : fmtKz(warehouseSummary.totalStockValueAoa)}
              </p>
            </div>

            {/* Dept 5 */}
            <div
              onClick={() => onNavigateModule('motoristas')}
              className="rounded-lg border border-[#222731] bg-[#151820] p-3.5 cursor-pointer hover:border-amber-500/50 hover:bg-[#181C25] transition space-y-1.5"
            >
              <div className="flex justify-between items-center">
                <strong className="text-white text-xs">Motoristas / RH</strong>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </div>
              <p className="text-slate-400 text-[11px]">
                {drivers.length} motoristas · Folha {fmtKz(finance.costs.payrollGrossAoa)}
              </p>
            </div>

            {/* Dept 6 */}
            <div
              onClick={() => onNavigateModule('proforma:liquidacao_real')}
              className="rounded-lg border border-emerald-500/30 bg-emerald-950/15 p-3.5 cursor-pointer hover:border-emerald-400 hover:bg-emerald-950/30 transition space-y-1.5"
            >
              <div className="flex justify-between items-center">
                <strong className="text-emerald-300 text-xs">Liquidação Real</strong>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </div>
              <p className="text-slate-300 text-[11px] font-mono">
                Caixa: {realLiq.netRealizedCashBalanceAoa >= 0 ? '+' : ''}
                {fmtKz(realLiq.netRealizedCashBalanceAoa)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* COCKPIT EXECUTIVO DE LIQUIDEZ & LIQUIDAÇÃO REAL (100% DINÂMICO — B.1) */}
      <div className="rounded-xl border border-sky-500/30 bg-[#121620] p-5 shadow-lg space-y-4 font-mono text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1E2533] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-400 font-bold text-[10px] border border-sky-500/30">
                Radar Dinâmico de Capital de Giro &amp; Liquidez Real
              </span>
              <span className="text-[10px] text-slate-400">
                Calculado ao vivo sobre AGT, Fornecedores, Subcontratados, RH &amp; Frota
              </span>
            </div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mt-1 font-sans">
              <Activity className="h-4 w-4 text-sky-400" />
              <span>Posição de Liquidação Real &amp; Projeção Dinâmica de Tesouraria (6 Meses)</span>
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onNavigateModule('proforma:liquidacao_real')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition cursor-pointer"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Abrir Liquidação Real &amp; DRE</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onNavigateModule('proforma:iva_caixa')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#182230] hover:bg-[#202E42] border border-sky-500/30 text-sky-300 text-xs font-bold transition cursor-pointer"
            >
              <span>IVA de Caixa &amp; Retenções</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 3 Métricas Críticas Dinâmicas de Caixa & Financiamento */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-sans">
          <div
            className={`rounded-lg border p-4 space-y-1 ${
              radar.peakFinancingNeedAoa < 0
                ? 'bg-rose-950/30 border-rose-500/40'
                : 'bg-emerald-950/25 border-emerald-500/35'
            }`}
          >
            <span
              className={`text-xs font-bold flex items-center gap-1.5 ${
                radar.peakFinancingNeedAoa < 0 ? 'text-rose-300' : 'text-emerald-300'
              }`}
            >
              <AlertTriangle
                className={`h-4 w-4 ${
                  radar.peakFinancingNeedAoa < 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              />
              <span>
                {radar.peakFinancingNeedAoa < 0
                  ? 'Pico de Necessidade de Financiamento'
                  : 'Saldo Mínimo de Caixa Projetado'}
              </span>
            </span>
            <div
              className={`text-2xl font-bold font-mono ${
                radar.peakFinancingNeedAoa < 0 ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {fmtKz(radar.peakFinancingNeedAoa)}
            </div>
            <span className="text-[11px] text-slate-300 font-mono">
              Caixa Real Atual: {realLiq.netRealizedCashBalanceAoa >= 0 ? '+' : ''}
              {fmtKz(realLiq.netRealizedCashBalanceAoa)} · A Receber: {fmtKz(realLiq.totalPendingReceivablesAoa)}
            </span>
          </div>

          <div className="rounded-lg bg-[#17202C] border border-[#263546] p-4 space-y-1">
            <span className="text-slate-400 text-xs flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-amber-400" />
              <span>Custo Mensal Financiamento (BNA 14,75%)</span>
            </span>
            <div className="text-2xl font-bold font-mono text-amber-400">
              {fmtKz(radar.monthlyFinancingCostBnaAoa)} / mês
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              Compromissos pendentes: {fmtKz(realLiq.totalPendingPayablesAoa)} (B2B retido: {fmtKz(realLiq.totalBlockedB2bProtectionAoa)})
            </span>
          </div>

          <div
            className={`rounded-lg border p-4 space-y-1 ${
              finance.dre.netOperatingResultAoa >= 0
                ? 'bg-emerald-950/30 border-emerald-500/30'
                : 'bg-amber-950/30 border-amber-500/40'
            }`}
          >
            <span className="text-emerald-300 text-xs font-bold flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              <span>Resultado DRE Global (Competência)</span>
            </span>
            <div
              className={`text-2xl font-bold font-mono ${
                finance.dre.netOperatingResultAoa >= 0 ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {finance.dre.netOperatingResultAoa >= 0 ? '+' : ''}
              {fmtKz(finance.dre.netOperatingResultAoa)}
            </div>
            <span className="text-[11px] text-slate-300 font-mono">
              Margem Bruta: {finance.dre.grossMarginPercent}% · Líquida: {finance.dre.netOperatingMarginPercent}%
            </span>
          </div>
        </div>

        {/* Linha do Tempo Dinâmica do Fluxo de Caixa (Mês 1 a 6) */}
        <div className="rounded-xl border border-[#1E2533] bg-[#0E131B] p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
            <span className="text-slate-300 font-bold uppercase tracking-wider">
              Evolução Dinâmica do Saldo de Caixa Acumulado (Baseado nas Faturas &amp; Custos Ativos):
            </span>
            <span className="text-[10.5px] text-slate-400 font-mono">
              Taxa Cobrança Atual: {finance.revenue.collectionRatePercent}% · Cobertura Caixa: {realLiq.liquidationCoverageRatio}%
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center text-xs font-mono">
            {radar.timeline6Months.map((pt) => {
              const isDeficit = pt.status === 'DEFICIT';
              const isInflexao = pt.status === 'INFLEXAO';
              return (
                <div
                  key={pt.monthIndex}
                  className={`rounded-lg p-2.5 border space-y-1 ${
                    isDeficit
                      ? 'bg-rose-950/40 border-rose-500/35'
                      : isInflexao
                      ? 'bg-[#17202C] border-amber-500/40'
                      : 'bg-emerald-950/35 border-emerald-500/40'
                  }`}
                >
                  <span className="text-[10px] text-slate-300 font-bold block">{pt.label}</span>
                  <strong
                    className={`block text-[11px] font-extrabold ${
                      isDeficit
                        ? 'text-rose-400'
                        : isInflexao
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                    }`}
                  >
                    {pt.cumulativeBalanceAoa >= 0 ? '+' : ''}
                    {fmtKz(pt.cumulativeBalanceAoa)}
                  </strong>
                  <span className="text-[9px] text-slate-400 block">{pt.tag}</span>
                </div>
              );
            })}
          </div>

          <div className="pt-2 text-[11px] text-slate-300 font-sans space-y-1 leading-relaxed">
            <span className="font-bold text-amber-400">
              Recomendações Dinâmicas de Blindagem de Caixa (NEXXUS Governance):
            </span>
            <ul className="list-disc pl-5 space-y-0.5 text-slate-400">
              <li>
                <strong>Regime de IVA de Caixa (Art.º 14.º CIVA):</strong> IVA ainda não recebido em faturas abertas representa{' '}
                <strong className="text-slate-200">{fmtKz(radar.ivaCashRegimeSavingsAoa)}</strong> de alívio imediato de tesouraria.
              </li>
              <li>
                <strong>Compensação de Retenções Fiscais (6,5% + IVA Cativado):</strong> Créditos retidos na fonte somam{' '}
                <strong className="text-slate-200">{fmtKz(radar.retentionCompensationPoolAoa)}</strong> elegíveis para acerto fiscal.
              </li>
              <li>
                <strong>Proteção Back-to-Back de Subcontratados:</strong>{' '}
                <strong className="text-slate-200">{fmtKz(realLiq.totalBlockedB2bProtectionAoa)}</strong> permanecem retidos até entrada efetiva do cliente em banco.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
