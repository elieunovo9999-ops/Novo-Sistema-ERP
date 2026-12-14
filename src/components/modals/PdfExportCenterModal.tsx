import React, { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  Download,
  X,
  CheckCircle2,
  Printer,
  Sliders,
  ShieldCheck,
  Truck,
  Users,
  Wrench,
  Fuel,
  AlertTriangle,
  Receipt,
  ClipboardCheck,
  TrendingUp,
  FileCheck,
} from 'lucide-react';
import {
  TransportOrder,
  Vehicle,
  Driver,
  Invoice,
  MaintenanceRecord,
  FuelRecord,
  Incident,
  PreTripChecklist,
  NexxusUser,
  ModuleId,
} from '../../types';
import {
  pdfExportService,
  PDF_DOCUMENT_TYPES,
  PdfDocumentType,
} from '../../services/pdfExportService';
import { managementReportService } from '../../services/managementReportService';

interface PdfExportCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeModuleId: ModuleId | 'core' | string;
  currentUser?: NexxusUser | null;
  orders: TransportOrder[];
  vehicles: Vehicle[];
  drivers: Driver[];
  invoices: Invoice[];
  maintenances: MaintenanceRecord[];
  fuelRecords: FuelRecord[];
  incidents: Incident[];
  checklists: PreTripChecklist[];
  onSuccessToast?: (msg: string) => void;
}

