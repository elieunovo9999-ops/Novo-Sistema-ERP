import React, { useState } from 'react';
import {
  FileText,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Fuel,
  TrendingUp,
  RotateCcw,
  Printer,
  ShieldCheck,
  Building,
} from 'lucide-react';
import { Invoice, TransportOrder } from '../../types';
import { billingService } from '../../services/billingService';
import { printElement } from '../../utils/printDocument';
import { formatDateDMY } from '../../utils/dateUtils';

interface ProformaStationProps {
  orders: TransportOrder[];
  invoices: Invoice[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

export const ProformaStation: React.FC<ProformaStationProps> = ({
  orders,
  invoices,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(invoices[0] || null);
  const [processingPayment, setProcessingPayment] = useState(false);

  // Associated order
  const associatedOrder = orders.find((o) => o.id === selectedInvoice?.orderId);

  const handleValidatePayment = async (invoiceId: string) => {
    setProcessingPayment(true);
    try {
      const { invoice, order } = await billingService.convertToFinalTaxInvoice(invoiceId);
      onRefresh();
      setSelectedInvoice(invoice);
      showToast(
        `Pagamento validado! Emitida Fatura Final ${invoice.invoiceNumber}. Pedido ${order.trackingCode} elegível para Operação!`
      );
    } catch (err: any) {
      showToast(`Erro ao validar pagamento: ${err.message}`);
    } finally {
      setProcessingPayment(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#5B8FBF]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#5B8FBF]">
                Módulo 03 · Cluster Comercial
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">Proforma &amp; Facturação Certificada</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Transformação de pedido validado em cobrança e certificação fiscal que liberta a carga para a Operação.
            </p>
          </div>
        </div>

        {/* Ledger and Detail Split */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Invoices List */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex justify-between items-center text-xs font-mono text-slate-400">
              <span className="font-bold uppercase tracking-wider text-slate-200">Livro de Faturas &amp; Pró-formas</span>
              <span>Total: {invoices.length} documentos</span>
            </div>

            <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
              {invoices.map((inv) => {
                const isSelected = selectedInvoice?.id === inv.id;
                return (
                  <div
                    key={inv.id}
                    onClick={() => setSelectedInvoice(inv)}
                    className={`rounded-lg border p-4 text-xs font-mono cursor-pointer transition ${
                      isSelected
                        ? 'border-[#5B8FBF] bg-[#182430] shadow-md shadow-[#5B8FBF]/10'
                        : 'border-[#26333F] bg-[#131C24] hover:bg-[#182430]/60'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-sm">{inv.invoiceNumber}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              inv.status === 'CONCILIADO'
                                ? 'bg-purple-500/20 text-purple-300'
                                : inv.status === 'PAGO'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-amber-500/20 text-amber-400'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </div>
                        <span className="text-slate-300 font-sans block mt-1">{inv.clientName}</span>
                        <span className="text-slate-500 text-[11px]">Data de Emissão: {formatDateDMY(inv.issuedAt)}</span>
                      </div>

                      <div className="text-right">
                        <strong className="text-base font-bold text-white">{Math.round(inv.total).toLocaleString('pt-AO')} Kz</strong>
                        <span className="text-[11px] text-slate-400 block font-mono">
                          Subtotal: {Math.round(inv.subtotal).toLocaleString('pt-AO')} Kz
                        </span>
                      </div>
                    </div>

                    {inv.status === 'PENDENTE' && (
                      <div className="mt-3 pt-2 border-t border-[#26333F] flex justify-end">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleValidatePayment(inv.id);
                          }}
                          disabled={processingPayment}
                          className="rounded bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-white font-sans font-bold text-xs transition cursor-pointer flex items-center gap-1.5 shadow"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>Validar Pagamento Bancário</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Invoice Details & GPS Telemetry Reconciliation */}
          <div className="lg:col-span-6 space-y-4">
            {selectedInvoice ? (
              <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-5">
                <div className="flex justify-between items-start border-b border-[#26333F] pb-3">
                  <div>
                    <span className="text-xs text-slate-400 font-mono">Documento Fiscal Selecionado</span>
                    <h3 className="text-lg font-bold text-white font-mono">{selectedInvoice.invoiceNumber}</h3>
                    <span className="text-xs text-slate-400 font-sans">{selectedInvoice.clientName} (NIF: {selectedInvoice.clientTaxId})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#5B8FBF]/20 text-[#5B8FBF] px-2.5 py-1 text-xs font-bold font-mono">
                      {selectedInvoice.type}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        printElement('proforma-station-printable', {
                          title: `Fatura_Proforma_${selectedInvoice.invoiceNumber}`,
                          documentType: 'proforma',
                        });
                      }}
                      className="rounded bg-[#203142] hover:bg-[#2A4056] border border-[#3B546F] text-white px-3 py-1 text-xs font-sans font-bold transition flex items-center gap-1.5 cursor-pointer shadow"
                      title="Imprimir Pró-forma em folha A4"
                    >
                      <Printer className="h-3.5 w-3.5 text-sky-400" />
                      <span>Imprimir A4</span>
                    </button>
                  </div>
                </div>

                {/* Values Breakdown */}
                <div className="space-y-2 text-xs font-mono bg-[#0B1119] p-4 rounded-lg border border-[#26333F]">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Valor Base Tributável:</span>
                    <span className="text-white">{Math.round(selectedInvoice.subtotal).toLocaleString('pt-AO')} Kz</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Taxa de IVA ({selectedInvoice.taxVatRate}%):</span>
                    <span className="text-white">{Math.round(selectedInvoice.taxVatAmount).toLocaleString('pt-AO')} Kz</span>
                  </div>
                  <div className="border-t border-[#26333F] pt-2 flex justify-between items-center text-sm font-bold">
                    <span className="text-slate-200">Total a Liquidar:</span>
                    <span className="text-emerald-400 font-mono text-base">{Math.round(selectedInvoice.total).toLocaleString('pt-AO')} Kz</span>
                  </div>
                </div>

                {/* Validation and Operational Release Action */}
                {selectedInvoice.status === 'PENDENTE' ? (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-amber-400 flex-shrink-0 mt-0.5" />
                      <div className="text-xs text-slate-300">
                        <strong className="text-amber-300 block">Proforma a aguardar pagamento:</strong>
                        A viatura e o motorista não podem ser despachados no <strong>Planeamento</strong> enquanto o pagamento desta pró-forma não for confirmado.
                      </div>
                    </div>
                    <button
                      onClick={() => handleValidatePayment(selectedInvoice.id)}
                      disabled={processingPayment}
                      className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2.5 font-bold text-white text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-950 cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{processingPayment ? 'A validar...' : 'Confirmar Pagamento Bancário & Emitir FT Certificada'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Pagamento confirmado! Carga elegível para o Planeamento.</span>
                    </div>
                    <button
                      onClick={() => onNavigateModule('planeamento')}
                      className="rounded bg-emerald-600/30 hover:bg-emerald-600/40 border border-emerald-500/50 px-3 py-1.5 text-xs text-emerald-200 font-bold transition cursor-pointer"
                    >
                      Ir para Planeamento →
                    </button>
                  </div>
                )}
                {/* Folha Oficial A4 de Fatura Pró-forma (Imprimível Isolada) */}
                <div
                  id="proforma-station-printable"
                  className="printable-document hidden print:block rounded-xl border border-slate-300 bg-white text-slate-900 p-8 shadow-xl max-w-4xl mx-auto font-sans text-xs space-y-6 mt-4"
                >
                  <div className="flex justify-between items-start border-b-2 border-slate-900 pb-5">
                    <div>
                      <h1 className="text-xl font-black tracking-tight text-slate-900 uppercase">
                        NEXXUS CARGO ANGOLA, LDA
                      </h1>
                      <div className="text-xs text-slate-600 mt-1">
                        <div>Transportes Rodoviários &amp; Logística Integrada</div>
                        <div>Polo Industrial de Viana, Km 25, Luanda — Angola</div>
                        <div>NIF: <strong>5418092100</strong> · Conservatória de Luanda n.º 18.492/24</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="inline-block bg-slate-900 text-white font-mono font-bold text-sm px-3 py-1 rounded">
                        FATURA PRÓ-FORMA
                      </div>
                      <div className="font-mono text-base font-bold text-slate-900 mt-1">
                        {selectedInvoice.invoiceNumber}
                      </div>
                      <div className="text-xs text-slate-600">
                        Data de Emissão: {formatDateDMY(selectedInvoice.issuedAt) || new Date().toLocaleDateString('pt-AO')}
                      </div>
                      <div className="text-xs text-amber-700 font-bold">
                        Validade da Proposta: 15 Dias
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">
                        Exmo.(s) Senhor(es) / Adquirente:
                      </span>
                      <strong className="text-sm text-slate-900 block mt-0.5">{selectedInvoice.clientName}</strong>
                      <span className="text-xs text-slate-600">NIF / NIPC: <strong>{selectedInvoice.clientTaxId}</strong></span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">
                        Condições de Fornecimento:
                      </span>
                      <span className="text-xs text-slate-700 block mt-0.5">Transporte Rodoviário de Mercadorias</span>
                      <span className="text-xs text-slate-600">Pagamento: Transferência Bancária Prévia à Carga</span>
                    </div>
                  </div>

                  <table className="w-full text-left text-xs border border-slate-200">
                    <thead className="bg-slate-900 text-white font-mono uppercase text-[10.5px]">
                      <tr>
                        <th className="p-2.5">Descrição do Serviço</th>
                        <th className="p-2.5 text-center">Taxa IVA</th>
                        <th className="p-2.5 text-right">Valor Líquido</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="p-3">
                          <strong className="text-slate-900 block text-xs">Frete Rodoviário de Mercadorias</strong>
                          <span className="text-[10.5px] text-slate-500 font-mono">
                            {associatedOrder ? `Rota: ${associatedOrder.origin} ➔ ${associatedOrder.destination} · Carga: ${associatedOrder.cargoType}` : 'Corredor Logístico Nacional — Angola'}
                          </span>
                        </td>
                        <td className="p-3 text-center font-mono font-bold text-sky-800">{selectedInvoice.taxVatRate}%</td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">
                          {Math.round(selectedInvoice.subtotal).toLocaleString('pt-AO')} Kz
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="grid grid-cols-2 gap-6 pt-2 border-t border-slate-200">
                    <div className="p-3 rounded bg-slate-50 border border-slate-200 space-y-1.5 font-mono text-xs">
                      <strong className="text-slate-900 text-[11px] block font-sans">Coordenadas Bancárias para Liquidação:</strong>
                      <div>BAI: <span className="text-slate-900 font-bold select-all">AO06.0040.0000.1234.5678.9012.3</span></div>
                      <div>BFA: <span className="text-slate-900 font-bold select-all">AO06.0006.0000.9876.5432.1098.7</span></div>
                      <span className="text-[10px] text-slate-500 block font-sans mt-1">
                        * Indicar o número da Pró-forma no descritivo da transferência.
                      </span>
                    </div>

                    <div className="space-y-1.5 font-mono text-xs">
                      <div className="flex justify-between border-b border-slate-200 pb-1">
                        <span className="text-slate-600">Valor Base (Subtotal):</span>
                        <strong className="text-slate-900">{Math.round(selectedInvoice.subtotal).toLocaleString('pt-AO')} Kz</strong>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-1">
                        <span className="text-slate-600">Taxa de IVA ({selectedInvoice.taxVatRate}%):</span>
                        <strong className="text-sky-800">+{Math.round(selectedInvoice.taxVatAmount).toLocaleString('pt-AO')} Kz</strong>
                      </div>
                      <div className="flex justify-between border-b border-slate-200 pb-1 text-amber-800">
                        <span>Retenção 6,5% (Art. 67.º CII):</span>
                        <strong>-{Math.round(selectedInvoice.subtotal * 0.065).toLocaleString('pt-AO')} Kz</strong>
                      </div>
                      <div className="flex justify-between border-t-2 border-slate-900 pt-2 text-sm font-bold text-slate-900">
                        <span>TOTAL LÍQUIDO A LIQUIDAR:</span>
                        <strong className="text-emerald-700 text-base">{Math.round(selectedInvoice.total).toLocaleString('pt-AO')} Kz</strong>
                      </div>
                    </div>
                  </div>

                  <div className="border-t-2 border-slate-900 pt-4 space-y-3">
                    <p className="p-2.5 rounded bg-amber-50 border border-amber-200 text-[10px] text-amber-900 font-mono leading-relaxed">
                      <strong>AVISO LEGAL (AGT ANGOLA):</strong> Este documento tem caráter informativo para aprovação comercial e <strong>NÃO constitui quitação fiscal</strong> nos termos do Regime Jurídico das Faturas da República de Angola.
                    </p>
                    <div className="flex justify-between text-xs text-slate-600 pt-2">
                      <div>Emissor: NEXXUS CARGO ANGOLA, LDA</div>
                      <div>Luanda, aos {new Date().toLocaleDateString('pt-AO')}</div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500 text-xs">
                Selecione uma fatura para visualizar detalhes fiscais.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
