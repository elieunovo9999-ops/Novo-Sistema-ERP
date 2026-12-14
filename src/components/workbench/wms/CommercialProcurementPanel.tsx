import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  FileText,
  Filter,
  LogIn,
  PackageCheck,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Truck,
  X,
  XCircle,
  ClipboardCheck,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle } from '../../../lib/firebase';
import {
  wmsApiClient,
  type WmsFoundationSnapshot,
  type WmsPurchaseRequestDto,
} from '../../../services/wms/wmsApiClient';
import { supplierPayablesService } from '../../../services/supplierPayablesService';
import {
  PurchaseStatusTimeline,
  formatAoa,
  formatShortDate,
} from './PurchaseRequestTracker';

const DEPT_OPTIONS = [
  { id: 'TODOS', label: 'Todos os Departamentos' },
  { id: 'OFICINA', label: 'Oficina / CMMS' },
  { id: 'FROTA', label: 'Frota' },
  { id: 'RH', label: 'Recursos Humanos' },
  { id: 'OPERACOES', label: 'Operações' },
  { id: 'ARMAZEM', label: 'Armazém / WMS' },
];

const STATUS_FILTERS = [
  { id: 'TODOS', label: 'Todos os Estados' },
  { id: 'PENDENTES', label: 'A Processar pelo Comercial' },
  { id: 'AGUARDANDO_CHEGADA', label: 'Pagos · Aguardando Armazém' },
  { id: 'RECEBIDO_NO_ARMAZEM', label: 'Chegaram ao Armazém' },
  { id: 'ENTREGUE_AO_SOLICITANTE', label: 'Entregues' },
];

