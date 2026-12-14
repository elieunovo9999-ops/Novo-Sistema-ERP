import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  ClipboardCheck,
  EyeOff,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  Plus,
  Layers,
  Repeat,
  ClipboardList,
  Lock,
  Sparkles,
  Calendar,
  PackageCheck,
  X,
  History,
  FileText,
  Truck,
  BellRing,
} from 'lucide-react';
import { auth, signInWithGoogle } from '../../../lib/firebase';
import {
  wmsApiClient,
  type WmsFoundationSnapshot,
  type WmsPurchaseRequestDto,
  type WmsPutawayTaskDto,
  type WmsReceiptDto,
  type WmsReceiptLineDto,
  type WmsReplenishmentTaskDto,
  type WmsStage3Snapshot,
} from '../../../services/wms/wmsApiClient';
import { WMS_STOCK_STATUSES } from '../../../services/wms/inboundEngine';
import { formatDateTimeDMY } from '../../../utils/dateUtils';
import { PurchaseStatusTimeline, formatAoa } from './PurchaseRequestTracker';

type Stage3View = 'recepcao_cega' | 'putaway' | 'lotes_estados' | 'reposicao_auditoria';

interface WmsInboundOpsPanelProps {
  showToast?: (msg: string) => void;
}

const STATUS_BADGE_MAP: Record<string, string> = {
  DISPONIVEL: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  RESERVADO: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  QUARENTENA: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  INSPECCAO: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  BLOQUEADO: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  EXPIRADO: 'bg-rose-600/20 text-rose-300 border-rose-500/40',
  DANIFICADO: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  REJEITADO: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  EM_PICKING: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  STAGING: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  EM_TRANSITO: 'bg-slate-700/60 text-slate-300 border-slate-600',
};

