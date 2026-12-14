import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Layers,
  Lock,
  Printer,
  RefreshCw,
  Scale,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Truck,
} from 'lucide-react';
import {
  FinancialConsolidationSnapshot,
  financialConsolidationService,
} from '../../services/financialConsolidationService';
import { agtBillingService } from '../../services/agtBillingService';
import { supplierPayablesService } from '../../services/supplierPayablesService';
import { subcontractorService } from '../../services/subcontractorService';
import { circulationExpenseService } from '../../services/circulationExpenseService';
import { cashAdvanceService } from '../../services/cashAdvanceService';
import { warehouseService } from '../../services/warehouseService';
import { billingService } from '../../services/billingService';
import { printElement, downloadDocumentPdf } from '../../utils/printDocument';

interface RealLiquidationPanelProps {
  onNavigateModule?: (target: string) => void;
  showToast?: (msg: string) => void;
}

const fmtKz = (val: number) => `${Math.round(val).toLocaleString('pt-AO')} Kz`;

export const RealLiquidationPanel: React.FC<RealLiquidationPanelProps> = ({
  onNavigateModule,
  showToast = (_msg: string) => {},
}) => {
  const [snapshot, setSnapshot] = useState<FinancialConsolidationSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [vehicleFilter, setVehicleFilter] = useState<'ALL' | 'PROFIT' | 'LOSS'>('ALL');

  const refreshData = async () => {
    setLoading(true);
    try {
      const data = await financialConsolidationService.loadAndComputeSnapshot();
      setSnapshot(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();

    const unsubs = [
      agtBillingService.subscribe(() => {
        refreshData();
      }),
      supplierPayablesService.subscribe(() => {
        refreshData();
      }),
      subcontractorService.subscribe(() => {
        refreshData();
      }),
      circulationExpenseService.subscribe(() => {
        refreshData();
      }),
      cashAdvanceService.subscribe(() => {
        refreshData();
      }),
      warehouseService.subscribe(() => {
        refreshData();
      }),
      billingService.subscribe(() => {
        refreshData();
      }),
    ];

    return () => {
      unsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
    };
  }, []);

  const filteredVehicles = useMemo(() => {
    if (!snapshot) return [];
    if (vehicleFilter === 'PROFIT') {
      return snapshot.vehiclePnl.filter((v) => v.netProfitAoa >= 0 && (v.revenueAoa > 0 || v.totalCostAoa > 0));
    }
    if (vehicleFilter === 'LOSS') {
      return snapshot.vehiclePnl.filter((v) => v.netProfitAoa < 0);
    }
    return snapshot.vehiclePnl;
  }, [snapshot, vehicleFilter]);

  if (!snapshot) {
    return (
      <div className="rounded-xl border border-[#222731] bg-[#12151B] p-8 text-center text-slate-400 font-mono text-xs">
        A consolidar fecho financeiro real e mapa de liquidação...
      </div>
    );
  }

  const { revenue, costs, realLiquidation, dre } = snapshot;
  const isCashPositive = realLiquidation.netRealizedCashBalanceAoa >= 0;
  const isDrePositive = dre.netOperatingResultAoa >= 0;
  const totalOutflowsCompetence =
    realLiquidation.totalCashOutflowPaidAoa +
    realLiquidation.totalPendingPayablesAoa +
    realLiquidation.totalBlockedB2bProtectionAoa;
  const outflowSettledPct =
    totalOutflowsCompetence > 0
      ? Math.round((realLiquidation.totalCashOutflowPaidAoa / totalOutflowsCompetence) * 1000) / 10
      : 0;

  return (
    <div className="space-y-5">
      {/* Cabeçalho & Ações de Exportação */}
      <div className="rounded-xl border border-emerald-500/30 bg-[#121620] p-5 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#1E2533] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono font-bold text-[10px] border border-emerald-500/30 uppercase tracking-wider">
                Fecho Real Consolidado · Regime de Caixa &amp; Competência
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Atualizado {new Date(snapshot.generatedAt).toLocaleTimeString('pt-AO')}
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1.5 flex items-center gap-2">
              <Scale className="h-5 w-5 text-emerald-400" />
              <span>Liquidação Real de Tesouraria &amp; DRE Global NEXXUS</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Consolidação automática de Facturação AGT, Recebimentos Efetivos, Combustível, Circulação, Oficina CMMS, WMS, Fornecedores, Subcontratados Back-to-Back, RH e ALD.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refreshData}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1A202C] hover:bg-[#232B3A] border border-[#2B3344] text-slate-200 text-xs font-semibold transition cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-amber-400 ${loading ? 'animate-spin' : ''}`} />
              <span>Recalcular</span>
            </button>
            <button
              type="button"
              onClick={() => {
                printElement('printable-real-liquidation', {
                  title: 'Mapa de Liquidação Real & DRE Global — NEXXUS',
                  documentType: 'report',
                });
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1A202C] hover:bg-[#232B3A] border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir A4</span>
            </button>
            <button
              type="button"
              onClick={() => {
                showToast('A gerar PDF oficial de Liquidação Real & DRE...');
                downloadDocumentPdf('printable-real-liquidation', {
                  title: 'NEXXUS_Liquidacao_Real_DRE_Global',
                  documentType: 'report',
                }).then((ok) => {
                  if (ok) showToast('✓ PDF de Liquidação Real descarregado com sucesso!');
                });
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition cursor-pointer shadow"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Baixar PDF</span>
            </button>
          </div>
        </div>

        {/* Área Imprimível A4 / PDF */}
        <div id="printable-real-liquidation" className="mt-5 space-y-6">
          {/* 4 Cards Principais: Caixa Real vs Competência */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 font-mono">
            {/* Card 1: Caixa Recebido */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-emerald-300 uppercase font-bold">
                <span>Recebido Real (Caixa)</span>
                <ArrowUpRight className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="text-xl font-extrabold text-emerald-300 tracking-tight">
                {fmtKz(realLiquidation.totalCashInflowReceivedAoa)}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1 border-t border-emerald-500/20">
                <span>Taxa Cobrança: {revenue.collectionRatePercent}%</span>
                <span className="text-amber-300">
                  A Receber: {fmtKz(realLiquidation.totalPendingReceivablesAoa)}
                </span>
              </div>
            </div>

            {/* Card 2: Saídas Pagas */}
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-rose-300 uppercase font-bold">
                <span>Pago Real (Saídas Caixa)</span>
                <ArrowDownRight className="h-4 w-4 text-rose-400" />
              </div>
              <div className="text-xl font-extrabold text-rose-300 tracking-tight">
                {fmtKz(realLiquidation.totalCashOutflowPaidAoa)}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1 border-t border-rose-500/20">
                <span>Liquidado: {outflowSettledPct}%</span>
                <span className="text-amber-300">
                  Em Aberto: {fmtKz(realLiquidation.totalPendingPayablesAoa)}
                </span>
              </div>
            </div>

            {/* Card 3: Saldo Líquido Realizado */}
            <div
              className={`rounded-xl border p-4 space-y-1.5 ${
                isCashPositive
                  ? 'border-sky-500/40 bg-sky-950/25'
                  : 'border-amber-500/40 bg-amber-950/25'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] uppercase font-bold text-slate-200">
                <span>Saldo Líquido Realizado</span>
                <Banknote className={`h-4 w-4 ${isCashPositive ? 'text-sky-400' : 'text-amber-400'}`} />
              </div>
              <div
                className={`text-xl font-extrabold tracking-tight ${
                  isCashPositive ? 'text-sky-300' : 'text-amber-300'
                }`}
              >
                {realLiquidation.netRealizedCashBalanceAoa >= 0 ? '+' : ''}
                {fmtKz(realLiquidation.netRealizedCashBalanceAoa)}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1 border-t border-slate-700/50">
                <span>Cobertura: {realLiquidation.liquidationCoverageRatio}%</span>
                <span className="text-slate-200">
                  Pós-Fecho: {fmtKz(realLiquidation.projectedPostSettlementBalanceAoa)}
                </span>
              </div>
            </div>

            {/* Card 4: Resultado DRE (Competência) */}
            <div
              className={`rounded-xl border p-4 space-y-1.5 ${
                isDrePositive
                  ? 'border-indigo-500/35 bg-indigo-950/20'
                  : 'border-rose-500/40 bg-rose-950/25'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] uppercase font-bold text-slate-200">
                <span>Resultado DRE (Competência)</span>
                {isDrePositive ? (
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-rose-400" />
                )}
              </div>
              <div
                className={`text-xl font-extrabold tracking-tight ${
                  isDrePositive ? 'text-white' : 'text-rose-300'
                }`}
              >
                {dre.netOperatingResultAoa >= 0 ? '+' : ''}
                {fmtKz(dre.netOperatingResultAoa)}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1 border-t border-slate-700/50">
                <span>Margem Bruta: {dre.grossMarginPercent}%</span>
                <span className={isDrePositive ? 'text-emerald-300' : 'text-rose-300'}>
                  Líquida: {dre.netOperatingMarginPercent}%
                </span>
              </div>
            </div>
          </div>

          {/* Barra Visual de Progresso da Liquidação Real + Blindagens */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 rounded-xl border border-[#222731] bg-[#151820] p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                  <Layers className="h-4 w-4 text-sky-400" />
                  <span>Grau de Execução Real: Recebimentos vs. Pagamentos</span>
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  {revenue.paidInvoicesCount}/{revenue.activeInvoicesCount} faturas liquidadas
                </span>
              </div>

              <div className="space-y-3 font-mono text-xs">
                {/* Barra 1: Recebimentos */}
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-emerald-300 font-semibold">
                      Entradas AGT Liquidadas em Banco ({revenue.collectionRatePercent}%)
                    </span>
                    <span className="text-white">
                      {fmtKz(revenue.cashReceivedAoa)} / {fmtKz(revenue.finalReceivableNetAoa)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#0D1017] overflow-hidden border border-[#222731]">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, revenue.collectionRatePercent))}%` }}
                    />
                  </div>
                </div>

                {/* Barra 2: Saídas */}
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-rose-300 font-semibold">
                      Saídas Operacionais &amp; Fornecedores Pagos ({outflowSettledPct}%)
                    </span>
                    <span className="text-white">
                      {fmtKz(realLiquidation.totalCashOutflowPaidAoa)} / {fmtKz(totalOutflowsCompetence)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#0D1017] overflow-hidden border border-[#222731]">
                    <div
                      className="h-full bg-gradient-to-r from-rose-600 to-amber-400 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, outflowSettledPct))}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Painel de Blindagens Fiscais & Back-to-Back */}
            <div className="rounded-xl border border-[#222731] bg-[#151820] p-4 space-y-2.5 font-mono text-xs">
              <div className="flex items-center gap-2 text-amber-300 font-bold uppercase tracking-wider text-[11px]">
                <ShieldCheck className="h-4 w-4 text-amber-400" />
                <span>Blindagens &amp; Retenções Ativas</span>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-[#222731]">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-sky-400" />
                  <span>Retido Back-to-Back (Subcontr.)</span>
                </span>
                <strong className="text-sky-300">{fmtKz(realLiquidation.totalBlockedB2bProtectionAoa)}</strong>
              </div>
              <div className="flex justify-between items-center py-1.5 border-b border-[#222731]">
                <span className="text-slate-400">Retenção 6,5% + IVA Cativado</span>
                <strong className="text-amber-300">
                  {fmtKz(revenue.withholdingTax65Aoa + revenue.vatWithholdingAoa)}
                </strong>
              </div>
              <div className="flex justify-between items-center py-1.5">
                <span className="text-slate-400">Fundo Maneio em Trânsito</span>
                <strong className="text-slate-200">{fmtKz(costs.cashAdvanceOpenBalanceAoa)}</strong>
              </div>
            </div>
          </div>

          {/* Mapa Detalhado de Liquidação Real por Origem */}
          <div className="rounded-xl border border-[#222731] bg-[#151820] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#222731] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#11141B]">
              <div>
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white">
                  Mapa de Liquidação Real por Centro Financeiro
                </h3>
                <p className="text-[11px] text-slate-400">
                  Separação rigorosa entre valor reconhecido (Competência), valor efetivamente liquidado em caixa/banco e saldo pendente.
                </p>
              </div>
              <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Fonte Única Consolidada</span>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono text-xs">
                <thead>
                  <tr className="border-b border-[#222731] bg-[#0F1218] text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3">Rubrica / Origem</th>
                    <th className="px-3 py-3 text-center">Fluxo</th>
                    <th className="px-3 py-3 text-right">Competência</th>
                    <th className="px-3 py-3 text-right">Liquidado Real (Caixa)</th>
                    <th className="px-3 py-3 text-right">Pendente / Aberto</th>
                    <th className="px-3 py-3 text-right">Retido / Bloqueado</th>
                    <th className="px-3 py-3 text-center">% Realizado</th>
                    <th className="px-3 py-3 text-right print:hidden">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E232E]">
                  {realLiquidation.lines.map((line) => (
                    <tr key={line.id} className="hover:bg-[#191E29] transition">
                      <td className="px-4 py-3">
                        <div className="font-sans font-semibold text-white text-xs">{line.category}</div>
                        <div className="text-[10px] text-slate-400">
                          {line.sourceModule} · {line.itemCount} registo(s)
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                            line.direction === 'ENTRADA'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          {line.direction === 'ENTRADA' ? 'ENTRADA' : 'SAÍDA'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right text-slate-200 font-semibold">
                        {fmtKz(line.competenceTotalAoa)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-bold ${
                          line.direction === 'ENTRADA' ? 'text-emerald-400' : 'text-rose-300'
                        }`}
                      >
                        {fmtKz(line.settledCashAoa)}
                      </td>
                      <td className="px-3 py-3 text-right text-amber-300 font-semibold">
                        {fmtKz(line.pendingAoa)}
                      </td>
                      <td className="px-3 py-3 text-right text-slate-400">
                        {line.blockedOrRetainedAoa ? fmtKz(line.blockedOrRetainedAoa) : '—'}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-[#0C0F14] overflow-hidden">
                            <div
                              className={`h-full ${
                                line.direction === 'ENTRADA' ? 'bg-emerald-400' : 'bg-sky-400'
                              }`}
                              style={{ width: `${Math.min(100, line.settlementRatePercent)}%` }}
                            />
                          </div>
                          <span className="text-[11px] text-slate-300 w-10 text-right">
                            {line.settlementRatePercent}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right print:hidden">
                        {onNavigateModule && (
                          <button
                            type="button"
                            onClick={() => onNavigateModule(line.navigateTarget)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E2534] hover:bg-amber-500 hover:text-slate-950 text-slate-200 text-[10px] font-bold transition cursor-pointer"
                          >
                            <span>Abrir</span>
                            <ExternalLink className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* DRE Global em Cascata + Rentabilidade por Viatura */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* DRE Cascata */}
            <div className="xl:col-span-5 rounded-xl border border-[#222731] bg-[#151820] p-4 space-y-3 font-mono text-xs">
              <div className="flex items-center justify-between border-b border-[#222731] pb-2.5">
                <h3 className="font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-amber-400" />
                  <span>DRE Global (Regime de Competência)</span>
                </h3>
                <span className="text-[10px] text-slate-400">Valores em AOA</span>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between py-1">
                  <span className="text-slate-300">(+) Receita Operacional Bruta AGT</span>
                  <span className="text-white font-bold">{fmtKz(revenue.grossBilledAoa)}</span>
                </div>
                <div className="flex justify-between py-1 text-rose-300/90">
                  <span>(-) Notas de Crédito / Deduções</span>
                  <span>-{fmtKz(revenue.creditNotesAoa)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-y border-[#242B38] bg-[#10141C] px-2 rounded font-bold">
                  <span className="text-emerald-300">(=) Receita Operacional Líquida</span>
                  <span className="text-emerald-300">{fmtKz(dre.netOperationalRevenueAoa)}</span>
                </div>

                <div className="pt-1 space-y-1 text-[11px] text-slate-400 pl-2">
                  <div className="flex justify-between">
                    <span>· Combustível (Abastecimentos Frota)</span>
                    <span className="text-rose-300">-{fmtKz(costs.fuelDirectAoa)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>· Despesas de Circulação &amp; Estrada</span>
                    <span className="text-rose-300">-{fmtKz(costs.circulationExpensesTotalAoa)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>· Oficina CMMS / Fornecedores &amp; Peças WMS</span>
                    <span className="text-rose-300">
                      -{fmtKz(Math.max(costs.cmmsMaintenanceTotalAoa, costs.supplierPayablesTotalAoa) + costs.wmsDirectUnlinkedAoa)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>· Subcontratados &amp; Prestadores</span>
                    <span className="text-rose-300">-{fmtKz(costs.subcontractorsTotalAoa)}</span>
                  </div>
                </div>

                <div className="flex justify-between py-1.5 border-y border-[#242B38] bg-[#10141C] px-2 rounded font-bold">
                  <span className="text-sky-300">
                    (=) Margem Bruta Operacional ({dre.grossMarginPercent}%)
                  </span>
                  <span className={dre.grossOperationalMarginAoa >= 0 ? 'text-sky-300' : 'text-rose-400'}>
                    {fmtKz(dre.grossOperationalMarginAoa)}
                  </span>
                </div>

                <div className="pt-1 space-y-1 text-[11px] text-slate-400 pl-2">
                  <div className="flex justify-between">
                    <span>· Folha Salarial Bruta (RH)</span>
                    <span className="text-rose-300">-{fmtKz(costs.payrollGrossAoa)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>· Encargos Patronais INSS (8%)</span>
                    <span className="text-rose-300">-{fmtKz(costs.payrollInssPatronalAoa)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>· Frota Fixa (ALD / Leasing + Seguros)</span>
                    <span className="text-rose-300">
                      -{fmtKz(costs.fleetFixedAldMonthlyAoa + costs.fleetInsuranceMonthlyAoa)}
                    </span>
                  </div>
                </div>

                <div
                  className={`flex justify-between py-2.5 px-3 rounded-lg border font-extrabold text-sm ${
                    isDrePositive
                      ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-950/35 border-rose-500/40 text-rose-300'
                  }`}
                >
                  <span>(=) RESULTADO LÍQUIDO ({dre.netOperatingMarginPercent}%)</span>
                  <span>
                    {dre.netOperatingResultAoa >= 0 ? '+' : ''}
                    {fmtKz(dre.netOperatingResultAoa)}
                  </span>
                </div>
              </div>
            </div>

            {/* Rentabilidade por Viatura */}
            <div className="xl:col-span-7 rounded-xl border border-[#222731] bg-[#151820] overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-[#222731] bg-[#11141B] flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white flex items-center gap-2">
                  <Truck className="h-4 w-4 text-amber-400" />
                  <span>Rentabilidade Real por Viatura (DRE Frota)</span>
                </h3>
                <div className="flex items-center gap-1 font-mono text-[10px] print:hidden">
                  {(['ALL', 'PROFIT', 'LOSS'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setVehicleFilter(f)}
                      className={`px-2 py-1 rounded transition cursor-pointer ${
                        vehicleFilter === f
                          ? 'bg-amber-500 text-slate-950 font-bold'
                          : 'bg-[#1A202C] text-slate-300 hover:bg-[#242C3D]'
                      }`}
                    >
                      {f === 'ALL' ? 'Todas' : f === 'PROFIT' ? 'Lucrativas' : 'Em Défice'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left border-collapse font-mono text-[11px]">
                  <thead>
                    <tr className="border-b border-[#222731] bg-[#0F1218] text-[10px] uppercase text-slate-400">
                      <th className="px-3 py-2.5">Viatura</th>
                      <th className="px-2.5 py-2.5 text-right">Receita</th>
                      <th className="px-2.5 py-2.5 text-right">Comb./Circ.</th>
                      <th className="px-2.5 py-2.5 text-right">Oficina/WMS</th>
                      <th className="px-2.5 py-2.5 text-right">ALD/Seg.</th>
                      <th className="px-3 py-2.5 text-right">Resultado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E232E]">
                    {filteredVehicles.slice(0, 12).map((row) => (
                      <tr key={row.vehicleId} className="hover:bg-[#191E29]">
                        <td className="px-3 py-2">
                          <div className="font-bold text-white">{row.plate}</div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
                            {row.brandModel} · {row.tripsCount} viagem(ns)
                          </div>
                        </td>
                        <td className="px-2.5 py-2 text-right text-emerald-300">
                          {fmtKz(row.revenueAoa)}
                        </td>
                        <td className="px-2.5 py-2 text-right text-slate-300">
                          {fmtKz(row.fuelAndCirculationAoa)}
                        </td>
                        <td className="px-2.5 py-2 text-right text-slate-300">
                          {fmtKz(row.maintenanceAndWmsAoa)}
                        </td>
                        <td className="px-2.5 py-2 text-right text-slate-400">
                          {fmtKz(row.fixedAldInsuranceAoa)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div
                            className={`font-bold ${
                              row.netProfitAoa >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {row.netProfitAoa >= 0 ? '+' : ''}
                            {fmtKz(row.netProfitAoa)}
                          </div>
                          <div className="text-[9px] text-slate-400">
                            {row.revenueAoa > 0 ? `${row.marginPercent}%` : row.totalCostAoa > 0 ? 'Sem receita' : 'Neutro'}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredVehicles.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          Nenhuma viatura encontrada para este filtro.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Rodapé de Auditoria Documental */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500 pt-2 border-t border-[#1E2533]">
            <span className="flex items-center gap-1.5">
              <Clock className="h-3 w-3" />
              <span>NEXXUS ERP · Motor de Consolidação Financeira Unificada (AOA / AGT)</span>
            </span>
            <span>
              IVA Total: {fmtKz(revenue.vatTotalAoa)} · Vencido Clientes: {fmtKz(revenue.overdueReceivablesAoa)} · Vencido Fornecedores: {fmtKz(costs.supplierPayablesOverdueAoa)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
