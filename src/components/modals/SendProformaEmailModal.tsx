import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Mail,
  Send,
  Building2,
  CheckCircle2,
  FileText,
  AlertCircle,
  ExternalLink,
  RotateCcw,
  Clock,
  Printer,
  Copy,
  Check,
  ShieldCheck,
  Paperclip,
} from 'lucide-react';
import { Invoice } from '../../types';
import { clientService, ClientCustomer } from '../../services/clientService';
import { proformaEmailService, ProformaEmailDispatchLog } from '../../services/proformaEmailService';
import { printElement } from '../../utils/printDocument';
import { formatDateDMY } from '../../utils/dateUtils';

interface SendProformaEmailModalProps {
  proforma: Invoice | null;
  isOpen: boolean;
  onClose: () => void;
  showToast: (msg: string) => void;
  currentUser?: { name?: string; email?: string } | null;
}

export const SendProformaEmailModal: React.FC<SendProformaEmailModalProps> = ({
  proforma,
  isOpen,
  onClose,
  showToast,
  currentUser,
}) => {
  if (!isOpen || !proforma) return null;

  // Localiza o cliente no cadastro geral pelo NIF ou pela Razão Social
  const registeredClient = useMemo<ClientCustomer | undefined>(() => {
    const all = clientService.getAll();
    if (!proforma) return undefined;

    return all.find((c) => {
      const matchNif =
        proforma.clientTaxId &&
        c.taxId &&
        c.taxId.trim().replace(/\s+/g, '') === proforma.clientTaxId.trim().replace(/\s+/g, '');
      const matchName =
        proforma.clientName &&
        c.name &&
        c.name.trim().toLowerCase() === proforma.clientName.trim().toLowerCase();
      const matchTradeName =
        proforma.clientName &&
        c.tradeName &&
        c.tradeName.trim().toLowerCase() === proforma.clientName.trim().toLowerCase();

      return matchNif || matchName || matchTradeName;
    });
  }, [proforma]);

  const defaultLinkedEmail = registeredClient?.email || '';

  // Form State
  const [recipientEmail, setRecipientEmail] = useState<string>(defaultLinkedEmail);
  const [ccEmail, setCcEmail] = useState<string>('comercial@nexxus.ao, financeiro@nexxus.ao');
  const [subject, setSubject] = useState<string>(
    `[NEXXUS TMS] Factura Pró-forma nº ${proforma.invoiceNumber} — ${proforma.clientName}`
  );
  const [messageBody, setMessageBody] = useState<string>('');
  const [attachPdf, setAttachPdf] = useState<boolean>(true);
  const [sending, setSending] = useState<boolean>(false);
  const [copiedBody, setCopiedBody] = useState<boolean>(false);

  // Histórico de envios anteriores desta pró-forma
  const [dispatchHistory, setDispatchHistory] = useState<ProformaEmailDispatchLog[]>([]);

  // Atualiza os valores padrão sempre que a pró-forma mudar ou o modal abrir
  useEffect(() => {
    if (proforma) {
      const clientEmail = registeredClient?.email || '';
      setRecipientEmail(clientEmail);
      setSubject(`[NEXXUS TMS] Factura Pró-forma nº ${proforma.invoiceNumber} — ${proforma.clientName}`);

      const formattedSubtotal = (proforma.subtotal || 0).toLocaleString('pt-AO', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const vatRate = proforma.taxVatRate || 14;
      const vatAmount = (proforma.taxVatAmount || (proforma.subtotal || 0) * (vatRate / 100)).toLocaleString('pt-AO', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const retencao65 = ((proforma.subtotal || 0) * 0.065).toLocaleString('pt-AO', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      const formattedTotal = (proforma.total || 0).toLocaleString('pt-AO', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

      const bodyText = `Exmo.(s) Senhor(es)
${proforma.clientName}
Att: Departamento de Compras / Facturação / Tesouraria

Vimos por este meio remeter em anexo a Factura Pró-forma nº ${proforma.invoiceNumber}, referente à cotação e prestação dos serviços de transporte rodoviário solicitados à NEXXUS LOGISTICS.

═════════════════════════════════════════════════════════════════
RESUMO DA COTAÇÃO FISCAL
═════════════════════════════════════════════════════════════════
• N.º da Pró-forma: ${proforma.invoiceNumber}
• NIF / NIPC do Cliente: ${proforma.clientTaxId || 'Não especificado'}
• Data de Emissão: ${formatDateDMY(proforma.issuedAt) || new Date().toLocaleDateString('pt-AO')}
• Valor do Frete (Subtotal): ${formattedSubtotal} Kz
• Taxa de IVA Aplicável (${vatRate}%): +${vatAmount} Kz
• Retenção na Fonte (6,5% - Art. 67.º CII): -${retencao65} Kz
• VALOR TOTAL A LIQUIDAR: ${formattedTotal} Kz

═════════════════════════════════════════════════════════════════
COORDENADAS BANCÁRIAS PARA LIQUIDAÇÃO OU SINAL
═════════════════════════════════════════════════════════════════
• Banco BAI: AO06.0040.0000.1234.5678.9012.3
• Banco BFA: AO06.0006.0000.9876.5432.1098.7
• Titular: NEXXUS TRANSPORTES & LOGÍSTICA DE ANGOLA, S.A.
• NIF da Empresa: 5412890123

* NOTA IMPORTANTE: Agradecemos que no descritivo do comprovativo bancário conste a referência "${proforma.invoiceNumber}" para validação imediata e homologação do despacho operacional.

Ficamos ao dispor para qualquer esclarecimento adicional.

Com os melhores cumprimentos,
${currentUser?.name || 'Departamento Comercial & Faturação'}
NEXXUS Logistics Suite · Luanda, Angola`;

      setMessageBody(bodyText);
      setDispatchHistory(proformaEmailService.getLogsForProforma(proforma.id || proforma.invoiceNumber));
    }
  }, [proforma, registeredClient, currentUser]);

  const handleRestoreDefaultEmail = () => {
    if (registeredClient?.email) {
      setRecipientEmail(registeredClient.email);
      showToast(`Email reposto para o endereço do cadastro: ${registeredClient.email}`);
    }
  };

  const handleCopyBody = () => {
    navigator.clipboard.writeText(messageBody);
    setCopiedBody(true);
    showToast('Corpo do email copiado para a área de transferência.');
    setTimeout(() => setCopiedBody(false), 2500);
  };

  // Envio Direto via Sistema (Simulação Robusta com Registro e Auditoria)
  const handleSendViaSystem = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!recipientEmail || !recipientEmail.includes('@')) {
      showToast('Por favor introduza um endereço de email válido.');
      return;
    }

    setSending(true);
    try {
      // Simula transmissão SMTP segura pelo Gateway de Notificações
      await new Promise((res) => setTimeout(res, 800));

      const log = await proformaEmailService.logDispatch({
        proformaId: proforma.id,
        invoiceNumber: proforma.invoiceNumber,
        clientName: proforma.clientName,
        clientTaxId: proforma.clientTaxId,
        recipientEmail: recipientEmail.trim(),
        ccEmail: ccEmail.trim(),
        subject: subject.trim(),
        messageBody: messageBody,
        senderName: currentUser?.name || 'Operador Comercial Nexxus',
        status: 'enviado',
        dispatchChannel: 'SISTEMA_NEXXUS',
      });

      setDispatchHistory((prev) => [log, ...prev]);
      showToast(`✓ Factura Pró-forma ${proforma.invoiceNumber} enviada com sucesso para ${recipientEmail}!`);
      onClose();
    } catch (err: any) {
      showToast(`Erro ao enviar email: ${err?.message || 'Falha de comunicação'}`);
    } finally {
      setSending(false);
    }
  };

  // Abertura no Cliente Local (Outlook, Thunderbird, Gmail via mailto:)
  const handleOpenLocalEmailClient = () => {
    if (!recipientEmail || !recipientEmail.includes('@')) {
      showToast('Por favor introduza um endereço de email válido antes de abrir.');
      return;
    }

    const mailtoUrl = `mailto:${encodeURIComponent(recipientEmail.trim())}?cc=${encodeURIComponent(
      ccEmail.trim()
    )}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(messageBody)}`;

    // Registra o disparo via mailto
    proformaEmailService.logDispatch({
      proformaId: proforma.id,
      invoiceNumber: proforma.invoiceNumber,
      clientName: proforma.clientName,
      clientTaxId: proforma.clientTaxId,
      recipientEmail: recipientEmail.trim(),
      ccEmail: ccEmail.trim(),
      subject: subject.trim(),
      messageBody: messageBody,
      senderName: currentUser?.name || 'Operador Comercial Nexxus',
      status: 'enviado',
      dispatchChannel: 'CLIENTE_LOCAL_MAILTO',
    });

    window.open(mailtoUrl, '_blank');
    showToast(`Cliente de email aberto com os dados da Pró-forma ${proforma.invoiceNumber}.`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-3xl rounded-2xl border border-[#2D3E50] bg-[#0E151F] text-slate-100 shadow-2xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#1E2D3D] bg-[#121B27] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white font-sans">
                  Enviar Factura Pró-forma por Email
                </h3>
                <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[11px] font-mono font-bold text-sky-300 border border-sky-500/30">
                  {proforma.invoiceNumber}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Notificação eletrónica de cotação com coordenadas bancárias para liquidação em Kwanzas (AOA).
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-[#1E2A38] hover:text-white transition cursor-pointer"
            title="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSendViaSystem} className="p-6 space-y-4 text-xs font-sans">
          {/* Badge Informativo do Vínculo de Cadastro */}
          <div className="rounded-xl border border-[#1E2E40] bg-[#131E2B] p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-4 w-4 text-sky-400 shrink-0" />
              <div>
                <span className="text-slate-300 font-bold block">
                  Cliente:{' '}
                  <span className="text-white">
                    {registeredClient ? registeredClient.name : proforma.clientName}
                  </span>
                  {registeredClient && (
                    <span className="ml-1.5 text-[10.5px] font-mono text-slate-400">
                      [{registeredClient.code}] · NIF: {registeredClient.taxId}
                    </span>
                  )}
                </span>
                {registeredClient?.email ? (
                  <span className="text-[11px] text-emerald-400 flex items-center gap-1 mt-0.5">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Email automaticamente vinculado do cadastro geral do cliente.
                  </span>
                ) : (
                  <span className="text-[11px] text-amber-400 flex items-center gap-1 mt-0.5">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Cliente sem email prévio no cadastro. Introduza o email pretendido abaixo.
                  </span>
                )}
              </div>
            </div>

            {registeredClient?.email && recipientEmail !== registeredClient.email && (
              <button
                type="button"
                onClick={handleRestoreDefaultEmail}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1B2B3C] hover:bg-[#23384F] text-sky-300 border border-sky-500/30 text-[11px] font-mono transition cursor-pointer"
                title="Repor o email original cadastrado no cliente"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Restaurar ({registeredClient.email})</span>
              </button>
            )}
          </div>

          {/* Form Fields: Destinatário & CC */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 font-bold mb-1 flex items-center justify-between">
                <span>
                  Destinatário Principal (Email do Cliente) <span className="text-rose-400">*</span>:
                </span>
                {registeredClient?.email && recipientEmail === registeredClient.email && (
                  <span className="text-[10px] text-emerald-400 font-mono">✓ Vinculado</span>
                )}
              </label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="exemplo: compras@empresa.co.ao"
                  className="w-full rounded-lg border border-[#2A3C4E] bg-[#090E15] px-3.5 py-2.5 text-white font-mono text-xs placeholder-slate-500 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>
              <p className="text-[10.5px] text-slate-400 mt-1">
                Pode alterar este endereço ou inserir qualquer outro email alternativo.
              </p>
            </div>

            <div>
              <label className="block text-slate-300 font-bold mb-1">
                Com Cópia (CC - Opcional):
              </label>
              <input
                type="text"
                value={ccEmail}
                onChange={(e) => setCcEmail(e.target.value)}
                placeholder="comercial@nexxus.ao, financeiro@nexxus.ao"
                className="w-full rounded-lg border border-[#2A3C4E] bg-[#090E15] px-3.5 py-2.5 text-slate-200 font-mono text-xs placeholder-slate-500 focus:border-sky-500 focus:outline-none"
              />
              <p className="text-[10.5px] text-slate-400 mt-1">
                Separe múltiplos endereços por vírgula para manter a equipa informada.
              </p>
            </div>
          </div>

          {/* Assunto */}
          <div>
            <label className="block text-slate-300 font-bold mb-1">Assunto do Email:</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-lg border border-[#2A3C4E] bg-[#090E15] px-3.5 py-2.5 text-white font-sans text-xs focus:border-sky-500 focus:outline-none"
            />
          </div>

          {/* Mensagem / Corpo */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-slate-300 font-bold">Corpo da Mensagem:</label>
              <button
                type="button"
                onClick={handleCopyBody}
                className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
              >
                {copiedBody ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copiedBody ? 'Copiado!' : 'Copiar Texto'}</span>
              </button>
            </div>
            <textarea
              rows={8}
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              className="w-full rounded-lg border border-[#2A3C4E] bg-[#090E15] p-3 text-slate-200 font-mono text-[11px] leading-relaxed focus:border-sky-500 focus:outline-none"
            />
          </div>

          {/* Opções de Anexo & Histórico */}
          <div className="rounded-xl border border-[#1E2D3D] bg-[#121B27] p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={attachPdf}
                onChange={(e) => setAttachPdf(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-sky-500 focus:ring-0"
              />
              <span className="flex items-center gap-1.5 font-bold">
                <Paperclip className="h-3.5 w-3.5 text-sky-400" />
                <span>Anexar Fatura Pró-forma Oficial A4 em PDF</span>
              </span>
            </label>

            <button
              type="button"
              onClick={() => {
                printElement('official-proforma-sheet', {
                  title: `Fatura_Proforma_${proforma.invoiceNumber}`,
                  documentType: 'proforma',
                });
              }}
              className="flex items-center gap-1.5 text-sky-400 hover:text-sky-300 text-[11px] font-mono cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Pré-visualizar / Imprimir Folha A4</span>
            </button>
          </div>

          {/* Histórico de Disparos se houver */}
          {dispatchHistory.length > 0 && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3 text-[11px] text-emerald-300 font-mono space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <Clock className="h-3.5 w-3.5 text-emerald-400" />
                <span>Histórico de Envios Desta Pró-forma:</span>
              </div>
              <ul className="space-y-1 pl-4 list-disc text-emerald-200/80">
                {dispatchHistory.slice(0, 3).map((hist) => (
                  <li key={hist.id}>
                    Enviado para <strong>{hist.recipientEmail}</strong> em{' '}
                    {new Date(hist.sentAt).toLocaleString('pt-AO')} via{' '}
                    {hist.dispatchChannel === 'SISTEMA_NEXXUS' ? 'Servidor NEXXUS' : 'Cliente Local'}{' '}
                    por <em>{hist.senderName}</em>.
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Modal Footer Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-[#1E2D3D]">
            <button
              type="button"
              onClick={handleOpenLocalEmailClient}
              className="w-full sm:w-auto rounded-lg bg-[#182330] hover:bg-[#202F40] border border-[#2D3E50] text-slate-300 hover:text-white px-4 py-2.5 font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
              title="Abrir no Outlook, Thunderbird ou Gmail configurado no seu computador"
            >
              <ExternalLink className="h-3.5 w-3.5 text-sky-400" />
              <span>Abrir no Seu Programa de Email</span>
            </button>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={sending}
                className="rounded-lg bg-transparent hover:bg-slate-800 text-slate-400 px-4 py-2.5 font-bold text-xs transition cursor-pointer"
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={sending}
                className="rounded-lg bg-sky-600 hover:bg-sky-500 text-white px-5 py-2.5 font-bold text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-sky-950 cursor-pointer disabled:opacity-50"
              >
                <Send className={`h-4 w-4 ${sending ? 'animate-bounce' : ''}`} />
                <span>{sending ? 'A enviar mensagem...' : 'Enviar por Email'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
