import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PackageCheck,
  Plus,
  RefreshCw,
  Send,
  ShoppingCart,
  Trash2,
  X,
  XCircle,
  LogIn,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../../../services/firebase';
import { signInWithGoogle } from '../../../lib/firebase';
import {
  wmsApiClient,
  type WmsFoundationSnapshot,
  type WmsPurchaseRequestDto,
  type WmsPurchaseRequestStatus,
} from '../../../services/wms/wmsApiClient';

export type ProcurementDepartment = 'OFICINA' | 'FROTA' | 'RH' | 'OPERACOES' | 'ARMAZEM';

const DEPARTMENT_LABELS: Record<string, string> = {
  OFICINA: 'Oficina / CMMS',
  FROTA: 'Frota',
  RH: 'Recursos Humanos',
  OPERACOES: 'Operações & Tráfego',
  ARMAZEM: 'Armazém / WMS',
  ADMINISTRACAO: 'Administração',
  GRAFICA: 'Gráfica',
};

const PRIORITY_LABELS: Record<string, { label: string; cls: string }> = {
  VOR_URGENTE: { label: 'VOR Urgente', cls: 'text-rose-300 bg-rose-500/15 border-rose-500/35' },
  ALTA: { label: 'Alta', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/35' },
  NORMAL: { label: 'Normal', cls: 'text-slate-300 bg-slate-700/40 border-slate-600/50' },
  BAIXA: { label: 'Baixa', cls: 'text-slate-400 bg-slate-800/60 border-slate-700' },
};

const TIMELINE_STEPS: Array<{ key: string; label: string }> = [
  { key: 'SOLICITADO', label: 'Solicitado' },
  { key: 'EM_ANALISE_COMERCIAL', label: 'Análise Comercial' },
  { key: 'PAGO_E_FACTURADO', label: 'Pago & Facturado' },
  { key: 'AGUARDANDO_CHEGADA', label: 'Enviado ao Armazém' },
  { key: 'RECEBIDO_NO_ARMAZEM', label: 'Chegou ao Armazém' },
  { key: 'ENTREGUE_AO_SOLICITANTE', label: 'Entregue' },
];

export function getStatusStepIndex(status: WmsPurchaseRequestStatus): number {
  switch (status) {
    case 'SOLICITADO':
      return 0;
    case 'EM_ANALISE_COMERCIAL':
      return 1;
    case 'PAGO_E_FACTURADO':
      return 2;
    case 'AGUARDANDO_CHEGADA':
      return 3;
    case 'RECEBIDO_NO_ARMAZEM':
      return 4;
    case 'ENTREGUE_AO_SOLICITANTE':
      return 5;
    case 'REJEITADO':
      return -1;
    default:
      return 0;
  }
}

export function formatAoa(value: number): string {
  return `${Math.round(value || 0).toLocaleString('pt-AO')} Kz`;
}

export function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-AO', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/* ============================================================================
   COMPONENTE VISUAL PARTILHADO: LINHA TEMPORAL DE 6 ETAPAS
   ============================================================================ */
export const PurchaseStatusTimeline: React.FC<{
  request: WmsPurchaseRequestDto;
  compact?: boolean;
}> = ({ request, compact = false }) => {
  const activeIdx = getStatusStepIndex(request.status);

  if (request.status === 'REJEITADO') {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
        <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
        <span className="font-bold">Pedido Não Aprovado pelo Comercial</span>
        {request.commercialNotes && (
          <span className="text-rose-300/90">· {request.commercialNotes}</span>
        )}
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto pb-1">
      <div className="flex min-w-[540px] items-start justify-between gap-1">
        {TIMELINE_STEPS.map((step, idx) => {
          const isCompleted = idx < activeIdx || (idx === 5 && activeIdx === 5);
          const isCurrent = idx === activeIdx && activeIdx !== 5;
          const isArrivedHighlight = idx === 4 && activeIdx === 4;

          const circleClass = isCompleted
            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
            : isArrivedHighlight
            ? 'bg-emerald-500 text-slate-950 border-emerald-400 ring-4 ring-emerald-500/25'
            : isCurrent
            ? 'bg-cyan-400 text-slate-950 border-cyan-300 ring-4 ring-cyan-500/25'
            : 'bg-[#0E141C] text-slate-500 border-[#263344]';

          const lineClass = idx < activeIdx ? 'bg-emerald-500' : 'bg-[#223042]';

          let subHint = '';
          if (idx === 0) subHint = formatShortDate(request.createdAt);
          if (idx === 2 && request.invoiceNumber) subHint = request.invoiceNumber;
          if (idx === 3 && request.linkedReceiptNumber) subHint = request.linkedReceiptNumber;
          if (idx === 4 && request.receivedAtWarehouseAt)
            subHint = formatShortDate(request.receivedAtWarehouseAt);
          if (idx === 5 && request.deliveredToRequesterAt)
            subHint = formatShortDate(request.deliveredToRequesterAt);

          return (
            <div key={step.key} className="flex flex-1 flex-col items-center relative">
              <div className="flex w-full items-center">
                {idx > 0 && (
                  <div
                    className={`h-0.5 flex-1 ${idx <= activeIdx ? 'bg-emerald-500' : 'bg-[#223042]'}`}
                  />
                )}
                <div
                  className={`z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-black transition-all ${circleClass}`}
                >
                  {isCompleted ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
                </div>
                {idx < TIMELINE_STEPS.length - 1 && <div className={`h-0.5 flex-1 ${lineClass}`} />}
              </div>
              <span
                className={`mt-1.5 text-center leading-tight ${
                  compact ? 'text-[10px]' : 'text-[11px]'
                } ${
                  isArrivedHighlight
                    ? 'font-bold text-emerald-300'
                    : isCurrent
                    ? 'font-bold text-cyan-300'
                    : isCompleted
                    ? 'font-medium text-emerald-400/90'
                    : 'text-slate-500'
                }`}
              >
                {step.label}
              </span>
              {!compact && subHint && (
                <span className="mt-0.5 max-w-[120px] truncate text-center font-mono text-[10px] text-slate-400">
                  {subHint}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
   BARRA DEPARTAMENTAL EMBUTIDA (OFICINA, FROTA, RH, OPERAÇÕES, ARMAZÉM)
   ============================================================================ */
interface DraftLine {
  productId: string;
  itemDescription: string;
  uomCode: string;
  requestedQty: number;
  unitPriceAoa: number;
}

export interface DepartmentPurchaseBarProps {
  department: ProcurementDepartment;
  defaultVehiclePlate?: string;
  defaultWorkOrderId?: string;
  showToast?: (msg: string) => void;
  onOpenCommercial?: () => void;
}

export const DepartmentPurchaseBar: React.FC<DepartmentPurchaseBarProps> = ({
  department,
  defaultVehiclePlate = '',
  defaultWorkOrderId = '',
  showToast = (_msg: string) => {},
  onOpenCommercial,
}) => {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [requests, setRequests] = useState<WmsPurchaseRequestDto[]>([]);
  const [foundation, setFoundation] = useState<WmsFoundationSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  const [priority, setPriority] = useState<'VOR_URGENTE' | 'ALTA' | 'NORMAL' | 'BAIXA'>(
    department === 'OFICINA' ? 'VOR_URGENTE' : 'NORMAL'
  );
  const [vehiclePlate, setVehiclePlate] = useState(defaultVehiclePlate);
  const [workOrderId, setWorkOrderId] = useState(defaultWorkOrderId);
  const [justification, setJustification] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([
    { productId: '', itemDescription: '', uomCode: 'UN', requestedQty: 1, unitPriceAoa: 0 },
  ]);

  useEffect(() => {
    if (!modalOpen) {
      setVehiclePlate(defaultVehiclePlate);
      setWorkOrderId(defaultWorkOrderId);
    }
  }, [defaultVehiclePlate, defaultWorkOrderId, modalOpen]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsub();
  }, []);

  const loadData = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const snap = await wmsApiClient.getPurchaseRequests(department);
      setRequests(snap.requests);
    } catch (err) {
      console.debug('DepartmentPurchaseBar load skipped:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    loadData();
    const handler = () => {
      loadData();
    };
    window.addEventListener('nexxus:procurement-updated', handler);
    return () => window.removeEventListener('nexxus:procurement-updated', handler);
  }, [user, department]);

  const openNewModal = async () => {
    if (!auth.currentUser) {
      try {
        await signInWithGoogle();
      } catch (err: any) {
        showToast(
          err?.message ||
            'Inicie sessão Google para emitir pedidos de compra ao Comercial e Armazém.'
        );
        return;
      }
    }
    setVehiclePlate(defaultVehiclePlate);
    setWorkOrderId(defaultWorkOrderId);
    setModalOpen(true);
    if (!foundation) {
      try {
        const f = await wmsApiClient.getFoundation();
        setFoundation(f);
      } catch {}
    }
  };

  const arrivedRequests = useMemo(
    () => requests.filter((r) => r.status === 'RECEBIDO_NO_ARMAZEM'),
    [requests]
  );

  const openRequests = useMemo(
    () =>
      requests.filter(
        (r) => !['ENTREGUE_AO_SOLICITANTE', 'REJEITADO'].includes(r.status)
      ),
    [requests]
  );

  const handleProductPick = (index: number, prodIdStr: string) => {
    const next = [...lines];
    const prod = foundation?.products.find((p) => String(p.id) === prodIdStr);
    if (prod) {
      next[index] = {
        ...next[index],
        productId: prodIdStr,
        itemDescription: prod.name,
        uomCode: prod.baseUom || 'UN',
        unitPriceAoa: prod.averageUnitCostAoa || 0,
      };
    } else {
      next[index] = { ...next[index], productId: '' };
    }
    setLines(next);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLines = lines.filter(
      (l) => l.itemDescription.trim().length > 0 && Number(l.requestedQty) > 0
    );
    if (validLines.length === 0) {
      showToast('Adicione pelo menos um artigo com descrição e quantidade válida.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await wmsApiClient.createPurchaseRequest({
        department,
        priority,
        vehiclePlate: vehiclePlate.trim() || undefined,
        workOrderId: workOrderId.trim() || undefined,
        justification:
          justification.trim() || `Requisição emitida por ${DEPARTMENT_LABELS[department]}`,
        lines: validLines.map((l) => ({
          productId: l.productId ? Number(l.productId) : null,
          itemDescription: l.itemDescription.trim(),
          uomCode: l.uomCode.trim().toUpperCase() || 'UN',
          requestedQty: Number(l.requestedQty),
          unitPriceAoa: Number(l.unitPriceAoa) || 0,
        })),
      });

      showToast(`Pedido ${res.request.prNumber} enviado ao Comercial para aprovação e pagamento!`);
      setModalOpen(false);
      setJustification('');
      setLines([
        { productId: '', itemDescription: '', uomCode: 'UN', requestedQty: 1, unitPriceAoa: 0 },
      ]);
      setExpanded(true);
      await loadData();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao submeter pedido de compra.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelivery = async (pr: WmsPurchaseRequestDto) => {
    setConfirmingId(pr.id);
    try {
      await wmsApiClient.deliverPurchaseRequest(pr.id, {
        deliveredToName: user?.displayName || pr.requesterName,
      });
      showToast(
        `Levantamento do pedido ${pr.prNumber} confirmado por ${DEPARTMENT_LABELS[department]}!`
      );
      await loadData();
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível confirmar a entrega.');
    } finally {
      setConfirmingId(null);
    }
  };

  const deptLabel = DEPARTMENT_LABELS[department] || department;

  return (
    <div className="rounded-xl border border-[#243242] bg-[#101720] shadow-md overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/15 text-cyan-300">
            <ShoppingCart className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-white">
                Pedidos de Compra &amp; Requisições — {deptLabel}
              </h3>
              {arrivedRequests.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                  <PackageCheck className="h-3.5 w-3.5" />
                  {arrivedRequests.length}{' '}
                  {arrivedRequests.length === 1
                    ? 'encomenda chegou ao Armazém!'
                    : 'encomendas chegaram ao Armazém!'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {user ? (
                <>
                  {openRequests.length} em curso · {requests.length} total · Fluxo integrado Comercial → Pagamento → Armazém
                </>
              ) : (
                'Inicie sessão Google para emitir pedidos de compra ao Comercial e acompanhar a chegada no Armazém.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenCommercial && (
            <button
              type="button"
              onClick={onOpenCommercial}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer"
            >
              Ver no Comercial <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
          {user && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A394C] bg-[#16202D] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-[#1E2C3E] transition cursor-pointer"
            >
              {expanded ? (
                <>
                  Ocultar Acompanhamento <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Acompanhar ({requests.length}) <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer"
          >
            {user ? <Plus className="h-3.5 w-3.5 stroke-[2.5]" /> : <LogIn className="h-3.5 w-3.5" />}
            Novo Pedido de Compra
          </button>
        </div>
      </div>

      {/* Faixa de chegada confirmada */}
      {arrivedRequests.length > 0 && !expanded && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              <strong className="text-emerald-300">Chegada confirmada no Armazém:</strong>{' '}
              {arrivedRequests.map((r) => `${r.prNumber} (Factura ${r.invoiceNumber})`).join(', ')} — pronto para levantamento.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="font-bold text-emerald-300 underline hover:text-white cursor-pointer"
          >
            Ver detalhes e confirmar entrega
          </button>
        </div>
      )}

      {/* Lista expansível com linha temporal de 6 etapas */}
      {expanded && user && (
        <div className="border-t border-[#1E2A38] bg-[#0D131B] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">
              Acompanhamento visual em tempo real ({requests.length} pedidos de {deptLabel})
            </span>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>

          {requests.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#263445] bg-[#101720] p-6 text-center text-xs text-slate-400">
              Ainda não existem pedidos de compra registados por {deptLabel}. Clique em{' '}
              <strong className="text-white">Novo Pedido de Compra</strong> para enviar uma requisição ao Comercial.
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((pr) => {
                const prio = PRIORITY_LABELS[pr.priority] || PRIORITY_LABELS.NORMAL;
                return (
                  <div
                    key={pr.id}
                    className={`rounded-xl border bg-[#121A24] p-4 transition-colors ${
                      pr.status === 'RECEBIDO_NO_ARMAZEM'
                        ? 'border-emerald-500/45 ring-1 ring-emerald-500/20'
                        : 'border-[#223042]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#1D2938]">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-black text-white">
                            {pr.prNumber}
                          </span>
                          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${prio.cls}`}>
                            {prio.label}
                          </span>
                          {pr.invoiceNumber && (
                            <span className="text-xs font-semibold text-cyan-300">
                              · Factura <span className="font-mono">{pr.invoiceNumber}</span>
                            </span>
                          )}
                          {pr.vehiclePlate && (
                            <span className="text-xs text-slate-300">· Viatura {pr.vehiclePlate}</span>
                          )}
                          {pr.workOrderId && (
                            <span className="text-xs text-slate-300">· OT {pr.workOrderId}</span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          {pr.requesterName} · {formatShortDate(pr.createdAt)}
                          {pr.supplierName ? ` · Fornecedor: ${pr.supplierName}` : ''}
                          {pr.paidAmountAoa > 0
                            ? ` · Pago: ${formatAoa(pr.paidAmountAoa)}`
                            : pr.estimatedTotalAoa > 0
                            ? ` · Est.: ${formatAoa(pr.estimatedTotalAoa)}`
                            : ''}
                        </p>
                      </div>

                      {pr.status === 'RECEBIDO_NO_ARMAZEM' && (
                        <button
                          type="button"
                          onClick={() => handleConfirmDelivery(pr)}
                          disabled={confirmingId === pr.id}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {confirmingId === pr.id
                            ? 'A confirmar...'
                            : 'Confirmar Levantamento / Entrega'}
                        </button>
                      )}
                    </div>

                    <div className="py-3">
                      <PurchaseStatusTimeline request={pr} compact />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1D2938] text-xs text-slate-300">
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {pr.lines.map((ln) => (
                          <span key={ln.id}>
                            <strong className="text-white">
                              {ln.requestedQty} {ln.uomCode}
                            </strong>{' '}
                            {ln.itemDescription}
                          </span>
                        ))}
                      </div>
                      {pr.receivedBy && (
                        <span className="text-[11px] font-semibold text-emerald-400">
                          Entrada conferida por {pr.receivedBy}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Novo Pedido de Compra / Requisição */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#263445] bg-[#101720] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1E2A38] px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-white">
                  Novo Pedido de Compra / Requisição ({deptLabel})
                </h3>
                <p className="text-xs text-slate-400">
                  Enviado directamente ao Departamento Comercial para cotação, pagamento com Factura e entrada no Armazém.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1B2635] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Prioridade
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as any)}
                    className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white"
                  >
                    <option value="VOR_URGENTE">VOR Urgente (Viatura/Paragem)</option>
                    <option value="ALTA">Alta</option>
                    <option value="NORMAL">Normal</option>
                    <option value="BAIXA">Baixa</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Matrícula Viatura (opcional)
                  </label>
                  <input
                    type="text"
                    value={vehiclePlate}
                    onChange={(e) => setVehiclePlate(e.target.value)}
                    placeholder="Ex: 42-TX-89"
                    className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Ordem de Trabalho / Ref. (opcional)
                  </label>
                  <input
                    type="text"
                    value={workOrderId}
                    onChange={(e) => setWorkOrderId(e.target.value)}
                    placeholder="Ex: OT-CMMS-2026-112"
                    className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-300">
                    Artigos Solicitados (Catálogo WMS ou Item Livre)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setLines([
                        ...lines,
                        {
                          productId: '',
                          itemDescription: '',
                          uomCode: 'UN',
                          requestedQty: 1,
                          unitPriceAoa: 0,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Adicionar Linha
                  </button>
                </div>

                <div className="space-y-2.5">
                  {lines.map((line, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#233142] bg-[#141D29] p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <select
                          value={line.productId}
                          onChange={(e) => handleProductPick(idx, e.target.value)}
                          className="flex-1 rounded-lg border border-[#2A394C] bg-[#0B1119] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="">
                            — Artigo fora do catálogo (digitar descrição abaixo) —
                          </option>
                          {foundation?.products.map((p) => (
                            <option key={p.id} value={String(p.id)}>
                              [{p.sku}] {p.name} ({p.baseUom} · {formatAoa(p.averageUnitCostAoa)})
                            </option>
                          ))}
                        </select>
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                            className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <input
                          type="text"
                          required
                          value={line.itemDescription}
                          onChange={(e) => {
                            const next = [...lines];
                            next[idx] = { ...next[idx], itemDescription: e.target.value };
                            setLines(next);
                          }}
                          placeholder="Descrição do material, peça ou consumível"
                          className="sm:col-span-6 rounded-lg border border-[#2A394C] bg-[#0B1119] px-2.5 py-1.5 text-xs text-white"
                        />
                        <input
                          type="number"
                          min={0.1}
                          step="any"
                          required
                          value={line.requestedQty}
                          onChange={(e) => {
                            const next = [...lines];
                            next[idx] = { ...next[idx], requestedQty: Number(e.target.value) };
                            setLines(next);
                          }}
                          placeholder="Qtd"
                          className="sm:col-span-2 rounded-lg border border-[#2A394C] bg-[#0B1119] px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                        <input
                          type="text"
                          value={line.uomCode}
                          onChange={(e) => {
                            const next = [...lines];
                            next[idx] = { ...next[idx], uomCode: e.target.value };
                            setLines(next);
                          }}
                          placeholder="UN/CX/L"
                          className="sm:col-span-2 rounded-lg border border-[#2A394C] bg-[#0B1119] px-2.5 py-1.5 text-xs uppercase text-white font-mono"
                        />
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={line.unitPriceAoa}
                          onChange={(e) => {
                            const next = [...lines];
                            next[idx] = { ...next[idx], unitPriceAoa: Number(e.target.value) };
                            setLines(next);
                          }}
                          placeholder="Preço est. Kz"
                          className="sm:col-span-2 rounded-lg border border-[#2A394C] bg-[#0B1119] px-2.5 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Justificação Operacional
                </label>
                <textarea
                  rows={2}
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder="Explique a finalidade da compra para agilizar a aprovação comercial..."
                  className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1E2A38]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#2A394C] px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-[#1B2635] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submitting ? 'A enviar ao Comercial...' : 'Enviar Pedido ao Comercial'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
