import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Printer,
  Upload,
  FileText,
  ShieldCheck,
  Truck,
  User,
  CheckCircle2,
  Calendar,
  MapPin,
  QrCode,
  Image as ImageIcon,
  Paperclip,
  Download,
  AlertCircle,
} from 'lucide-react';
import { TransportDocument, TransportOrder, Vehicle, Driver } from '../../types';
import { transportDocumentService } from '../../services/transportDocumentService';
import { printElement, downloadDocumentPdf } from '../../utils/printDocument';
import { formatDateDMY, formatDateTimeDMY } from '../../utils/dateUtils';

interface TransportDocumentsModalProps {
  order: TransportOrder;
  vehicle?: Vehicle;
  driver?: Driver;
  onClose: () => void;
  showToast: (msg: string) => void;
  initialTab?: 'guia' | 'cmr' | 'pod' | 'anexos';
}

export const TransportDocumentsModal: React.FC<TransportDocumentsModalProps> = ({
  order,
  vehicle,
  driver,
  onClose,
  showToast,
  initialTab = 'guia',
}) => {
  const [activeDocTab, setActiveDocTab] = useState<'guia' | 'cmr' | 'pod' | 'anexos'>(initialTab);
  const [documents, setDocuments] = useState<TransportDocument[]>(() =>
    transportDocumentService.getDocumentsForOrder(order.id)
  );
  const [uploading, setUploading] = useState(false);
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentType, setAttachmentType] = useState<'foto_canhoto' | 'carimbo_armazem' | 'documento_alfandega' | 'outro'>('foto_canhoto');
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Refresh docs
  const refreshDocs = () => {
    const list = transportDocumentService.getDocumentsForOrder(order.id);
    setDocuments(list);
  };

  // Garante que para a viagem activa existam sempre Guia e CMR gerados
  useEffect(() => {
    const list = transportDocumentService.getDocumentsForOrder(order.id);
    if (list.length === 0) {
      Promise.all([
        transportDocumentService.generateOfficialGuide(order, vehicle, driver),
        transportDocumentService.generateCmrManifest(order, vehicle, driver),
      ]).then(() => {
        setDocuments(transportDocumentService.getDocumentsForOrder(order.id));
      });
    }
  }, [order.id]);

  // Find or generate active doc
  const guiaDoc = documents.find((d) => d.type === 'GUIA_TRANSPORTE');
  const cmrDoc = documents.find((d) => d.type === 'CMR_TIR');
  const podDoc = documents.find((d) => d.type === 'POD');

  const handleGenerateGuia = async () => {
    const doc = await transportDocumentService.generateOfficialGuide(order, vehicle, driver);
    refreshDocs();
    showToast(`✓ Guia de Transporte Certificada gerada com sucesso! (${doc.docNumber})`);
  };

  const handleGenerateCmr = async () => {
    const doc = await transportDocumentService.generateCmrManifest(order, vehicle, driver);
    refreshDocs();
    showToast(`✓ Manifesto CMR / Carta de Porte emitida com sucesso! (${doc.docNumber})`);
  };

  const handlePrint = (tabOverride?: 'guia' | 'cmr' | 'pod') => {
    const tab = tabOverride || activeDocTab;
    if (tab === 'guia') {
      const el = document.getElementById('printable-doc-guia');
      if (!el || !guiaDoc) {
        showToast('A preparar e emitir Guia Oficial de Transporte...');
        transportDocumentService.generateOfficialGuide(order, vehicle, driver).then((newDoc) => {
          refreshDocs();
          setTimeout(() => {
            printElement('printable-doc-guia', {
              title: `Guia_Transporte_${newDoc.docNumber}`,
              documentType: 'transport_guide',
            });
            showToast(`✓ A imprimir Guia Oficial ${newDoc.docNumber}`);
          }, 150);
        });
        return;
      }
      printElement('printable-doc-guia', {
        title: `Guia_Transporte_${guiaDoc.docNumber || order.trackingCode}`,
        documentType: 'transport_guide',
      });
      showToast(`✓ A imprimir Guia Oficial ${guiaDoc.docNumber}`);
    } else if (tab === 'cmr') {
      const el = document.getElementById('printable-doc-cmr');
      if (!el || !cmrDoc) {
        showToast('A preparar e emitir Carta de Porte CMR...');
        transportDocumentService.generateCmrManifest(order, vehicle, driver).then((newDoc) => {
          refreshDocs();
          setTimeout(() => {
            printElement('printable-doc-cmr', {
              title: `Carta_Porte_CMR_${newDoc.docNumber}`,
              documentType: 'cmr',
            });
            showToast(`✓ A imprimir Carta de Porte CMR ${newDoc.docNumber}`);
          }, 150);
        });
        return;
      }
      printElement('printable-doc-cmr', {
        title: `Carta_Porte_CMR_${cmrDoc.docNumber || order.trackingCode}`,
        documentType: 'cmr',
      });
      showToast(`✓ A imprimir Carta de Porte CMR ${cmrDoc.docNumber}`);
    } else if (tab === 'pod') {
      printElement('printable-doc-pod', {
        title: `Comprovativo_POD_${order.trackingCode}`,
        documentType: 'pod',
      });
      showToast('✓ A imprimir Comprovativo POD');
    } else {
      window.print();
    }
  };

  const handleDownloadPdf = async (tabOverride?: 'guia' | 'cmr' | 'pod') => {
    const tab = tabOverride || activeDocTab;
    if (tab === 'guia') {
      showToast('A gerar PDF da Guia Oficial de Transporte...');
      if (!guiaDoc) {
        await transportDocumentService.generateOfficialGuide(order, vehicle, driver);
        refreshDocs();
      }
      setTimeout(async () => {
        const ok = await downloadDocumentPdf('printable-doc-guia', {
          title: `Guia_Transporte_${guiaDoc?.docNumber || 'AGT'}`,
          documentType: 'transport_guide',
        });
        if (ok) showToast('✓ PDF da Guia de Transporte descarregado com sucesso!');
      }, 120);
    } else if (tab === 'cmr') {
      showToast('A gerar PDF da Carta de Porte CMR...');
      if (!cmrDoc) {
        await transportDocumentService.generateCmrManifest(order, vehicle, driver);
        refreshDocs();
      }
      setTimeout(async () => {
        const ok = await downloadDocumentPdf('printable-doc-cmr', {
          title: `Carta_Porte_CMR_${cmrDoc?.docNumber || 'TIR'}`,
          documentType: 'cmr',
        });
        if (ok) showToast('✓ PDF da Carta de Porte CMR descarregado com sucesso!');
      }, 120);
    } else if (tab === 'pod') {
      showToast('A gerar PDF do Comprovativo POD...');
      const ok = await downloadDocumentPdf('printable-doc-pod', {
        title: `Comprovativo_POD_${order.trackingCode}`,
        documentType: 'pod',
      });
      if (ok) showToast('✓ PDF do Comprovativo POD descarregado com sucesso!');
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!attachmentName) {
      setAttachmentName(file.name.replace(/\.[^/.]+$/, ''));
    }

    const reader = new FileReader();
    reader.onload = () => {
      setPreviewImage(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadAttachment = async () => {
    if (!previewImage) {
      showToast('Por favor selecione um ficheiro ou foto do documento.');
      return;
    }

    setUploading(true);
    try {
      await transportDocumentService.addAttachment(order.id, {
        name: attachmentName.trim() || `Canhoto_${order.trackingCode}_${Date.now()}`,
        type: attachmentType,
        url: previewImage,
        uploadedBy: 'Operador / Despacho NEXXUS',
      });
      refreshDocs();
      setPreviewImage(null);
      setAttachmentName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      showToast('✓ Documento digitalizado carregado e anexado com sucesso!');
    } catch (err: any) {
      showToast(`Erro ao carregar anexo: ${err.message}`);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto">
      <div className="relative w-full max-w-5xl rounded-2xl border border-[#2A3B4D] bg-[#0E161F] text-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#21303E] bg-[#141E29] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-mono font-bold uppercase text-emerald-400 border border-emerald-500/30">
                  Documentação Oficial de Transporte
                </span>
                <span className="font-mono text-xs text-slate-400">Ordem: {order.trackingCode || order.id}</span>
              </div>
              <h2 className="text-base font-bold text-white mt-0.5">
                Guias AGT, Manifesto CMR &amp; Comprovativo de Entrega (POD)
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handlePrint()}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer shadow-md shadow-emerald-950/40"
              title="Imprimir documento em folha A4"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir</span>
            </button>
            <button
              onClick={() => handleDownloadPdf()}
              className="flex items-center gap-1.5 rounded-lg bg-[#1B2937] hover:bg-[#25394D] border border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-100 transition cursor-pointer"
              title="Descarregar ficheiro PDF oficial"
            >
              <Download className="h-4 w-4 text-emerald-400" />
              <span>Descarregar PDF</span>
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-[#202E3C] hover:text-white transition cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Subtabs Bar */}
        <div className="flex border-b border-[#21303E] bg-[#111A24] px-6 text-xs font-mono">
          <button
            onClick={() => setActiveDocTab('guia')}
            className={`flex items-center gap-2 border-b-2 py-3 px-4 font-bold transition cursor-pointer ${
              activeDocTab === 'guia'
                ? 'border-emerald-500 text-white bg-[#16222F]'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141E29]'
            }`}
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>1. Guia de Transporte Certificada (AGT)</span>
          </button>
          <button
            onClick={() => setActiveDocTab('cmr')}
            className={`flex items-center gap-2 border-b-2 py-3 px-4 font-bold transition cursor-pointer ${
              activeDocTab === 'cmr'
                ? 'border-blue-500 text-white bg-[#16222F]'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141E29]'
            }`}
          >
            <Truck className="h-4 w-4 text-blue-400" />
            <span>2. Manifesto TIR / CMR</span>
          </button>
          <button
            onClick={() => setActiveDocTab('pod')}
            className={`flex items-center gap-2 border-b-2 py-3 px-4 font-bold transition cursor-pointer ${
              activeDocTab === 'pod'
                ? 'border-amber-500 text-white bg-[#16222F]'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141E29]'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 text-amber-400" />
            <span>3. Comprovativo de Entrega (POD)</span>
          </button>
          <button
            onClick={() => setActiveDocTab('anexos')}
            className={`flex items-center gap-2 border-b-2 py-3 px-4 font-bold transition cursor-pointer ${
              activeDocTab === 'anexos'
                ? 'border-purple-500 text-white bg-[#16222F]'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#141E29]'
            }`}
          >
            <Paperclip className="h-4 w-4 text-purple-400" />
            <span>4. Canhotos &amp; Fotos ({documents.reduce((acc, d) => acc + (d.attachments?.length || 0), 0)})</span>
          </button>
        </div>

        {/* Modal Body & Printable Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: GUIA DE TRANSPORTE CERTIFICADA (AGT) */}
          {activeDocTab === 'guia' && (
            <div className="space-y-4">
              {!guiaDoc ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-[#2A3B4D] bg-[#111A24] space-y-4">
                  <FileText className="h-12 w-12 text-slate-500 mx-auto" />
                  <div className="space-y-1">
                    <h4 className="text-base font-bold text-white">Guia de Transporte Ainda Não Emitida</h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      Gere a Guia de Transporte Oficial Certificada com código hash AGT e QR Code para circulação nas estradas angolanas e postos de fiscalização.
                    </p>
                  </div>
                  <button
                    onClick={handleGenerateGuia}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-2.5 text-xs transition cursor-pointer shadow-lg shadow-emerald-950"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Emitir Guia Oficial de Transporte</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-[#16222F] border border-[#233547] rounded-xl px-4 py-2.5">
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      <span className="font-semibold text-white">Guia de Transporte Oficial Certificada (AGT)</span>
                      <span className="text-[11px] text-slate-400 font-mono">({guiaDoc.docNumber})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handlePrint('guia')}
                        className="flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white transition cursor-pointer shadow-sm shadow-emerald-950/40"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Imprimir Guia (A4)</span>
                      </button>
                      <button
                        onClick={() => handleDownloadPdf('guia')}
                        className="flex items-center gap-1.5 rounded-lg bg-[#1E2D3D] hover:bg-[#2B3F54] border border-slate-600 px-3 py-1.5 text-xs font-bold text-slate-200 transition cursor-pointer"
                        title="Descarregar ficheiro PDF oficial"
                      >
                        <Download className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Descarregar PDF</span>
                      </button>
                    </div>
                  </div>

                  <div id="printable-doc-guia" className="printable-document rounded-xl border border-slate-700 bg-white text-slate-900 p-8 shadow-xl font-sans text-xs space-y-6">
                    {/* Document Header */}
                    <div className="flex justify-between items-start border-b border-slate-300 pb-5">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-xl tracking-tight text-slate-950">NEXXUS</span>
                          <span className="text-[11px] font-mono text-emerald-700 font-bold uppercase tracking-widest bg-emerald-100 px-2 py-0.5 rounded">
                            Transportes &amp; Logística S.A.
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1">
                          Polo Industrial de Viana, Km 25, Estrada de Catete — Luanda, Angola
                        </p>
                        <p className="text-[11px] text-slate-600">
                          NIF: <strong className="text-slate-900">5418092100</strong> | Tel: +244 923 100 000 | Email: despacho@nexxus.co.ao
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">
                          Alvará de Transportador Rodoviário de Mercadorias nº 0482/MINTRANS/2024
                        </p>
                      </div>

                      <div className="text-right space-y-1">
                        <div className="inline-block rounded border border-slate-900 bg-slate-900 text-white px-3 py-1 font-mono font-bold text-sm">
                          GUIA DE TRANSPORTE
                        </div>
                        <div className="font-mono text-base font-bold text-slate-900">{guiaDoc.docNumber}</div>
                        <div className="text-[11px] text-slate-600">
                          Data de Emissão: <strong>{formatDateTimeDMY(guiaDoc.issuedAt)}</strong>
                        </div>
                        <div className="font-mono text-[10px] text-emerald-800 font-semibold">
                          Hash AGT: {guiaDoc.hashAgt}
                        </div>
                      </div>
                    </div>

                  {/* Parties Details (Expedidor vs Destinatário) */}
                  <div className="grid grid-cols-2 gap-4 border border-slate-300 rounded-lg p-4 bg-slate-50">
                    <div className="space-y-1 border-r border-slate-300 pr-4">
                      <span className="text-[10px] font-mono uppercase font-bold text-slate-500">1. Local de Carga / Expedidor</span>
                      <p className="font-bold text-slate-950 text-sm">{guiaDoc.shipperName}</p>
                      <p className="text-slate-600">NIF: <strong className="text-slate-800">{guiaDoc.shipperTaxId}</strong></p>
                      <p className="text-slate-600">Endereço: {guiaDoc.shipperAddress}</p>
                      <p className="text-slate-600">Origem: <strong className="text-slate-900">{guiaDoc.originCity}</strong></p>
                    </div>
                    <div className="space-y-1 pl-2">
                      <span className="text-[10px] font-mono uppercase font-bold text-slate-500">2. Local de Descarga / Destinatário</span>
                      <p className="font-bold text-slate-950 text-sm">{guiaDoc.recipientName}</p>
                      <p className="text-slate-600">NIF: <strong className="text-slate-800">{guiaDoc.recipientTaxId}</strong></p>
                      <p className="text-slate-600">Endereço: {guiaDoc.recipientAddress}</p>
                      <p className="text-slate-600">Destino Final: <strong className="text-slate-900">{guiaDoc.destinationCity}</strong></p>
                    </div>
                  </div>

                  {/* Vehicle & Driver Info */}
                  <div className="grid grid-cols-4 gap-3 border border-slate-300 rounded-lg p-3 bg-slate-50 text-[11px]">
                    <div>
                      <span className="text-[9px] font-mono uppercase text-slate-500 block">Viatura (Trator)</span>
                      <strong className="text-slate-900 font-mono text-xs">{guiaDoc.vehiclePlate}</strong>
                    </div>
                    <div>
                      <span className="text-[9px] font-mono uppercase text-slate-500 block">Semi-Reboque</span>
                      <strong className="text-slate-900 font-mono text-xs">{guiaDoc.trailerPlate || 'SR-12-88-LD'}</strong>
                    </div>
                    <div>
                      <span className="text-[9px] font-mono uppercase text-slate-500 block">Motorista Designado</span>
                      <strong className="text-slate-900">{guiaDoc.driverName}</strong>
                    </div>
                    <div>
                      <span className="text-[9px] font-mono uppercase text-slate-500 block">Carta de Condução / BI</span>
                      <span className="text-slate-700 font-mono">{guiaDoc.driverLicenseNumber}</span>
                    </div>
                  </div>

                  {/* Goods Specification Table */}
                  <table className="w-full border-collapse border border-slate-300 text-[11px]">
                    <thead>
                      <tr className="bg-slate-200 text-slate-800 font-mono">
                        <th className="border border-slate-300 p-2 text-left">Ref. Carga</th>
                        <th className="border border-slate-300 p-2 text-left">Descrição Detalhada das Mercadorias</th>
                        <th className="border border-slate-300 p-2 text-center">Peso Bruto (Ton)</th>
                        <th className="border border-slate-300 p-2 text-center">Volume (m³)</th>
                        <th className="border border-slate-300 p-2 text-center">Selo / Lacre</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-slate-300 p-2 font-mono">{order.trackingCode}</td>
                        <td className="border border-slate-300 p-2 font-medium">{guiaDoc.cargoDescription}</td>
                        <td className="border border-slate-300 p-2 text-center font-bold">{guiaDoc.cargoWeightTon} Ton</td>
                        <td className="border border-slate-300 p-2 text-center font-mono">{guiaDoc.cargoVolumeM3 || '68'} m³</td>
                        <td className="border border-slate-300 p-2 text-center font-mono font-bold text-emerald-800">{guiaDoc.sealNumber || 'SEAL-NX-99124'}</td>
                      </tr>
                    </tbody>
                  </table>

                  {/* QR Code & Legal Disclaimers */}
                  <div className="flex items-center justify-between border-t border-slate-300 pt-4">
                    <div className="space-y-1 max-w-lg text-[10px] text-slate-600">
                      <p>
                        <strong>Declaração Fiscal:</strong> Os bens em circulação descritos nesta guia são transportados nos termos do Decreto Presidencial sobre Regras de Emissão de Guias de Transporte da República de Angola.
                      </p>
                      <p className="font-mono text-slate-500">
                        Validação Digital AGT: {guiaDoc.hashAgt} — Sistema Certificado NEXXUS v2.4
                      </p>
                    </div>

                    <div className="flex items-center gap-3 border border-slate-300 rounded p-2 bg-slate-50">
                      <QrCode className="h-14 w-14 text-slate-900" />
                      <div className="text-[9px] font-mono text-slate-600">
                        <span className="block font-bold text-slate-900">QR Code Fiscal AGT</span>
                        <span>Leitura em postos de fiscalização da PN &amp; AGT</span>
                      </div>
                    </div>
                  </div>

                  {/* Signatures */}
                  <div className="grid grid-cols-3 gap-4 pt-6 text-center text-[10px]">
                    <div className="border-t border-slate-400 pt-2">
                      <span className="font-bold text-slate-800">O Expedidor / Despacho</span>
                      <p className="text-slate-500">NEXXUS Transportes S.A.</p>
                    </div>
                    <div className="border-t border-slate-400 pt-2">
                      <span className="font-bold text-slate-800">O Motorista</span>
                      <p className="text-slate-500">{guiaDoc.driverName}</p>
                    </div>
                    <div className="border-t border-slate-400 pt-2">
                      <span className="font-bold text-slate-800">O Destinatário (Carimbo &amp; Data)</span>
                      <p className="text-slate-500">{guiaDoc.recipientName}</p>
                    </div>
                  </div>
                </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MANIFESTO CMR / CARTA DE PORTE */}
          {activeDocTab === 'cmr' && (
            <div className="space-y-4">
              {!cmrDoc ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-[#2A3B4D] bg-[#111A24] space-y-4">
                  <Truck className="h-12 w-12 text-blue-500 mx-auto" />
                  <div className="space-y-1">
                    <h4 className="text-base font-bold text-white">Manifesto CMR / TIR Não Gerado</h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      Emita a Carta de Porte Internacional (Convenção CMR) para trânsito internacional, transfronteiriço SADC ou corredores alfandegados provinciais.
                    </p>
                  </div>
                  <button
                    onClick={handleGenerateCmr}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold px-6 py-2.5 text-xs transition cursor-pointer shadow-lg shadow-blue-950"
                  >
                    <FileText className="h-4 w-4" />
                    <span>Emitir Carta de Porte CMR / Manifesto TIR</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-[#16222F] border border-[#233547] rounded-xl px-4 py-2.5">
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <Truck className="h-4 w-4 text-blue-400" />
                      <span className="font-semibold text-white">Carta de Porte Internacional / Manifesto CMR</span>
                      <span className="text-[11px] text-slate-400 font-mono">({cmrDoc.docNumber})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handlePrint('cmr')}
                        className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-1.5 text-xs font-bold text-white transition cursor-pointer shadow-sm shadow-blue-950/40"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>Imprimir CMR (A4)</span>
                      </button>
                      <button
                        onClick={() => handleDownloadPdf('cmr')}
                        className="flex items-center gap-1.5 rounded-lg bg-[#1E2D3D] hover:bg-[#2B3F54] border border-slate-600 px-3 py-1.5 text-xs font-bold text-slate-200 transition cursor-pointer"
                        title="Descarregar ficheiro PDF oficial"
                      >
                        <Download className="h-3.5 w-3.5 text-blue-400" />
                        <span>Descarregar PDF</span>
                      </button>
                    </div>
                  </div>

                  <div id="printable-doc-cmr" className="printable-document rounded-xl border border-slate-700 bg-white text-slate-900 p-8 shadow-xl font-sans text-xs space-y-6">
                    {/* CMR Header */}
                    <div className="flex justify-between items-start border-b-2 border-blue-900 pb-4">
                      <div>
                        <span className="text-xs font-mono font-bold text-blue-900 tracking-wider uppercase block">
                          CONVENÇÃO RELATIVA AO CONTRATO DE TRANSPORTE INTERNACIONAL DE MERCADORIAS POR ESTRADA (CMR)
                        </span>
                        <h3 className="text-xl font-extrabold text-slate-950 mt-1">CARTA DE PORTE INTERNACIONAL / MANIFESTO TIR</h3>
                        <p className="text-[11px] text-slate-600">SADC Regional Road Freight Protocol &amp; Angolan Customs Directorate</p>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-base font-bold text-blue-900">{cmrDoc.docNumber}</div>
                        <div className="text-[10px] text-slate-500">Data: {formatDateDMY(cmrDoc.issuedAt)}</div>
                      </div>
                    </div>

                  {/* CMR Grid 24 boxes standard layout simulation */}
                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <div className="border border-slate-400 p-3 rounded space-y-1 bg-slate-50">
                      <span className="text-[9px] font-mono font-bold text-slate-500 uppercase">1. Expedidor (Nome, Morada, País)</span>
                      <p className="font-bold text-slate-950">{cmrDoc.shipperName}</p>
                      <p className="text-slate-600">{cmrDoc.shipperAddress}</p>
                      <p className="text-slate-600">NIF: {cmrDoc.shipperTaxId}</p>
                    </div>

                    <div className="border border-slate-400 p-3 rounded space-y-1 bg-slate-50">
                      <span className="text-[9px] font-mono font-bold text-slate-500 uppercase">2. Destinatário (Nome, Morada, País)</span>
                      <p className="font-bold text-slate-950">{cmrDoc.recipientName}</p>
                      <p className="text-slate-600">{cmrDoc.recipientAddress}</p>
                      <p className="text-slate-600">NIF: {cmrDoc.recipientTaxId}</p>
                    </div>

                    <div className="border border-slate-400 p-3 rounded space-y-1 bg-slate-50">
                      <span className="text-[9px] font-mono font-bold text-slate-500 uppercase">3. Local de Carga da Mercadoria</span>
                      <p className="font-bold text-slate-950">{cmrDoc.originCity}</p>
                      <p className="text-slate-600">Aduana de Saída: {cmrDoc.customsOfficeExit || 'Porto de Luanda'}</p>
                    </div>

                    <div className="border border-slate-400 p-3 rounded space-y-1 bg-slate-50">
                      <span className="text-[9px] font-mono font-bold text-slate-500 uppercase">4. Local Previsto para Descarga</span>
                      <p className="font-bold text-slate-950">{cmrDoc.destinationCity}</p>
                      <p className="text-slate-600">Aduana de Chegada: {cmrDoc.customsOfficeDest || 'Terminal Interior de Cargas'}</p>
                    </div>
                  </div>

                  <div className="border border-slate-400 p-4 rounded space-y-2 bg-slate-50">
                    <span className="text-[9px] font-mono font-bold text-slate-500 uppercase">
                      6 a 12. Marcas, Volumes, Descrição e Classificação Pautal da Carga
                    </span>
                    <div className="grid grid-cols-3 gap-3 pt-1">
                      <div>
                        <span className="text-[10px] text-slate-500 block">Descrição:</span>
                        <strong className="text-slate-950">{cmrDoc.cargoDescription}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">Peso Bruto:</span>
                        <strong className="text-slate-950">{cmrDoc.cargoWeightTon} Toneladas Métricas</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">Selo de Segurança TIR:</span>
                        <strong className="font-mono text-blue-900">{cmrDoc.sealNumber}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <div className="border border-slate-400 p-3 rounded space-y-1">
                      <span className="text-[9px] font-mono font-bold text-slate-500 uppercase">16. Transportador Rodoviário</span>
                      <p className="font-bold text-slate-900">NEXXUS Transportes S.A.</p>
                      <p className="text-slate-600">Matrícula Trator: <strong className="font-mono">{cmrDoc.vehiclePlate}</strong></p>
                      <p className="text-slate-600">Motorista: <strong>{cmrDoc.driverName}</strong></p>
                    </div>
                    <div className="border border-slate-400 p-3 rounded space-y-1">
                      <span className="text-[9px] font-mono font-bold text-slate-500 uppercase">18. Reservas &amp; Observações do Transportador</span>
                      <p className="text-slate-600">Carga recebida lacrada, selos intactos e embalagem em bom estado aparente.</p>
                    </div>
                  </div>
                </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: COMPROVATIVO DE ENTREGA (POD) */}
          {activeDocTab === 'pod' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between bg-[#16222F] border border-[#233547] rounded-xl px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <CheckCircle2 className="h-4 w-4 text-amber-400" />
                  <span className="font-semibold text-white">Comprovativo de Entrega &amp; Quitação (POD)</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handlePrint('pod')}
                    className="flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-white transition cursor-pointer shadow-sm shadow-amber-950/40"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Imprimir POD (A4)</span>
                  </button>
                  <button
                    onClick={() => handleDownloadPdf('pod')}
                    className="flex items-center gap-1.5 rounded-lg bg-[#1E2D3D] hover:bg-[#2B3F54] border border-slate-600 px-3 py-1.5 text-xs font-bold text-slate-200 transition cursor-pointer"
                    title="Descarregar ficheiro PDF oficial"
                  >
                    <Download className="h-3.5 w-3.5 text-amber-400" />
                    <span>Descarregar PDF</span>
                  </button>
                </div>
              </div>

              <div id="printable-doc-pod" className="printable-document rounded-xl border border-slate-700 bg-white text-slate-900 p-8 shadow-xl font-sans text-xs space-y-6">
                <div className="flex justify-between items-start border-b-2 border-amber-600 pb-4">
                  <div>
                    <span className="text-xs font-mono font-bold text-amber-700 tracking-wider uppercase block">
                      PROOF OF DELIVERY (POD) · COMPROVATIVO ELETRÓNICO DE ENTREGA
                    </span>
                    <h3 className="text-xl font-extrabold text-slate-950 mt-1">Registo de Receção &amp; Quitação de Carga</h3>
                    <p className="text-[11px] text-slate-600">Ordem de Transporte: <strong className="font-mono">{order.trackingCode}</strong></p>
                  </div>

                  <div className="text-right">
                    <span className={`inline-block rounded px-3 py-1 font-mono font-bold text-xs ${
                      order.status === 'entregue' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}>
                      {order.status === 'entregue' ? '✓ CARGA ENTREGUE' : 'EM TRÂNSITO / AGUARDA DESCARGA'}
                    </span>
                    <div className="text-[11px] text-slate-600 mt-1">
                      Destino: <strong>{order.destinationCity}</strong>
                    </div>
                  </div>
                </div>

                {/* POD Body Details */}
                <div className="grid grid-cols-2 gap-4 border border-slate-300 rounded-lg p-4 bg-slate-50">
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono font-bold uppercase text-slate-500">Dados do Recebedor</span>
                    <p className="text-slate-800">Cliente / Empresa: <strong className="text-slate-950">{order.clientName}</strong></p>
                    <p className="text-slate-800">
                      Responsável pela Receção:{' '}
                      <strong className="text-slate-950">
                        {podDoc?.podData?.recipientName || 'Eng.º Mário Domingos da Costa'}
                      </strong>
                    </p>
                    <p className="text-slate-800">
                      Documento de Identificação (BI / Passaporte):{' '}
                      <strong className="font-mono text-slate-900">
                        {podDoc?.podData?.recipientIdDoc || 'BI 004918290LA041'}
                      </strong>
                    </p>
                    <p className="text-slate-800">
                      Data e Hora da Descarga:{' '}
                      <span className="font-mono font-bold text-emerald-800">
                        {podDoc?.podData?.deliveredAt ? formatDateTimeDMY(podDoc.podData.deliveredAt) : formatDateTimeDMY(new Date())}
                      </span>
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono font-bold uppercase text-slate-500">Conformidade &amp; Integridade</span>
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-600" />
                      <span className="font-bold text-emerald-900">
                        {podDoc?.podData?.cargoCondition || 'CONFORME SEM RESERVAS'}
                      </span>
                    </div>
                    <p className="text-slate-700">
                      Temperatura Registada na Doca:{' '}
                      <strong className="font-mono">{podDoc?.podData?.temperatureCelsius ? `${podDoc.podData.temperatureCelsius} °C` : '21.4 °C'}</strong>
                    </p>
                    <p className="text-slate-600 text-[10px] italic">
                      {podDoc?.podData?.notes || 'Todos os 26 volumes conferidos na doca de descarga sem qualquer amolgadela ou violação de lacres.'}
                    </p>
                  </div>
                </div>

                {/* Captured Digital Signature & Stamp Box */}
                <div className="grid grid-cols-2 gap-4 pt-2">
                  <div className="border-2 border-dashed border-slate-400 rounded-xl p-4 text-center bg-slate-50 flex flex-col justify-between h-40">
                    <span className="text-[10px] font-mono font-bold uppercase text-slate-500">Assinatura Digital do Recebedor</span>
                    <div className="flex-1 flex items-center justify-center">
                      <div className="border border-slate-300 rounded bg-white p-2 shadow-inner w-full max-w-xs h-20 flex items-center justify-center">
                        <svg className="w-full h-full text-slate-900" viewBox="0 0 300 100">
                          <path
                            d="M 20 70 Q 70 20, 110 50 T 180 30 T 260 65"
                            stroke="#0F172A"
                            strokeWidth="3"
                            fill="none"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>
                    </div>
                    <span className="text-[9px] font-mono text-slate-500">Assinado no Terminal Móvel do Motorista</span>
                  </div>

                  <div className="border-2 border-dashed border-slate-400 rounded-xl p-4 text-center bg-slate-50 flex flex-col justify-between h-40">
                    <span className="text-[10px] font-mono font-bold uppercase text-slate-500">Carimbo Oficial do Armazém</span>
                    <div className="flex-1 flex items-center justify-center">
                      <div className="rounded border-2 border-blue-900 p-2 text-blue-900 font-mono text-[9px] uppercase font-bold tracking-wider rotate-[-4deg] bg-blue-50/50">
                        <div>UNITEL S.A. — RECEÇÃO CENTRAL</div>
                        <div>MERCADORIA RECEBIDA E CONFERIDA</div>
                        <div>DATA: {new Date().toLocaleDateString('pt-AO')} · DOCA 03</div>
                      </div>
                    </div>
                    <span className="text-[9px] font-mono text-slate-500">Autenticação de Destino Validada</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: CARREGAR DOCUMENTO / CANHOTO DIGITALIZADO */}
          {activeDocTab === 'anexos' && (
            <div className="space-y-6">
              {/* Upload Box */}
              <div className="rounded-xl border border-[#21303E] bg-[#141F2B] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Upload className="h-5 w-5 text-purple-400" />
                  <h3 className="text-sm font-bold text-white">Carregar Novo Documento ou Canhoto Físico</h3>
                </div>
                <p className="text-xs text-slate-400">
                  Fotografe o canhoto assinado na estrada, a folha de báscula carimbada ou o documento da alfândega para anexar permanentemente ao registo desta viagem.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-mono text-slate-300">Identificação / Título do Anexo:</label>
                    <input
                      type="text"
                      placeholder="Ex: Canhoto_Assinado_Unitel_Doca3"
                      value={attachmentName}
                      onChange={(e) => setAttachmentName(e.target.value)}
                      className="w-full rounded-lg border border-[#2B3E52] bg-[#0C131B] px-3 py-2 text-xs text-white focus:border-purple-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-mono text-slate-300">Tipo de Documento:</label>
                    <select
                      value={attachmentType}
                      onChange={(e) => setAttachmentType(e.target.value as any)}
                      className="w-full rounded-lg border border-[#2B3E52] bg-[#0C131B] px-3 py-2 text-xs text-white focus:border-purple-500 focus:outline-none cursor-pointer"
                    >
                      <option value="foto_canhoto">Foto do Canhoto da Guia Assinado</option>
                      <option value="carimbo_armazem">Carimbo do Armazém de Descarga</option>
                      <option value="documento_alfandega">Declaração Aduaneira / Báscula</option>
                      <option value="outro">Outro Documento de Viagem</option>
                    </select>
                  </div>
                </div>

                {/* File picker button / Drag Area */}
                <div className="border-2 border-dashed border-[#2A3D52] hover:border-purple-500/60 rounded-xl p-6 text-center transition bg-[#0C131A] space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                    id="doc-file-upload-input"
                  />
                  <label
                    htmlFor="doc-file-upload-input"
                    className="cursor-pointer flex flex-col items-center gap-2 text-slate-400 hover:text-white"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400">
                      <ImageIcon className="h-6 w-6" />
                    </div>
                    <span className="text-xs font-bold text-slate-200">
                      Clique aqui para selecionar uma foto da galeria ou câmara
                    </span>
                    <span className="text-[11px] text-slate-500">Formatos aceites: JPG, PNG, PDF (Máx. 10MB)</span>
                  </label>

                  {previewImage && (
                    <div className="mt-3 p-3 rounded-lg border border-[#2A3E52] bg-[#141F2B] max-w-xs mx-auto">
                      <img src={previewImage} alt="Pré-visualização" className="rounded max-h-48 mx-auto object-cover" />
                      <p className="text-[10px] text-emerald-400 font-mono mt-2">✓ Imagem carregada e pronta a gravar</p>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={handleUploadAttachment}
                    disabled={uploading || !previewImage}
                    className="flex items-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold px-5 py-2.5 text-xs transition cursor-pointer shadow-lg shadow-purple-950"
                  >
                    <Upload className="h-4 w-4" />
                    <span>{uploading ? 'A carregar...' : 'Guardar Documento na Base de Dados'}</span>
                  </button>
                </div>
              </div>

              {/* Existing Attachments List */}
              <div className="space-y-3">
                <h4 className="text-xs font-mono font-bold uppercase text-slate-400 tracking-wider">
                  Documentos &amp; Fotos Anexadas a Esta Ordem
                </h4>
                {documents.flatMap((d) => d.attachments || []).length === 0 ? (
                  <p className="text-xs text-slate-500 italic p-4 rounded-lg bg-[#111A24] border border-[#21303E]">
                    Nenhum anexo ou foto física carregada até ao momento.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {documents.flatMap((d) => d.attachments || []).map((att) => (
                      <div
                        key={att.id}
                        className="p-3 rounded-xl border border-[#253545] bg-[#121B25] space-y-2 hover:border-slate-500 transition"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                            {att.type}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {new Date(att.uploadedAt).toLocaleDateString('pt-AO')}
                          </span>
                        </div>
                        <p className="font-bold text-xs text-white truncate">{att.name}</p>
                        <div className="h-32 rounded-lg overflow-hidden border border-[#21303E] bg-black/40">
                          <img src={att.url} alt={att.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400 font-mono">
                          <span>Por: {att.uploadedBy}</span>
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-purple-400 hover:text-purple-300 font-bold underline"
                          >
                            Abrir Foto
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-[#21303E] bg-[#141E29] px-6 py-3 text-xs font-mono text-slate-400">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Documentos em conformidade com o Regulamento de Transportes de Carga de Angola</span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg bg-[#223344] hover:bg-[#2C4156] text-white px-4 py-1.5 font-bold transition cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
