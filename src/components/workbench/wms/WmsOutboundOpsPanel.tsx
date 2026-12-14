import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  Layers,
  Lock,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Route,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle } from '../../../lib/firebase';
import {
  wmsApiClient,
  type WmsDeliveryDto,
  type WmsFoundationSnapshot,
  type WmsPickingTaskDto,
  type WmsStage4Snapshot,
} from '../../../services/wms/wmsApiClient';
import { formatDateTimeDMY } from '../../../utils/dateUtils';

type Stage4View = 'requisicoes' | 'ondas_picking' | 'packing_entregas' | 'devolucoes';

interface WmsOutboundOpsPanelProps {
  showToast?: (msg: string) => void;
}

const PRIORITY_BADGE: Record<string, string> = {
  VOR_URGENTE: 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse',
  ALTA: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  NORMAL: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  BAIXA: 'bg-slate-700/60 text-slate-300 border-slate-600',
};

const REQ_STATUS_BADGE: Record<string, string> = {
  ABERTA: 'bg-slate-700/70 text-slate-200 border-slate-600',
  RESERVADA: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  EM_PICKING: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  SEPARADA: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  EMBALADA: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  ENTREGUE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  RUPTURA_PARCIAL: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  CANCELADA: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

const DELIVERY_STATUS_BADGE: Record<string, string> = {
  EM_PACKING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  PRONTO_EXPEDICAO: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  ENTREGUE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

const DISPOSITION_BADGE: Record<string, string> = {
  REINTEGRAR_STOCK: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  QUARENTENA: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  DESCARTE: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

const formatAoa = (val: number) =>
  `${new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 }).format(Math.round(val || 0))} AOA`;

export const WmsOutboundOpsPanel: React.FC<WmsOutboundOpsPanelProps> = ({
  showToast = (_msg: string) => {},
}) => {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [foundation, setFoundation] = useState<WmsFoundationSnapshot | null>(null);
  const [stage4, setStage4] = useState<WmsStage4Snapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<Stage4View>('requisicoes');

  // Selecção de requisições para criar onda
  const [selectedReqIds, setSelectedReqIds] = useState<number[]>([]);
  const [waveStrategy, setWaveStrategy] = useState<'CLUSTER' | 'BATCH' | 'ZONA' | 'DISCRETO'>(
    'CLUSTER'
  );
  const [waveAssignedTo, setWaveAssignedTo] = useState('');
  const [selectedWaveFilter, setSelectedWaveFilter] = useState<number | 'ALL'>('ALL');

  // Modal Nova Requisição
  const [showNewReqModal, setShowNewReqModal] = useState(false);
  const [newReq, setNewReq] = useState({
    reqType: 'OFICINA_OT' as 'OFICINA_OT' | 'ENTREGA_INTERNA' | 'EXPEDICAO_EXTERNA' | 'TRANSFERENCIA',
    priority: 'VOR_URGENTE' as 'VOR_URGENTE' | 'ALTA' | 'NORMAL' | 'BAIXA',
    department: 'OFICINA',
    costCenterId: 0,
    workOrderId: '',
    vehiclePlate: '',
    requesterName: '',
    recipientName: '',
    notes: '',
  });
  const [newReqLines, setNewReqLines] = useState<
    Array<{ productId: number; qty: string; uomCode: string }>
  >([{ productId: 0, qty: '1', uomCode: 'UN' }]);

  // Modal Confirmar Picking (Poka-Yoke + Short-Pick)
  const [activePickTask, setActivePickTask] = useState<WmsPickingTaskDto | null>(null);
  const [pickCheckDigit, setPickCheckDigit] = useState('');
  const [pickQtyInput, setPickQtyInput] = useState('');
  const [pickNotes, setPickNotes] = useState('');
  const [pickError, setPickError] = useState<string | null>(null);

  // Modal Packing
  const [packingDelivery, setPackingDelivery] = useState<WmsDeliveryDto | null>(null);
  const [packForm, setPackForm] = useState({
    packagingType: 'CAIXA_TECNICA_OFICINA',
    volumesCount: '1',
    notes: '',
  });
  const [packError, setPackError] = useState<string | null>(null);

  // Modal Confirmar Entrega / Expedição
  const [confirmingDelivery, setConfirmingDelivery] = useState<WmsDeliveryDto | null>(null);
  const [confirmDelForm, setConfirmDelForm] = useState({
    recipientName: '',
    receiverSignatureCode: '',
    notes: '',
  });
  const [confirmDelError, setConfirmDelError] = useState<string | null>(null);

  // Formulário Devolução (Logística Reversa / RMA)
  const [returnForm, setReturnForm] = useState({
    productId: 0,
    qty: '1',
    uomCode: 'UN',
    reason: 'SOBRA_OFICINA',
    condition: 'INTACTO',
    disposition: 'REINTEGRAR_STOCK' as 'REINTEGRAR_STOCK' | 'QUARENTENA' | 'DESCARTE',
    targetLocationId: 0,
    requisitionId: 0,
    notes: '',
  });
  const [returnError, setReturnError] = useState<string | null>(null);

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
      const [fData, s4Data] = await Promise.all([
        wmsApiClient.getFoundation(),
        wmsApiClient.getStage4(),
      ]);
      setFoundation(fData);
      setStage4(s4Data);

      if (fData.products.length > 0) {
        const firstProd = fData.products[0];
        setNewReqLines((prev) =>
          prev[0]?.productId === 0
            ? [{ productId: firstProd.id, qty: '1', uomCode: firstProd.baseUom }]
            : prev
        );
        setReturnForm((prev) =>
          prev.productId === 0
            ? { ...prev, productId: firstProd.id, uomCode: firstProd.baseUom }
            : prev
        );
      }
      if (fData.costCenters.length > 0) {
        setNewReq((prev) =>
          prev.costCenterId === 0 ? { ...prev, costCenterId: fData.costCenters[0].id } : prev
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível carregar as operações de saída.'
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

  // Lookups rápidos
  const prodMap = useMemo(
    () => new Map((foundation?.products ?? []).map((p) => [p.id, p])),
    [foundation]
  );
  const locMap = useMemo(
    () => new Map((foundation?.locations ?? []).map((l) => [l.id, l])),
    [foundation]
  );
  const ccMap = useMemo(
    () => new Map((foundation?.costCenters ?? []).map((c) => [c.id, c])),
    [foundation]
  );
  const lotMap = useMemo(
    () => new Map((foundation?.lots ?? []).map((lt) => [lt.id, lt])),
    [foundation]
  );
  const reqMap = useMemo(
    () => new Map((stage4?.requisitions ?? []).map((r) => [r.id, r])),
    [stage4]
  );
  const waveMap = useMemo(
    () => new Map((stage4?.waves ?? []).map((w) => [w.id, w])),
    [stage4]
  );

  // KPIs
  const kpis = useMemo(() => {
    const reqs = stage4?.requisitions ?? [];
    const activeReqs = reqs.filter((r) => r.status !== 'ENTREGUE' && r.status !== 'CANCELADA');
    const vorActive = activeReqs.filter((r) => r.priority === 'VOR_URGENTE').length;
    const pendingPicks = (stage4?.pickingTasks ?? []).filter(
      (t) => t.status === 'PENDENTE' || t.status === 'EM_CURSO'
    ).length;
    const activeWaves = (stage4?.waves ?? []).filter((w) => w.status !== 'CONCLUIDA').length;
    const openDeliveries = (stage4?.deliveries ?? []).filter((d) => d.status !== 'ENTREGUE').length;
    const totalReturns = (stage4?.returns ?? []).length;
    return {
      activeReqs: activeReqs.length,
      vorActive,
      pendingPicks,
      activeWaves,
      openDeliveries,
      totalReturns,
    };
  }, [stage4]);

  // Tarefas filtradas por onda
  const visiblePickTasks = useMemo(() => {
    const tasks = stage4?.pickingTasks ?? [];
    if (selectedWaveFilter === 'ALL') return tasks;
    return tasks.filter((t) => t.waveId === selectedWaveFilter);
  }, [stage4, selectedWaveFilter]);

  /* ==================== HANDLERS ==================== */

  const toggleSelectReq = (reqId: number) => {
    setSelectedReqIds((prev) =>
      prev.includes(reqId) ? prev.filter((id) => id !== reqId) : [...prev, reqId]
    );
  };

  const handleReserveReq = async (reqId: number, reqNumber: string) => {
    setBusyAction(true);
    try {
      const res = await wmsApiClient.reserveRequisition(reqId);
      if (res.totalShortageBase > 0) {
        showToast(
          `${reqNumber}: ${res.createdTasks.length} tarefas criadas com ruptura parcial (${res.totalShortageBase}).`
        );
      } else {
        showToast(
          `${reqNumber} reservada com sucesso (${res.createdTasks.length} tarefas de picking FEFO/FIFO).`
        );
      }
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao reservar stock.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateWave = async () => {
    if (selectedReqIds.length === 0) {
      showToast('Seleccione pelo menos uma requisição para gerar a onda.');
      return;
    }
    setBusyAction(true);
    try {
      const res = await wmsApiClient.createWave({
        strategy: waveStrategy,
        requisitionIds: selectedReqIds,
        assignedTo: waveAssignedTo.trim() || undefined,
      });
      showToast(
        `Onda ${res.wave.waveNumber} (${res.wave.strategy}) gerada com ${res.tasks.length} paragens optimizadas.`
      );
      setSelectedReqIds([]);
      setSelectedWaveFilter(res.wave.id);
      setActiveView('ondas_picking');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar onda de picking.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLines = newReqLines
      .filter((l) => l.productId > 0 && Number(l.qty) > 0)
      .map((l) => ({
        productId: l.productId,
        qty: Number(l.qty),
        uomCode: l.uomCode,
      }));

    if (validLines.length === 0) {
      showToast('Adicione pelo menos um artigo com quantidade positiva.');
      return;
    }

    setBusyAction(true);
    try {
      const res = await wmsApiClient.createRequisition({
        reqType: newReq.reqType,
        priority: newReq.priority,
        department: newReq.department,
        costCenterId: newReq.costCenterId || null,
        workOrderId: newReq.workOrderId.trim() || undefined,
        vehiclePlate: newReq.vehiclePlate.trim() || undefined,
        requesterName: newReq.requesterName.trim() || undefined,
        recipientName: newReq.recipientName.trim() || undefined,
        notes: newReq.notes.trim() || undefined,
        lines: validLines,
      });
      showToast(`Requisição ${res.requisition.reqNumber} criada com sucesso.`);
      setShowNewReqModal(false);
      setNewReq((prev) => ({ ...prev, workOrderId: '', vehiclePlate: '', notes: '' }));
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar requisição.');
    } finally {
      setBusyAction(false);
    }
  };

  const openPickModal = (task: WmsPickingTaskDto) => {
    setActivePickTask(task);
    setPickCheckDigit('');
    setPickQtyInput(String(task.qtyToPickBase));
    setPickNotes('');
    setPickError(null);
  };

  const handleCompletePick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePickTask) return;
    setPickError(null);
    setBusyAction(true);
    try {
      const res = await wmsApiClient.completePickingTask(activePickTask.id, {
        checkDigit: pickCheckDigit.trim(),
        pickedQtyBase: Number(pickQtyInput),
        notes: pickNotes.trim() || undefined,
      });

      const msgs: string[] = [`Pick ${res.task.taskNumber} confirmado.`];
      if (res.triggeredCycleCount) {
        msgs.push(`Contagem cíclica ${res.triggeredCycleCount.countNumber} aberta por ruptura!`);
      }
      if (res.createdDelivery) {
        msgs.push(`Guia ${res.createdDelivery.deliveryNumber} enviada para Packing!`);
      }
      showToast(msgs.join(' '));
      setActivePickTask(null);
      await loadAll();
    } catch (err) {
      setPickError(err instanceof Error ? err.message : 'Erro na validação do picking.');
    } finally {
      setBusyAction(false);
    }
  };

  const openPackModal = (del: WmsDeliveryDto) => {
    setPackingDelivery(del);
    setPackForm({
      packagingType: del.packagingType || 'CAIXA_PADRAO',
      volumesCount: String(del.volumesCount || 1),
      notes: del.notes || '',
    });
    setPackError(null);
  };

  const handleCompletePack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!packingDelivery) return;
    setPackError(null);
    setBusyAction(true);
    try {
      const res = await wmsApiClient.packDelivery(packingDelivery.id, {
        packagingType: packForm.packagingType,
        volumesCount: Number(packForm.volumesCount) || 1,
        notes: packForm.notes.trim(),
      });
      showToast(`Packing da guia ${res.delivery.deliveryNumber} concluído (${res.delivery.volumesCount} vol.).`);
      setPackingDelivery(null);
      await loadAll();
    } catch (err) {
      setPackError(err instanceof Error ? err.message : 'Erro ao concluir packing.');
    } finally {
      setBusyAction(false);
    }
  };

  const openConfirmDeliveryModal = (del: WmsDeliveryDto) => {
    setConfirmingDelivery(del);
    setConfirmDelForm({
      recipientName: del.recipientName || '',
      receiverSignatureCode: '',
      notes: '',
    });
    setConfirmDelError(null);
  };

  const handleConfirmDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmingDelivery) return;
    setConfirmDelError(null);
    setBusyAction(true);
    try {
      const res = await wmsApiClient.confirmDelivery(confirmingDelivery.id, {
        recipientName: confirmDelForm.recipientName.trim(),
        receiverSignatureCode: confirmDelForm.receiverSignatureCode.trim(),
        notes: confirmDelForm.notes.trim() || undefined,
      });
      showToast(
        `Entrega ${res.delivery.deliveryNumber} confirmada e custo imputado a ${res.delivery.department}.`
      );
      setConfirmingDelivery(null);
      await loadAll();
    } catch (err) {
      setConfirmDelError(err instanceof Error ? err.message : 'Erro ao confirmar entrega.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setReturnError(null);
    setBusyAction(true);
    try {
      const res = await wmsApiClient.createReturn({
        productId: returnForm.productId,
        qty: Number(returnForm.qty),
        uomCode: returnForm.uomCode,
        reason: returnForm.reason,
        condition: returnForm.condition,
        disposition: returnForm.disposition,
        targetLocationId: returnForm.targetLocationId || null,
        requisitionId: returnForm.requisitionId || null,
        notes: returnForm.notes.trim() || undefined,
      });
      showToast(
        `Devolução ${res.returnRecord.returnNumber} processada (${res.returnRecord.disposition}).`
      );
      setReturnForm((prev) => ({ ...prev, qty: '1', notes: '' }));
      await loadAll();
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : 'Erro ao registar devolução.');
    } finally {
      setBusyAction(false);
    }
  };

  /* ==================== AUTH GATE ==================== */

  if (!authReady) {
    return (
      <div className="rounded-2xl border border-[#223042] bg-[#0F1621] p-10 text-center text-slate-400">
        A validar sessão de operador WMS...
      </div>
    );
  }

  if (!fbUser) {
    return (
      <div className="rounded-2xl border border-cyan-500/30 bg-[#0F1621] p-10 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/15 border border-cyan-500/30">
          <Lock className="h-7 w-7 text-cyan-400" />
        </div>
        <h3 className="text-lg font-bold text-white">
          Autenticação Obrigatória — Operações de Saída, Picking & Entregas (Etapa 4)
        </h3>
        <p className="text-sm text-slate-400 max-w-lg mx-auto">
          Todas as reservas FEFO/FIFO, ondas de picking VOR, validações Poka-Yoke, assinaturas de
          entrega e devoluções são registadas com rastreabilidade auditável por operador.
        </p>
        {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={signingIn}
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-cyan-400 transition disabled:opacity-50 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          {signingIn ? 'A autenticar...' : 'Iniciar Sessão de Operador'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + KPI Strip */}
      <div className="rounded-2xl border border-[#223042] bg-[#0F1621] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 text-[10px] font-mono font-bold text-cyan-300">
                <Sparkles className="h-3 w-3" /> ETAPA 4 ACTIVA
              </span>
              <h2 className="text-base sm:text-lg font-bold text-white">
                Picking Inteligente, Ondas VOR, Packing, Entregas & Logística Reversa
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Priorização automática de viaturas imobilizadas (VOR), alocação FEFO/FIFO, rotas em
              onda (Cluster/Batch/Zona), confirmação Poka-Yoke com detecção de rupturas e entregas
              assinadas por Centro de Custo.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewReqModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Nova Requisição
            </button>
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A394D] bg-[#141D2A] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#1B2738] transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#223042] bg-[#131C28] p-3.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Requisições Activas</span>
              {kpis.vorActive > 0 && (
                <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                  <Flame className="h-3 w-3" /> {kpis.vorActive} VOR
                </span>
              )}
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-white">{kpis.activeReqs}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Oficina, RH, Gráfica & Geral</div>
          </div>

          <div className="rounded-xl border border-[#223042] bg-[#131C28] p-3.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Picking Pendente</span>
              <Route className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-cyan-300">
              {kpis.pendingPicks}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {kpis.activeWaves} onda(s) em execução
            </div>
          </div>

          <div className="rounded-xl border border-[#223042] bg-[#131C28] p-3.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Packing & Entregas</span>
              <Truck className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-amber-300">
              {kpis.openDeliveries}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">A aguardar embalagem / assinatura</div>
          </div>

          <div className="rounded-xl border border-[#223042] bg-[#131C28] p-3.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Logística Reversa (RMA)</span>
              <RotateCcw className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-1 text-2xl font-bold font-mono text-emerald-300">
              {kpis.totalReturns}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Devoluções processadas</div>
          </div>
        </div>

        {/* Sub-navegação da Etapa 4 */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-[#1D2838] text-xs font-mono">
          {[
            {
              id: 'requisicoes' as const,
              label: '1. Requisições & Prioridade VOR',
              icon: Wrench,
              badge: kpis.activeReqs,
            },
            {
              id: 'ondas_picking' as const,
              label: '2. Ondas & Picking Dirigido (Poka-Yoke)',
              icon: Route,
              badge: kpis.pendingPicks,
            },
            {
              id: 'packing_entregas' as const,
              label: '3. Packing, Entregas & Expedição',
              icon: PackageCheck,
              badge: kpis.openDeliveries,
            },
            {
              id: 'devolucoes' as const,
              label: '4. Devoluções & Logística Reversa (RMA)',
              icon: RotateCcw,
              badge: kpis.totalReturns,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveView(tab.id)}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'bg-[#141D2A] border border-[#253447] text-slate-300 hover:bg-[#1A2637] hover:text-white'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-slate-950' : 'text-cyan-400'}`} />
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active ? 'bg-slate-950 text-cyan-300' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================
          SUB-VISTA 1: REQUISIÇÕES & PRIORIDADE VOR + CONSTRUTOR DE ONDAS
          ======================================================================== */}
      {activeView === 'requisicoes' && (
        <div className="space-y-4">
          {/* Barra de Construção de Onda */}
          <div className="rounded-2xl border border-cyan-500/30 bg-[#111A27] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
                <Layers className="h-4 w-4 text-cyan-400" />
              </div>
              <div>
                <div className="text-xs font-bold text-white">
                  Gerador Inteligente de Ondas de Picking ({selectedReqIds.length} seleccionada(s))
                </div>
                <div className="text-[11px] text-slate-400">
                  Seleccione requisições abaixo para agrupar em onda optimizada (reserva automática
                  FEFO/FIFO incluída).
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={waveStrategy}
                onChange={(e) => setWaveStrategy(e.target.value as typeof waveStrategy)}
                className="rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-xs text-white"
              >
                <option value="CLUSTER">CLUSTER (Carrinho Multi-Slot)</option>
                <option value="BATCH">BATCH (Agrupado por SKU)</option>
                <option value="ZONA">ZONA (Por Corredor/Zona)</option>
                <option value="DISCRETO">DISCRETO (Pedido Único)</option>
              </select>
              <input
                type="text"
                value={waveAssignedTo}
                onChange={(e) => setWaveAssignedTo(e.target.value)}
                placeholder="Operador (opcional)"
                className="rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-xs text-white w-40"
              />
              <button
                type="button"
                onClick={handleCreateWave}
                disabled={busyAction || selectedReqIds.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition disabled:opacity-40 cursor-pointer"
              >
                <Route className="h-3.5 w-3.5" />
                Formar Onda ({selectedReqIds.length})
              </button>
            </div>
          </div>

          {/* Lista de Requisições */}
          <div className="space-y-3">
            {(stage4?.requisitions ?? []).map((req) => {
              const cc = req.costCenterId ? ccMap.get(req.costCenterId) : null;
              const canSelectForWave =
                req.status === 'ABERTA' || req.status === 'RESERVADA';
              const isSelected = selectedReqIds.includes(req.id);
              const canReserve =
                req.status === 'ABERTA' ||
                req.lines.some((l) => l.status === 'ABERTA' || l.status === 'RUPTURA_PARCIAL');

              return (
                <div
                  key={req.id}
                  className={`rounded-2xl border p-4 transition ${
                    req.priority === 'VOR_URGENTE' && req.status !== 'ENTREGUE'
                      ? 'border-rose-500/50 bg-[#18131D]'
                      : isSelected
                      ? 'border-cyan-500/60 bg-[#121D2C]'
                      : 'border-[#223042] bg-[#101722]'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={!canSelectForWave}
                        onChange={() => toggleSelectReq(req.id)}
                        className="mt-1 h-4 w-4 accent-cyan-500 cursor-pointer disabled:opacity-30"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-white">
                            {req.reqNumber}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                              PRIORITY_BADGE[req.priority] || PRIORITY_BADGE.NORMAL
                            }`}
                          >
                            {req.priority === 'VOR_URGENTE' ? '🔥 VOR URGENTE' : req.priority}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                              REQ_STATUS_BADGE[req.status] || REQ_STATUS_BADGE.ABERTA
                            }`}
                          >
                            {req.status}
                          </span>
                          <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-300">
                            {req.department}
                          </span>
                          {req.workOrderId && (
                            <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-mono text-amber-300">
                              OT: {req.workOrderId}
                            </span>
                          )}
                          {req.vehiclePlate && (
                            <span className="rounded-md bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 text-[10px] font-mono text-cyan-300">
                              Viatura: {req.vehiclePlate}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 text-xs text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                          <span>Solicitante: {req.requesterName}</span>
                          {cc && <span>Centro Custo: {cc.code} — {cc.name}</span>}
                          <span>Valor Est.: <strong className="text-slate-200">{formatAoa(req.totalCostAoa)}</strong></span>
                          <span>Criada: {formatDateTimeDMY(req.createdAt)}</span>
                        </div>
                        {req.notes && (
                          <p className="mt-1 text-xs text-slate-400 italic">{req.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canReserve && req.status !== 'ENTREGUE' && (
                        <button
                          type="button"
                          onClick={() => handleReserveReq(req.id, req.reqNumber)}
                          disabled={busyAction}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 px-3 py-1.5 text-xs font-bold text-cyan-300 hover:bg-cyan-500 hover:text-slate-950 transition cursor-pointer disabled:opacity-40"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Reservar Stock (FEFO/FIFO)
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Linhas da Requisição */}
                  <div className="mt-3 overflow-x-auto rounded-xl border border-[#1E2A3A] bg-[#0C121B]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#1E2A3A] text-[10px] uppercase text-slate-400">
                        <tr>
                          <th className="px-3 py-2">SKU / Artigo</th>
                          <th className="px-3 py-2">Rotação</th>
                          <th className="px-3 py-2 text-right">Solicitado</th>
                          <th className="px-3 py-2 text-right">Base</th>
                          <th className="px-3 py-2 text-right">Reservado</th>
                          <th className="px-3 py-2 text-right">Separado</th>
                          <th className="px-3 py-2 text-right">Ruptura</th>
                          <th className="px-3 py-2">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1A2433]">
                        {req.lines.map((line) => {
                          const prod = prodMap.get(line.productId);
                          return (
                            <tr key={line.id} className="text-slate-200">
                              <td className="px-3 py-2">
                                <span className="font-mono font-bold text-cyan-300">
                                  {prod?.sku || `#${line.productId}`}
                                </span>{' '}
                                <span className="text-slate-300">{prod?.name || ''}</span>
                              </td>
                              <td className="px-3 py-2 font-mono text-[11px] text-slate-400">
                                {prod?.rotationPolicy || 'FIFO'}
                              </td>
                              <td className="px-3 py-2 text-right font-mono">
                                {line.requestedQtyInUom} {line.uomCode}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-slate-400">
                                {line.requestedQtyBase} {prod?.baseUom || 'UN'}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-sky-300">
                                {line.reservedQtyBase}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-emerald-300">
                                {line.pickedQtyBase}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-rose-400">
                                {line.shortageQtyBase > 0 ? line.shortageQtyBase : '—'}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                    REQ_STATUS_BADGE[line.status] || REQ_STATUS_BADGE.ABERTA
                                  }`}
                                >
                                  {line.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================
          SUB-VISTA 2: ONDAS & PICKING DIRIGIDO (POKA-YOKE)
          ======================================================================== */}
      {activeView === 'ondas_picking' && (
        <div className="space-y-4">
          {/* Ondas Activas */}
          <div className="rounded-2xl border border-[#223042] bg-[#101722] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Ondas de Picking ({(stage4?.waves ?? []).length})
              </h3>
              <button
                type="button"
                onClick={() => setSelectedWaveFilter('ALL')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-mono cursor-pointer ${
                  selectedWaveFilter === 'ALL'
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'bg-[#172231] text-slate-300 hover:text-white'
                }`}
              >
                Mostrar Todas as Tarefas
              </button>
            </div>

            {(stage4?.waves ?? []).length === 0 ? (
              <p className="text-xs text-slate-400">
                Ainda não existem ondas formadas. Seleccione requisições na aba 1 para gerar uma
                Onda Cluster, Batch ou por Zona (ou reserve individualmente para picking directo).
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(stage4?.waves ?? []).map((wave) => {
                  const pct =
                    wave.totalTasks > 0
                      ? Math.round((wave.completedTasks / wave.totalTasks) * 100)
                      : 0;
                  const active = selectedWaveFilter === wave.id;
                  return (
                    <button
                      key={wave.id}
                      type="button"
                      onClick={() =>
                        setSelectedWaveFilter(active ? 'ALL' : wave.id)
                      }
                      className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                        active
                          ? 'border-cyan-500 bg-[#132234]'
                          : 'border-[#223042] bg-[#0D131D] hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-white">
                          {wave.waveNumber}
                        </span>
                        <span className="rounded bg-cyan-500/15 border border-cyan-500/30 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                          {wave.strategy}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                        <span>Operador: {wave.assignedTo || 'Livre'}</span>
                        <span className="font-mono text-slate-200">
                          {wave.completedTasks}/{wave.totalTasks} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            pct === 100 ? 'bg-emerald-500' : 'bg-cyan-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Lista Ordenada de Paragens de Picking */}
          <div className="rounded-2xl border border-[#223042] bg-[#101722] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E2A3A] flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Roteiro de Picking Optimizado (Poka-Yoke por Dígito Verificador)
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                {visiblePickTasks.length} tarefa(s)
              </span>
            </div>

            {visiblePickTasks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Nenhuma tarefa de picking gerada ainda. Reserve uma requisição ou crie uma onda na
                aba 1.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0C121B] border-b border-[#1E2A3A] text-[10px] uppercase text-slate-400">
                    <tr>
                      <th className="px-3 py-2.5">Paragem / Slot</th>
                      <th className="px-3 py-2.5">Localização (Poka-Yoke)</th>
                      <th className="px-3 py-2.5">Artigo & Lote FEFO</th>
                      <th className="px-3 py-2.5">Requisição / Destino</th>
                      <th className="px-3 py-2.5 text-right">Separar</th>
                      <th className="px-3 py-2.5">Estado</th>
                      <th className="px-3 py-2.5 text-right">Acção</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A2433]">
                    {visiblePickTasks.map((task) => {
                      const prod = prodMap.get(task.productId);
                      const loc = locMap.get(task.locationId);
                      const lot = task.lotId ? lotMap.get(task.lotId) : null;
                      const req = reqMap.get(task.requisitionId);
                      const wave = task.waveId ? waveMap.get(task.waveId) : null;
                      const isPending = task.status === 'PENDENTE' || task.status === 'EM_CURSO';

                      return (
                        <tr
                          key={task.id}
                          className={
                            task.priority === 'VOR_URGENTE' && isPending
                              ? 'bg-rose-500/5'
                              : 'hover:bg-[#141E2D]'
                          }
                        >
                          <td className="px-3 py-3 font-mono">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-bold text-white">
                                #{task.routeSequence}
                              </span>
                              {task.clusterSlot && (
                                <span className="rounded bg-purple-500/20 border border-purple-500/40 px-1.5 py-0.5 text-[10px] font-bold text-purple-300">
                                  {task.clusterSlot}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {wave ? wave.waveNumber : 'Pick Directo'}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-mono font-bold text-cyan-300">
                              {loc?.code || `LOC-${task.locationId}`}
                            </div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <span>Zona: {task.zoneCode}</span>
                              {loc && (
                                <span className="rounded bg-slate-800 px-1.5 py-0.2 font-mono text-amber-300">
                                  DV: {loc.checkDigit}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-semibold text-white">
                              <span className="font-mono text-cyan-300 mr-1">
                                {prod?.sku || `#${task.productId}`}
                              </span>
                              {prod?.name}
                            </div>
                            {lot && (
                              <div className="text-[10px] text-amber-300 mt-0.5 font-mono">
                                Lote: {lot.lotNumber}
                                {lot.expiryDate ? ` · Val: ${lot.expiryDate}` : ''}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-slate-200">
                                {req?.reqNumber || `#${task.requisitionId}`}
                              </span>
                              {task.priority === 'VOR_URGENTE' && (
                                <span className="rounded bg-rose-500/20 border border-rose-500/40 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">
                                  VOR
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {req?.department}
                              {req?.workOrderId ? ` · OT ${req.workOrderId}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono">
                            <div className="font-bold text-white">
                              {task.qtyToPickBase} {task.uomCode}
                            </div>
                            {!isPending && (
                              <div className="text-[10px] text-emerald-400">
                                Pick: {task.qtyPickedBase}
                                {task.shortageQtyBase > 0 && (
                                  <span className="text-rose-400 ml-1">
                                    (Rupt: {task.shortageQtyBase})
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                                task.status === 'CONCLUIDA'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                  : task.status === 'RUPTURA'
                                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {task.status}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right">
                            {isPending ? (
                              <button
                                type="button"
                                onClick={() => openPickModal(task)}
                                className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-cyan-400 transition cursor-pointer"
                              >
                                <ClipboardCheck className="h-3.5 w-3.5" />
                                Confirmar Pick
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-500">
                                {task.pickedBy || 'Concluída'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          SUB-VISTA 3: PACKING, ENTREGAS INTERNAS & EXPEDIÇÃO
          ======================================================================== */}
      {activeView === 'packing_entregas' && (
        <div className="space-y-3">
          {(stage4?.deliveries ?? []).length === 0 ? (
            <div className="rounded-2xl border border-[#223042] bg-[#101722] p-10 text-center text-xs text-slate-400">
              A fila de Packing e Entregas é preenchida automaticamente assim que todas as tarefas
              de picking de uma requisição são concluídas.
            </div>
          ) : (
            (stage4?.deliveries ?? []).map((del) => {
              const req = reqMap.get(del.requisitionId);
              const cc = del.costCenterId ? ccMap.get(del.costCenterId) : null;

              return (
                <div
                  key={del.id}
                  className="rounded-2xl border border-[#223042] bg-[#101722] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-white">
                        {del.deliveryNumber}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                          DELIVERY_STATUS_BADGE[del.status] || DELIVERY_STATUS_BADGE.EM_PACKING
                        }`}
                      >
                        {del.status}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-300">
                        {del.deliveryType}
                      </span>
                      {req && (
                        <span className="text-xs font-mono text-cyan-300">
                          Ref: {req.reqNumber}
                        </span>
                      )}
                      {del.workOrderId && (
                        <span className="rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-mono text-amber-300">
                          OT: {del.workOrderId}
                        </span>
                      )}
                      {del.vehiclePlate && (
                        <span className="rounded bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 text-[10px] font-mono text-cyan-300">
                          Viatura: {del.vehiclePlate}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Departamento: <strong className="text-slate-200">{del.department}</strong></span>
                      {cc && <span>Centro Custo: {cc.code}</span>}
                      <span>Embalagem: {del.packagingType} ({del.volumesCount} vol.)</span>
                      <span>Peso Total: <strong className="text-slate-200">{del.totalWeightKg} kg</strong></span>
                    </div>

                    {del.status === 'ENTREGUE' && (
                      <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 text-[11px] text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          Entregue a <strong>{del.recipientName}</strong> · Assinatura/PIN:{' '}
                          <span className="font-mono">{del.receiverSignatureCode}</span>
                          {del.deliveredAt ? ` em ${formatDateTimeDMY(del.deliveredAt)}` : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {del.status === 'EM_PACKING' && (
                      <button
                        type="button"
                        onClick={() => openPackModal(del)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition cursor-pointer"
                      >
                        <Box className="h-3.5 w-3.5" />
                        Concluir Packing
                      </button>
                    )}
                    {(del.status === 'PRONTO_EXPEDICAO' || del.status === 'EM_PACKING') && (
                      <button
                        type="button"
                        onClick={() => openConfirmDeliveryModal(del)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition cursor-pointer"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Confirmar Entrega (Assinatura)
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ========================================================================
          SUB-VISTA 4: DEVOLUÇÕES & LOGÍSTICA REVERSA (RMA)
          ======================================================================== */}
      {activeView === 'devolucoes' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Formulário Registo Devolução */}
          <form
            onSubmit={handleCreateReturn}
            className="xl:col-span-5 rounded-2xl border border-[#223042] bg-[#101722] p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-cyan-400" />
              <h3 className="text-sm font-bold text-white">Registar Devolução / Logística Reversa</h3>
            </div>
            <p className="text-xs text-slate-400">
              Reintegração em stock disponível exige validação Poka-Yoke da matriz de segregação
              física; artigos suspeitos ou avariados seguem para Quarentena (Z-QUA) ou Descarte.
            </p>

            {returnError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                {returnError}
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-300">Artigo (SKU)</label>
              <select
                value={returnForm.productId}
                onChange={(e) => {
                  const pid = Number(e.target.value);
                  const prod = prodMap.get(pid);
                  setReturnForm((prev) => ({
                    ...prev,
                    productId: pid,
                    uomCode: prod?.baseUom || 'UN',
                  }));
                }}
                className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-xs text-white"
              >
                {(foundation?.products ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">Quantidade</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={returnForm.qty}
                  onChange={(e) => setReturnForm((prev) => ({ ...prev, qty: e.target.value }))}
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">Unidade (UOM)</label>
                <select
                  value={returnForm.uomCode}
                  onChange={(e) => setReturnForm((prev) => ({ ...prev, uomCode: e.target.value }))}
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-xs text-white"
                >
                  {(() => {
                    const p = prodMap.get(returnForm.productId);
                    const opts = p
                      ? Array.from(new Set([p.baseUom, ...p.uoms.map((u) => u.uomCode)]))
                      : ['UN'];
                    return opts.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ));
                  })()}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">Motivo</label>
                <select
                  value={returnForm.reason}
                  onChange={(e) => setReturnForm((prev) => ({ ...prev, reason: e.target.value }))}
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-xs text-white"
                >
                  <option value="SOBRA_OFICINA">Sobra de Oficina / OT</option>
                  <option value="ERRO_SEPARACAO">Erro de Separação</option>
                  <option value="DEFEITO_FABRICO">Defeito de Fabrico</option>
                  <option value="AVARIA">Avaria em Transporte</option>
                  <option value="TROCA">Troca / Incompatibilidade</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">Condição Física</label>
                <select
                  value={returnForm.condition}
                  onChange={(e) =>
                    setReturnForm((prev) => ({ ...prev, condition: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-xs text-white"
                >
                  <option value="INTACTO">Intacto / Selado</option>
                  <option value="INSPECIONAR">Exige Inspecção</option>
                  <option value="DANIFICADO">Danificado</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-300">Destino / Disposição</label>
              <select
                value={returnForm.disposition}
                onChange={(e) =>
                  setReturnForm((prev) => ({
                    ...prev,
                    disposition: e.target.value as typeof returnForm.disposition,
                  }))
                }
                className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-xs text-white"
              >
                <option value="REINTEGRAR_STOCK">Reintegrar em Stock Disponível (Poka-Yoke)</option>
                <option value="QUARENTENA">Encaminhar para Quarentena (Z-QUA)</option>
                <option value="DESCARTE">Descarte / Abate Controlado</option>
              </select>
            </div>

            {returnForm.disposition === 'REINTEGRAR_STOCK' && (
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">
                  Localização de Destino (Opcional — Automático se vazio)
                </label>
                <select
                  value={returnForm.targetLocationId}
                  onChange={(e) =>
                    setReturnForm((prev) => ({
                      ...prev,
                      targetLocationId: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-xs text-white"
                >
                  <option value={0}>Automático (Compatível com Classe do Artigo)</option>
                  {(foundation?.locations ?? [])
                    .filter((l) => l.status === 'ATIVA' || l.status === 'ACTIVA')
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.code} — {l.name} ({l.compatibilityClassCode || 'GERAL'})
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-300">Observações</label>
              <textarea
                rows={2}
                value={returnForm.notes}
                onChange={(e) => setReturnForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Ex: Peça sobrante da OT-CMMS-2026-104 com embalagem intacta..."
                className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={busyAction}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Processar Devolução (RMA)
            </button>
          </form>

          {/* Histórico de Devoluções */}
          <div className="xl:col-span-7 rounded-2xl border border-[#223042] bg-[#101722] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E2A3A] flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Histórico de Devoluções Processadas ({(stage4?.returns ?? []).length})
              </h3>
            </div>
            {(stage4?.returns ?? []).length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Ainda não foram registadas devoluções de oficina ou departamentos.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#0C121B] border-b border-[#1E2A3A] text-[10px] uppercase text-slate-400">
                    <tr>
                      <th className="px-3 py-2">RMA</th>
                      <th className="px-3 py-2">Artigo</th>
                      <th className="px-3 py-2 text-right">Qtd Base</th>
                      <th className="px-3 py-2">Motivo</th>
                      <th className="px-3 py-2">Destino</th>
                      <th className="px-3 py-2">Posição</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1A2433]">
                    {(stage4?.returns ?? []).map((ret) => {
                      const prod = prodMap.get(ret.productId);
                      const loc = ret.targetLocationId ? locMap.get(ret.targetLocationId) : null;
                      return (
                        <tr key={ret.id} className="text-slate-200">
                          <td className="px-3 py-2.5 font-mono font-bold text-white">
                            <div>{ret.returnNumber}</div>
                            <div className="text-[10px] text-slate-500 font-normal">
                              {formatDateTimeDMY(ret.createdAt)}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="font-mono text-cyan-300">
                              {prod?.sku || `#${ret.productId}`}
                            </span>
                            <div className="text-[11px] text-slate-400">{prod?.name}</div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold">
                            {ret.quantityBase} {prod?.baseUom || ret.uomCode}
                          </td>
                          <td className="px-3 py-2.5 text-[11px] text-slate-300">
                            <div>{ret.reason}</div>
                            <div className="text-[10px] text-slate-500">{ret.condition}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                                DISPOSITION_BADGE[ret.disposition] || DISPOSITION_BADGE.QUARENTENA
                              }`}
                            >
                              {ret.disposition}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs text-cyan-300">
                            {loc?.code || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL: NOVA REQUISIÇÃO MULTI-DEPARTAMENTO / OFICINA VOR
          ======================================================================== */}
      {showNewReqModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#2A394D] bg-[#0F1621] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E2A3A] pb-3">
              <h3 className="text-sm font-bold text-white">
                Nova Requisição de Armazém (Oficina / Departamentos)
              </h3>
              <button
                type="button"
                onClick={() => setShowNewReqModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRequisition} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">Tipo</label>
                  <select
                    value={newReq.reqType}
                    onChange={(e) =>
                      setNewReq((prev) => ({
                        ...prev,
                        reqType: e.target.value as typeof newReq.reqType,
                      }))
                    }
                    className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                  >
                    <option value="OFICINA_OT">Oficina / Ordem Trabalho</option>
                    <option value="ENTREGA_INTERNA">Entrega Interna Dept.</option>
                    <option value="EXPEDICAO_EXTERNA">Expedição Externa</option>
                    <option value="TRANSFERENCIA">Transferência</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">Prioridade</label>
                  <select
                    value={newReq.priority}
                    onChange={(e) =>
                      setNewReq((prev) => ({
                        ...prev,
                        priority: e.target.value as typeof newReq.priority,
                      }))
                    }
                    className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                  >
                    <option value="VOR_URGENTE">🔥 VOR URGENTE (Viatura Parada)</option>
                    <option value="ALTA">ALTA</option>
                    <option value="NORMAL">NORMAL</option>
                    <option value="BAIXA">BAIXA</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">Departamento</label>
                  <select
                    value={newReq.department}
                    onChange={(e) =>
                      setNewReq((prev) => ({ ...prev, department: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                  >
                    <option value="OFICINA">OFICINA</option>
                    <option value="RH">RH</option>
                    <option value="ADMINISTRACAO">ADMINISTRACAO</option>
                    <option value="GRAFICA">GRAFICA</option>
                    <option value="MANUTENCAO_GERAL">MANUTENCAO_GERAL</option>
                    <option value="OPERACOES">OPERACOES</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">Centro de Custo</label>
                  <select
                    value={newReq.costCenterId}
                    onChange={(e) =>
                      setNewReq((prev) => ({ ...prev, costCenterId: Number(e.target.value) }))
                    }
                    className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                  >
                    {(foundation?.costCenters ?? []).map((cc) => (
                      <option key={cc.id} value={cc.id}>
                        {cc.code} — {cc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">Ordem de Trabalho (OT)</label>
                  <input
                    type="text"
                    value={newReq.workOrderId}
                    onChange={(e) =>
                      setNewReq((prev) => ({ ...prev, workOrderId: e.target.value }))
                    }
                    placeholder="Ex: OT-CMMS-2026-109"
                    className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">Matrícula Viatura</label>
                  <input
                    type="text"
                    value={newReq.vehiclePlate}
                    onChange={(e) =>
                      setNewReq((prev) => ({ ...prev, vehiclePlate: e.target.value }))
                    }
                    placeholder="Ex: 78-ZM-12"
                    className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">Solicitante</label>
                  <input
                    type="text"
                    value={newReq.requesterName}
                    onChange={(e) =>
                      setNewReq((prev) => ({ ...prev, requesterName: e.target.value }))
                    }
                    placeholder="Nome do requisitante"
                    className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-300">Destinatário / Recebedor</label>
                  <input
                    type="text"
                    value={newReq.recipientName}
                    onChange={(e) =>
                      setNewReq((prev) => ({ ...prev, recipientName: e.target.value }))
                    }
                    placeholder="Ex: Chefe de Baía / Secretariado"
                    className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                  />
                </div>
              </div>

              {/* Artigos */}
              <div className="space-y-2 rounded-xl border border-[#223042] bg-[#0C121B] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200">Artigos Solicitados</span>
                  <button
                    type="button"
                    onClick={() => {
                      const first = foundation?.products[0];
                      setNewReqLines((prev) => [
                        ...prev,
                        {
                          productId: first?.id || 0,
                          qty: '1',
                          uomCode: first?.baseUom || 'UN',
                        },
                      ]);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Adicionar Linha
                  </button>
                </div>

                {newReqLines.map((line, idx) => {
                  const prod = prodMap.get(line.productId);
                  const uomOptions = prod
                    ? Array.from(new Set([prod.baseUom, ...prod.uoms.map((u) => u.uomCode)]))
                    : ['UN'];
                  return (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        value={line.productId}
                        onChange={(e) => {
                          const pid = Number(e.target.value);
                          const p = prodMap.get(pid);
                          setNewReqLines((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, productId: pid, uomCode: p?.baseUom || 'UN' }
                                : item
                            )
                          );
                        }}
                        className="col-span-6 rounded-lg border border-[#2A394D] bg-[#101824] px-2.5 py-1.5 text-white"
                      >
                        {(foundation?.products ?? []).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        value={line.qty}
                        onChange={(e) =>
                          setNewReqLines((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, qty: e.target.value } : item
                            )
                          )
                        }
                        className="col-span-2 rounded-lg border border-[#2A394D] bg-[#101824] px-2.5 py-1.5 text-white"
                      />
                      <select
                        value={line.uomCode}
                        onChange={(e) =>
                          setNewReqLines((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, uomCode: e.target.value } : item
                            )
                          )
                        }
                        className="col-span-3 rounded-lg border border-[#2A394D] bg-[#101824] px-2 py-1.5 text-white"
                      >
                        {uomOptions.map((code) => (
                          <option key={code} value={code}>
                            {code}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={newReqLines.length <= 1}
                        onClick={() =>
                          setNewReqLines((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-1 flex justify-center text-slate-400 hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Observações</label>
                <input
                  type="text"
                  value={newReq.notes}
                  onChange={(e) => setNewReq((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Contexto operacional ou urgência..."
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewReqModal(false)}
                  className="rounded-xl border border-[#2A394D] px-4 py-2 font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="rounded-xl bg-cyan-500 px-5 py-2 font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                >
                  Criar Requisição
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL: CONFIRMAR PICKING (POKA-YOKE CHECK-DIGIT + SHORT-PICK)
          ======================================================================== */}
      {activePickTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-cyan-500/40 bg-[#0F1621] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E2A3A] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Confirmar Picking — {activePickTask.taskNumber}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Posição:{' '}
                  <strong className="font-mono text-cyan-300">
                    {locMap.get(activePickTask.locationId)?.code}
                  </strong>{' '}
                  {activePickTask.clusterSlot && `· Colocar no ${activePickTask.clusterSlot}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePickTask(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {pickError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                {pickError}
              </div>
            )}

            <form onSubmit={handleCompletePick} className="space-y-3 text-xs">
              <div className="rounded-xl border border-[#223042] bg-[#0C121B] p-3 space-y-1">
                <div className="text-slate-400">Artigo a separar:</div>
                <div className="font-bold text-white">
                  {prodMap.get(activePickTask.productId)?.sku} —{' '}
                  {prodMap.get(activePickTask.productId)?.name}
                </div>
                <div className="text-slate-400">
                  Quantidade planeada:{' '}
                  <strong className="font-mono text-cyan-300">
                    {activePickTask.qtyToPickBase} {activePickTask.uomCode}
                  </strong>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-300">
                  Dígito Verificador da Posição (Poka-Yoke Obrigatório)
                </label>
                <input
                  type="text"
                  required
                  value={pickCheckDigit}
                  onChange={(e) => setPickCheckDigit(e.target.value)}
                  placeholder={`Ex: ${locMap.get(activePickTask.locationId)?.checkDigit || 'DV'}`}
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 font-mono uppercase text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-300">
                  Quantidade Efectivamente Separada ({activePickTask.uomCode})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max={activePickTask.qtyToPickBase}
                  required
                  value={pickQtyInput}
                  onChange={(e) => setPickQtyInput(e.target.value)}
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 font-mono text-white"
                />
              </div>

              {Number(pickQtyInput) < activePickTask.qtyToPickBase && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] text-amber-200">
                  <strong>Short-Pick Detectado:</strong> Ao confirmar menos do que o planeado, o
                  sistema regista ruptura e dispara automaticamente uma{' '}
                  <strong>Contagem Cíclica</strong> para auditar esta posição.
                </div>
              )}

              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Observações (Opcional)</label>
                <input
                  type="text"
                  value={pickNotes}
                  onChange={(e) => setPickNotes(e.target.value)}
                  placeholder="Nota operacional ou justificação de ruptura..."
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActivePickTask(null)}
                  className="rounded-xl border border-[#2A394D] px-4 py-2 font-semibold text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="rounded-xl bg-cyan-500 px-5 py-2 font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                >
                  Validar & Baixar Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL: CONCLUIR PACKING
          ======================================================================== */}
      {packingDelivery && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[#0F1621] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E2A3A] pb-3">
              <h3 className="text-sm font-bold text-white">
                Concluir Packing — {packingDelivery.deliveryNumber}
              </h3>
              <button
                type="button"
                onClick={() => setPackingDelivery(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {packError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                {packError}
              </div>
            )}

            <form onSubmit={handleCompletePack} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Tipo de Embalagem</label>
                <select
                  value={packForm.packagingType}
                  onChange={(e) =>
                    setPackForm((prev) => ({ ...prev, packagingType: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                >
                  <option value="CAIXA_TECNICA_OFICINA">Caixa Técnica de Oficina</option>
                  <option value="CAIXA_PADRAO">Caixa Cartão Padrão</option>
                  <option value="PALETE_ESTIRADA">Palete Estirada</option>
                  <option value="CONTENCAO_QUIMICA">Embalagem Contenção Química</option>
                  <option value="KIT_ESCRITORIO">Kit Administrativo</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Número de Volumes</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={packForm.volumesCount}
                  onChange={(e) =>
                    setPackForm((prev) => ({ ...prev, volumesCount: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 font-mono text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Notas de Embalagem</label>
                <input
                  type="text"
                  value={packForm.notes}
                  onChange={(e) => setPackForm((prev) => ({ ...prev, notes: e.target.value }))}
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPackingDelivery(null)}
                  className="rounded-xl border border-[#2A394D] px-4 py-2 font-semibold text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="rounded-xl bg-amber-500 px-5 py-2 font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
                >
                  Concluir Packing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================
          MODAL: CONFIRMAR ENTREGA / EXPEDIÇÃO (ASSINATURA DIGITAL)
          ======================================================================== */}
      {confirmingDelivery && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-emerald-500/40 bg-[#0F1621] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E2A3A] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Confirmar Entrega — {confirmingDelivery.deliveryNumber}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Imputação de custo ao departamento{' '}
                  <strong className="text-emerald-300">{confirmingDelivery.department}</strong>
                  {confirmingDelivery.workOrderId ? ` / OT ${confirmingDelivery.workOrderId}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmingDelivery(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {confirmDelError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                {confirmDelError}
              </div>
            )}

            <form onSubmit={handleConfirmDelivery} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Nome do Recebedor</label>
                <input
                  type="text"
                  required
                  value={confirmDelForm.recipientName}
                  onChange={(e) =>
                    setConfirmDelForm((prev) => ({ ...prev, recipientName: e.target.value }))
                  }
                  placeholder="Ex: Carlos Pires / Secretariado RH"
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">
                  Código / PIN de Assinatura Digital
                </label>
                <input
                  type="text"
                  required
                  value={confirmDelForm.receiverSignatureCode}
                  onChange={(e) =>
                    setConfirmDelForm((prev) => ({
                      ...prev,
                      receiverSignatureCode: e.target.value,
                    }))
                  }
                  placeholder="Ex: PIN-4821 ou ASS-CPIRES"
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 font-mono uppercase text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Observações de Entrega</label>
                <input
                  type="text"
                  value={confirmDelForm.notes}
                  onChange={(e) =>
                    setConfirmDelForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Recebido conforme guia..."
                  className="w-full rounded-lg border border-[#2A394D] bg-[#0C121B] px-3 py-2 text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmingDelivery(null)}
                  className="rounded-xl border border-[#2A394D] px-4 py-2 font-semibold text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="rounded-xl bg-emerald-500 px-5 py-2 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                >
                  Selar Entrega & Imputar Custo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
