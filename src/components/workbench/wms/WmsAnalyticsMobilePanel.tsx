import React, { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Play,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { auth, signInWithGoogle } from '../../../lib/firebase';
import {
  wmsApiClient,
  type WmsExecutiveSnapshot,
  type WmsMobileQueueSnapshot,
  type WmsMobileTaskItem,
  type WmsVerificationReportDto,
} from '../../../services/wms/wmsApiClient';
import { formatDateTimeDMY } from '../../../utils/dateUtils';

type Stage5View = 'executivo' | 'terminal_movel' | 'custos_relatorios' | 'verificacao';

interface WmsAnalyticsMobilePanelProps {
  showToast?: (msg: string) => void;
}

const formatAoa = (val: number) =>
  `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(Math.round(val || 0))} AOA`;

export const WmsAnalyticsMobilePanel: React.FC<WmsAnalyticsMobilePanelProps> = ({
  showToast = (_msg: string) => {},
}) => {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [activeView, setActiveView] = useState<Stage5View>('executivo');
  const [executive, setExecutive] = useState<WmsExecutiveSnapshot | null>(null);
  const [mobileQueue, setMobileQueue] = useState<WmsMobileQueueSnapshot | null>(null);
  const [verification, setVerification] = useState<WmsVerificationReportDto | null>(null);

  const [loading, setLoading] = useState(false);
  const [runningSuite, setRunningSuite] = useState(false);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Estado do Terminal Móvel (PDA / Scanner)
  const [mobileFilter, setMobileFilter] = useState<'ALL' | 'PICKING' | 'PUTAWAY' | 'REPOSICAO'>('ALL');
  const [scanDigits, setScanDigits] = useState<Record<string, string>>({});
  const [executingTaskKey, setExecutingTaskKey] = useState<string | null>(null);
  const [mobileTaskError, setMobileTaskError] = useState<Record<string, string>>({});

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const loadAll = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [execData, queueData] = await Promise.all([
        wmsApiClient.getExecutiveAnalytics(),
        wmsApiClient.getMobileQueue(),
      ]);
      setExecutive(execData);
      setMobileQueue(queueData);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível carregar os indicadores do WMS.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && fbUser) {
      loadAll();
    }
  }, [authReady, fbUser, loadAll]);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch {
      setErrorMsg('Não foi possível iniciar sessão com a conta Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleRunSuite = async () => {
    setRunningSuite(true);
    setErrorMsg(null);
    try {
      const report = await wmsApiClient.runVerificationSuite();
      setVerification(report);
      showToast(
        report.allPassed
          ? `Validação concluída: ${report.passedCases}/${report.totalCases} cenários aprovados.`
          : `Validação concluída com ${report.failedCases} alerta(s).`
      );
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao executar bateria de testes.');
    } finally {
      setRunningSuite(false);
    }
  };

  const handleExport = async (report: 'stock' | 'ledger' | 'cost_centers' | 'expiry', label: string) => {
    setExportingKey(report);
    try {
      await wmsApiClient.downloadCsvReport(report);
      showToast(`Relatório "${label}" exportado em CSV.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao exportar CSV.');
    } finally {
      setExportingKey(null);
    }
  };

  const handleExecuteMobileTask = async (task: WmsMobileTaskItem) => {
    const key = `${task.taskKind}-${task.taskId}`;
    const enteredDigit = (scanDigits[key] || '').trim().toUpperCase();
    if (!enteredDigit) {
      setMobileTaskError((prev) => ({
        ...prev,
        [key]: 'Leia ou introduza o dígito verificador da localização antes de confirmar.',
      }));
      return;
    }

    setExecutingTaskKey(key);
    setMobileTaskError((prev) => ({ ...prev, [key]: '' }));

    try {
      if (task.taskKind === 'PICKING') {
        const res = await wmsApiClient.completePickingTask(task.taskId, {
          checkDigit: enteredDigit,
          pickedQtyBase: task.qtyBase,
          notes: 'Executado via Terminal Móvel (PDA)',
        });
        showToast(
          res.createdDelivery
            ? `Picking ${task.taskNumber} concluído — Guia ${res.createdDelivery.deliveryNumber} pronta para Packing.`
            : `Picking ${task.taskNumber} concluído via Terminal Móvel.`
        );
      } else if (task.taskKind === 'PUTAWAY') {
        await wmsApiClient.completePutawayTask(task.taskId, {
          targetLocationId: task.targetLocationId || undefined,
          checkDigit: enteredDigit,
        });
        showToast(`Putaway ${task.taskNumber} armazenado em ${task.toLocationCode}.`);
      } else {
        await wmsApiClient.completeReplenishmentTask(task.taskId, {
          checkDigit: enteredDigit,
        });
        showToast(`Reposição ${task.taskNumber} concluída para ${task.toLocationCode}.`);
      }

      setScanDigits((prev) => ({ ...prev, [key]: '' }));
      await loadAll();
    } catch (err) {
      setMobileTaskError((prev) => ({
        ...prev,
        [key]: err instanceof Error ? err.message : 'Falha na confirmação Poka-Yoke.',
      }));
    } finally {
      setExecutingTaskKey(null);
    }
  };

  if (!authReady) {
    return (
      <div className="rounded-xl border border-[#223042] bg-[#0F1621] p-10 text-center text-sm text-slate-400">
        A verificar sessão de operador...
      </div>
    );
  }

  if (!fbUser) {
    return (
      <div className="rounded-xl border border-cyan-500/30 bg-[#0F1621] p-10 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-500/30">
          <Lock className="h-6 w-6 text-cyan-400" />
        </div>
        <h3 className="text-lg font-semibold text-white">
          Autenticação Obrigatória — Inteligência Executiva, Terminal Móvel & Auditoria
        </h3>
        <p className="text-sm text-slate-400 max-w-lg mx-auto">
          Inicie sessão para aceder aos indicadores consolidados do armazém, operar o terminal
          móvel de scanner, exportar relatórios contabilísticos e correr a validação automatizada.
        </p>
        {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={signingIn}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition disabled:opacity-50 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          {signingIn ? 'A autenticar...' : 'Iniciar Sessão de Operador'}
        </button>
      </div>
    );
  }

  const kpis = executive?.kpis;
  const filteredMobileTasks = (mobileQueue?.tasks ?? []).filter((t) =>
    mobileFilter === 'ALL' ? true : t.taskKind === mobileFilter
  );

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Navegação Segmentada */}
      <div className="rounded-xl border border-[#223042] bg-[#0F1621] p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-cyan-400 font-medium">
              Etapa 5 · Inteligência Operacional, Terminal Móvel & Garantia de Qualidade
            </p>
            <h2 className="text-lg font-semibold text-white mt-0.5">
              KPIs Executivos, Operador Móvel (PDA), Relatórios & Validação de Cenários
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Visão consolidada em tempo real de ocupação, acurácia, curva ABC, validade FEFO,
              custos por centro de responsabilidade e execução táctil em piso de armazém.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#2A394D] bg-[#141D2A] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#1B2738] transition cursor-pointer disabled:opacity-50 self-start lg:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar Dados
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Controlo Segmentado */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-3 border-t border-[#1D2838] text-xs">
          {[
            { id: 'executivo' as const, label: '1. Painel Executivo & KPIs', icon: BarChart3 },
            {
              id: 'terminal_movel' as const,
              label: `2. Terminal Móvel PDA (${mobileQueue?.totalTasks ?? 0})`,
              icon: Smartphone,
            },
            {
              id: 'custos_relatorios' as const,
              label: '3. Custos, Auditoria & Relatórios CSV',
              icon: FileSpreadsheet,
            },
            {
              id: 'verificacao' as const,
              label: '4. Validação Automatizada (A–J)',
              icon: ShieldCheck,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                className={`flex items-center gap-2 rounded-lg px-4 py-2.5 font-medium transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'bg-[#141D2A] text-slate-300 hover:bg-[#1B2738] hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-slate-950' : 'text-cyan-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================
          SUB-VISTA 1: PAINEL EXECUTIVO & KPIs
          ======================================================================== */}
      {activeView === 'executivo' && kpis && (
        <div className="space-y-6">
          {/* 6 KPIs Principais — Grid Limpo sem Ruído */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#223042] bg-[#101722] p-5">
              <div className="text-xs text-slate-400">Valorização Total de Stock</div>
              <div className="mt-1.5 text-2xl font-bold font-mono text-white">
                {formatAoa(kpis.totalStockValueAoa)}
              </div>
              <div className="mt-2 text-xs text-slate-400">
                Disponível: <span className="text-emerald-400 font-mono">{formatAoa(kpis.availableStockValueAoa)}</span>
                {' · '}
                Quarentena/Bloq.: <span className="text-amber-300 font-mono">{formatAoa(kpis.blockedOrQuarantineValueAoa)}</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#223042] bg-[#101722] p-5">
              <div className="text-xs text-slate-400">Acurácia de Inventário & OTIF Interno</div>
              <div className="mt-1.5 text-2xl font-bold font-mono text-emerald-400">
                {kpis.inventoryAccuracyPct}%
              </div>
              <div className="mt-2 text-xs text-slate-400">
                OTIF Picking: <span className="text-slate-200 font-mono">{kpis.otifInternalPct}%</span>
                {' · '}
                Taxa Ruptura: <span className={kpis.shortageRatePct > 0 ? 'text-rose-400 font-mono' : 'text-slate-300 font-mono'}>{kpis.shortageRatePct}%</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#223042] bg-[#101722] p-5">
              <div className="text-xs text-slate-400">Ocupação Física do Armazém</div>
              <div className="mt-1.5 text-2xl font-bold font-mono text-cyan-300">
                {kpis.overallLocationOccupancyPct}%
              </div>
              <div className="mt-2 text-xs text-slate-400">
                {kpis.occupiedLocations} de {kpis.activeLocations} posições activas ocupadas
                {' · '}
                {kpis.totalSkus} SKUs
              </div>
            </div>

            <div className="rounded-xl border border-[#223042] bg-[#101722] p-5">
              <div className="text-xs text-slate-400">Prioridade VOR (Oficina / Frota)</div>
              <div className="mt-1.5 text-2xl font-bold font-mono text-white">
                {kpis.vorOpenCount}{' '}
                <span className="text-sm font-normal text-slate-400">em aberto</span>
              </div>
              <div className="mt-2 text-xs text-slate-400">
                Concluídas VOR: <span className="text-emerald-400 font-mono">{kpis.vorCompletedCount}</span>
                {' · '}
                Entregas Totais: <span className="text-slate-200 font-mono">{kpis.totalDeliveriesCompleted}</span>
              </div>
            </div>

            <div className="rounded-xl border border-[#223042] bg-[#101722] p-5">
              <div className="text-xs text-slate-400">Fila Operacional Pendente (PDA)</div>
              <div className="mt-1.5 text-2xl font-bold font-mono text-amber-300">
                {kpis.pendingMobileTasks}
              </div>
              <div className="mt-2 text-xs text-slate-400">
                Picking: {kpis.pendingPickCount} · Putaway: {kpis.pendingPutawayCount} · Reposição:{' '}
                {kpis.pendingRepCount}
              </div>
            </div>

            <div className="rounded-xl border border-[#223042] bg-[#101722] p-5">
              <div className="text-xs text-slate-400">Radar de Validade FEFO (≤ 90 dias)</div>
              <div className="mt-1.5 text-2xl font-bold font-mono text-white">
                {kpis.fefoAtRiskCount}{' '}
                <span className="text-sm font-normal text-slate-400">lote(s) em atenção</span>
              </div>
              <div className="mt-2 text-xs text-slate-400">
                Contagens cíclicas abertas: {kpis.pendingCycleCount} · Devoluções RMA:{' '}
                {kpis.totalReturnsProcessed}
              </div>
            </div>
          </div>

          {/* Ocupação por Zona + Curva ABC */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-7 rounded-xl border border-[#223042] bg-[#101722] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#1E2A3A] pb-3">
                <h3 className="text-sm font-semibold text-white">Ocupação por Zona Física</h3>
                <span className="text-xs text-slate-400">
                  {executive.zoneOccupancy.length} zonas configuradas
                </span>
              </div>

              <div className="space-y-3.5">
                {executive.zoneOccupancy.map((z) => (
                  <div key={z.zoneId} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-cyan-300">{z.zoneCode}</span>
                        <span className="text-slate-400"> · {z.zoneName}</span>
                      </div>
                      <div className="font-mono text-slate-300">
                        {z.locationsOccupied}/{z.locationsTotal} pos. ({z.occupancyLocationsPct}%) ·{' '}
                        {z.totalCurrentWeightKg}/{z.totalMaxWeightKg} kg ·{' '}
                        <span className="text-white">{formatAoa(z.stockValueAoa)}</span>
                      </div>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#1A2535] overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          z.weightOccupancyPct >= 85
                            ? 'bg-rose-500'
                            : z.weightOccupancyPct >= 50
                            ? 'bg-amber-400'
                            : 'bg-cyan-500'
                        }`}
                        style={{ width: `${Math.max(4, z.occupancyLocationsPct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="xl:col-span-5 rounded-xl border border-[#223042] bg-[#101722] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#1E2A3A] pb-3">
                <h3 className="text-sm font-semibold text-white">Curva ABC de Valorização</h3>
                <span className="text-xs text-slate-400">Pareto de Imobilizado</span>
              </div>

              <div className="divide-y divide-[#1C2736]">
                {executive.abcCurve.map((bucket) => (
                  <div key={bucket.abcClass} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <div className="font-semibold text-white">
                        Classe {bucket.abcClass} ·{' '}
                        <span className="font-normal text-slate-400">{bucket.skuCount} SKUs</span>
                      </div>
                      <div className="font-mono text-slate-200">
                        {formatAoa(bucket.totalValueAoa)}{' '}
                        <span className="text-cyan-300">({bucket.valueSharePct}%)</span>
                      </div>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#1A2535] overflow-hidden">
                      <div
                        className={
                          bucket.abcClass === 'A'
                            ? 'h-full bg-emerald-400'
                            : bucket.abcClass === 'B'
                            ? 'h-full bg-cyan-400'
                            : 'h-full bg-slate-400'
                        }
                        style={{ width: `${Math.max(3, bucket.valueSharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Radar de Validade FEFO */}
          <div className="rounded-xl border border-[#223042] bg-[#101722] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1E2A3A] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Radar de Validade FEFO (Lotes Activos com Expiração)
              </h3>
              <span className="text-xs text-slate-400">
                {executive.fefoRadar.length} lote(s) monitorizados
              </span>
            </div>

            {executive.fefoRadar.length === 0 ? (
              <div className="p-6 text-xs text-slate-400">
                Nenhum lote com data de validade em stock actualmente.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0C121B] border-b border-[#1E2A3A] text-[11px] text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Lote</th>
                      <th className="px-4 py-2.5">SKU / Artigo</th>
                      <th className="px-4 py-2.5">Validade</th>
                      <th className="px-4 py-2.5 text-right">Dias Restantes</th>
                      <th className="px-4 py-2.5 text-right">Qtd Base</th>
                      <th className="px-4 py-2.5 text-right">Valor em Risco</th>
                      <th className="px-4 py-2.5">Classificação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A2433]">
                    {executive.fefoRadar.map((lot) => (
                      <tr key={lot.lotId} className="text-slate-200">
                        <td className="px-4 py-3 font-mono font-semibold text-white">
                          {lot.lotNumber}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-cyan-300">{lot.sku}</span> ·{' '}
                          {lot.productName}
                        </td>
                        <td className="px-4 py-3 font-mono">{lot.expiryDate}</td>
                        <td className="px-4 py-3 text-right font-mono font-semibold">
                          {lot.daysRemaining}d
                        </td>
                        <td className="px-4 py-3 text-right font-mono">{lot.qtyBase}</td>
                        <td className="px-4 py-3 text-right font-mono">
                          {formatAoa(lot.valueAoa)}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          <span
                            className={
                              lot.riskBand === 'EXPIRADO' || lot.riskBand === 'CRITICO_30D'
                                ? 'text-rose-400'
                                : lot.riskBand === 'ATENCAO_60D' ||
                                  lot.riskBand === 'PREVENTIVO_90D'
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                            }
                          >
                            {lot.riskBand === 'EXPIRADO'
                              ? 'Expirado'
                              : lot.riskBand === 'CRITICO_30D'
                              ? 'Crítico (≤30d)'
                              : lot.riskBand === 'ATENCAO_60D'
                              ? 'Atenção (≤60d)'
                              : lot.riskBand === 'PREVENTIVO_90D'
                              ? 'Preventivo (≤90d)'
                              : 'Saudável'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          SUB-VISTA 2: TERMINAL MÓVEL DO OPERADOR (PDA / SCANNER DE ARMAZÉM)
          ======================================================================== */}
      {activeView === 'terminal_movel' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#223042] bg-[#101722] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Terminal Móvel de Operador · {mobileQueue?.operator || 'Operador'}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Fila única priorizada (VOR primeiro). Leia ou escreva o dígito verificador da
                posição e toque em confirmar para baixa/arrumação imediata.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'ALL', label: 'Todas' },
                  { id: 'PICKING', label: 'Picking' },
                  { id: 'PUTAWAY', label: 'Putaway' },
                  { id: 'REPOSICAO', label: 'Reposição' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMobileFilter(f.id)}
                  className={`rounded-lg px-3 py-2 font-medium transition cursor-pointer ${
                    mobileFilter === f.id
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'bg-[#172231] text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredMobileTasks.length === 0 ? (
            <div className="rounded-xl border border-[#223042] bg-[#101722] p-10 text-center space-y-2">
              <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
              <div className="text-sm font-semibold text-white">
                Sem tarefas pendentes nesta fila
              </div>
              <p className="text-xs text-slate-400">
                Todas as tarefas de picking, putaway e reposição filtradas estão concluídas.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMobileTasks.map((task) => {
                const key = `${task.taskKind}-${task.taskId}`;
                const isVor = task.priority === 'VOR_URGENTE';
                const errText = mobileTaskError[key];

                return (
                  <div
                    key={key}
                    className={`rounded-xl border p-5 space-y-4 ${
                      isVor
                        ? 'border-rose-500/60 bg-[#19121C]'
                        : 'border-[#243448] bg-[#101824]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-cyan-300">
                          {task.taskKind} · {task.taskNumber}
                          {task.clusterSlot ? ` · ${task.clusterSlot}` : ''}
                        </div>
                        <h4 className="text-base font-semibold text-white mt-0.5">
                          {task.sku} — {task.productName}
                        </h4>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold ${
                          isVor ? 'text-rose-400' : 'text-slate-300'
                        }`}
                      >
                        {isVor ? 'VOR URGENTE' : task.priority}
                      </span>
                    </div>

                    {/* Origem -> Destino + Quantidade em Destaque */}
                    <div className="grid grid-cols-3 gap-3 border-y border-[#1E2B3C] py-3 text-xs">
                      <div>
                        <div className="text-slate-400">Origem</div>
                        <div className="font-mono text-sm font-bold text-white mt-0.5">
                          {task.fromLocationCode}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Destino</div>
                        <div className="font-mono text-sm font-bold text-cyan-300 mt-0.5 flex items-center gap-1">
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{task.toLocationCode}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-slate-400">Quantidade</div>
                        <div className="font-mono text-base font-bold text-emerald-400 mt-0.5">
                          {task.qtyBase} {task.uomCode}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
                      <span>Zona: {task.zoneCode || 'Geral'}</span>
                      <span>· Ref: {task.referenceDoc}</span>
                      {task.lotNumber && (
                        <span className="text-amber-300 font-mono">
                          · Lote {task.lotNumber}
                          {task.expiryDate ? ` (Val ${task.expiryDate})` : ''}
                        </span>
                      )}
                      {task.expectedCheckDigit && (
                        <span className="font-mono text-slate-300">
                          · DV Etiqueta: {task.expectedCheckDigit}
                        </span>
                      )}
                    </div>

                    {errText && (
                      <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                        {errText}
                      </div>
                    )}

                    {/* Controlo Táctil de Scanner >= 44px */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <QrCode className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={scanDigits[key] || ''}
                          onChange={(e) =>
                            setScanDigits((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          placeholder={`Confirmar DV (${task.expectedCheckDigit || 'Poka-Yoke'})`}
                          className="w-full min-h-[44px] rounded-lg border border-[#2C3E55] bg-[#0B111A] pl-9 pr-3 text-sm font-mono uppercase text-white focus:border-cyan-400 focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleExecuteMobileTask(task)}
                        disabled={executingTaskKey === key}
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {executingTaskKey === key ? 'A gravar...' : 'Confirmar'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          SUB-VISTA 3: CUSTOS POR DEPARTAMENTO, AUDITORIA & RELATÓRIOS CSV
          ======================================================================== */}
      {activeView === 'custos_relatorios' && executive && (
        <div className="space-y-6">
          {/* Exportação CSV Contabilística */}
          <div className="rounded-xl border border-[#223042] bg-[#101722] p-5 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Exportação de Relatórios Contabilísticos & Auditoria (CSV UTF-8)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Ficheiros prontos para Excel com protecção contra injecção de fórmulas e dados em
                tempo real do PostgreSQL.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {(
                [
                  { id: 'stock', label: 'Stock Valorizado', desc: 'Saldos, lotes e valor AOA' },
                  { id: 'ledger', label: 'Ledger Imutável', desc: 'Últimos 500 movimentos' },
                  { id: 'cost_centers', label: 'Centros de Custo', desc: 'Consumo por Dept./Viatura' },
                  { id: 'expiry', label: 'Radar FEFO', desc: 'Validades e dias restantes' },
                ] as const
              ).map((rep) => (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => handleExport(rep.id, rep.label)}
                  disabled={exportingKey === rep.id}
                  className="flex items-center justify-between rounded-lg border border-[#2A394D] bg-[#141D2A] p-3.5 text-left hover:border-cyan-500/60 hover:bg-[#192536] transition cursor-pointer disabled:opacity-50"
                >
                  <div>
                    <div className="text-xs font-semibold text-white">{rep.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{rep.desc}</div>
                  </div>
                  <Download className="h-4 w-4 text-cyan-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Tabela Multi-Centro de Custo */}
          <div className="rounded-xl border border-[#223042] bg-[#101722] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#1E2A3A]">
              <h3 className="text-sm font-semibold text-white">
                Imputação Financeira por Centro de Custo, Departamento & Viatura
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0C121B] border-b border-[#1E2A3A] text-[11px] text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Centro de Custo</th>
                    <th className="px-4 py-2.5">Departamento</th>
                    <th className="px-4 py-2.5">Viatura</th>
                    <th className="px-4 py-2.5 text-right">Stock Alocado</th>
                    <th className="px-4 py-2.5 text-right">Consumo Picking</th>
                    <th className="px-4 py-2.5 text-right">Requisições</th>
                    <th className="px-4 py-2.5 text-right">Entregas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A2433]">
                  {executive.departmentCosts.map((cc) => (
                    <tr key={cc.costCenterCode} className="text-slate-200">
                      <td className="px-4 py-3">
                        <span className="font-mono font-semibold text-cyan-300">
                          {cc.costCenterCode}
                        </span>
                        <div className="text-[11px] text-slate-400">{cc.costCenterName}</div>
                      </td>
                      <td className="px-4 py-3 font-mono">{cc.department}</td>
                      <td className="px-4 py-3 font-mono text-slate-300">
                        {cc.vehiclePlate || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatAoa(cc.stockOnHandAoa)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-400">
                        {formatAoa(cc.consumedValueAoa)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{cc.requisitionsCount}</td>
                      <td className="px-4 py-3 text-right font-mono">{cc.deliveriesCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Outbox de Eventos & Trilha de Auditoria */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#223042] bg-[#101722] p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#1E2A3A] pb-3">
                <h3 className="text-sm font-semibold text-white">Eventos de Domínio (Outbox)</h3>
                <Activity className="h-4 w-4 text-cyan-400" />
              </div>
              <div className="divide-y divide-[#1A2433] max-h-80 overflow-y-auto">
                {executive.recentEvents.map((ev) => (
                  <div key={ev.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-cyan-300">{ev.eventType}</span>
                      <span className="text-[11px] text-slate-500">
                        {formatDateTimeDMY(ev.createdAt)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {ev.aggregateType} #{ev.aggregateId} · {ev.actorName} · {ev.outboxStatus}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#223042] bg-[#101722] p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#1E2A3A] pb-3">
                <h3 className="text-sm font-semibold text-white">Trilha de Auditoria</h3>
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="divide-y divide-[#1A2433] max-h-80 overflow-y-auto">
                {executive.recentAuditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-white">{log.action}</span>
                      <span className="text-[11px] text-slate-500">
                        {formatDateTimeDMY(log.createdAt)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {log.entityType} #{log.entityId} · {log.actorName}
                      {log.reason ? ` — ${log.reason}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          SUB-VISTA 4: SUITE DE VALIDAÇÃO AUTOMATIZADA (CENÁRIOS A–J + BD)
          ======================================================================== */}
      {activeView === 'verificacao' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#223042] bg-[#101722] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Bateria de Validação de Engenharia Logística (10 Cenários A–J + 4 Integridade BD)
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Executa verificações determinísticas directamente nos motores reais de UOM,
                Segregação Química, LPN Misto, FEFO, Putaway, Ondas VOR, Reposição, Check-Digit e
                consistência de saldos no PostgreSQL.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunSuite}
              disabled={runningSuite}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Play className="h-4 w-4" />
              {runningSuite ? 'A executar testes...' : 'Executar Bateria Completa'}
            </button>
          </div>

          {verification && (
            <div className="space-y-4">
              <div
                className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                  verification.allPassed
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-rose-500/40 bg-rose-500/10'
                }`}
              >
                <div className="flex items-center gap-3">
                  {verification.allPassed ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                  ) : (
                    <XCircle className="h-6 w-6 text-rose-400" />
                  )}
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {verification.allPassed
                        ? 'Todos os cenários e regras de integridade foram aprovados'
                        : `${verification.failedCases} verificação(ões) requerem atenção`}
                    </div>
                    <div className="text-xs text-slate-300">
                      {verification.passedCases} / {verification.totalCases} aprovados · Executado
                      por {verification.executedBy} em {formatDateTimeDMY(verification.executedAt)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#223042] bg-[#101722] divide-y divide-[#1A2433]">
                {verification.results.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      {item.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-400 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <div className="text-xs font-semibold text-white">
                          <span className="font-mono text-cyan-300">{item.code}</span> · {item.title}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">{item.details}</div>
                      </div>
                    </div>
                    <div className="text-xs font-mono text-slate-400 shrink-0">
                      {item.passed ? (
                        <span className="text-emerald-400 font-semibold">APROVADO</span>
                      ) : (
                        <span className="text-rose-400 font-semibold">FALHOU</span>
                      )}
                      {' · '}
                      {item.durationMs}ms
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