export const PdfExportCenterModal: React.FC<PdfExportCenterModalProps> = ({
  isOpen,
  onClose,
  activeModuleId,
  currentUser,
  orders,
  vehicles,
  drivers,
  invoices,
  maintenances,
  fuelRecords,
  incidents,
  checklists,
  onSuccessToast,
}) => {
  // Determine default document type based on the active workbench module
  const initialDocType = useMemo<PdfDocumentType>(() => {
    const matched = PDF_DOCUMENT_TYPES.find((d) =>
      d.defaultForModules.includes(activeModuleId)
    );
    return matched ? matched.id : 'MANIFESTO_CARGA';
  }, [activeModuleId]);

  const [selectedType, setSelectedType] = useState<PdfDocumentType>(initialDocType);
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [includeSignatures, setIncludeSignatures] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [exporting, setExporting] = useState<boolean>(false);

  // Sync when activeModuleId changes if user opens modal afresh
  useEffect(() => {
    const matched = PDF_DOCUMENT_TYPES.find((d) =>
      d.defaultForModules.includes(activeModuleId)
    );
    if (matched) {
      setSelectedType(matched.id);
      setOrientation(matched.defaultOrientation);
    }
  }, [activeModuleId]);

  if (!isOpen) return null;

  // Compute records count & stats for the currently selected document type
  const recordStats = (() => {
    switch (selectedType) {
      case 'MANIFESTO_CARGA': {
        const count = statusFilter === 'ALL' ? orders.length : orders.filter(o => o.status === statusFilter).length;
        const totalVal = orders.reduce((acc, o) => acc + (o.totalAmount || o.freightBaseValue || 0), 0);
        return {
          count,
          label: `${count} Ordens de Transporte registadas`,
          detail: `Valor consolidado: ${totalVal.toLocaleString('pt-AO')} Kz`,
          filterOptions: [
            { id: 'ALL', label: 'Todos os Estados' },
            { id: 'pendente', label: 'Apenas Pendentes' },
            { id: 'em_transito', label: 'Em Trânsito' },
            { id: 'entregue', label: 'Entregues' },
          ],
        };
      }
      case 'ESCALA_MOTORISTAS': {
        const count = statusFilter === 'ALL' ? drivers.length : drivers.filter(d => d.status === statusFilter).length;
        const emViagem = drivers.filter(d => d.status === 'em_viagem').length;
        return {
          count,
          label: `${count} Motoristas no Roster Geral`,
          detail: `${emViagem} motoristas atualmente em rota rodoviária`,
          filterOptions: [
            { id: 'ALL', label: 'Todos os Estados' },
            { id: 'disponivel', label: 'Disponíveis no Pátio' },
            { id: 'em_viagem', label: 'Em Viagem' },
            { id: 'em_pausa', label: 'Em Descanso' },
          ],
        };
      }
      case 'INVENTARIO_FROTA': {
        const count = statusFilter === 'ALL' ? vehicles.length : vehicles.filter(v => v.status === statusFilter).length;
        const disponiveis = vehicles.filter(v => v.status === 'disponivel').length;
        return {
          count,
          label: `${count} Viaturas e Semirreboques`,
          detail: `${disponiveis} veículos operacionais aptos`,
          filterOptions: [
            { id: 'ALL', label: 'Todas as Viaturas' },
            { id: 'disponivel', label: 'Disponíveis' },
            { id: 'em_rota', label: 'Em Rota' },
            { id: 'manutencao', label: 'Na Oficina' },
          ],
        };
      }
      case 'EXTRATO_FATURACAO': {
        const count = invoices.length;
        const total = invoices.reduce((acc, i) => acc + (i.total || 0), 0);
        return {
          count,
          label: `${count} Faturas Fiscais & Pró-formas`,
          detail: `Volume faturado: ${total.toLocaleString('pt-AO')} Kz`,
          filterOptions: [{ id: 'ALL', label: 'Todas as Faturas' }],
        };
      }
      case 'MAPA_MANUTENCAO': {
        const count = maintenances.length;
        const total = maintenances.reduce((acc, m) => acc + (m.realCost || m.estimatedCost || 0), 0);
        return {
          count,
          label: `${count} Ordens de Trabalho (CMMS)`,
          detail: `Custos de manutenção: ${total.toLocaleString('pt-AO')} Kz`,
          filterOptions: [{ id: 'ALL', label: 'Todas as Intervenções' }],
        };
      }
      case 'BOLETIM_COMBUSTIVEL': {
        const count = fuelRecords.length;
        const totalL = fuelRecords.reduce((acc, f) => acc + (f.liters || 0), 0);
        return {
          count,
          label: `${count} Abastecimentos Registados`,
          detail: `Total: ${totalL.toLocaleString('pt-AO')} Litros de gasóleo`,
          filterOptions: [{ id: 'ALL', label: 'Todos os Registos' }],
        };
      }
      case 'REGISTO_OCORRENCIAS': {
        const count = incidents.length;
        const criticos = incidents.filter(i => i.severity === 'CRITICA').length;
        return {
          count,
          label: `${count} Incidentes & Sinistros Registados`,
          detail: `${criticos} ocorrências de severidade elevada`,
          filterOptions: [{ id: 'ALL', label: 'Todas as Ocorrências' }],
        };
      }
      case 'CHECKLISTS_INSPECAO': {
        const count = checklists.length;
        const aprovados = checklists.filter(c => c.approved).length;
        return {
          count,
          label: `${count} Checklists Pré-Viagem`,
          detail: `${aprovados} saídas autorizadas após inspeção`,
          filterOptions: [{ id: 'ALL', label: 'Todas as Inspeções' }],
        };
      }
      case 'RELATORIO_GERENCIAL_CPK': {
        return {
          count: 1,
          label: 'Mapa Consolidado de Custos por Quilómetro (CPK)',
          detail: 'Auditoria de viaturas, consumo por km, pneus, manutenção e margem',
          filterOptions: [{ id: 'ALL', label: 'Mês Atual' }],
        };
      }
      case 'FOLHA_SALARIAL': {
        return {
          count: 1,
          label: 'Processamento Salarial & Diárias de Viagem TIR',
          detail: 'Cálculo de vencimento base, diárias transfronteiriças, IRT e INSS 3%',
          filterOptions: [{ id: 'ALL', label: 'Mês Atual' }],
        };
      }
      default:
        return {
          count: 0,
          label: 'Dados Gerais',
          detail: '',
          filterOptions: [{ id: 'ALL', label: 'Padrão' }],
        };
    }
  })();

  const handleExport = async () => {
    setExporting(true);
    try {
      const options = {
        orientation,
        includeSignatures,
        filterStatus: statusFilter === 'ALL' ? undefined : statusFilter,
        generatedBy: {
          name: currentUser?.name || 'Operador Central',
          role: currentUser?.roleTitle || 'Gestão de Frotas',
        },
      };

      const dateStr = new Date().toISOString().split('T')[0];

      let doc;
      let filename = `NEXXUS-${selectedType}-${dateStr}.pdf`;

      switch (selectedType) {
        case 'MANIFESTO_CARGA':
          doc = pdfExportService.exportManifesto(orders, options);
          filename = `NEXXUS-Manifesto-Carga-${dateStr}.pdf`;
          break;
        case 'ESCALA_MOTORISTAS':
          doc = pdfExportService.exportEscalaMotoristas(drivers, options);
          filename = `NEXXUS-Escala-Motoristas-${dateStr}.pdf`;
          break;
        case 'INVENTARIO_FROTA':
          doc = pdfExportService.exportInventarioFrota(vehicles, options);
          filename = `NEXXUS-Inventario-Frota-${dateStr}.pdf`;
          break;
        case 'EXTRATO_FATURACAO':
          doc = pdfExportService.exportFaturacao(invoices, options);
          filename = `NEXXUS-Extrato-Faturacao-${dateStr}.pdf`;
          break;
        case 'MAPA_MANUTENCAO':
          doc = pdfExportService.exportManutencao(maintenances, options);
          filename = `NEXXUS-Mapa-Manutencao-CMMS-${dateStr}.pdf`;
          break;
        case 'BOLETIM_COMBUSTIVEL':
          doc = pdfExportService.exportCombustivel(fuelRecords, options);
          filename = `NEXXUS-Boletim-Combustivel-${dateStr}.pdf`;
          break;
        case 'REGISTO_OCORRENCIAS':
          doc = pdfExportService.exportOcorrencias(incidents, options);
          filename = `NEXXUS-Livro-Ocorrencias-${dateStr}.pdf`;
          break;
        case 'CHECKLISTS_INSPECAO':
          doc = pdfExportService.exportChecklists(checklists, options);
          filename = `NEXXUS-Auditoria-Checklists-${dateStr}.pdf`;
          break;
        case 'RELATORIO_GERENCIAL_CPK': {
          const reports = managementReportService.getAll();
          const cpkReport =
            reports.find((r) => r.reportType === 'CUSTO_POR_KM') ||
            (await managementReportService.generateCpkReport({
              id: currentUser?.id || 'emp-dir-01',
              name: currentUser?.name || 'Diretor Operacional',
              role: currentUser?.roleTitle || 'Direção Geral',
            }));
          doc = pdfExportService.exportManagementReport(cpkReport, options);
          filename = `NEXXUS-Relatorio-CPK-${dateStr}.pdf`;
          break;
        }
        case 'FOLHA_SALARIAL': {
          const reports = managementReportService.getAll();
          const payrollReport =
            reports.find((r) => r.reportType === 'SALARIOS_E_DIARIAS') ||
            (await managementReportService.generatePayrollReport({
              id: currentUser?.id || 'emp-dir-01',
              name: currentUser?.name || 'Diretor Operacional',
              role: currentUser?.roleTitle || 'Direção Geral',
            }));
          doc = pdfExportService.exportManagementReport(payrollReport, options);
          filename = `NEXXUS-Folha-Salarial-TIR-${dateStr}.pdf`;
          break;
        }
      }

      if (doc) {
        pdfExportService.downloadPdf(doc, filename);
        if (onSuccessToast) {
          onSuccessToast(`✓ Documento PDF descarregado com sucesso: ${filename}`);
        }
        onClose();
      }
    } catch (err: any) {
      console.error('Erro na exportação de PDF:', err);
      alert(`Erro ao gerar PDF: ${err.message || 'Falha inesperada'}`);
    } finally {
      setExporting(false);
    }
  };

  const getDocIcon = (type: PdfDocumentType) => {
    switch (type) {
      case 'MANIFESTO_CARGA':
        return <Truck className="h-5 w-5 text-blue-400" />;
      case 'ESCALA_MOTORISTAS':
        return <Users className="h-5 w-5 text-emerald-400" />;
      case 'INVENTARIO_FROTA':
        return <FileCheck className="h-5 w-5 text-cyan-400" />;
      case 'EXTRATO_FATURACAO':
        return <Receipt className="h-5 w-5 text-amber-400" />;
      case 'MAPA_MANUTENCAO':
        return <Wrench className="h-5 w-5 text-orange-400" />;
      case 'BOLETIM_COMBUSTIVEL':
        return <Fuel className="h-5 w-5 text-rose-400" />;
      case 'REGISTO_OCORRENCIAS':
        return <AlertTriangle className="h-5 w-5 text-red-400" />;
      case 'CHECKLISTS_INSPECAO':
        return <ClipboardCheck className="h-5 w-5 text-teal-400" />;
      case 'RELATORIO_GERENCIAL_CPK':
        return <TrendingUp className="h-5 w-5 text-purple-400" />;
      case 'FOLHA_SALARIAL':
        return <FileText className="h-5 w-5 text-indigo-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-[#263748] bg-[#0E1620] shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#21303E] bg-[#121B25] p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#5B8FBF]/20 border border-[#5B8FBF]/40 text-[#5B8FBF]">
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#5B8FBF]">
                  NEXXUS Document Engine
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-xs text-slate-400">PDF Client-Side Export</span>
              </div>
              <h2 className="text-lg font-bold text-white">
                Central de Exportação de Documentos &amp; Relatórios PDF
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-[#1A2634] hover:text-white transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Section 1: Choose Document Type */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-mono font-bold uppercase text-slate-300">
                1. Selecionar Tipo de Documento Operacional
              </label>
              <span className="text-[11px] text-slate-500">
                Formatação automática em conformidade com normas AGT / MINTRANS
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PDF_DOCUMENT_TYPES.map((docType) => {
                const isSelected = selectedType === docType.id;
                return (
                  <button
                    key={docType.id}
                    onClick={() => {
                      setSelectedType(docType.id);
                      setOrientation(docType.defaultOrientation);
                      setStatusFilter('ALL');
                    }}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#182635] border-[#5B8FBF] shadow-lg shadow-[#5B8FBF]/10'
                        : 'bg-[#121B25] border-[#21303E] hover:border-slate-500 hover:bg-[#15212E]'
                    }`}
                  >
                    <div className="p-2 rounded-lg bg-[#0E1620] border border-[#21303E] shrink-0 mt-0.5">
                      {getDocIcon(docType.id)}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h4
                          className={`text-xs font-bold truncate ${
                            isSelected ? 'text-white' : 'text-slate-200'
                          }`}
                        >
                          {docType.title}
                        </h4>
                        {isSelected && (
                          <CheckCircle2 className="h-4 w-4 text-[#5B8FBF] shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                        {docType.description}
                      </p>
                      <span className="inline-block text-[10px] font-mono text-slate-500">
                        {docType.category}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section 2: Document Context & Live Preview Summary */}
          <div className="rounded-xl border border-[#243548] bg-[#121C27] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#21303E] pb-2">
              <span className="text-xs font-mono font-bold text-slate-300">
                Resumo dos Dados a Exportar
              </span>
              <span className="text-xs font-mono font-bold text-emerald-400">
                {recordStats.count} {recordStats.count === 1 ? 'registo' : 'registos'} selecionados
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <div className="font-semibold text-white">{recordStats.label}</div>
                {recordStats.detail && (
                  <div className="text-[11px] text-slate-400 font-mono">{recordStats.detail}</div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">Filtro de Estado:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-[#2A3E52] bg-[#0E1620] px-3 py-1.5 text-xs text-slate-200 font-mono focus:border-[#5B8FBF] focus:outline-none"
                >
                  {recordStats.filterOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Section 3: Layout & Certification Options */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Orientation */}
            <div className="rounded-xl border border-[#21303E] bg-[#121B25] p-4 space-y-2.5">
              <label className="text-xs font-mono font-bold uppercase text-slate-300 flex items-center gap-2">
                <Sliders className="h-3.5 w-3.5 text-[#5B8FBF]" />
                Orientação da Página A4
              </label>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setOrientation('landscape')}
                  className={`p-2.5 rounded-lg border text-center transition cursor-pointer ${
                    orientation === 'landscape'
                      ? 'bg-[#1B2939] border-[#5B8FBF] text-white font-bold'
                      : 'bg-[#0E1620] border-[#21303E] text-slate-400 hover:text-white'
                  }`}
                >
                  <div>🖥️ Paisagem (Horizontal)</div>
                  <span className="text-[10px] text-slate-400">Recomendado p/ tabelas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrientation('portrait')}
                  className={`p-2.5 rounded-lg border text-center transition cursor-pointer ${
                    orientation === 'portrait'
                      ? 'bg-[#1B2939] border-[#5B8FBF] text-white font-bold'
                      : 'bg-[#0E1620] border-[#21303E] text-slate-400 hover:text-white'
                  }`}
                >
                  <div>📄 Retrato (Vertical)</div>
                  <span className="text-[10px] text-slate-400">Formato padrão</span>
                </button>
              </div>
            </div>

            {/* Compliance & Signatures */}
            <div className="rounded-xl border border-[#21303E] bg-[#121B25] p-4 space-y-3">
              <label className="text-xs font-mono font-bold uppercase text-slate-300 flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Certificação &amp; Assinaturas Formais
              </label>
              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSignatures}
                    onChange={(e) => setIncludeSignatures(e.target.checked)}
                    className="h-4 w-4 rounded border-[#2E4155] bg-[#0E1620] text-[#5B8FBF] focus:ring-0 cursor-pointer"
                  />
                  <span>Incluir Bloco de Assinaturas e Carimbo Operacional</span>
                </label>
                <p className="text-[11px] text-slate-400 pl-6.5 leading-relaxed">
                  Adiciona os campos regulamentares para termo de responsabilidade da Chefia de Operações e Visto de Fiscalização.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-[#21303E] bg-[#121B25] p-5">
          <div className="text-xs text-slate-400 hidden sm:block">
            Emitido por <strong className="text-slate-200">{currentUser?.name || 'Operador'}</strong> ({currentUser?.roleTitle || 'Logística'})
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button
              onClick={onClose}
              disabled={exporting}
              className="px-4 py-2.5 rounded-xl border border-[#263748] bg-[#182330] hover:bg-[#202E3E] text-slate-300 text-xs font-bold transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              onClick={handleExport}
              disabled={exporting || recordStats.count === 0}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#2B6CB0] to-[#5B8FBF] hover:from-[#255C96] hover:to-[#4A7FA8] text-white text-xs font-bold transition cursor-pointer shadow-lg shadow-[#5B8FBF]/20 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exporting ? (
                <>
                  <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Gerando Documento PDF...</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Descarregar Documento PDF</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