export const CommercialProcurementPanel: React.FC<{
  showToast?: (msg: string) => void;
}> = ({ showToast = (_msg: string) => {} }) => {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [requests, setRequests] = useState<WmsPurchaseRequestDto[]>([]);
  const [foundation, setFoundation] = useState<WmsFoundationSnapshot | null>(null);
  const [loading, setLoading] = useState(false);

  const [deptFilter, setDeptFilter] = useState('TODOS');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [search, setSearch] = useState('');

  const [reviewTarget, setReviewTarget] = useState<WmsPurchaseRequestDto | null>(null);
  const [reviewSupplierId, setReviewSupplierId] = useState('');
  const [reviewSupplierName, setReviewSupplierName] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewLines, setReviewLines] = useState<
    Array<{
      id: number;
      itemDescription: string;
      uomCode: string;
      approvedQty: number;
      unitPriceAoa: number;
    }>
  >([]);

  const [payTarget, setPayTarget] = useState<WmsPurchaseRequestDto | null>(null);
  const [paySupplierId, setPaySupplierId] = useState('');
  const [paySupplierName, setPaySupplierName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<
    'TRANSFERENCIA_BAI' | 'MULTICAIXA_EMPRESA' | 'CHEQUE' | 'NUMERARIO'
  >('TRANSFERENCIA_BAI');
  const [paymentReference, setPaymentReference] = useState('');
  const [paidAmountAoa, setPaidAmountAoa] = useState<number>(0);
  const [payNotes, setPayNotes] = useState('');

  const [rejectTarget, setRejectTarget] = useState<WmsPurchaseRequestDto | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  const loadAll = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const [procSnap, foundSnap] = await Promise.all([
        wmsApiClient.getPurchaseRequests(),
        foundation ? Promise.resolve(foundation) : wmsApiClient.getFoundation(),
      ]);
      setRequests(procSnap.requests);
      if (!foundation) setFoundation(foundSnap);
    } catch (err: any) {
      showToast(err?.message || 'Erro ao carregar pedidos de compra.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    loadAll();
    const onUpdated = () => loadAll();
    window.addEventListener('nexxus:procurement-updated', onUpdated);
    return () => window.removeEventListener('nexxus:procurement-updated', onUpdated);
  }, [user]);

  const metrics = useMemo(() => {
    const pendingCommercial = requests.filter((r) =>
      ['SOLICITADO', 'EM_ANALISE_COMERCIAL'].includes(r.status)
    ).length;
    const awaitingArrival = requests.filter((r) => r.status === 'AGUARDANDO_CHEGADA').length;
    const arrivedWarehouse = requests.filter((r) => r.status === 'RECEBIDO_NO_ARMAZEM').length;
    const totalPaidAoa = requests.reduce((sum, r) => sum + (r.paidAmountAoa || 0), 0);
    return { pendingCommercial, awaitingArrival, arrivedWarehouse, totalPaidAoa };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (deptFilter !== 'TODOS' && r.department !== deptFilter) return false;
      if (
        statusFilter === 'PENDENTES' &&
        !['SOLICITADO', 'EM_ANALISE_COMERCIAL'].includes(r.status)
      ) {
        return false;
      }
      if (statusFilter !== 'TODOS' && statusFilter !== 'PENDENTES' && r.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.prNumber.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q) ||
        r.requesterName.toLowerCase().includes(q) ||
        (r.invoiceNumber || '').toLowerCase().includes(q) ||
        (r.supplierName || '').toLowerCase().includes(q) ||
        (r.vehiclePlate || '').toLowerCase().includes(q) ||
        (r.workOrderId || '').toLowerCase().includes(q) ||
        r.lines.some((l) => l.itemDescription.toLowerCase().includes(q))
      );
    });
  }, [requests, deptFilter, statusFilter, search]);

  const openReview = (pr: WmsPurchaseRequestDto) => {
    setReviewTarget(pr);
    setReviewSupplierId(pr.supplierId ? String(pr.supplierId) : '');
    setReviewSupplierName(pr.supplierName || '');
    setReviewNotes(pr.commercialNotes || '');
    setReviewLines(
      pr.lines.map((l) => ({
        id: l.id,
        itemDescription: l.itemDescription,
        uomCode: l.uomCode,
        approvedQty: l.approvedQty || l.requestedQty,
        unitPriceAoa: l.unitPriceAoa || 0,
      }))
    );
  };

  const openPayModal = (pr: WmsPurchaseRequestDto) => {
    const defaultSup =
      foundation?.suppliers.find((s) => s.id === pr.supplierId) || foundation?.suppliers[0];
    setPayTarget(pr);
    setPaySupplierId(defaultSup ? String(defaultSup.id) : '');
    setPaySupplierName(pr.supplierName || defaultSup?.name || '');
    setInvoiceNumber(
      pr.invoiceNumber || `FT-${new Date().getFullYear()}/${Math.floor(1000 + Math.random() * 8999)}`
    );
    setInvoiceDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod('TRANSFERENCIA_BAI');
    setPaymentReference(`OP-BAI-${Math.floor(100000 + Math.random() * 899999)}`);
    setPaidAmountAoa(pr.estimatedTotalAoa > 0 ? pr.estimatedTotalAoa : 0);
    setPayNotes(pr.commercialNotes || '');
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setBusy(true);
    try {
      await wmsApiClient.reviewPurchaseRequest(reviewTarget.id, {
        supplierId: reviewSupplierId ? Number(reviewSupplierId) : null,
        supplierName: reviewSupplierName.trim() || undefined,
        commercialNotes: reviewNotes.trim(),
        lineUpdates: reviewLines.map((l) => ({
          id: l.id,
          approvedQty: Number(l.approvedQty),
          unitPriceAoa: Number(l.unitPriceAoa),
        })),
      });
      showToast(`Análise e cotação de ${reviewTarget.prNumber} guardadas.`);
      setReviewTarget(null);
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao guardar análise comercial.');
    } finally {
      setBusy(false);
    }
  };

  const handlePayAndSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    if (!invoiceNumber.trim()) {
      showToast('Introduza o número da Factura do Fornecedor.');
      return;
    }

    setBusy(true);
    try {
      const supObj = foundation?.suppliers.find((s) => String(s.id) === paySupplierId);
      const finalSupName = paySupplierName.trim() || supObj?.name || 'Fornecedor Credenciado';
      const amount = Number(paidAmountAoa) > 0 ? Number(paidAmountAoa) : payTarget.estimatedTotalAoa;

      const res = await wmsApiClient.payAndSendPurchaseRequest(payTarget.id, {
        supplierId: paySupplierId ? Number(paySupplierId) : null,
        supplierName: finalSupName,
        invoiceNumber: invoiceNumber.trim(),
        invoiceDate,
        paymentMethod,
        paymentReference: paymentReference.trim(),
        paidAmountAoa: amount,
        commercialNotes: payNotes.trim(),
      });

      // Espelhar automaticamente no módulo financeiro (Contas a Pagar / Liquidação Real)
      try {
        const sourceModule =
          payTarget.department === 'OFICINA'
            ? 'CMMS_OFICINA'
            : payTarget.department === 'FROTA' || payTarget.department === 'OPERACOES'
            ? 'OPERACOES_FROTA'
            : payTarget.department === 'ARMAZEM'
            ? 'ARMAZEM_WMS'
            : 'GERAL';

        if (amount > 0) {
          const payable = await supplierPayablesService.registerPayable({
            supplierId: supObj ? `sup-wms-${supObj.id}` : `sup-pr-${payTarget.id}`,
            supplierName: finalSupName,
            supplierTaxId: supObj?.taxId || '5400000000',
            invoiceNumber: invoiceNumber.trim(),
            sourceModule,
            warehouseMovementId: res.receipt.receiptNumber,
            totalAmountAoa: amount,
            paymentTermsDays: 0,
            notes: `Compra ${payTarget.prNumber} (${payTarget.department}) enviada ao Armazém (${res.receipt.receiptNumber}).`,
          });

          await supplierPayablesService.registerPartialPayment({
            payableId: payable.id,
            amountAoa: amount,
            bankOperationNumber: paymentReference.trim() || `COM-${payTarget.prNumber}`,
            method: paymentMethod,
            registeredBy: user?.displayName || 'Departamento Comercial',
          });
        }
      } catch (finErr) {
        console.debug('Sync supplierPayables notice:', finErr);
      }

      showToast(
        `Pagamento liquidado (${invoiceNumber.trim()}) e Ordem ${res.receipt.receiptNumber} enviada ao Armazém!`
      );
      setPayTarget(null);
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível processar o pagamento.');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusy(true);
    try {
      await wmsApiClient.rejectPurchaseRequest(
        rejectTarget.id,
        rejectReason.trim() || 'Pedido não aprovado pelo Comercial.'
      );
      showToast(`Pedido ${rejectTarget.prNumber} recusado.`);
      setRejectTarget(null);
      setRejectReason('');
      await loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Erro ao recusar pedido.');
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="rounded-2xl border border-[#26333F] bg-[#131C24] p-10 text-center space-y-3">
        <ShoppingBag className="mx-auto h-10 w-10 text-cyan-400" />
        <h3 className="text-lg font-bold text-white">
          Central Comercial de Compras &amp; Requisições
        </h3>
        <p className="mx-auto max-w-md text-xs text-slate-400">
          Inicie sessão com a sua conta Google para receber pedidos da Oficina, Frota, RH, Operações e Armazém, processar pagamentos com Factura e despachar ordens de entrada para o Armazém.
        </p>
        <button
          type="button"
          onClick={() => {
            signInWithGoogle().catch((err: any) => {
              showToast(err?.message || 'Não foi possível ligar a Conta Google.');
            });
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 px-5 py-2.5 text-xs font-bold text-slate-950 cursor-pointer"
        >
          <LogIn className="h-4 w-4" /> Entrar com Conta Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#22303D] pb-4">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-emerald-400" />
              <span>Central Comercial de Compras &amp; Requisições Interdepartamentais</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Receba pedidos de todos os departamentos, efectue o pagamento com Factura e envie a requisição directamente para entrada no Armazém.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A394C] bg-[#182430] hover:bg-[#213040] px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-cyan-400 ${loading ? 'animate-spin' : ''}`} />
            Actualizar Lista
          </button>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 font-mono">
          <div className="rounded-xl border border-[#243242] bg-[#101720] p-3.5">
            <p className="text-[11px] text-slate-400">A Processar pelo Comercial</p>
            <p className="mt-1 text-2xl font-black text-amber-300">{metrics.pendingCommercial}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">Aguardando cotação ou pagamento</p>
          </div>
          <div className="rounded-xl border border-[#243242] bg-[#101720] p-3.5">
            <p className="text-[11px] text-slate-400">Pagos · Aguardando Armazém</p>
            <p className="mt-1 text-2xl font-black text-cyan-300">{metrics.awaitingArrival}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">Com Factura vinculada na doca</p>
          </div>
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
            <p className="text-[11px] text-emerald-300">Chegaram ao Armazém</p>
            <p className="mt-1 text-2xl font-black text-emerald-300">{metrics.arrivedWarehouse}</p>
            <p className="mt-0.5 text-[10px] text-emerald-200/80">Solicitante já notificado</p>
          </div>
          <div className="rounded-xl border border-[#243242] bg-[#101720] p-3.5">
            <p className="text-[11px] text-slate-400">Total Liquidado (AOA)</p>
            <p className="mt-1 text-xl font-black text-white">
              {formatAoa(metrics.totalPaidAoa)}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-500">Sincronizado com Contas a Pagar</p>
          </div>
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar nº requisição, factura, fornecedor, viatura, OT ou artigo..."
              className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] pl-9 pr-3 py-2 text-xs text-white focus:border-cyan-500 outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-lg border border-[#26333F] bg-[#0B1119] px-3 py-2 text-xs font-medium text-slate-200"
            >
              {DEPT_OPTIONS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-[#26333F] bg-[#0B1119] px-3 py-2 text-xs font-medium text-slate-200"
            >
              {STATUS_FILTERS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Cartões de Pedidos com Acompanhamento Visual */}
      <div className="space-y-4">
        {filteredRequests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#2A394C] bg-[#101720] p-10 text-center text-xs text-slate-400">
            Nenhum pedido de compra encontrado com os filtros seleccionados.
          </div>
        ) : (
          filteredRequests.map((pr) => {
            const canProcess = ['SOLICITADO', 'EM_ANALISE_COMERCIAL'].includes(pr.status);
            return (
              <div
                key={pr.id}
                className={`rounded-2xl border bg-[#101720] p-5 shadow-lg transition-all ${
                  pr.priority === 'VOR_URGENTE' && canProcess
                    ? 'border-rose-500/45 ring-1 ring-rose-500/15'
                    : pr.status === 'RECEBIDO_NO_ARMAZEM'
                    ? 'border-emerald-500/45'
                    : 'border-[#223042]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#1D2938]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-black text-white">
                        {pr.prNumber}
                      </span>
                      <span className="rounded-md border border-cyan-500/35 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-bold text-cyan-300">
                        {pr.department}
                      </span>
                      {pr.priority === 'VOR_URGENTE' && (
                        <span className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-300">
                          VOR URGENTE
                        </span>
                      )}
                      {pr.invoiceNumber && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300 font-mono">
                          <FileText className="h-3 w-3" /> Factura {pr.invoiceNumber}
                        </span>
                      )}
                      {pr.linkedReceiptNumber && (
                        <span className="text-xs text-slate-400">
                          · Recepção WMS{' '}
                          <strong className="font-mono text-emerald-300">
                            {pr.linkedReceiptNumber}
                          </strong>
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-400">
                      Solicitante: <strong className="text-slate-200">{pr.requesterName}</strong> ·{' '}
                      {formatShortDate(pr.createdAt)}
                      {pr.vehiclePlate ? ` · Viatura ${pr.vehiclePlate}` : ''}
                      {pr.workOrderId ? ` · OT ${pr.workOrderId}` : ''}
                      {pr.supplierName ? ` · Fornecedor: ${pr.supplierName}` : ''}
                    </p>
                    {pr.justification && (
                      <p className="text-xs text-slate-400 italic">“{pr.justification}”</p>
                    )}
                  </div>

                  {/* Valor + Acções */}
                  <div className="flex flex-col items-end gap-2">
                    <div className="text-right font-mono">
                      <p className="text-[10.5px] text-slate-400">
                        {pr.paidAmountAoa > 0 ? 'Valor Pago' : 'Valor Estimado'}
                      </p>
                      <p className="text-base font-black text-white">
                        {formatAoa(pr.paidAmountAoa > 0 ? pr.paidAmountAoa : pr.estimatedTotalAoa)}
                      </p>
                    </div>

                    {canProcess && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openReview(pr)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3C50] bg-[#16202D] hover:bg-[#1E2C3E] px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5 text-cyan-400" />
                          Analisar / Cotar
                        </button>
                        <button
                          type="button"
                          onClick={() => openPayModal(pr)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-sm cursor-pointer"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          Pagar, Anexar Factura &amp; Enviar ao Armazém
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectTarget(pr)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 px-2.5 py-1.5 text-xs font-semibold text-rose-300 cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Recusar
                        </button>
                      </div>
                    )}

                    {pr.status === 'AGUARDANDO_CHEGADA' && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                        <Truck className="h-4 w-4" />
                        Requisição + Factura no Armazém — aguardando chegada física
                      </div>
                    )}

                    {pr.status === 'RECEBIDO_NO_ARMAZEM' && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                        <PackageCheck className="h-4 w-4" />
                        Chegou ao Armazém ({pr.receivedBy}) · Departamento notificado
                      </div>
                    )}

                    {pr.status === 'ENTREGUE_AO_SOLICITANTE' && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        Entregue a {pr.deliveredToName}
                      </div>
                    )}
                  </div>
                </div>

                {/* Linha Temporal Visual de 6 Etapas */}
                <div className="py-4">
                  <PurchaseStatusTimeline request={pr} />
                </div>

                {/* Tabela de Artigos */}
                <div className="overflow-x-auto rounded-xl border border-[#1E2A38] bg-[#0D131B]">
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-[#1E2A38] text-[10.5px] uppercase text-slate-400">
                        <th className="px-3 py-2">SKU</th>
                        <th className="px-3 py-2 font-sans">Artigo / Descrição</th>
                        <th className="px-3 py-2 text-right">Qtd Pedida</th>
                        <th className="px-3 py-2 text-right">Qtd Aprovada</th>
                        <th className="px-3 py-2 text-right">Qtd Recebida</th>
                        <th className="px-3 py-2 text-right">Preço Unit.</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1A2431]">
                      {pr.lines.map((ln) => (
                        <tr key={ln.id}>
                          <td className="px-3 py-2 text-[11px] text-cyan-300">
                            {ln.skuSnapshot}
                          </td>
                          <td className="px-3 py-2 font-sans font-medium text-white">
                            {ln.itemDescription}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-300">
                            {ln.requestedQty} {ln.uomCode}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-white">
                            {ln.approvedQty} {ln.uomCode}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-emerald-400">
                            {ln.receivedQty > 0 ? `${ln.receivedQty} ${ln.uomCode}` : '—'}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-300">
                            {formatAoa(ln.unitPriceAoa)}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-white">
                            {formatAoa(ln.lineTotalAoa)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {pr.commercialNotes && (
                  <p className="mt-3 text-xs text-slate-400">
                    <strong className="text-slate-200">Nota Comercial:</strong> {pr.commercialNotes}
                    {pr.paymentReference ? ` · Ref. Pagamento: ${pr.paymentReference}` : ''}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* MODAL 1: ANALISAR / COTAR */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#263445] bg-[#101720] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1E2A38] px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-white">
                  Analisar &amp; Cotar — {reviewTarget.prNumber}
                </h3>
                <p className="text-xs text-slate-400">
                  Seleccione o fornecedor e valide quantidades e preços antes do pagamento.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1B2635] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveReview} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Fornecedor Credenciado (WMS)
                  </label>
                  <select
                    value={reviewSupplierId}
                    onChange={(e) => {
                      setReviewSupplierId(e.target.value);
                      const sup = foundation?.suppliers.find((s) => String(s.id) === e.target.value);
                      if (sup) setReviewSupplierName(sup.name);
                    }}
                    className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white"
                  >
                    <option value="">— Seleccione fornecedor —</option>
                    {foundation?.suppliers.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.name} (NIF {s.taxId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Nome do Fornecedor
                  </label>
                  <input
                    type="text"
                    value={reviewSupplierName}
                    onChange={(e) => setReviewSupplierName(e.target.value)}
                    className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">
                  Validação de Quantidades e Preços Unitários (AOA)
                </label>
                {reviewLines.map((ln, idx) => (
                  <div
                    key={ln.id}
                    className="grid grid-cols-12 items-center gap-2 rounded-lg border border-[#233142] bg-[#141D29] p-2.5 text-xs"
                  >
                    <div className="col-span-6 font-medium text-white">
                      {ln.itemDescription} ({ln.uomCode})
                    </div>
                    <input
                      type="number"
                      min={0.1}
                      step="any"
                      value={ln.approvedQty}
                      onChange={(e) => {
                        const next = [...reviewLines];
                        next[idx] = { ...next[idx], approvedQty: Number(e.target.value) };
                        setReviewLines(next);
                      }}
                      className="col-span-2 rounded border border-[#2A394C] bg-[#0B1119] px-2 py-1 text-right text-white font-mono"
                    />
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={ln.unitPriceAoa}
                      onChange={(e) => {
                        const next = [...reviewLines];
                        next[idx] = { ...next[idx], unitPriceAoa: Number(e.target.value) };
                        setReviewLines(next);
                      }}
                      className="col-span-4 rounded border border-[#2A394C] bg-[#0B1119] px-2 py-1 text-right text-white font-mono"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Observações Comerciais
                </label>
                <textarea
                  rows={2}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#1E2A38]">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="rounded-lg border border-[#2A394C] px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'A guardar...' : 'Guardar Análise Comercial'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: PAGAR, ANEXAR FACTURA & ENVIAR AO ARMAZÉM */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-emerald-500/35 bg-[#101720] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#1E2A38] px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-white">
                  Pagar, Anexar Factura &amp; Enviar ao Armazém
                </h3>
                <p className="text-xs text-slate-400">
                  {payTarget.prNumber} · {payTarget.department} · Cria automaticamente a Ordem de Recepção no Armazém e liquida em Contas a Pagar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1B2635] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePayAndSend} className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Fornecedor
                  </label>
                  <select
                    value={paySupplierId}
                    onChange={(e) => {
                      setPaySupplierId(e.target.value);
                      const sup = foundation?.suppliers.find((s) => String(s.id) === e.target.value);
                      if (sup) setPaySupplierName(sup.name);
                    }}
                    className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white"
                  >
                    {foundation?.suppliers.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    N.º Factura do Fornecedor *
                  </label>
                  <input
                    type="text"
                    required
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="Ex: FT-AS-2026/1940"
                    className="w-full rounded-lg border border-emerald-500/40 bg-[#0B1119] px-3 py-2 font-mono text-xs font-bold text-emerald-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Data da Factura
                  </label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Método de Pagamento
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                    className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white"
                  >
                    <option value="TRANSFERENCIA_BAI">Transferência Bancária (BAI/BFA)</option>
                    <option value="MULTICAIXA_EMPRESA">Multicaixa Empresa</option>
                    <option value="CHEQUE">Cheque Visado</option>
                    <option value="NUMERARIO">Numerário / Caixa</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Valor Pago (AOA) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={paidAmountAoa}
                    onChange={(e) => setPaidAmountAoa(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 font-mono text-xs font-bold text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  N.º Operação Bancária / Comprovativo
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="Ex: OP-BAI-884712"
                  className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 font-mono text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Instruções para o Armazém
                </label>
                <textarea
                  rows={2}
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Ex: Conferir número da factura na chegada e avisar imediatamente a Oficina..."
                  className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#1E2A38]">
                <button
                  type="button"
                  onClick={() => setPayTarget(null)}
                  className="rounded-lg border border-[#2A394C] px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {busy ? 'A liquidar e enviar...' : 'Confirmar Pagamento & Enviar ao Armazém'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: RECUSAR PEDIDO */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#101720] p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-white">
              Recusar Pedido {rejectTarget.prNumber}
            </h3>
            <form onSubmit={handleReject} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Motivo da Recusa *
                </label>
                <textarea
                  required
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Informe o motivo ao departamento solicitante..."
                  className="w-full rounded-lg border border-[#2A394C] bg-[#0B1119] px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="rounded-lg border border-[#2A394C] px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'A recusar...' : 'Confirmar Recusa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