export const WmsInboundOpsPanel: React.FC<WmsInboundOpsPanelProps> = ({
  showToast = (_msg: string) => {},
}) => {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [foundation, setFoundation] = useState<WmsFoundationSnapshot | null>(null);
  const [stage3, setStage3] = useState<WmsStage3Snapshot | null>(null);
  const [purchaseRequests, setPurchaseRequests] = useState<WmsPurchaseRequestDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<Stage3View>('recepcao_cega');

  // Modal Entrada por Encomenda Paga pelo Comercial (Factura + Requisição + Aviso Global)
  const [arrivalTarget, setArrivalTarget] = useState<WmsPurchaseRequestDto | null>(null);
  const [arrivalInvoiceConfirm, setArrivalInvoiceConfirm] = useState('');
  const [arrivalNotes, setArrivalNotes] = useState('');
  const [arrivalAutoPickup, setArrivalAutoPickup] = useState(true);
  const [arrivalError, setArrivalError] = useState<string | null>(null);
  const [arrivalSubmitting, setArrivalSubmitting] = useState(false);

  // Modal Nova Ordem de Recepção
  const [showNewReceiptModal, setShowNewReceiptModal] = useState(false);
  const [newReceipt, setNewReceipt] = useState({
    poNumber: '',
    invoiceNumber: '',
    supplierId: 0,
    costCenterId: 0,
    blindReceiving: true,
    notes: '',
  });
  const [newReceiptLines, setNewReceiptLines] = useState<
    Array<{ productId: number; qty: string; uomCode: string }>
  >([{ productId: 0, qty: '1', uomCode: 'UN' }]);

  // Modal Conferência Cega de Linha
  const [confirmingTarget, setConfirmingTarget] = useState<{
    receipt: WmsReceiptDto;
    line: WmsReceiptLineDto;
  } | null>(null);
  const [confirmForm, setConfirmForm] = useState({
    receivedQtyInUom: '',
    uomCode: '',
    lotNumber: '',
    expiryDate: '',
    discrepancyReason: '',
  });
  const [confirmError, setConfirmError] = useState<string | null>(null);

  // Modal Execução Putaway Dirigido (Poka-Yoke)
  const [activePutaway, setActivePutaway] = useState<WmsPutawayTaskDto | null>(null);
  const [putawayTargetLocId, setPutawayTargetLocId] = useState<number>(0);
  const [putawayCheckDigit, setPutawayCheckDigit] = useState('');
  const [putawayOverrideReason, setPutawayOverrideReason] = useState('');
  const [putawayError, setPutawayError] = useState<string | null>(null);

  // Modal Execução Reposição
  const [activeRep, setActiveRep] = useState<WmsReplenishmentTaskDto | null>(null);
  const [repCheckDigit, setRepCheckDigit] = useState('');
  const [repError, setRepError] = useState<string | null>(null);

  // Filtro de Estado de Stock
  const [statusFilter, setStatusFilter] = useState<string>('TODOS');

  // Contagem Cíclica inline inputs
  const [ccCounts, setCcCounts] = useState<Record<number, string>>({});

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
      const [fData, s3Data, procData] = await Promise.all([
        wmsApiClient.getFoundation(),
        wmsApiClient.getStage3(),
        wmsApiClient.getPurchaseRequests().catch(() => null),
      ]);
      setFoundation(fData);
      setStage3(s3Data);
      if (procData) setPurchaseRequests(procData.requests);

      if (fData.suppliers.length > 0) {
        setNewReceipt((prev) =>
          prev.supplierId ? prev : { ...prev, supplierId: fData.suppliers[0].id }
        );
      }
      if (fData.costCenters.length > 0) {
        setNewReceipt((prev) =>
          prev.costCenterId ? prev : { ...prev, costCenterId: fData.costCenters[0].id }
        );
      }
      if (fData.products.length > 0) {
        setNewReceiptLines((prev) =>
          prev[0]?.productId === 0
            ? [{ productId: fData.products[0].id, qty: '1', uomCode: fData.products[0].baseUom }]
            : prev
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Não foi possível carregar as operações de armazém.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const onUpdated = () => {
      if (auth.currentUser) loadAll();
    };
    window.addEventListener('nexxus:procurement-updated', onUpdated);
    return () => window.removeEventListener('nexxus:procurement-updated', onUpdated);
  }, [loadAll]);

  const paidAwaitingArrival = useMemo(
    () => purchaseRequests.filter((r) => r.status === 'AGUARDANDO_CHEGADA'),
    [purchaseRequests]
  );

  const arrivedAtWarehouse = useMemo(
    () => purchaseRequests.filter((r) => r.status === 'RECEBIDO_NO_ARMAZEM'),
    [purchaseRequests]
  );

  const handleConfirmCommercialArrival = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arrivalTarget) return;
    setArrivalError(null);
    setArrivalSubmitting(true);
    try {
      await wmsApiClient.receivePurchaseRequestAtWarehouse(arrivalTarget.id, {
        invoiceNumberConfirmed: arrivalInvoiceConfirm.trim(),
        notes: arrivalNotes.trim(),
        autoCreatePickupRequisition: arrivalAutoPickup,
      });
      showToast(
        `Entrada confirmada (${arrivalTarget.prNumber} · Factura ${arrivalTarget.invoiceNumber})! Departamento ${arrivalTarget.department} e Comercial foram notificados.`
      );
      setArrivalTarget(null);
      setArrivalInvoiceConfirm('');
      setArrivalNotes('');
      await loadAll();
    } catch (err: any) {
      setArrivalError(err?.message || 'Falha ao confirmar entrada na doca.');
    } finally {
      setArrivalSubmitting(false);
    }
  };

  const handleHandoverToRequester = async (pr: WmsPurchaseRequestDto) => {
    try {
      await wmsApiClient.deliverPurchaseRequest(pr.id, {
        deliveredToName: pr.requesterName,
      });
      showToast(`Entrega de ${pr.prNumber} a ${pr.department} concluída!`);
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao confirmar entrega ao solicitante.');
    }
  };

  useEffect(() => {
    if (fbUser) {
      loadAll();
    } else {
      setFoundation(null);
      setStage3(null);
    }
  }, [fbUser, loadAll]);

  const productMap = useMemo(
    () => new Map((foundation?.products || []).map((p) => [p.id, p])),
    [foundation]
  );
  const locationMap = useMemo(
    () => new Map((foundation?.locations || []).map((l) => [l.id, l])),
    [foundation]
  );
  const supplierMap = useMemo(
    () => new Map((foundation?.suppliers || []).map((s) => [s.id, s])),
    [foundation]
  );
  const lpnMap = useMemo(
    () => new Map((foundation?.lpns || []).map((l) => [l.id, l])),
    [foundation]
  );
  const lotMap = useMemo(
    () => new Map((stage3?.lots || []).map((l) => [l.id, l])),
    [stage3]
  );

  const pendingPutaways = useMemo(
    () => (stage3?.putawayTasks || []).filter((t) => t.status === 'PENDENTE'),
    [stage3]
  );
  const pendingReplenishments = useMemo(
    () => (stage3?.replenishmentTasks || []).filter((t) => t.status === 'PENDENTE'),
    [stage3]
  );
  const pendingCycleCounts = useMemo(
    () => (stage3?.cycleCounts || []).filter((c) => c.status === 'PENDENTE'),
    [stage3]
  );

  const filteredBalances = useMemo(() => {
    const list = (stage3?.balances || []).filter((b) => b.physicalQty > 0);
    if (statusFilter === 'TODOS') return list;
    return list.filter((b) => b.stockStatus === statusFilter);
  }, [stage3, statusFilter]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
      showToast('Sessão segura WMS activada.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Falha ao iniciar sessão Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleCreateReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await wmsApiClient.createReceipt({
        poNumber: newReceipt.poNumber,
        invoiceNumber: newReceipt.invoiceNumber,
        supplierId: newReceipt.supplierId,
        costCenterId: newReceipt.costCenterId || null,
        blindReceiving: newReceipt.blindReceiving,
        notes: newReceipt.notes,
        lines: newReceiptLines.map((ln) => ({
          productId: ln.productId,
          qty: Number(ln.qty),
          uomCode: ln.uomCode,
        })),
      });
      setShowNewReceiptModal(false);
      setNewReceipt((prev) => ({ ...prev, poNumber: '', invoiceNumber: '', notes: '' }));
      showToast('Ordem de Recepção criada na doca Z-REC.');
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao criar ordem de recepção.');
    }
  };

  const handleConfirmBlindLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmingTarget) return;
    setConfirmError(null);
    try {
      const res = await wmsApiClient.confirmReceiptLine(
        confirmingTarget.receipt.id,
        confirmingTarget.line.id,
        {
          receivedQtyInUom: Number(confirmForm.receivedQtyInUom),
          uomCode: confirmForm.uomCode,
          lotNumber: confirmForm.lotNumber.trim() || undefined,
          expiryDate: confirmForm.expiryDate.trim() || undefined,
          discrepancyReason: confirmForm.discrepancyReason.trim() || undefined,
        }
      );

      setConfirmingTarget(null);
      if (res.shelfLife.qualityAction !== 'APROVADO') {
        showToast(
          `Conferência concluída — Lote encaminhado para QUARENTENA (${res.shelfLife.reason}).`
        );
      } else if (res.discrepancyQtyBase !== 0) {
        showToast(
          `Divergência detectada (${res.discrepancyQtyBase > 0 ? '+' : ''}${res.discrepancyQtyBase}) — Contagem cíclica disparada e Putaway gerado!`
        );
      } else {
        showToast('Recepção confirmada sem divergências — LPN e tarefa de Putaway Dirigido gerados.');
      }
      await loadAll();
    } catch (err: any) {
      setConfirmError(err?.message || 'Erro ao confirmar conferência da linha.');
    }
  };

  const handleCompletePutaway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePutaway) return;
    setPutawayError(null);
    try {
      await wmsApiClient.completePutawayTask(activePutaway.id, {
        targetLocationId: putawayTargetLocId,
        checkDigit: putawayCheckDigit.trim(),
        overrideReason: putawayOverrideReason.trim() || undefined,
      });
      setActivePutaway(null);
      setPutawayCheckDigit('');
      setPutawayOverrideReason('');
      showToast(`Putaway ${activePutaway.taskNumber} concluído com verificação Poka-Yoke.`);
      await loadAll();
    } catch (err: any) {
      setPutawayError(err?.message || 'Putaway bloqueado pelas regras WMS.');
    }
  };

  const handleChangeStockStatus = async (balanceId: number, newStatus: string) => {
    try {
      await wmsApiClient.changeStockStatus({
        balanceId,
        newStatus,
        reason: `Transição operacional de qualidade para ${newStatus}`,
      });
      showToast(`Estado do saldo #${balanceId} alterado para ${newStatus} e registado no ledger.`);
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao alterar estado de stock.');
    }
  };

  const handleScanReplenishment = async () => {
    try {
      const res = await wmsApiClient.scanReplenishment();
      if (res.createdCount > 0) {
        showToast(`${res.createdCount} tarefa(s) de reposição Pulmão → Picking gerada(s)!`);
      } else {
        showToast('Todas as posições de picking estão acima do ponto mínimo (ou sem stock em pulmão).');
      }
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Falha na varredura de reposição.');
    }
  };

  const handleCompleteRep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRep) return;
    setRepError(null);
    try {
      await wmsApiClient.completeReplenishmentTask(activeRep.id, {
        checkDigit: repCheckDigit.trim(),
      });
      setActiveRep(null);
      setRepCheckDigit('');
      showToast(`Reposição ${activeRep.taskNumber} concluída com sucesso.`);
      await loadAll();
    } catch (err: any) {
      setRepError(err?.message || 'Erro ao concluir tarefa de reposição.');
    }
  };

  const handleResolveCycleCount = async (ccId: number, fallbackQty: number) => {
    const raw = ccCounts[ccId];
    const counted = raw !== undefined && raw !== '' ? Number(raw) : fallbackQty;
    try {
      await wmsApiClient.resolveCycleCount(ccId, {
        countedQtyBase: counted,
        notes: 'Apuramento físico verificado em armazém',
      });
      showToast('Contagem cíclica encerrada e ledger ajustado.');
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao resolver contagem cíclica.');
    }
  };

  if (!authReady) {
    return (
      <div className="rounded-2xl border border-[#222E3E] bg-[#101720] p-10 text-center text-slate-400 text-xs font-mono">
        A verificar sessão operacional WMS...
      </div>
    );
  }

  if (!fbUser) {
    return (
      <div className="rounded-2xl border border-cyan-500/30 bg-[#101720] p-8 shadow-xl max-w-2xl mx-auto text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
          <Lock className="h-7 w-7 text-cyan-400" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-black text-white">
            Activar Sessão Segura — Operações de Entrada, Putaway &amp; FEFO
          </h2>
          <p className="text-xs text-slate-400 max-w-lg mx-auto">
            Inicie sessão com a sua conta Google para executar conferência cega na doca, putaway dirigido com Poka-Yoke, controlo de lotes/validade e reposição preventiva.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={signingIn}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>{signingIn ? 'A autenticar...' : 'Iniciar Sessão com Conta Google'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho Operacional Etapa 3 */}
      <div className="rounded-2xl border border-emerald-500/25 bg-[#101720] p-5 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#1E2A38] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Etapa 3 • Inbound, FEFO &amp; Putaway Dirigido
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/25">
                Ledger Imutável • 11 Estados de Stock
              </span>
            </div>
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-emerald-400" />
              <span>Recepção Cega, Putaway Inteligente, Lotes FEFO &amp; Reposição</span>
            </h2>
            <p className="text-xs text-slate-400">
              Conferência cega na doca com controlo automático de shelf-life e divergências, sugestão algorítmica de localização (segregação + Curva ABC) e reposição Pulmão → Picking.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#162130] hover:bg-[#1E2C40] border border-[#26364A] text-slate-200 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewReceiptModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>+ Nova Ordem de Recepção</span>
            </button>
          </div>
        </div>

        {/* KPIs Operacionais Etapa 3 */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="p-3 rounded-xl bg-[#141D29] border border-[#212E3F]">
            <div className="text-[10.5px] text-slate-400">Ordens de Recepção</div>
            <div className="text-lg font-bold text-white mt-0.5">
              {stage3?.receipts.length ?? 0}
            </div>
            <div className="text-[10px] text-amber-400">
              {stage3?.receipts.filter((r) => r.status === 'AGUARDANDO' || r.status === 'EM_CONFERENCIA').length ?? 0} em aberto na doca
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#141D29] border border-cyan-500/25">
            <div className="text-[10.5px] text-cyan-300">Fila de Putaway Dirigido</div>
            <div className="text-lg font-bold text-cyan-300 mt-0.5">
              {pendingPutaways.length} Pendentes
            </div>
            <div className="text-[10px] text-slate-400">
              {stage3?.putawayTasks.filter((t) => t.status === 'CONCLUIDA').length ?? 0} concluídas
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#141D29] border border-[#212E3F]">
            <div className="text-[10.5px] text-slate-400">Lotes / Quarentena</div>
            <div className="text-lg font-bold text-white mt-0.5">
              {stage3?.lots.length ?? 0} Lotes
            </div>
            <div className="text-[10px] text-rose-400">
              {(stage3?.stockStatusSummary['QUARENTENA']?.lines ?? 0) +
                (stage3?.stockStatusSummary['BLOQUEADO']?.lines ?? 0) +
                (stage3?.stockStatusSummary['EXPIRADO']?.lines ?? 0)}{' '}
              saldos retidos
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#141D29] border border-[#212E3F]">
            <div className="text-[10.5px] text-slate-400">Reposição &amp; Auditoria</div>
            <div className="text-lg font-bold text-amber-300 mt-0.5">
              {pendingReplenishments.length} Rep. · {pendingCycleCounts.length} CC
            </div>
            <div className="text-[10px] text-slate-400">
              {stage3?.transactions.length ?? 0} registos no ledger
            </div>
          </div>
        </div>

        {/* Sub-abas Etapa 3 */}
        <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-xs">
          {[
            { id: 'recepcao_cega' as const, label: '1. Recepção Cega & Conferência', icon: EyeOff },
            {
              id: 'putaway' as const,
              label: `2. Putaway Dirigido (${pendingPutaways.length})`,
              icon: Sparkles,
            },
            { id: 'lotes_estados' as const, label: '3. Lotes FEFO, 11 Estados & Ledger', icon: Layers },
            {
              id: 'reposicao_auditoria' as const,
              label: `4. Reposição & Contagem Cíclica (${pendingReplenishments.length + pendingCycleCounts.length})`,
              icon: Repeat,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl transition cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'bg-[#151F2C] border border-[#223042] text-slate-300 hover:text-white hover:bg-[#1A2737]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 1: RECEPÇÃO CEGA (BLIND RECEIVING) + ENCOMENDAS PAGAS PELO COMERCIAL
          ===================================================================== */}
      {stage3 && foundation && activeView === 'recepcao_cega' && (
        <div className="space-y-4">
          {/* Bloco Integrado: Encomendas Pagas pelo Comercial — Aguardando Chegada com Factura + Requisição */}
          {(paidAwaitingArrival.length > 0 || arrivedAtWarehouse.length > 0) && (
            <div className="rounded-2xl border border-cyan-500/35 bg-[#101720] p-4 shadow-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2A38] pb-3">
                <div>
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <Truck className="h-4 w-4 text-cyan-400" />
                    <span>
                      Encomendas Pagas pelo Comercial — Doca de Entrada (Factura + Requisição)
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Quando o produto chegar fisicamente, confirme o número da Factura vinculada para dar entrada em stock, gerar Putaway e avisar automaticamente o solicitante e o Comercial.
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-cyan-300">
                  {paidAwaitingArrival.length} a chegar · {arrivedAtWarehouse.length} prontas para levantamento
                </span>
              </div>

              {paidAwaitingArrival.map((pr) => (
                <div
                  key={pr.id}
                  className="rounded-xl border border-cyan-500/30 bg-[#131D2A] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-black text-white">
                          {pr.prNumber}
                        </span>
                        <span className="rounded border border-cyan-500/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                          {pr.department}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                          <FileText className="h-3 w-3" /> Factura {pr.invoiceNumber}
                        </span>
                        {pr.linkedReceiptNumber && (
                          <span className="font-mono text-[11px] text-slate-400">
                            · {pr.linkedReceiptNumber}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300">
                        Fornecedor: <strong className="text-white">{pr.supplierName}</strong> · Solicitante:{' '}
                        <strong className="text-white">{pr.requesterName}</strong> · Pago:{' '}
                        <strong className="font-mono text-emerald-300">
                          {formatAoa(pr.paidAmountAoa)}
                        </strong>
                        {pr.vehiclePlate ? ` · Viatura ${pr.vehiclePlate}` : ''}
                        {pr.workOrderId ? ` · OT ${pr.workOrderId}` : ''}
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                        {pr.lines.map((ln) => (
                          <span key={ln.id}>
                            <strong className="text-slate-200">
                              {ln.approvedQty || ln.requestedQty} {ln.uomCode}
                            </strong>{' '}
                            {ln.itemDescription}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setArrivalTarget(pr);
                        setArrivalInvoiceConfirm('');
                        setArrivalNotes('');
                        setArrivalAutoPickup(true);
                        setArrivalError(null);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 shadow-md cursor-pointer"
                    >
                      <BellRing className="h-4 w-4" />
                      <span>Dar Entrada (Factura + Requisição) &amp; Avisar Chegada</span>
                    </button>
                  </div>

                  <PurchaseStatusTimeline request={pr} compact />
                </div>
              ))}

              {arrivedAtWarehouse.map((pr) => (
                <div
                  key={pr.id}
                  className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="text-xs text-emerald-100">
                    <span className="font-mono font-black text-emerald-300">{pr.prNumber}</span> ·{' '}
                    <strong>{pr.department}</strong> ({pr.requesterName}) · Factura{' '}
                    <span className="font-mono">{pr.invoiceNumber}</span> conferida por{' '}
                    <strong>{pr.receivedBy}</strong> — departamento avisado no sistema.
                  </div>
                  <button
                    type="button"
                    onClick={() => handleHandoverToRequester(pr)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirmar Entrega ao Solicitante
                  </button>
                </div>
              ))}
            </div>
          )}

          {stage3.receipts.map((rec) => {
            const sup = supplierMap.get(rec.supplierId);
            return (
              <div
                key={rec.id}
                className="rounded-xl border border-[#223042] bg-[#101720] overflow-hidden"
              >
                <div className="p-4 border-b border-[#1E2A38] flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#131C28]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-black text-emerald-400 text-sm">
                        {rec.receiptNumber}
                      </span>
                      {rec.blindReceiving && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          <EyeOff className="h-3 w-3" /> MODO CEGO ACTIVO
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          rec.status === 'CONCLUIDA'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : rec.status === 'DIVERGENTE'
                            ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-300">
                      Fornecedor: <strong className="text-white">{sup?.name || '—'}</strong> · OC:{' '}
                      <span className="font-mono text-cyan-300">{rec.poNumber || '—'}</span> · Fatura:{' '}
                      <span className="font-mono text-slate-200">{rec.invoiceNumber || '—'}</span>
                    </div>
                    {rec.notes && <div className="text-[11px] text-slate-400">{rec.notes}</div>}
                  </div>
                  <div className="text-right font-mono text-[11px] text-slate-400">
                    <div>Criada: {formatDateTimeDMY(rec.createdAt)}</div>
                    {rec.receivedBy && <div>Conferida por: {rec.receivedBy}</div>}
                  </div>
                </div>

                <div className="divide-y divide-[#1C2634]">
                  {rec.lines.map((ln) => {
                    const prod = productMap.get(ln.productId);
                    const lpn = ln.lpnId ? lpnMap.get(ln.lpnId) : null;
                    return (
                      <div
                        key={ln.id}
                        className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="font-bold text-white flex flex-wrap items-center gap-2">
                            <span>{prod?.name || `Artigo #${ln.productId}`}</span>
                            <span className="font-mono text-[10.5px] text-cyan-400">{prod?.sku}</span>
                            {prod?.tracksExpiry && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[10px]">
                                FEFO · Shelf-life ≥ {prod.minShelfLifeDays}d
                              </span>
                            )}
                          </div>

                          <div className="font-mono text-[11px] text-slate-400 flex flex-wrap items-center gap-3">
                            <span>
                              Esperado:{' '}
                              {ln.blindMasked ? (
                                <strong className="text-amber-300">OCULTO (Conferência Cega)</strong>
                              ) : (
                                <strong className="text-slate-200">
                                  {ln.expectedQtyInUom} {ln.uomCode} ({ln.expectedQtyBase} {prod?.baseUom})
                                </strong>
                              )}
                            </span>
                            {ln.status !== 'PENDENTE' && (
                              <>
                                <span>
                                  Recebido:{' '}
                                  <strong className="text-emerald-300">
                                    {ln.receivedQtyInUom} {ln.uomCode} ({ln.receivedQtyBase} {prod?.baseUom})
                                  </strong>
                                </span>
                                {ln.discrepancyQtyBase !== 0 && (
                                  <span className="text-rose-400 font-bold">
                                    Divergência: {ln.discrepancyQtyBase > 0 ? '+' : ''}
                                    {ln.discrepancyQtyBase} {prod?.baseUom}
                                  </span>
                                )}
                                {ln.lotNumber && (
                                  <span className="text-sky-300">
                                    Lote: {ln.lotNumber}
                                    {ln.expiryDate ? ` (Val. ${ln.expiryDate})` : ''}
                                  </span>
                                )}
                                {lpn && (
                                  <span className="text-cyan-300">LPN: {lpn.code}</span>
                                )}
                              </>
                            )}
                          </div>
                          {ln.discrepancyReason && (
                            <div className="text-[11px] text-rose-300">{ln.discrepancyReason}</div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {ln.status === 'PENDENTE' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmingTarget({ receipt: rec, line: ln });
                                setConfirmError(null);
                                setConfirmForm({
                                  receivedQtyInUom: '',
                                  uomCode: ln.uomCode,
                                  lotNumber: prod?.requiresLot ? `LOT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}` : '',
                                  expiryDate: prod?.tracksExpiry ? '2027-10-30' : '',
                                  discrepancyReason: '',
                                });
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                            >
                              <PackageCheck className="h-4 w-4" />
                              <span>Conferir na Doca</span>
                            </button>
                          ) : (
                            <span
                              className={`px-2.5 py-1 rounded-lg font-mono text-[10.5px] font-bold border ${
                                ln.status === 'CONFERIDO'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                  : ln.status === 'QUARENTENA'
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              }`}
                            >
                              {ln.status} · {ln.qualityAction}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 2: PUTAWAY DIRIGIDO (POKA-YOKE)
          ===================================================================== */}
      {stage3 && foundation && activeView === 'putaway' && (
        <div className="space-y-3">
          {stage3.putawayTasks.length === 0 ? (
            <div className="rounded-xl border border-[#223042] bg-[#101720] p-10 text-center text-xs text-slate-400 space-y-2">
              <Sparkles className="h-6 w-6 text-cyan-400 mx-auto" />
              <div className="text-white font-bold">Sem tarefas de Putaway na fila</div>
              <p>
                Confirme uma linha na aba <strong>1. Recepção Cega</strong> para gerar automaticamente um LPN e uma tarefa de Putaway Dirigido com sugestão algorítmica.
              </p>
            </div>
          ) : (
            stage3.putawayTasks.map((task) => {
              const prod = productMap.get(task.productId);
              const lpn = lpnMap.get(task.lpnId);
              const fromLoc = locationMap.get(task.fromLocationId);
              const suggestedLoc = task.suggestedLocationId
                ? locationMap.get(task.suggestedLocationId)
                : null;
              const actualLoc = task.actualLocationId
                ? locationMap.get(task.actualLocationId)
                : null;
              const lot = task.lotId ? lotMap.get(task.lotId) : null;

              return (
                <div
                  key={task.id}
                  className="rounded-xl border border-[#223042] bg-[#101720] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 font-mono">
                      <span className="font-black text-cyan-300">{task.taskNumber}</span>
                      <span className="px-2 py-0.5 rounded bg-[#172230] text-slate-200 border border-[#26364A]">
                        LPN: {lpn?.code || `#${task.lpnId}`}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          STATUS_BADGE_MAP[task.stockStatus] || 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {task.stockStatus}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                        Score Motor: {task.suggestionScore} pts
                      </span>
                    </div>

                    <div className="font-bold text-white">
                      {prod?.name} ({task.quantityBase} {prod?.baseUom})
                      {lot ? ` · Lote ${lot.lotNumber}` : ''}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="text-slate-400">Origem: {fromLoc?.code}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-cyan-400" />
                      <span className="text-amber-300 font-bold">
                        Sugerido: {suggestedLoc ? `${suggestedLoc.code} (CD-${suggestedLoc.checkDigit})` : 'Manual'}
                      </span>
                      {actualLoc && (
                        <span className="text-emerald-300 font-bold">
                          · Armazenado em: {actualLoc.code}
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-400">{task.suggestionReason}</div>
                    {task.overrideReason && (
                      <div className="text-[11px] text-amber-300">
                        Override justificado: {task.overrideReason}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0">
                    {task.status === 'PENDENTE' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setActivePutaway(task);
                          setPutawayTargetLocId(task.suggestedLocationId || foundation.locations[0]?.id || 0);
                          setPutawayCheckDigit('');
                          setPutawayOverrideReason('');
                          setPutawayError(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Executar Putaway (Poka-Yoke)</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono font-bold">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        CONCLUÍDA ({task.completedBy})
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 3: LOTES FEFO, 11 ESTADOS DE STOCK & LEDGER IMUTÁVEL
          ===================================================================== */}
      {stage3 && foundation && activeView === 'lotes_estados' && (
        <div className="space-y-5">
          {/* Painel dos 11 Estados Oficiais de Stock */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white uppercase font-mono">
                Distribuição dos 11 Estados Oficiais de Stock (Clique para filtrar)
              </h3>
              {statusFilter !== 'TODOS' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('TODOS')}
                  className="text-[11px] font-mono text-cyan-400 hover:underline cursor-pointer"
                >
                  Mostrar Todos
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 font-mono text-[11px]">
              {WMS_STOCK_STATUSES.map((st) => {
                const summary = stage3.stockStatusSummary[st] || {
                  lines: 0,
                  totalQty: 0,
                  totalValueAoa: 0,
                };
                const selected = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(selected ? 'TODOS' : st)}
                    className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                      selected
                        ? 'border-cyan-400 bg-cyan-500/15'
                        : 'border-[#212E3F] bg-[#141D29] hover:border-[#32465E]'
                    }`}
                  >
                    <div className="text-[10px] text-slate-400 truncate">{st}</div>
                    <div className="text-sm font-bold text-white mt-0.5">{summary.lines} saldos</div>
                    <div className="text-[10px] text-emerald-400">
                      {Math.round(summary.totalValueAoa).toLocaleString('pt-AO')} Kz
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Saldos Activos com Acções de Qualidade (Bloquear / Quarentena / Libertar) */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] overflow-hidden">
            <div className="p-4 border-b border-[#1E2938]">
              <h3 className="text-xs font-bold text-white uppercase font-mono">
                Saldos Activos por Posição, Lote/Validade (FEFO) &amp; Controlo de Qualidade ({filteredBalances.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#141D29] text-slate-400 border-b border-[#212D3C]">
                  <tr>
                    <th className="py-2.5 px-4">Artigo / SKU</th>
                    <th className="py-2.5 px-3">Posição &amp; LPN</th>
                    <th className="py-2.5 px-3">Lote &amp; Validade</th>
                    <th className="py-2.5 px-3 text-right">Físico / Disp.</th>
                    <th className="py-2.5 px-3 text-center">Estado</th>
                    <th className="py-2.5 px-4 text-right">Acções Qualidade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C2634] text-slate-300">
                  {filteredBalances.map((b) => {
                    const prod = productMap.get(b.productId);
                    const loc = locationMap.get(b.locationId);
                    const lpn = b.lpnId ? lpnMap.get(b.lpnId) : null;
                    const lot = b.lotId ? lotMap.get(b.lotId) : null;
                    const daysLeft = lot?.expiryDate
                      ? Math.floor(
                          (new Date(lot.expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                        )
                      : null;

                    return (
                      <tr key={b.id} className="hover:bg-[#151F2C]">
                        <td className="py-2.5 px-4">
                          <div className="font-sans font-bold text-white">{prod?.name}</div>
                          <div className="text-[10.5px] text-cyan-400">
                            {prod?.sku} · {prod?.rotationPolicy}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="text-amber-300 font-bold">{loc?.code}</div>
                          {lpn && <div className="text-[10px] text-slate-400">{lpn.code}</div>}
                        </td>
                        <td className="py-2.5 px-3">
                          {lot ? (
                            <div>
                              <div className="text-sky-300">{lot.lotNumber}</div>
                              {lot.expiryDate && (
                                <div
                                  className={`text-[10px] flex items-center gap-1 ${
                                    daysLeft !== null && daysLeft < 90
                                      ? 'text-rose-400 font-bold'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  <Calendar className="h-3 w-3" />
                                  {lot.expiryDate} ({daysLeft}d)
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-white">
                          {b.physicalQty.toLocaleString('pt-AO')} {prod?.baseUom}
                          {b.reservedQty > 0 && (
                            <div className="text-[10px] text-sky-400">Res.: {b.reservedQty}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              STATUS_BADGE_MAP[b.stockStatus] || 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            {b.stockStatus}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {b.stockStatus !== 'DISPONIVEL' ? (
                              <button
                                type="button"
                                onClick={() => handleChangeStockStatus(b.id, 'DISPONIVEL')}
                                className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[10.5px] font-bold cursor-pointer"
                              >
                                Libertar
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleChangeStockStatus(b.id, 'QUARENTENA')}
                                  className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[10.5px] cursor-pointer"
                                >
                                  Quarentena
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleChangeStockStatus(b.id, 'BLOQUEADO')}
                                  className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[10.5px] cursor-pointer"
                                >
                                  Bloquear
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Ledger Imutável de Movimentos */}
          <div className="rounded-xl border border-[#212D3C] bg-[#101720] overflow-hidden">
            <div className="p-4 border-b border-[#1E2938] flex items-center gap-2">
              <History className="h-4 w-4 text-cyan-400" />
              <h3 className="text-xs font-bold text-white uppercase font-mono">
                Ledger Imutável de Inventário (Últimas {stage3.transactions.length} Transacções)
              </h3>
            </div>
            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#141D29] text-slate-400 border-b border-[#212D3C] sticky top-0">
                  <tr>
                    <th className="py-2 px-4">Nº Transacção</th>
                    <th className="py-2 px-3">Tipo</th>
                    <th className="py-2 px-3">SKU</th>
                    <th className="py-2 px-3">Origem → Destino</th>
                    <th className="py-2 px-3 text-right">Delta / Qtd</th>
                    <th className="py-2 px-3">Responsável</th>
                    <th className="py-2 px-4">Notas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1C2634] text-slate-300">
                  {stage3.transactions.map((tx) => {
                    const prod = productMap.get(tx.productId);
                    const fromL = tx.fromLocationId ? locationMap.get(tx.fromLocationId) : null;
                    const toL = tx.toLocationId ? locationMap.get(tx.toLocationId) : null;
                    return (
                      <tr key={tx.id} className="hover:bg-[#151F2C]">
                        <td className="py-2 px-4 text-cyan-300">{tx.transactionNumber}</td>
                        <td className="py-2 px-3 font-bold text-white">{tx.txType}</td>
                        <td className="py-2 px-3">{prod?.sku || `#${tx.productId}`}</td>
                        <td className="py-2 px-3 text-[10.5px] text-slate-400">
                          {fromL ? fromL.code : 'EXT'} → {toL ? toL.code : 'EXT'}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-bold ${
                            tx.deltaQty > 0
                              ? 'text-emerald-400'
                              : tx.deltaQty < 0
                              ? 'text-rose-400'
                              : 'text-sky-300'
                          }`}
                        >
                          {tx.deltaQty !== 0
                            ? `${tx.deltaQty > 0 ? '+' : ''}${tx.deltaQty}`
                            : `${tx.qtyInUom} (${tx.uomCode})`}
                        </td>
                        <td className="py-2 px-3 font-sans text-[11px]">{tx.actorName}</td>
                        <td className="py-2 px-4 font-sans text-[11px] text-slate-400 max-w-xs truncate">
                          {tx.notes}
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

      {/* =====================================================================
          SUB-VIEW 4: REPOSIÇÃO PREVENTIVA (PULMÃO -> PICKING) & CONTAGEM CÍCLICA
          ===================================================================== */}
      {stage3 && foundation && activeView === 'reposicao_auditoria' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Reposição Preventiva */}
          <div className="rounded-xl border border-[#223042] bg-[#101720] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#1E2A38] pb-3">
              <div>
                <h3 className="text-xs font-bold text-white uppercase font-mono flex items-center gap-2">
                  <Repeat className="h-4 w-4 text-cyan-400" />
                  <span>Reposição Preventiva (Pulmão → Picking)</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Detecta artigos abaixo do ponto mínimo de picking e transfere do pulmão por FEFO/FIFO.
                </p>
              </div>
              <button
                type="button"
                onClick={handleScanReplenishment}
                className="px-3 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
              >
                Varredura Min-Max
              </button>
            </div>

            {stage3.replenishmentTasks.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Clique em <strong>Varredura Min-Max</strong> para detectar necessidades de reposição de picking em tempo real.
              </div>
            ) : (
              <div className="space-y-2.5">
                {stage3.replenishmentTasks.map((rep) => {
                  const prod = productMap.get(rep.productId);
                  const fromL = locationMap.get(rep.fromLocationId);
                  const toL = locationMap.get(rep.toLocationId);
                  return (
                    <div
                      key={rep.id}
                      className="p-3 rounded-lg bg-[#141D29] border border-[#223042] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 font-mono">
                          <span className="font-bold text-cyan-300">{rep.taskNumber}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              rep.priority === 'URGENTE' || rep.priority === 'ALTA'
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {rep.priority}
                          </span>
                        </div>
                        <div className="font-semibold text-white">
                          {prod?.name} — <strong>{rep.quantityBase} {prod?.baseUom}</strong>
                        </div>
                        <div className="font-mono text-[10.5px] text-slate-400">
                          {fromL?.code} → <strong className="text-amber-300">{toL?.code} (CD-{toL?.checkDigit})</strong>
                        </div>
                      </div>
                      {rep.status === 'PENDENTE' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveRep(rep);
                            setRepCheckDigit('');
                            setRepError(null);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer shrink-0"
                        >
                          Executar
                        </button>
                      ) : (
                        <span className="px-2 py-1 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px] font-bold">
                          CONCLUÍDA
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Contagens Cíclicas */}
          <div className="rounded-xl border border-[#223042] bg-[#101720] p-4 space-y-4">
            <div className="border-b border-[#1E2A38] pb-3">
              <h3 className="text-xs font-bold text-white uppercase font-mono flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-amber-400" />
                <span>Contagens Cíclicas &amp; Divergências ({stage3.cycleCounts.length})</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Disparadas automaticamente quando ocorre divergência na recepção cega ou auditoria periódica.
              </p>
            </div>

            {stage3.cycleCounts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Nenhuma divergência ou contagem cíclica pendente. Experimente reportar uma quantidade divergente na Recepção Cega para disparar uma auditoria automática!
              </div>
            ) : (
              <div className="space-y-2.5">
                {stage3.cycleCounts.map((cc) => {
                  const prod = productMap.get(cc.productId);
                  const loc = locationMap.get(cc.locationId);
                  return (
                    <div
                      key={cc.id}
                      className="p-3 rounded-lg bg-[#141D29] border border-[#223042] space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between font-mono">
                        <span className="font-bold text-amber-300">{cc.countNumber}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                          {cc.triggerReason}
                        </span>
                      </div>
                      <div className="font-semibold text-white">
                        {prod?.name} · {loc?.code}
                      </div>
                      <div className="text-[11px] text-slate-400">{cc.notes}</div>
                      {cc.status === 'PENDENTE' ? (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="number"
                            step="any"
                            placeholder={`Sistema: ${cc.systemQtyBase}`}
                            value={ccCounts[cc.id] ?? ''}
                            onChange={(e) =>
                              setCcCounts((prev) => ({ ...prev, [cc.id]: e.target.value }))
                            }
                            className="flex-1 px-2.5 py-1.5 rounded bg-[#0A1017] border border-[#26364A] text-white font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => handleResolveCycleCount(cc.id, cc.systemQtyBase)}
                            className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
                          >
                            Confirmar Contagem
                          </button>
                        </div>
                      ) : (
                        <div className="text-[11px] font-mono text-emerald-300">
                          Contado: {cc.countedQtyBase} · Variância: {cc.varianceQtyBase} ({cc.countedBy})
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: CONFERÊNCIA CEGA NA DOCA
          ===================================================================== */}
      {confirmingTarget && foundation && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmBlindLine}
            className="w-full max-w-lg rounded-2xl border border-emerald-500/35 bg-[#101720] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#1E2A38] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <EyeOff className="h-4 w-4 text-amber-400" />
                  <span>Conferência Física na Doca ({confirmingTarget.receipt.receiptNumber})</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {productMap.get(confirmingTarget.line.productId)?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmingTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {confirmingTarget.receipt.blindReceiving && (
              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px]">
                <strong>Modo Cego Activo:</strong> Conte fisicamente os volumes entregues na doca sem visualizar a quantidade da ordem de compra. Qualquer divergência será apurada automaticamente.
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Quantidade Física Contada *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={confirmForm.receivedQtyInUom}
                  onChange={(e) =>
                    setConfirmForm({ ...confirmForm, receivedQtyInUom: e.target.value })
                  }
                  placeholder="Ex: 2"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Unidade (UOM)</label>
                <select
                  value={confirmForm.uomCode}
                  onChange={(e) => setConfirmForm({ ...confirmForm, uomCode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                >
                  {(productMap.get(confirmingTarget.line.productId)?.uoms || []).map((u) => (
                    <option key={u.id} value={u.uomCode}>
                      {u.uomCode} ({u.uomName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  Número de Lote{' '}
                  {productMap.get(confirmingTarget.line.productId)?.requiresLot ? '*' : '(Opcional)'}
                </label>
                <input
                  required={Boolean(productMap.get(confirmingTarget.line.productId)?.requiresLot)}
                  value={confirmForm.lotNumber}
                  onChange={(e) => setConfirmForm({ ...confirmForm, lotNumber: e.target.value })}
                  placeholder="LOT-2026-..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">
                  Data de Validade{' '}
                  {productMap.get(confirmingTarget.line.productId)?.tracksExpiry ? '(FEFO)' : '(Opcional)'}
                </label>
                <input
                  type="date"
                  value={confirmForm.expiryDate}
                  onChange={(e) => setConfirmForm({ ...confirmForm, expiryDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-slate-400 mb-1">Observações / Motivo de Divergência</label>
                <input
                  value={confirmForm.discrepancyReason}
                  onChange={(e) =>
                    setConfirmForm({ ...confirmForm, discrepancyReason: e.target.value })
                  }
                  placeholder="Ex: Caixa danificada no transporte, falta 1 volume..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
                />
              </div>
            </div>

            {confirmError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-300">
                {confirmError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmingTarget(null)}
                className="px-4 py-2 rounded-lg bg-[#162130] text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
              >
                Confirmar Conferência &amp; Gerar Putaway
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: EXECUTAR PUTAWAY DIRIGIDO (POKA-YOKE)
          ===================================================================== */}
      {activePutaway && foundation && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCompletePutaway}
            className="w-full max-w-lg rounded-2xl border border-cyan-500/35 bg-[#101720] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#1E2A38] pb-3">
              <h3 className="text-sm font-bold text-white">
                Executar Putaway Dirigido ({activePutaway.taskNumber})
              </h3>
              <button
                type="button"
                onClick={() => setActivePutaway(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 space-y-1">
              <div className="font-bold">
                Sugestão Inteligente ({activePutaway.suggestionScore} pts):{' '}
                {activePutaway.suggestedLocationId
                  ? locationMap.get(activePutaway.suggestedLocationId)?.code
                  : 'Manual'}
              </div>
              <div className="text-[11px] text-slate-300">{activePutaway.suggestionReason}</div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-slate-400 mb-1">Localização de Destino</label>
                <select
                  value={putawayTargetLocId}
                  onChange={(e) => {
                    setPutawayTargetLocId(Number(e.target.value));
                    setPutawayError(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                >
                  {foundation.locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} (CD-{l.checkDigit}) · {l.locationType} [{l.status}]
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">
                  Dígito de Verificação Poka-Yoke * (Etiqueta:{' '}
                  {locationMap.get(putawayTargetLocId)?.checkDigit || '--'})
                </label>
                <input
                  required
                  value={putawayCheckDigit}
                  onChange={(e) => setPutawayCheckDigit(e.target.value)}
                  placeholder="Introduza os 2 dígitos do Check-Digit"
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                />
              </div>

              {activePutaway.suggestedLocationId &&
                putawayTargetLocId !== activePutaway.suggestedLocationId && (
                  <div>
                    <label className="block text-amber-300 mb-1">
                      Justificativa de Override (obrigatória ao mudar a sugestão) *
                    </label>
                    <input
                      required
                      value={putawayOverrideReason}
                      onChange={(e) => setPutawayOverrideReason(e.target.value)}
                      placeholder="Ex: Posição sugerida com acesso temporariamente bloqueado"
                      className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-amber-500/40 text-white"
                    />
                  </div>
                )}
            </div>

            {putawayError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-300 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{putawayError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActivePutaway(null)}
                className="px-4 py-2 rounded-lg bg-[#162130] text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer"
              >
                Confirmar Putaway
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: EXECUTAR REPOSIÇÃO PREVENTIVA (POKA-YOKE)
          ===================================================================== */}
      {activeRep && foundation && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCompleteRep}
            className="w-full max-w-md rounded-2xl border border-emerald-500/35 bg-[#101720] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#1E2A38] pb-3">
              <h3 className="text-sm font-bold text-white">Concluir Reposição {activeRep.taskNumber}</h3>
              <button type="button" onClick={() => setActiveRep(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-slate-300">
              Transferir <strong>{activeRep.quantityBase}</strong> unidades de{' '}
              <span className="font-mono text-cyan-300">{locationMap.get(activeRep.fromLocationId)?.code}</span> para{' '}
              <span className="font-mono text-amber-300">{locationMap.get(activeRep.toLocationId)?.code}</span>.
            </div>
            <div>
              <label className="block text-slate-400 mb-1">
                Check-Digit da Posição de Picking Alvo * (Etiqueta:{' '}
                {locationMap.get(activeRep.toLocationId)?.checkDigit || '--'})
              </label>
              <input
                required
                value={repCheckDigit}
                onChange={(e) => setRepCheckDigit(e.target.value)}
                placeholder="2 dígitos"
                className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
              />
            </div>
            {repError && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300">
                {repError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveRep(null)} className="px-4 py-2 rounded-lg bg-[#162130] text-slate-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer">
                Confirmar Reposição
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL: NOVA ORDEM DE RECEPÇÃO
          ===================================================================== */}
      {showNewReceiptModal && foundation && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateReceipt}
            className="w-full max-w-2xl rounded-2xl border border-[#26364A] bg-[#101720] p-5 space-y-4 max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#1E2A38] pb-3">
              <h3 className="text-sm font-bold text-white">Nova Ordem de Recepção (ASN / Compra)</h3>
              <button type="button" onClick={() => setShowNewReceiptModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Fornecedor *</label>
                <select
                  value={newReceipt.supplierId}
                  onChange={(e) => setNewReceipt({ ...newReceipt, supplierId: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
                >
                  {foundation.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Centro de Custo Destino</label>
                <select
                  value={newReceipt.costCenterId}
                  onChange={(e) => setNewReceipt({ ...newReceipt, costCenterId: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
                >
                  {foundation.costCenters.map((cc) => (
                    <option key={cc.id} value={cc.id}>
                      {cc.code} — {cc.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                placeholder="Nº Ordem de Compra (ex: OC-2026-501)"
                value={newReceipt.poNumber}
                onChange={(e) => setNewReceipt({ ...newReceipt, poNumber: e.target.value })}
                className="px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
              />
              <input
                placeholder="Nº Fatura / Guia Remessa"
                value={newReceipt.invoiceNumber}
                onChange={(e) => setNewReceipt({ ...newReceipt, invoiceNumber: e.target.value })}
                className="px-3 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-amber-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newReceipt.blindReceiving}
                onChange={(e) => setNewReceipt({ ...newReceipt, blindReceiving: e.target.checked })}
              />
              <span>Activar Conferência Cega (ocultar quantidade esperada do operador na doca)</span>
            </label>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-300">Artigos Esperados</span>
                <button
                  type="button"
                  onClick={() => {
                    const first = foundation.products[0];
                    if (first) {
                      setNewReceiptLines((prev) => [
                        ...prev,
                        { productId: first.id, qty: '1', uomCode: first.baseUom },
                      ]);
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-[#162333] text-cyan-300 font-bold cursor-pointer"
                >
                  + Linha
                </button>
              </div>
              {newReceiptLines.map((ln, idx) => {
                const p = productMap.get(ln.productId);
                return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={ln.productId}
                      onChange={(e) => {
                        const pid = Number(e.target.value);
                        const prod = productMap.get(pid);
                        setNewReceiptLines((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, productId: pid, uomCode: prod?.baseUom || 'UN' } : item
                          )
                        );
                      }}
                      className="col-span-6 px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white"
                    >
                      {foundation.products.map((prod) => (
                        <option key={prod.id} value={prod.id}>
                          {prod.sku} — {prod.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={ln.qty}
                      onChange={(e) =>
                        setNewReceiptLines((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, qty: e.target.value } : item))
                        )
                      }
                      className="col-span-2 px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                    />
                    <select
                      value={ln.uomCode}
                      onChange={(e) =>
                        setNewReceiptLines((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, uomCode: e.target.value } : item))
                        )
                      }
                      className="col-span-3 px-2.5 py-2 rounded-lg bg-[#0B1017] border border-[#243448] text-white font-mono"
                    >
                      {(p?.uoms || []).map((u) => (
                        <option key={u.id} value={u.uomCode}>
                          {u.uomCode}
                        </option>
                      ))}
                    </select>
                    {newReceiptLines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setNewReceiptLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 text-rose-400 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewReceiptModal(false)} className="px-4 py-2 rounded-lg bg-[#162130] text-slate-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer">
                Criar Ordem de Recepção
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL POKA-YOKE: DAR ENTRADA COM FACTURA + REQUISIÇÃO E AVISAR CHEGADA */}
      {arrivalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-emerald-500/40 bg-[#101720] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between border-b border-[#1E2A38] pb-3">
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <PackageCheck className="h-5 w-5 text-emerald-400" />
                  <span>Confirmar Chegada na Doca — {arrivalTarget.prNumber}</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Valide o número da Factura física entregue pelo fornecedor junto à requisição do{' '}
                  <strong className="text-white">{arrivalTarget.department}</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setArrivalTarget(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-[#223042] bg-[#141D29] p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Requisição Comercial:</span>
                <span className="font-mono font-bold text-white">{arrivalTarget.prNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Factura Vinculada pelo Comercial:</span>
                <span className="font-mono font-bold text-emerald-300">
                  {arrivalTarget.invoiceNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Fornecedor:</span>
                <span className="text-white">{arrivalTarget.supplierName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Destinatário:</span>
                <span className="text-cyan-300 font-semibold">
                  {arrivalTarget.department} ({arrivalTarget.requesterName})
                </span>
              </div>
            </div>

            {arrivalError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{arrivalError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmCommercialArrival} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Conferência Poka-Yoke: Digite o N.º da Factura Física *
                </label>
                <input
                  type="text"
                  required
                  value={arrivalInvoiceConfirm}
                  onChange={(e) => setArrivalInvoiceConfirm(e.target.value)}
                  placeholder={`Digite exactamente ${arrivalTarget.invoiceNumber}`}
                  className="w-full rounded-lg border border-emerald-500/40 bg-[#0B1119] px-3 py-2 font-mono text-xs font-bold text-white focus:border-emerald-400 outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={arrivalAutoPickup}
                  onChange={(e) => setArrivalAutoPickup(e.target.checked)}
                  className="rounded border-slate-600"
                />
                <span>
                  Gerar automaticamente Requisição de Levantamento/Saída na Etapa 4 para{' '}
                  <strong>{arrivalTarget.department}</strong>
                </span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Notas de Conferência na Doca (opcional)
                </label>
                <textarea
                  rows={2}
                  value={arrivalNotes}
                  onChange={(e) => setArrivalNotes(e.target.value)}
                  placeholder="Ex: Embalagens íntegras, volumes conferidos com guia de remessa..."
                  className="w-full rounded-lg border border-[#243448] bg-[#0B1119] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#1E2A38]">
                <button
                  type="button"
                  onClick={() => setArrivalTarget(null)}
                  className="rounded-lg border border-[#243448] px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={arrivalSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 disabled:opacity-50 cursor-pointer"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  {arrivalSubmitting
                    ? 'A registar entrada e notificar...'
                    : 'Dar Entrada & Avisar Todas as Partes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
