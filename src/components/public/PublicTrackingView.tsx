import React, { useState, useEffect } from 'react';
import {
  Search,
  Truck,
  MapPin,
  Clock,
  CheckCircle2,
  Download,
  Share2,
  ShieldCheck,
  Package,
  Calendar,
  Phone,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  AlertCircle,
  X,
  FileText,
} from 'lucide-react';
import { TransportOrder } from '../../types';
import { orderService } from '../../services/orderService';
import { transportDocumentService } from '../../services/transportDocumentService';
import { TransportDocumentsModal } from '../modals/TransportDocumentsModal';

interface PublicTrackingViewProps {
  initialCode?: string;
  onClose?: () => void;
}

export const PublicTrackingView: React.FC<PublicTrackingViewProps> = ({
  initialCode,
  onClose,
}) => {
  const [trackingQuery, setTrackingQuery] = useState(initialCode || '');
  const [orders, setOrders] = useState<TransportOrder[]>([]);
  const [activeOrder, setActiveOrder] = useState<TransportOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showPodModal, setShowPodModal] = useState(false);

  // Load orders
  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const list = await orderService.getOrders();
        setOrders(list);

        if (initialCode) {
          const match = list.find(
            (o) =>
              o.trackingCode.toLowerCase() === initialCode.toLowerCase() ||
              o.id.toLowerCase() === initialCode.toLowerCase()
          );
          if (match) {
            setActiveOrder(match);
          } else if (list.length > 0) {
            setActiveOrder(list[0]);
          }
        } else if (list.length > 0) {
          setActiveOrder(list[0]);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, [initialCode]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingQuery.trim()) return;

    const match = orders.find(
      (o) =>
        o.trackingCode.toLowerCase() === trackingQuery.trim().toLowerCase() ||
        o.id.toLowerCase() === trackingQuery.trim().toLowerCase()
    );

    if (match) {
      setActiveOrder(match);
      setErrorFeedback(null);
    } else {
      setErrorFeedback(`Nenhuma carga encontrada com o código "${trackingQuery.trim()}".`);
    }
  };

  const handleCopyLink = () => {
    if (!activeOrder) return;
    const url = `${window.location.origin}${window.location.pathname}?tracking=${activeOrder.trackingCode}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  // Timeline progress helper
  const getStepStatus = (order: TransportOrder, step: number) => {
    const statuses = ['cotacao', 'proforma_emitida', 'pago', 'planeado', 'em_transito', 'entregue'];
    const currentIndex = statuses.indexOf(order.status);

    if (step === 1) return currentIndex >= 2 ? 'completed' : 'active';
    if (step === 2) return currentIndex >= 3 ? 'completed' : currentIndex === 2 ? 'active' : 'pending';
    if (step === 3) return currentIndex >= 4 ? 'completed' : currentIndex === 3 ? 'active' : 'pending';
    if (step === 4) return currentIndex >= 4 ? 'completed' : 'pending';
    if (step === 5) return order.status === 'entregue' ? 'completed' : 'pending';
    return 'pending';
  };

  return (
    <div className="min-h-screen bg-[#070B10] text-[#E7EDF3] flex flex-col font-sans select-none">
      {/* Top Header */}
      <header className="border-b border-[#21303E] bg-[#0C131C] px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white font-extrabold shadow-lg shadow-emerald-950">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg text-white tracking-tight">NEXXUS</span>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-mono font-bold uppercase text-emerald-400 border border-emerald-500/30">
                  Portal Público de Rastreio
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Acompanhamento de Cargas em Tempo Real · República de Angola
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {onClose && (
              <button
                onClick={onClose}
                className="flex items-center gap-1.5 rounded-lg border border-[#2B3E52] bg-[#141F2B] hover:bg-[#1E2D3E] px-3 py-1.5 text-xs text-slate-300 font-bold transition cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>Voltar ao Sistema</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero & Search Box */}
      <div className="bg-gradient-to-b from-[#0C131C] to-[#070B10] border-b border-[#1A2634] py-10 px-6">
        <div className="max-w-4xl mx-auto text-center space-y-4">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-mono font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            Rastreabilidade Rodoviária Segura
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Onde está a sua carga?
          </h1>
          <p className="text-sm text-slate-400 max-w-xl mx-auto">
            Introduza o código de rastreio oficial (ex: <strong>NX-2026-101</strong>) para consultar a posição por telemetria GPS, estimativa de chegada e comprovativo de entrega assinado.
          </p>

          {/* Search Form */}
          <form onSubmit={handleSearch} className="max-w-xl mx-auto flex gap-2 pt-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                type="text"
                placeholder="Ex: NX-2026-101 ou ord-101"
                value={trackingQuery}
                onChange={(e) => setTrackingQuery(e.target.value)}
                className="w-full rounded-xl border border-[#2B3E52] bg-[#121B25] pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none shadow-lg shadow-black/50"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold px-6 py-3 text-sm transition cursor-pointer shadow-lg shadow-emerald-950 flex items-center gap-2"
            >
              <span>Consultar</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {errorFeedback && (
            <p className="text-xs text-rose-400 font-mono flex items-center justify-center gap-1.5 pt-1">
              <AlertCircle className="h-3.5 w-3.5" />
              <span>{errorFeedback}</span>
            </p>
          )}

          {/* Quick Click Samples */}
          <div className="flex items-center justify-center gap-2 flex-wrap pt-2 text-xs">
            <span className="text-slate-500 font-mono">Envios Ativos de Demonstração:</span>
            {orders.slice(0, 3).map((o) => (
              <button
                key={o.id}
                onClick={() => {
                  setActiveOrder(o);
                  setTrackingQuery(o.trackingCode);
                  setErrorFeedback(null);
                }}
                className={`font-mono px-2.5 py-1 rounded-md border text-[11px] transition cursor-pointer ${
                  activeOrder?.id === o.id
                    ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300 font-bold'
                    : 'border-[#263749] bg-[#111A24] text-slate-400 hover:text-white'
                }`}
              >
                {o.trackingCode} ({o.destinationCity.split(' ')[0]})
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-6">
        {!activeOrder ? (
          <div className="p-12 text-center rounded-2xl border border-[#21303E] bg-[#0E1620] space-y-3">
            <Package className="h-12 w-12 text-slate-600 mx-auto" />
            <h3 className="text-base font-bold text-white">Nenhuma Carga Selecionada</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Selecione um dos envios de demonstração acima ou digite o código de rastreio fornecido pela equipa comercial da NEXXUS.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Cargo Top Info Card */}
            <div className="rounded-2xl border border-[#21303E] bg-[#0E1620] p-6 shadow-xl space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#21303E] pb-5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-emerald-400">
                      CÓDIGO: {activeOrder.trackingCode}
                    </span>
                    <span className="text-xs text-slate-500 font-mono">· ID: {activeOrder.id}</span>
                  </div>
                  <h2 className="text-xl font-bold text-white mt-1">
                    {activeOrder.originCity} → {activeOrder.destinationCity}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Cliente: <strong className="text-slate-200">{activeOrder.clientName}</strong> (NIF: {activeOrder.clientTaxId})
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={handleCopyLink}
                    className="flex items-center gap-1.5 rounded-xl border border-[#2A3E52] bg-[#141F2B] hover:bg-[#1E2D3E] px-4 py-2 text-xs font-bold text-slate-200 transition cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5 text-slate-400" />
                    <span>{copiedLink ? '✓ Link Copiado!' : 'Copiar Link de Rastreio'}</span>
                  </button>

                  {activeOrder.status === 'entregue' && (
                    <button
                      onClick={() => setShowPodModal(true)}
                      className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold px-4 py-2 text-xs transition cursor-pointer shadow-lg shadow-emerald-950"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Baixar Comprovativo (POD)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Visual 5-Step Shipment Timeline */}
              <div className="space-y-4">
                <span className="text-xs font-mono uppercase font-bold text-slate-400 tracking-wider block">
                  Progresso Operacional da Entrega
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  {/* Step 1 */}
                  <div className={`p-4 rounded-xl border transition ${
                    getStepStatus(activeOrder, 1) === 'completed'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-[#21303E] bg-[#121B25] text-slate-400'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-mono font-bold uppercase">Passo 1</span>
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    </div>
                    <p className="font-bold text-xs text-white">Pedido Aprovado</p>
                    <p className="text-[11px] text-slate-400 mt-1">Cotação validada e viatura programada</p>
                  </div>

                  {/* Step 2 */}
                  <div className={`p-4 rounded-xl border transition ${
                    getStepStatus(activeOrder, 2) === 'completed'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-[#21303E] bg-[#121B25] text-slate-400'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-mono font-bold uppercase">Passo 2</span>
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    </div>
                    <p className="font-bold text-xs text-white">Carga Carregada</p>
                    <p className="text-[11px] text-slate-400 mt-1">Checklist pré-viagem &amp; selos conferidos</p>
                  </div>

                  {/* Step 3 */}
                  <div className={`p-4 rounded-xl border transition ${
                    activeOrder.status === 'em_transito'
                      ? 'border-amber-500/60 bg-amber-500/10 text-amber-300 animate-pulse'
                      : getStepStatus(activeOrder, 3) === 'completed'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-[#21303E] bg-[#121B25] text-slate-400'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-mono font-bold uppercase">Passo 3</span>
                      <Truck className={`h-4 w-4 ${activeOrder.status === 'em_transito' ? 'text-amber-400' : 'text-emerald-400'}`} />
                    </div>
                    <p className="font-bold text-xs text-white">Em Trânsito</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {activeOrder.status === 'em_transito' ? 'Viatura em circulação rodoviária' : 'Trecho rodoviário concluído'}
                    </p>
                  </div>

                  {/* Step 4 */}
                  <div className={`p-4 rounded-xl border transition ${
                    getStepStatus(activeOrder, 4) === 'completed'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-[#21303E] bg-[#121B25] text-slate-400'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-mono font-bold uppercase">Passo 4</span>
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    </div>
                    <p className="font-bold text-xs text-white">Chegada ao Destino</p>
                    <p className="text-[11px] text-slate-400 mt-1">Doca de descarga &amp; alfândega</p>
                  </div>

                  {/* Step 5 */}
                  <div className={`p-4 rounded-xl border transition ${
                    activeOrder.status === 'entregue'
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                      : 'border-[#21303E] bg-[#121B25] text-slate-500'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-mono font-bold uppercase">Passo 5</span>
                      <CheckCircle2 className={`h-4 w-4 ${activeOrder.status === 'entregue' ? 'text-emerald-400' : 'text-slate-600'}`} />
                    </div>
                    <p className="font-bold text-xs text-white">Entregue (POD)</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {activeOrder.status === 'entregue' ? 'Assinatura e quitação efetuadas' : 'Pendente de descarga'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Route Map & Technical Details */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
                {/* Left: Route Summary */}
                <div className="lg:col-span-2 rounded-xl border border-[#21303E] bg-[#111A24] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold uppercase text-slate-400">
                      Itinerário &amp; Posição Telemétrica
                    </span>
                    <span className="text-xs font-mono text-emerald-400">
                      Distância Total: {activeOrder.distanceKm} Km
                    </span>
                  </div>

                  {/* Simulated Map Visual */}
                  <div className="relative h-56 rounded-xl border border-[#263749] bg-[#0A1017] overflow-hidden flex flex-col justify-between p-4">
                    <div className="absolute inset-0 opacity-20 pointer-events-none bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px]" />

                    <div className="relative z-10 flex items-center justify-between text-xs font-mono">
                      <div className="flex items-center gap-1.5 bg-[#121E2B] border border-[#213244] px-2.5 py-1 rounded-md text-emerald-300">
                        <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Origem: {activeOrder.originCity}</span>
                      </div>
                      <div className="flex items-center gap-1.5 bg-[#121E2B] border border-[#213244] px-2.5 py-1 rounded-md text-amber-300">
                        <MapPin className="h-3.5 w-3.5 text-amber-400" />
                        <span>Destino: {activeOrder.destinationCity}</span>
                      </div>
                    </div>

                    {/* Road Track Line */}
                    <div className="relative z-10 my-auto">
                      <div className="h-2 w-full bg-[#182635] rounded-full overflow-hidden relative">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-500 rounded-full transition-all duration-1000"
                          style={{
                            width:
                              activeOrder.status === 'entregue'
                                ? '100%'
                                : activeOrder.status === 'em_transito'
                                ? '65%'
                                : '15%',
                          }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] font-mono text-slate-400 pt-2">
                        <span>Luanda (Base Viana)</span>
                        <span className="text-amber-400 font-bold">
                          {activeOrder.status === 'entregue'
                            ? 'Destino Atingido'
                            : 'Km 340 (Passagem por Dondo / Cuanza Norte)'}
                        </span>
                        <span>{activeOrder.destinationCity.split(' ')[0]}</span>
                      </div>
                    </div>

                    <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-slate-400 bg-[#0E1722]/80 backdrop-blur-sm p-2 rounded-lg border border-[#1F2E3E]">
                      <span>Velocidade Média: <strong>68 Km/h</strong></span>
                      <span>Selo: <strong className="text-emerald-400">SEAL-NX-99124</strong></span>
                      <span>Estado do Lacre: <strong className="text-emerald-400">100% INTACTO</strong></span>
                    </div>
                  </div>
                </div>

                {/* Right: Cargo & Vehicle Specifications */}
                <div className="rounded-xl border border-[#21303E] bg-[#111A24] p-5 space-y-4 text-xs">
                  <span className="text-xs font-mono font-bold uppercase text-slate-400 block border-b border-[#21303E] pb-2">
                    Ficha Técnica do Transporte
                  </span>

                  <div className="space-y-3">
                    <div>
                      <span className="text-slate-500 text-[11px] block">Descrição da Carga:</span>
                      <strong className="text-white text-sm">{activeOrder.cargoDescription}</strong>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
                      <div className="p-2.5 rounded-lg bg-[#16222F] border border-[#243444]">
                        <span className="text-[10px] text-slate-400 block">Peso Bruto</span>
                        <strong className="text-white text-xs">{activeOrder.cargoWeightTon} Ton</strong>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#16222F] border border-[#243444]">
                        <span className="text-[10px] text-slate-400 block">Tipo Carga</span>
                        <strong className="text-emerald-400 text-xs uppercase">{activeOrder.cargoType}</strong>
                      </div>
                    </div>

                    <div>
                      <span className="text-slate-500 text-[11px] block">Viatura de Transporte:</span>
                      <strong className="text-slate-200 font-mono">
                        {activeOrder.assignedVehicleId || 'Scania R500 V8 (42-TX-89)'}
                      </strong>
                    </div>

                    <div>
                      <span className="text-slate-500 text-[11px] block">Motorista Certificado:</span>
                      <strong className="text-slate-200">
                        {activeOrder.assignedDriverId || 'António Kiala (MOT-001)'}
                      </strong>
                    </div>

                    <div className="pt-2 border-t border-[#21303E]">
                      <button
                        onClick={() => setShowPodModal(true)}
                        className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1D2B3A] hover:bg-[#26384C] text-slate-200 font-bold py-2.5 px-4 text-xs transition cursor-pointer border border-[#2F445B]"
                      >
                        <FileText className="h-4 w-4 text-emerald-400" />
                        <span>Ver Documentos &amp; Comprovativo</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Transport Documents & POD Modal */}
      {showPodModal && activeOrder && (
        <TransportDocumentsModal
          order={activeOrder}
          initialTab={activeOrder.status === 'entregue' ? 'pod' : 'guia'}
          onClose={() => setShowPodModal(false)}
          showToast={(msg) => alert(msg)}
        />
      )}
    </div>
  );
};
