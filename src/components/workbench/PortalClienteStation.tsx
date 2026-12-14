import React, { useState, useEffect } from 'react';
import {
  Search,
  Package,
  Clock,
  MapPin,
  CheckCircle2,
  FileText,
  Send,
  Truck,
  ShieldCheck,
  AlertCircle,
  CreditCard,
  User,
  Database,
  Calculator,
  History,
  Layers,
  ExternalLink,
  Plus,
  RefreshCw,
  Tag,
  Hash,
  Copy,
  Share2,
  Globe,
} from 'lucide-react';
import { Invoice, TransportOrder } from '../../types';
import { orderService } from '../../services/orderService';
import {
  correlatedDataService,
  CorrelatedRecord,
} from '../../services/correlatedDataService';
import { PublicTrackingView } from '../public/PublicTrackingView';
import { TransportDocumentsModal } from '../modals/TransportDocumentsModal';
import { formatDateDMY } from '../../utils/dateUtils';

export type PortalTabId =
  | 'Facturas_Emitidas_&_Histórico'
  | 'Submissao_Novos_Pedidos'
  | 'Rastreio_&_Envios_Activos';

interface PortalClienteStationProps {
  orders: TransportOrder[];
  invoices: Invoice[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
  initialTab?: PortalTabId;
}

export const PortalClienteStation: React.FC<PortalClienteStationProps> = ({
  orders,
  invoices,
  onRefresh,
  onNavigateModule,
  showToast,
  initialTab,
}) => {
  // Aba ativa no Portal do Cliente
  const [activeTab, setActiveTab] = useState<PortalTabId>(
    initialTab || 'Facturas_Emitidas_&_Histórico'
  );

  // Estados de Rastreio
  const [trackingInput, setTrackingInput] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<TransportOrder | null>(orders[0] || null);

  // Estados do Formulário de Submissão de Pedidos
  const [clientName, setClientName] = useState('Unitel S.A. Angola');
  const [clientTaxId, setClientTaxId] = useState('5402019482');
  const [originCity, setOriginCity] = useState('Luanda (Viana)');
  const [destinationCity, setDestinationCity] = useState('Benguela (Zona Portuária)');
  const [distanceKm, setDistanceKm] = useState(540);
  const [cargoDesc, setCargoDesc] = useState('Equipamentos de Telecomunicação & Logística (26 Paletes)');
  const [weightTon, setWeightTon] = useState(18.5);
  const [cargoType, setCargoType] = useState<'geral' | 'refrigerada' | 'perigosa' | 'expresso'>('geral');
  const [submitting, setSubmitting] = useState(false);

  // Registos da tabela atual gravada na base de dados correlacionada
  const [tableRecords, setTableRecords] = useState<CorrelatedRecord[]>([]);

  // Modals for Public Tracking & Documents
  const [showPublicTrackingModal, setShowPublicTrackingModal] = useState(false);
  const [showDocsModal, setShowDocsModal] = useState(false);

  // Nome exato da tabela na base de dados
  const currentTableName = `portal_do_cliente__${activeTab}`;

  // Carregar e sincronizar registos da tabela ativa
  const loadTabRecords = async () => {
    const recs = await correlatedDataService.getRecords(currentTableName);
    setTableRecords(recs);
  };

  useEffect(() => {
    loadTabRecords();
    const unsub = correlatedDataService.subscribe(() => {
      loadTabRecords();
    });
    return unsub;
  }, [activeTab]);

  // Garante que o bootstrap de faturas e pedidos seja executado se a tabela estiver limpa
  useEffect(() => {
    if (invoices.length > 0 || orders.length > 0) {
      correlatedDataService.bootstrapEnterpriseTables({
        invoices,
        orders,
        maintenances: [],
        fuelRecords: [],
        directorRules: [],
      });
    }
  }, [invoices, orders]);

  const handleTrack = () => {
    if (!trackingInput.trim()) {
      showToast('Por favor introduza um código de rastreio ou selecione da lista.');
      return;
    }
    const found = orders.find(
      (o) =>
        o.trackingCode.toLowerCase() === trackingInput.trim().toLowerCase() ||
        o.id.toLowerCase() === trackingInput.trim().toLowerCase()
    );
    if (found) {
      setSelectedOrder(found);
      showToast(`Envio ${found.trackingCode} localizado com sucesso!`);
    } else {
      showToast(`Nenhum envio encontrado com o código "${trackingInput}".`);
    }
  };

  /**
   * Submissão de novo pedido:
   * Grava imediatamente no fluxo geral e na tabela:
   * "portal_do_cliente__Submissao_Novos_Pedidos"
   */
  const handleSubmitClientOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await orderService.createOrder({
        clientName,
        clientTaxId,
        originCity,
        destinationCity,
        distanceKm,
        cargoDescription: cargoDesc,
        cargoWeightTon: weightTon,
        cargoType,
      });

      // Gravação na tabela correlacionada com identificadores universais
      await correlatedDataService.saveRecord({
        originModule: 'portal_do_cliente',
        originTab: 'Submissao_Novos_Pedidos',
        recordType: 'pedido_transporte',
        title: `Pedido ${created.trackingCode} · ${created.clientName}`,
        customId: created.id,
        data: created,
        author: {
          id: 'user-client-portal',
          name: clientName,
          role: 'Cliente Autorizado',
          origin_type: 'user',
        },
        crossReference: {
          order_id: created.id,
          tracking_code: created.trackingCode,
          client_name: created.clientName,
          client_tax_id: created.clientTaxId,
          tags: ['pedido', created.status, created.cargoType],
        },
      });

      onRefresh();
      setSelectedOrder(created);
      await loadTabRecords();
      showToast(`Pedido ${created.trackingCode} gravado na tabela "portal_do_cliente__Submissao_Novos_Pedidos"!`);
    } catch (err: any) {
      showToast(`Erro ao submeter pedido: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };
  // Resumo financeiro para o cliente
  const safeInvoices = invoices || [];
  const clientInvoices = safeInvoices.filter((i) =>
    selectedOrder ? i.clientName === selectedOrder.clientName : true
  );
  const totalBilled = clientInvoices.reduce((acc, i) => acc + (i.total || 0), 0);
  const totalPaid = clientInvoices
    .filter((i) => i.status === 'PAGO' || i.status === 'CONCILIADO')
    .reduce((acc, i) => acc + (i.total || 0), 0);
  const balancePending = totalBilled - totalPaid;

  return (
    <div className="space-y-6">
      {/* Module Operational Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#5B8FBF]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#5B8FBF]">
                Módulo 01 · Cluster Comercial
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">
              Portal do Cliente — Track &amp; Trace, Faturação &amp; Auto-Serviço
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Toda a informação gerada ou introduzida neste módulo é guardada na base de dados Firestore na tabela correlacionada com identificadores de rastreio.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onRefresh}
              className="p-1.5 rounded-lg border border-[#26333F] bg-[#182430] hover:bg-[#202E3D] text-slate-300 text-xs transition"
              title="Atualizar dados"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* NAVEGAÇÃO ENTRE ABAS DO MÓDULO (COM CORRELAÇÃO DE TABELA) */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-[#26333F] pb-3">
          <button
            onClick={() => setActiveTab('Facturas_Emitidas_&_Histórico')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === 'Facturas_Emitidas_&_Histórico'
                ? 'bg-[#5B8FBF] text-white shadow-md'
                : 'bg-[#182430] text-slate-400 hover:text-white border border-[#26333F]'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Facturas Emitidas &amp; Histórico</span>
            <span className="rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-mono">
              {invoices.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('Submissao_Novos_Pedidos')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === 'Submissao_Novos_Pedidos'
                ? 'bg-[#5B8FBF] text-white shadow-md'
                : 'bg-[#182430] text-slate-400 hover:text-white border border-[#26333F]'
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            <span>Submissão de Novos Pedidos</span>
          </button>

          <button
            onClick={() => setActiveTab('Rastreio_&_Envios_Activos')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === 'Rastreio_&_Envios_Activos'
                ? 'bg-[#5B8FBF] text-white shadow-md'
                : 'bg-[#182430] text-slate-400 hover:text-white border border-[#26333F]'
            }`}
          >
            <Truck className="h-3.5 w-3.5" />
            <span>Rastreio &amp; Envios Activos</span>
            <span className="rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-mono">
              {orders.length}
            </span>
          </button>
        </div>
      </div>

      {/* CONTEÚDO DA ABA 1: Facturas Emitidas & Histórico */}
      {activeTab === 'Facturas_Emitidas_&_Histórico' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Resumo Financeiro da Conta Corrente */}
            <div className="lg:col-span-2 rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
              <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-emerald-400" />
                    Histórico de Facturas Emitidas &amp; Conta-Corrente
                  </h3>
                  <span className="text-xs text-slate-400">
                    Origem: Módulo portal_do_cliente · Tabela da Base de Dados: {currentTableName}
                  </span>
                </div>
                <button
                  onClick={() => onNavigateModule('proforma')}
                  className="text-xs text-[#5B8FBF] hover:underline font-mono flex items-center gap-1"
                >
                  <span>Módulo Faturação AGT</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 text-center">
                  <span className="text-[10.5px] text-slate-400 block">Total Facturado</span>
                  <strong className="text-sm font-mono text-white">
                    {Math.round(totalBilled).toLocaleString('pt-AO')} Kz
                  </strong>
                </div>
                <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 text-center">
                  <span className="text-[10.5px] text-slate-400 block">Total Liquidado</span>
                  <strong className="text-sm font-mono text-emerald-400">
                    {Math.round(totalPaid).toLocaleString('pt-AO')} Kz
                  </strong>
                </div>
                <div className="rounded-lg border border-[#26333F] bg-[#182430] p-3 text-center">
                  <span className="text-[10.5px] text-slate-400 block">Saldo Pendente</span>
                  <strong
                    className={`text-sm font-mono ${
                      balancePending > 0 ? 'text-amber-400' : 'text-slate-400'
                    }`}
                  >
                    {Math.round(balancePending).toLocaleString('pt-AO')} Kz
                  </strong>
                </div>
              </div>

              {/* Lista de Faturas */}
              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {safeInvoices.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 text-xs">
                    Nenhuma factura registada nesta tabela.
                  </div>
                ) : (
                  safeInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="rounded-lg border border-[#26333F] bg-[#182430] p-3.5 text-xs font-mono flex items-center justify-between hover:border-[#5B8FBF]/50 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white font-sans text-sm">
                            {inv.invoiceNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              inv.status === 'PAGO' || inv.status === 'CONCILIADO'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-amber-500/20 text-amber-400'
                            }`}
                          >
                            {inv.status}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[#0B1119] text-slate-400 text-[10px]">
                            {inv.type}
                          </span>
                        </div>
                        <div className="text-slate-400 font-sans text-xs">
                          Cliente: <strong>{inv.clientName}</strong> (NIF: {inv.clientTaxId})
                        </div>
                        <div className="text-slate-500 text-[11px]">
                          Emitida em: {formatDateDMY(inv.issuedAt)} · ID da BD: {inv.id}
                        </div>
                      </div>

                      <div className="text-right">
                        <strong className="text-white text-base block font-bold">
                          {Math.round(inv.total).toLocaleString('pt-AO')} Kz
                        </strong>
                        <span className="text-[10.5px] text-slate-400">
                          IVA (14%): {Math.round(inv.taxVatAmount || 0).toLocaleString('pt-AO')} Kz
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Dados Bancários & Instruções de Liquidação para o Cliente */}
            <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4">
              <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-emerald-400" />
                  Instruções de Liquidação
                </h3>
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-500/30">
                  Validação Oficial
                </span>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                Para liquidação de pró-formas ou faturas emitidas pela NEXXUS, efetue a transferência bancária indicando o número do documento no descritivo.
              </p>

              <div className="space-y-3 font-mono text-xs">
                <div className="p-3 rounded-lg bg-[#0B1119] border border-[#26333F] space-y-1">
                  <span className="text-[10.5px] text-slate-400 block font-sans">Banco Beneficiário:</span>
                  <strong className="text-white text-sm font-sans">Banco Angolano de Investimentos (BAI)</strong>
                </div>

                <div className="p-3 rounded-lg bg-[#0B1119] border border-[#26333F] space-y-1">
                  <span className="text-[10.5px] text-slate-400 block font-sans">IBAN Corporativo AOA:</span>
                  <strong className="text-emerald-400 font-bold text-xs select-all">
                    AO06.0040.0000.8921.5401.1012.4
                  </strong>
                </div>

                <div className="p-3 rounded-lg bg-[#0B1119] border border-[#26333F] space-y-1.5 font-sans">
                  <div className="flex justify-between">
                    <span className="text-slate-400 text-xs">Titular:</span>
                    <span className="text-white font-bold">NEXXUS Transportes Lda</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400 text-xs">NIF Corporativo:</span>
                    <span className="text-slate-200 font-mono font-bold">5417088921</span>
                  </div>
                </div>

                <div className="rounded-lg bg-emerald-950/20 border border-emerald-500/30 p-3 text-[11px] font-sans text-slate-300 space-y-1">
                  <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4" />
                    <span>Despacho Operacional Garantido</span>
                  </div>
                  <p className="text-slate-400 leading-snug">
                    Após confirmação bancária, a fatura eletrónica certificada com QR Code AGT fica disponível imediatamente e a carga entra na esteira de despacho.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONTEÚDO DA ABA 2: Submissão de Novos Pedidos */}
      {activeTab === 'Submissao_Novos_Pedidos' && (
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between border-b border-[#26333F] pb-3">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                <Send className="h-4 w-4 text-[#5B8FBF]" />
                Submeter Novo Pedido de Recolha &amp; Transporte
              </h3>
              <span className="text-xs text-slate-400">
                A informação gerada será gravada na tabela: <strong className="text-white font-mono">{currentTableName}</strong>
              </span>
            </div>
            <span className="text-xs text-amber-400 font-mono font-bold">Encaminha para Comercial</span>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            Como cliente registado, submeta aqui o seu pedido de transporte. O pedido entrará imediatamente na esteira
            do módulo <strong>Comercial</strong> e será persistido na tabela correlacionada com identificadores de carga e NIF.
          </p>

          <form onSubmit={handleSubmitClientOrder} className="space-y-4 font-sans text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-slate-400 block mb-1 font-medium">Empresa / Cliente</label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#5B8FBF] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1 font-medium">NIF / Tax ID</label>
                <input
                  type="text"
                  value={clientTaxId}
                  onChange={(e) => setClientTaxId(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#5B8FBF] focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-slate-400 block mb-1 font-medium">Cidade de Origem (Recolha)</label>
                <input
                  type="text"
                  value={originCity}
                  onChange={(e) => setOriginCity(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#5B8FBF] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1 font-medium">Cidade de Destino (Entrega)</label>
                <input
                  type="text"
                  value={destinationCity}
                  onChange={(e) => setDestinationCity(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#5B8FBF] focus:outline-none"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-slate-400 block mb-1 font-medium">Distância Estimada (km)</label>
                <input
                  type="number"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(Number(e.target.value))}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#5B8FBF] focus:outline-none"
                  required
                  min={10}
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1 font-medium">Peso Total (Toneladas)</label>
                <input
                  type="number"
                  step="0.5"
                  value={weightTon}
                  onChange={(e) => setWeightTon(Number(e.target.value))}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#5B8FBF] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1 font-medium">Tipo de Carga</label>
                <select
                  value={cargoType}
                  onChange={(e) => setCargoType(e.target.value as any)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#5B8FBF] focus:outline-none"
                >
                  <option value="geral">Geral (Lona)</option>
                  <option value="refrigerada">Refrigerada (+2ºC a -20ºC)</option>
                  <option value="perigosa">Perigosa (ADR)</option>
                  <option value="expresso">Expresso Urgente</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-slate-400 block mb-1 font-medium">Descrição Detalhada dos Volumes / Mercadoria</label>
              <input
                type="text"
                value={cargoDesc}
                onChange={(e) => setCargoDesc(e.target.value)}
                className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#5B8FBF] focus:outline-none"
                required
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 py-3 font-bold text-white text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-950 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>
                {submitting ? 'A submeter na Base de Dados...' : 'Submeter Pedido & Gravar na Tabela Submissao_Novos_Pedidos'}
              </span>
            </button>
          </form>
        </div>
      )}

      {/* CONTEÚDO DA ABA 3: Rastreio & Envios Activos */}
      {activeTab === 'Rastreio_&_Envios_Activos' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Barra de Pesquisa de Rastreio */}
          <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-4 shadow-lg space-y-3">
            <div className="flex flex-col md:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={trackingInput}
                  onChange={(e) => setTrackingInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleTrack()}
                  placeholder="Pesquisar por Código de Envio (ex: NX-2026-0891)..."
                  className="w-full rounded-lg border border-[#26333F] bg-[#0B1119] pl-9 pr-3 py-2 text-xs text-white font-mono placeholder-slate-500 focus:border-[#5B8FBF] focus:outline-none"
                />
              </div>
              <button
                onClick={handleTrack}
                className="w-full md:w-auto rounded-lg bg-[#5B8FBF] hover:bg-[#4A7CA9] px-5 py-2 text-xs font-bold text-white transition flex items-center justify-center gap-2"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Rastrear Envio</span>
              </button>
            </div>

            {/* Abas rápidas de envios */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-mono">
              <span className="text-slate-500 text-[11px] whitespace-nowrap">Envios Recentes:</span>
              {orders.map((ord) => (
                <button
                  key={ord.id}
                  onClick={() => {
                    setSelectedOrder(ord);
                    setTrackingInput(ord.trackingCode);
                  }}
                  className={`px-2.5 py-1 rounded border text-[11px] whitespace-nowrap transition ${
                    selectedOrder?.id === ord.id
                      ? 'border-[#5B8FBF] bg-[#5B8FBF]/20 text-white font-bold'
                      : 'border-[#26333F] bg-[#182430] text-slate-400 hover:text-white'
                  }`}
                >
                  {ord.trackingCode} ({ord.status})
                </button>
              ))}
            </div>
          </div>

          {/* Cartão de Acompanhamento em Tempo Real */}
          {selectedOrder && (
            <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
                <div>
                  <span className="text-xs font-mono text-slate-400">Código da Carga:</span>
                  <div className="text-xl font-mono font-bold text-white flex items-center gap-2">
                    {selectedOrder.trackingCode}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-sans font-bold border ${
                        selectedOrder.status === 'entregue'
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                          : selectedOrder.status === 'em_transito'
                          ? 'bg-sky-500/15 border-sky-500/40 text-sky-400 animate-pulse'
                          : 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                      }`}
                    >
                      {selectedOrder.status === 'entregue'
                        ? 'Entregue com Sucesso'
                        : selectedOrder.status === 'em_transito'
                        ? 'Em Trânsito na Autoestrada'
                        : selectedOrder.status === 'pago'
                        ? 'Pago · A Aguardar Despacho'
                        : 'Cotação / Proforma Emitida'}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs text-slate-400 font-mono">Cliente Destinatário:</span>
                  <div className="text-sm font-bold text-white">{selectedOrder.clientName}</div>
                  <div className="text-[11px] text-slate-500 font-mono">NIF: {selectedOrder.clientTaxId}</div>
                </div>
              </div>

              {/* Stepper de Status */}
              <div className="relative py-2">
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="flex flex-col items-center">
                    <div className="h-8 w-8 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold shadow-lg">
                      <CheckCircle2 className="h-4 w-4" />
                    </div>
                    <span className="text-xs font-bold text-white mt-2">Pedido Validado</span>
                    <span className="text-[10.5px] text-slate-400 font-mono">Comercial</span>
                  </div>

                  <div className="flex flex-col items-center">
                    <div
                      className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shadow-lg ${
                        ['pago', 'em_transito', 'entregue', 'faturado'].includes(selectedOrder.status)
                          ? 'bg-emerald-500 text-white'
                          : 'bg-[#182430] border border-[#26333F] text-slate-500'
                      }`}
                    >
                      {['pago', 'em_transito', 'entregue', 'faturado'].includes(selectedOrder.status) ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        '2'
                      )}
                    </div>
                    <span className="text-xs font-bold text-white mt-2">Pagamento &amp; Proforma</span>
                    <span className="text-[10.5px] text-slate-400 font-mono">Pronto p/ Despacho</span>
                  </div>

                  <div className="flex flex-col items-center">
                    <div
                      className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shadow-lg ${
                        ['em_transito', 'entregue', 'faturado'].includes(selectedOrder.status)
                          ? 'bg-sky-500 text-white animate-pulse'
                          : 'bg-[#182430] border border-[#26333F] text-slate-500'
                      }`}
                    >
                      {selectedOrder.status === 'entregue' ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Truck className="h-4 w-4" />
                      )}
                    </div>
                    <span className="text-xs font-bold text-white mt-2">Em Viagem (GPS Ativo)</span>
                    <span className="text-[10.5px] text-slate-400 font-mono">A caminho</span>
                  </div>

                  <div className="flex flex-col items-center">
                    <div
                      className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shadow-lg ${
                        selectedOrder.status === 'entregue'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-[#182430] border border-[#26333F] text-slate-500'
                      }`}
                    >
                      {selectedOrder.status === 'entregue' ? <CheckCircle2 className="h-4 w-4" /> : '4'}
                    </div>
                    <span className="text-xs font-bold text-white mt-2">Entrega &amp; POD</span>
                    <span className="text-[10.5px] text-slate-400 font-mono">Concluído</span>
                  </div>
                </div>
              </div>

              {/* Detalhes da Rota */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-sans text-xs">
                <div className="rounded-lg border border-[#26333F] bg-[#182430] p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Origem &amp; Destino</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">Ponto de Carga:</span>
                    <strong className="text-white text-sm">{selectedOrder.originCity}</strong>
                  </div>
                  <div className="border-t border-[#26333F] pt-2">
                    <span className="text-slate-400 text-[11px] block">Ponto de Descarga:</span>
                    <strong className="text-white text-sm">{selectedOrder.destinationCity}</strong>
                  </div>
                  <div className="text-slate-400 font-mono text-[11px]">
                    Distância Total: <strong className="text-white">{selectedOrder.distanceKm} km</strong>
                  </div>
                </div>

                <div className="rounded-lg border border-[#26333F] bg-[#182430] p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                    <Package className="h-3.5 w-3.5 text-[#5B8FBF]" />
                    <span>Especificação da Carga</span>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px] block">Descrição:</span>
                    <strong className="text-white">{selectedOrder.cargoDescription}</strong>
                  </div>
                  <div className="flex justify-between border-t border-[#26333F] pt-2">
                    <span className="text-slate-400">Peso Bruto:</span>
                    <strong className="text-white font-mono">{selectedOrder.cargoWeightTon} Toneladas</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Tipo de Mercadoria:</span>
                    <span className="rounded bg-sky-500/20 text-sky-300 px-2 py-0.5 font-bold uppercase text-[10px]">
                      {selectedOrder.cargoType}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-[#26333F] bg-[#182430] p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                    <ShieldCheck className="h-3.5 w-3.5 text-purple-400" />
                    <span>Viatura &amp; Condutor</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Viatura Alocada:</span>
                    <strong className="text-white font-mono">
                      {selectedOrder.assignedVehicleId || 'A aguardar despacho'}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Condutor Responsável:</span>
                    <strong className="text-white font-mono">
                      {selectedOrder.assignedDriverId || 'A aguardar despacho'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Link Público de Tracking de Carga & Documentação Oficial */}
              <div className="rounded-xl border border-sky-500/30 bg-[#0F1924] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-sky-400" />
                    <span className="text-xs font-mono font-bold uppercase text-sky-400">
                      Link Público de Tracking de Carga (Acesso sem Login)
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Permite ao cliente final rastrear a mercadoria em tempo real
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2">
                  <div className="flex-1 w-full bg-[#090F16] border border-[#213245] rounded-lg px-3 py-2 text-xs font-mono text-slate-300 truncate">
                    {typeof window !== 'undefined'
                      ? `${window.location.origin}/?tracking=${selectedOrder.trackingCode}`
                      : `https://tracking.nexxus.ao/?tracking=${selectedOrder.trackingCode}`}
                  </div>

                  <button
                    onClick={() => {
                      const url = `${window.location.origin}/?tracking=${selectedOrder.trackingCode}`;
                      navigator.clipboard.writeText(url);
                      showToast(`✓ Link público copiado: ${url}`);
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-[#192A3C] hover:bg-[#233B54] border border-[#2A4462] px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="h-3.5 w-3.5 text-sky-400" />
                    <span>Copiar Link</span>
                  </button>

                  <button
                    onClick={() => setShowPublicTrackingModal(true)}
                    className="flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer shadow-lg shadow-sky-950 whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Abrir Portal de Rastreio Público</span>
                  </button>

                  <button
                    onClick={() => setShowDocsModal(true)}
                    className="flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer shadow-lg shadow-emerald-950 whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Ver Documentos &amp; POD</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal de Rastreio Público */}
      {showPublicTrackingModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto">
          <div className="relative w-full max-w-5xl rounded-2xl border border-sky-500/40 bg-[#0E1620] overflow-hidden shadow-2xl">
            <PublicTrackingView
              initialCode={selectedOrder?.trackingCode}
              onClose={() => setShowPublicTrackingModal(false)}
            />
          </div>
        </div>
      )}

      {/* Modal de Documentos Oficiais & POD */}
      {showDocsModal && selectedOrder && (
        <TransportDocumentsModal
          order={selectedOrder}
          initialTab={selectedOrder.status === 'entregue' ? 'pod' : 'guia'}
          onClose={() => setShowDocsModal(false)}
          showToast={showToast}
        />
      )}
    </div>
  );
};
