import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  TransportOrder,
  Vehicle,
  Driver,
  Invoice,
  MaintenanceRecord,
  FuelRecord,
  Incident,
  PreTripChecklist,
  SavedManagementReport,
} from '../types';

export type PdfDocumentType =
  | 'MANIFESTO_CARGA'
  | 'ESCALA_MOTORISTAS'
  | 'INVENTARIO_FROTA'
  | 'EXTRATO_FATURACAO'
  | 'MAPA_MANUTENCAO'
  | 'BOLETIM_COMBUSTIVEL'
  | 'REGISTO_OCORRENCIAS'
  | 'CHECKLISTS_INSPECAO'
  | 'RELATORIO_GERENCIAL_CPK'
  | 'FOLHA_SALARIAL';

export interface PdfExportOptions {
  orientation?: 'portrait' | 'landscape';
  includeSignatures?: boolean;
  notes?: string;
  filterStatus?: string;
  generatedBy?: {
    name: string;
    role?: string;
  };
}

export interface DocumentTypeOption {
  id: PdfDocumentType;
  title: string;
  category: string;
  description: string;
  defaultOrientation: 'portrait' | 'landscape';
  defaultForModules: string[];
}

export const PDF_DOCUMENT_TYPES: DocumentTypeOption[] = [
  {
    id: 'MANIFESTO_CARGA',
    title: 'Manifesto de Carga & Ordens de Transporte',
    category: 'Operações & Logística',
    description: 'Relação de cargas despachadas, rotas, clientes, mercadorias, pesos e valores de frete.',
    defaultOrientation: 'landscape',
    defaultForModules: ['planeamento', 'comercial', 'portal-cliente', 'app-motorista'],
  },
  {
    id: 'ESCALA_MOTORISTAS',
    title: 'Escala & Registo Operacional de Motoristas',
    category: 'Recursos Humanos & Condução',
    description: 'Roster de condutores, viaturas atribuídas, validade de licença/exame médico e estado em serviço.',
    defaultOrientation: 'landscape',
    defaultForModules: ['motoristas'],
  },
  {
    id: 'INVENTARIO_FROTA',
    title: 'Inventário Oficial de Frota & Disponibilidade',
    category: 'Gestão de Ativos & Frota',
    description: 'Censo de cavalos mecânicos, reboques, quilometragem, inspeção técnica e estado de prontidão.',
    defaultOrientation: 'landscape',
    defaultForModules: ['frota', 'gps'],
  },
  {
    id: 'EXTRATO_FATURACAO',
    title: 'Extrato Fiscal de Faturação & Pró-formas',
    category: 'Finanças & Tributação AGT',
    description: 'Mapa de faturas emitidas, regime de IVA, retenções na fonte, códigos de validação e recebimentos.',
    defaultOrientation: 'landscape',
    defaultForModules: ['proforma'],
  },
  {
    id: 'MAPA_MANUTENCAO',
    title: 'Mapa de Manutenção CMMS & Ordens de Serviço',
    category: 'Oficina & Manutenção',
    description: 'Histórico de intervenções mecânicas, custos de oficina, peças aplicadas e revisões preventivas.',
    defaultOrientation: 'landscape',
    defaultForModules: ['manutencao'],
  },
  {
    id: 'BOLETIM_COMBUSTIVEL',
    title: 'Boletim de Abastecimento & Auditoria Térmica',
    category: 'Gestão Energética & Custos',
    description: 'Auditoria de consumos de gasóleo por viatura, médias de Km/L, postos e desvios operacionais.',
    defaultOrientation: 'landscape',
    defaultForModules: ['combustivel'],
  },
  {
    id: 'REGISTO_OCORRENCIAS',
    title: 'Livro de Ocorrências & Incidentes de Segurança',
    category: 'HSE & Segurança Rodoviária',
    description: 'Registo de sinistros, avarias na via, severidade, resolução operacional e histórico.',
    defaultOrientation: 'landscape',
    defaultForModules: ['ocorrencias', 'videotelemetria'],
  },
  {
    id: 'CHECKLISTS_INSPECAO',
    title: 'Mapa de Checklists Pré-Viagem & Confiabilidade',
    category: 'Qualidade & Inspeção',
    description: 'Auditoria de checklists diários, luzes, travões, pneus e aprovação de saída de viaturas.',
    defaultOrientation: 'landscape',
    defaultForModules: ['checklist'],
  },
  {
    id: 'RELATORIO_GERENCIAL_CPK',
    title: 'Relatório Executivo de Custo por Quilómetro (CPK)',
    category: 'Direção Executiva & Controladoria',
    description: 'Análise detalhada de custo unitário por km (combustível, pneus, oficina, salários) e margem líquida.',
    defaultOrientation: 'landscape',
    defaultForModules: ['relatorios', 'custo-km', 'core', 'dashboard'],
  },
  {
    id: 'FOLHA_SALARIAL',
    title: 'Folha de Processamento Salarial & Diárias TIR',
    category: 'Recursos Humanos & Remunerações',
    description: 'Cálculo de vencimentos base, diárias de viagem transfronteiriça, horas extraordinárias, IRT e INSS.',
    defaultOrientation: 'landscape',
    defaultForModules: ['relatorios', 'motoristas'],
  },
];

class PdfExportService {
  private formatCurrency(val?: number): string {
    if (val === undefined || val === null || isNaN(val)) return '0,00 Kz';
    return `${val.toLocaleString('pt-AO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Kz`;
  }

  private formatDate(dateStr?: string): string {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('pt-AO', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  private formatDateTime(dateStr?: string): string {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('pt-AO', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  }

  /**
   * Constrói cabeçalho padrão corporativo para todos os documentos gerados
   */
  private drawHeader(
    doc: jsPDF,
    title: string,
    subtitle: string,
    metadataRows: { label: string; value: string }[],
    orientation: 'portrait' | 'landscape'
  ): number {
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 14;

    // Header Background Accent Bar
    doc.setFillColor(19, 28, 36); // #131C24
    doc.rect(0, 0, pageWidth, 28, 'F');

    // Corporate Brand Logo / Symbol
    doc.setFillColor(91, 143, 191); // #5B8FBF Brand Cyan
    doc.rect(margin, 6, 4, 16, 'F');

    // Company Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(255, 255, 255);
    doc.text('NEXXUS ANGOLA TRANSPORTES & LOGÍSTICA S.A.', margin + 8, 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(180, 200, 220);
    doc.text(
      'SISTEMA OPERACIONAL INTEGRADO DE GESTÃO DE FROTAS & CONFORMIDADE AGT / MINTRANS',
      margin + 8,
      19
    );

    // Document Type Tag on Header Right
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.setFillColor(38, 51, 63);
    const tagText = 'DOCUMENTO OFICIAL AUDITADO';
    const tagWidth = doc.getTextWidth(tagText) + 8;
    doc.roundedRect(pageWidth - margin - tagWidth, 8, tagWidth, 12, 2, 2, 'F');
    doc.text(tagText, pageWidth - margin - tagWidth + 4, 16);

    let currentY = 36;

    // Document Title & Subtitle
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(19, 28, 36);
    doc.text(title.toUpperCase(), margin, currentY);

    if (subtitle) {
      currentY += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(subtitle, margin, currentY);
    }

    currentY += 8;

    // Metadata Info Box (Grey Background)
    const boxHeight = 16;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, currentY, pageWidth - margin * 2, boxHeight, 2, 2, 'FD');

    const colWidth = (pageWidth - margin * 2) / Math.max(metadataRows.length, 1);
    metadataRows.forEach((item, index) => {
      const colX = margin + index * colWidth + 4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text(item.label.toUpperCase(), colX, currentY + 6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      const val = doc.splitTextToSize(item.value, colWidth - 8);
      doc.text(val[0] || '', colX, currentY + 12);
    });

    return currentY + boxHeight + 8;
  }

  /**
   * Adiciona bloco de assinaturas formais no final do documento
   */
  private drawSignatures(doc: jsPDF, currentY: number): void {
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;

    if (currentY + 35 > pageHeight - 20) {
      doc.addPage();
      currentY = 30;
    }

    const availableWidth = pageWidth - margin * 2;
    const boxWidth = (availableWidth - 20) / 2;
    const signatureY = currentY + 10;

    // Left Signature
    doc.setDrawColor(203, 213, 225);
    doc.line(margin + 10, signatureY + 18, margin + boxWidth - 10, signatureY + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('Responsável pelas Operações / Expedição', margin + boxWidth / 2, signatureY + 23, {
      align: 'center',
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text('Assinatura e Carimbo Operacional', margin + boxWidth / 2, signatureY + 27, {
      align: 'center',
    });

    // Right Signature
    const rightBoxX = margin + boxWidth + 20;
    doc.line(rightBoxX + 10, signatureY + 18, rightBoxX + boxWidth - 10, signatureY + 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('Direção de Logística & Fiscalização', rightBoxX + boxWidth / 2, signatureY + 23, {
      align: 'center',
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text('Visto de Conformidade Regulatória', rightBoxX + boxWidth / 2, signatureY + 27, {
      align: 'center',
    });
  }

  /**
   * Adiciona numeração de páginas ("Página X de Y") e rodapé padrão
   */
  private drawFooters(doc: jsPDF, docId: string): void {
    const totalPages = (doc as any).internal.getNumberOfPages();
    const margin = 14;

    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      doc.setDrawColor(226, 232, 240);
      doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `NEXXUS TMS • Luanda, Angola • Ref: ${docId} • Documento processado por computador`,
        margin,
        pageHeight - 7
      );

      doc.setFont('helvetica', 'bold');
      doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, pageHeight - 7, {
        align: 'right',
      });
    }
  }

  // ==========================================
  // 1. MANIFESTO DE CARGA & ORDENS DE TRANSPORTE
  // ==========================================
  public exportManifesto(
    orders: TransportOrder[],
    options: PdfExportOptions = {}
  ): jsPDF {
    const orientation = options.orientation || 'landscape';
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const docId = `MAN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const filtered = options.filterStatus
      ? orders.filter((o) => o.status === options.filterStatus)
      : orders;

    const totalValor = filtered.reduce((acc, o) => acc + (o.totalAmount || o.freightBaseValue || 0), 0);
    const totalVolume = filtered.reduce((acc, o) => acc + (o.cargoWeightTon || 0), 0);

    const startY = this.drawHeader(
      doc,
      'Manifesto de Carga & Guia de Transporte de Mercadorias',
      'Despacho Operacional de Transportes Rodoviários — Conformidade com MINTRANS / AGT',
      [
        { label: 'Referência', value: docId },
        { label: 'Data de Emissão', value: this.formatDateTime(new Date().toISOString()) },
        { label: 'Total Ordens', value: `${filtered.length} despachos` },
        { label: 'Peso / Carga Total', value: `${totalVolume.toLocaleString('pt-AO')} Ton` },
        { label: 'Valor Total Fretado', value: this.formatCurrency(totalValor) },
        { label: 'Emitido Por', value: options.generatedBy?.name || 'Central de Tráfego' },
      ],
      orientation
    );

    const head = [
      [
        'Nº Ordem',
        'Cliente / Consignatário',
        'Origem',
        'Destino',
        'Carga / Descrição',
        'Viatura ID',
        'Motorista ID',
        'Peso (Ton)',
        'Valor Total',
        'Status',
      ],
    ];

    const body = filtered.map((o) => [
      o.id,
      o.clientName || 'Cliente Diverso',
      o.originCity || 'Luanda',
      o.destinationCity || 'Província',
      o.cargoDescription || o.cargoType || 'Mercadoria Geral',
      o.assignedVehicleId || 'A Atribuir',
      o.assignedDriverId || 'A Escalar',
      `${(o.cargoWeightTon || 0).toLocaleString('pt-AO')} Ton`,
      this.formatCurrency(o.totalAmount || o.freightBaseValue),
      o.status.replace(/_/g, ' ').toUpperCase(),
    ]);

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [19, 28, 36],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 24, fontStyle: 'bold' },
        1: { cellWidth: 40 },
        2: { cellWidth: 24 },
        3: { cellWidth: 24 },
        4: { cellWidth: 36 },
        5: { cellWidth: 24, fontStyle: 'bold' },
        6: { cellWidth: 24 },
        7: { cellWidth: 20, halign: 'right' },
        8: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
        9: { cellWidth: 24, halign: 'center' },
      },
    });

    const finalY = (doc as any).lastAutoTable?.finalY || startY + 60;
    if (options.includeSignatures !== false) {
      this.drawSignatures(doc, finalY);
    }
    this.drawFooters(doc, docId);

    return doc;
  }

  // ==========================================
  // 2. ESCALA & REGISTO DE MOTORISTAS
  // ==========================================
  public exportEscalaMotoristas(
    drivers: Driver[],
    options: PdfExportOptions = {}
  ): jsPDF {
    const orientation = options.orientation || 'landscape';
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const docId = `ESC-MOT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const filtered = options.filterStatus
      ? drivers.filter((d) => d.status === options.filterStatus)
      : drivers;

    const emViagem = filtered.filter((d) => d.status === 'em_viagem').length;
    const disponiveis = filtered.filter((d) => d.status === 'disponivel').length;

    const startY = this.drawHeader(
      doc,
      'Escala Oficial & Roster Geral de Motoristas',
      'Gestão de Condutores Pesados TIR — Controlo de Habilitações, Medicina do Trabalho e Alocação',
      [
        { label: 'Referência', value: docId },
        { label: 'Data de Emissão', value: this.formatDateTime(new Date().toISOString()) },
        { label: 'Total Motoristas', value: `${filtered.length} condutores` },
        { label: 'Em Viagem / Rota', value: `${emViagem} condutores` },
        { label: 'Disponíveis no Pátio', value: `${disponiveis} condutores` },
        { label: 'Gestor Responsável', value: options.generatedBy?.name || 'Direção de RH' },
      ],
      orientation
    );

    const head = [
      [
        'Nº Mec.',
        'Nome do Motorista',
        'Carta de Condução',
        'Cartão Tacógrafo',
        'Validade Cartão',
        'Exame Médico',
        'Viatura Alocada',
        'Assiduidade',
        'Horas Condução Hoje',
        'Status Operacional',
      ],
    ];

    const body = filtered.map((d) => [
      d.employeeNumber || d.id,
      d.name,
      d.licenseNumber || '—',
      d.tachographCardNumber || '—',
      this.formatDate(d.cardExpiryDate),
      this.formatDate(d.medicalExamExpiryDate),
      d.assignedVehicleId || 'Pátio Luanda',
      d.attendanceStatus || 'EM_SERVICO',
      `${d.drivingHoursToday || 0}h / 9h max`,
      (d.status || 'disponivel').replace(/_/g, ' ').toUpperCase(),
    ]);

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [19, 28, 36],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 20, fontStyle: 'bold' },
        1: { cellWidth: 44, fontStyle: 'bold' },
        2: { cellWidth: 26 },
        3: { cellWidth: 28 },
        4: { cellWidth: 24 },
        5: { cellWidth: 24 },
        6: { cellWidth: 26, fontStyle: 'bold' },
        7: { cellWidth: 26, halign: 'center' },
        8: { cellWidth: 24, halign: 'center' },
        9: { cellWidth: 26, halign: 'center' },
      },
    });

    const finalY = (doc as any).lastAutoTable?.finalY || startY + 60;
    if (options.includeSignatures !== false) {
      this.drawSignatures(doc, finalY);
    }
    this.drawFooters(doc, docId);

    return doc;
  }

  // ==========================================
  // 3. INVENTÁRIO DE FROTA
  // ==========================================
  public exportInventarioFrota(
    vehicles: Vehicle[],
    options: PdfExportOptions = {}
  ): jsPDF {
    const orientation = options.orientation || 'landscape';
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const docId = `FROTA-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const filtered = options.filterStatus
      ? vehicles.filter((v) => v.status === options.filterStatus)
      : vehicles;

    const disponiveis = filtered.filter((v) => v.status === 'disponivel').length;
    const emRota = filtered.filter((v) => v.status === 'em_rota').length;
    const manutencao = filtered.filter((v) => v.status === 'manutencao').length;

    const startY = this.drawHeader(
      doc,
      'Inventário Geral de Equipamentos & Prontidão da Frota',
      'Gestão Patrimonial de Ativos Rodoviários — Cavalos Mecânicos e Semirreboques',
      [
        { label: 'Referência', value: docId },
        { label: 'Data de Emissão', value: this.formatDateTime(new Date().toISOString()) },
        { label: 'Total Veículos', value: `${filtered.length} unidades` },
        { label: 'Disponíveis', value: `${disponiveis} ativos` },
        { label: 'Em Rota Ativa', value: `${emRota} unidades` },
        { label: 'Em Manutenção', value: `${manutencao} unidades` },
      ],
      orientation
    );

    const head = [
      [
        'Matrícula',
        'Modelo / Equipamento',
        'Ano',
        'Tipo Configuração',
        'Capacidade Tanque',
        'Odómetro (Km)',
        'Inspeção Técnica',
        'Motorista Atual',
        'Checklist Saída',
        'Estado Técnico',
      ],
    ];

    const body = filtered.map((v) => [
      v.plate,
      v.model || 'Trator Pesado',
      String(v.year || '2024'),
      v.type || 'Trator',
      `${(v.tankCapacityLiters || 400).toLocaleString('pt-AO')} L`,
      `${(v.currentOdometerKm || 0).toLocaleString('pt-AO')} Km`,
      this.formatDate(v.inspectionDueDate),
      v.currentDriverId || 'Rotativo',
      v.checklistApproved ? 'CONFORME (OK)' : 'PENDENTE',
      (v.status || 'disponivel').replace(/_/g, ' ').toUpperCase(),
    ]);

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [19, 28, 36],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 26, fontStyle: 'bold' },
        1: { cellWidth: 42, fontStyle: 'bold' },
        2: { cellWidth: 16, halign: 'center' },
        3: { cellWidth: 30 },
        4: { cellWidth: 26, halign: 'right' },
        5: { cellWidth: 26, halign: 'right' },
        6: { cellWidth: 26 },
        7: { cellWidth: 28 },
        8: { cellWidth: 26, halign: 'center' },
        9: { cellWidth: 24, halign: 'center' },
      },
    });

    const finalY = (doc as any).lastAutoTable?.finalY || startY + 60;
    if (options.includeSignatures !== false) {
      this.drawSignatures(doc, finalY);
    }
    this.drawFooters(doc, docId);

    return doc;
  }

  // ==========================================
  // 4. EXTRATO DE FATURAÇÃO & TRIBUTAÇÃO AGT
  // ==========================================
  public exportFaturacao(
    invoices: Invoice[],
    options: PdfExportOptions = {}
  ): jsPDF {
    const orientation = options.orientation || 'landscape';
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const docId = `FAT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const totalFaturado = invoices.reduce((acc, i) => acc + (i.total || 0), 0);
    const totalPago = invoices.filter((i) => i.status === 'PAGO').reduce((acc, i) => acc + (i.total || 0), 0);
    const totalPendente = totalFaturado - totalPago;

    const startY = this.drawHeader(
      doc,
      'Extrato de Faturação & Conformidade Fiscal AGT',
      'Faturas Comerciais, Pró-formas e Documentos Certificados — Regime Geral de IVA Angola',
      [
        { label: 'Referência', value: docId },
        { label: 'Data de Emissão', value: this.formatDateTime(new Date().toISOString()) },
        { label: 'Total Documentos', value: `${invoices.length} faturas` },
        { label: 'Total Faturado', value: this.formatCurrency(totalFaturado) },
        { label: 'Total Liquidado', value: this.formatCurrency(totalPago) },
        { label: 'Saldo Pendente', value: this.formatCurrency(totalPendente) },
      ],
      orientation
    );

    const head = [
      [
        'Nº Fatura',
        'Cliente Consignatário',
        'NIF Cliente',
        'Data Emissão',
        'Tipo Doc.',
        'Valor Tributável',
        'Taxa IVA',
        'Total com IVA',
        'Estado Liquidação',
        'Certificação AGT',
      ],
    ];

    const body = invoices.map((inv) => {
      const subtotal = inv.subtotal || inv.total / 1.14;
      return [
        inv.invoiceNumber || inv.id,
        inv.clientName || 'Cliente Diverso',
        inv.clientTaxId || '5417082910',
        this.formatDate(inv.issuedAt),
        inv.type,
        this.formatCurrency(subtotal),
        '14% (Geral)',
        this.formatCurrency(inv.total),
        inv.status,
        inv.hashAgt ? `Certificado (${inv.hashAgt.substring(0, 8)})` : 'Assinado Eletronicamente',
      ];
    });

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [19, 28, 36],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 26, fontStyle: 'bold' },
        1: { cellWidth: 46 },
        2: { cellWidth: 26 },
        3: { cellWidth: 22 },
        4: { cellWidth: 24, halign: 'center' },
        5: { cellWidth: 26, halign: 'right' },
        6: { cellWidth: 20, halign: 'center' },
        7: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
        8: { cellWidth: 24, halign: 'center' },
        9: { cellWidth: 32, fontSize: 6.5 },
      },
    });

    const finalY = (doc as any).lastAutoTable?.finalY || startY + 60;
    if (options.includeSignatures !== false) {
      this.drawSignatures(doc, finalY);
    }
    this.drawFooters(doc, docId);

    return doc;
  }

  // ==========================================
  // 5. MAPA DE MANUTENÇÃO CMMS
  // ==========================================
  public exportManutencao(
    records: MaintenanceRecord[],
    options: PdfExportOptions = {}
  ): jsPDF {
    const orientation = options.orientation || 'landscape';
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const docId = `CMMS-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const totalCusto = records.reduce((acc, r) => acc + (r.realCost || r.estimatedCost || 0), 0);

    const startY = this.drawHeader(
      doc,
      'Mapa de Manutenção Preventiva & Corretiva (CMMS)',
      'Ordens de Trabalho Mecânica, Peças de Desgaste e Certificação de Confiabilidade',
      [
        { label: 'Referência', value: docId },
        { label: 'Data de Emissão', value: this.formatDateTime(new Date().toISOString()) },
        { label: 'Total O.T.', value: `${records.length} ordens de serviço` },
        { label: 'Custo Total de Oficina', value: this.formatCurrency(totalCusto) },
        { label: 'Oficina Central', value: 'Base Operacional Luanda' },
        { label: 'Responsável Técnico', value: options.generatedBy?.name || 'Chefia de Manutenção' },
      ],
      orientation
    );

    const head = [
      [
        'Nº O.T.',
        'Viatura ID',
        'Tipo Intervenção',
        'Descrição da Reparação',
        'Técnico Responsável',
        'Data Entrada',
        'Custo Oficina',
        'Teste Estrada (Qualidade)',
        'Status O.T.',
      ],
    ];

    const body = records.map((r) => [
      r.orderNumber || r.id,
      r.vehicleId,
      r.type,
      r.description || 'Revisão periódica programada',
      r.technician?.name || 'Oficina Central',
      this.formatDate(r.openedAt),
      this.formatCurrency(r.realCost || r.estimatedCost),
      r.qualityGate?.roadTestPassed ? 'TESTE APROVADO' : 'EM REVISÃO',
      r.status,
    ]);

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [19, 28, 36],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 24, fontStyle: 'bold' },
        1: { cellWidth: 26, fontStyle: 'bold' },
        2: { cellWidth: 32 },
        3: { cellWidth: 64 },
        4: { cellWidth: 34 },
        5: { cellWidth: 24 },
        6: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
        7: { cellWidth: 26, halign: 'center' },
        8: { cellWidth: 24, halign: 'center' },
      },
    });

    const finalY = (doc as any).lastAutoTable?.finalY || startY + 60;
    if (options.includeSignatures !== false) {
      this.drawSignatures(doc, finalY);
    }
    this.drawFooters(doc, docId);

    return doc;
  }

  // ==========================================
  // 6. BOLETIM DE COMBUSTÍVEL
  // ==========================================
  public exportCombustivel(
    records: FuelRecord[],
    options: PdfExportOptions = {}
  ): jsPDF {
    const orientation = options.orientation || 'landscape';
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const docId = `COMB-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const totalLitros = records.reduce((acc, r) => acc + (r.liters || 0), 0);
    const totalCusto = records.reduce(
      (acc, r) => acc + (r.totalCost || r.costEur * 950 || r.liters * (r.costPerLiter || 300)),
      0
    );
    const mediaKzLitro = totalLitros > 0 ? totalCusto / totalLitros : 300;

    const startY = this.drawHeader(
      doc,
      'Boletim de Abastecimento & Auditoria Térmica de Combustível',
      'Controlo de Consumo de Gasóleo, Prevenção Anti-Furto e Eficiência Energética',
      [
        { label: 'Referência', value: docId },
        { label: 'Data de Emissão', value: this.formatDateTime(new Date().toISOString()) },
        { label: 'Total Registos', value: `${records.length} abastecimentos` },
        { label: 'Volume Total', value: `${totalLitros.toLocaleString('pt-AO')} Litros` },
        { label: 'Gasto Total Gasóleo', value: this.formatCurrency(totalCusto) },
        { label: 'Preço Médio / Litro', value: `${mediaKzLitro.toFixed(1)} Kz/L` },
      ],
      orientation
    );

    const head = [
      [
        'ID Registo',
        'Viatura ID',
        'Data / Hora',
        'Posto Abastecedor',
        'Litros',
        'Preço Unit.',
        'Valor Total',
        'Odómetro',
        'Média Km/L',
        'Auditoria Consumo',
      ],
    ];

    const body = records.map((r) => {
      const cost = r.totalCost || r.costEur * 950 || r.liters * (r.costPerLiter || 300);
      return [
        r.id,
        r.vehicleId,
        this.formatDateTime(r.date || r.timestamp),
        r.station || r.stationName || 'Sonangol Central',
        `${(r.liters || 0).toLocaleString('pt-AO')} L`,
        `${(r.costPerLiter || 300).toFixed(0)} Kz`,
        this.formatCurrency(cost),
        `${(r.odometerKm || 0).toLocaleString('pt-AO')} Km`,
        `${(r.kmPerLiter || 2.7).toFixed(2)} Km/L`,
        (r.kmPerLiter || 2.7) < 2.0 ? 'DESVIO SUSPEITO' : 'CONFORME',
      ];
    });

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [19, 28, 36],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 24, fontStyle: 'bold' },
        1: { cellWidth: 26, fontStyle: 'bold' },
        2: { cellWidth: 28 },
        3: { cellWidth: 42 },
        4: { cellWidth: 22, halign: 'right' },
        5: { cellWidth: 22, halign: 'right' },
        6: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
        7: { cellWidth: 26, halign: 'right' },
        8: { cellWidth: 24, halign: 'center' },
        9: { cellWidth: 28, halign: 'center' },
      },
    });

    const finalY = (doc as any).lastAutoTable?.finalY || startY + 60;
    if (options.includeSignatures !== false) {
      this.drawSignatures(doc, finalY);
    }
    this.drawFooters(doc, docId);

    return doc;
  }

  // ==========================================
  // 7. REGISTO DE OCORRÊNCIAS & SEGURANÇA
  // ==========================================
  public exportOcorrencias(
    incidents: Incident[],
    options: PdfExportOptions = {}
  ): jsPDF {
    const orientation = options.orientation || 'landscape';
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const docId = `INC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const criticos = incidents.filter((i) => i.severity === 'CRITICA').length;

    const startY = this.drawHeader(
      doc,
      'Livro Oficial de Ocorrências, Avarias & Sinistros Rodoviários',
      'Auditoria de Segurança Rodoviária, HSE e Seguro de Responsabilidade Civil',
      [
        { label: 'Referência', value: docId },
        { label: 'Data de Emissão', value: this.formatDateTime(new Date().toISOString()) },
        { label: 'Total Incidentes', value: `${incidents.length} ocorrências` },
        { label: 'Casos Críticos', value: `${criticos} casos graves` },
        { label: 'Base Operacional', value: 'Luanda - Pátio Central' },
        { label: 'Responsável HSE', value: options.generatedBy?.name || 'Direção de Segurança' },
      ],
      orientation
    );

    const head = [
      [
        'ID Caso',
        'Viatura ID',
        'Tipo Ocorrência',
        'Data / Hora',
        'Localização / Estrada',
        'Severidade',
        'Descrição da Ocorrência',
        'Resolução / Status',
      ],
    ];

    const body = incidents.map((inc) => [
      inc.id,
      inc.vehicleId,
      inc.type.replace(/_/g, ' '),
      this.formatDateTime(inc.timestamp),
      inc.location || 'Estrada Nacional',
      inc.severity,
      inc.description || 'Sem detalhes registados',
      inc.status.replace(/_/g, ' '),
    ]);

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [19, 28, 36],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 24, fontStyle: 'bold' },
        1: { cellWidth: 26, fontStyle: 'bold' },
        2: { cellWidth: 34 },
        3: { cellWidth: 28 },
        4: { cellWidth: 40 },
        5: { cellWidth: 24, halign: 'center' },
        6: { cellWidth: 70 },
        7: { cellWidth: 32, halign: 'center' },
      },
    });

    const finalY = (doc as any).lastAutoTable?.finalY || startY + 60;
    if (options.includeSignatures !== false) {
      this.drawSignatures(doc, finalY);
    }
    this.drawFooters(doc, docId);

    return doc;
  }

  // ==========================================
  // 8. CHECKLISTS PRÉ-VIAGEM
  // ==========================================
  public exportChecklists(
    checklists: PreTripChecklist[],
    options: PdfExportOptions = {}
  ): jsPDF {
    const orientation = options.orientation || 'landscape';
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const docId = `CHK-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const totalAprovados = checklists.filter((c) => c.approved).length;
    const totalReprovados = checklists.filter((c) => !c.approved).length;

    const startY = this.drawHeader(
      doc,
      'Auditoria de Checklists Pré-Viagem & Inspeções de Segurança',
      'Procedimento de Inspecção Diária — Confiabilidade Operacional antes da Saída do Pátio',
      [
        { label: 'Referência', value: docId },
        { label: 'Data de Emissão', value: this.formatDateTime(new Date().toISOString()) },
        { label: 'Total Inspecções', value: `${checklists.length} checklists` },
        { label: 'Aprovados p/ Saída', value: `${totalAprovados} viaturas` },
        { label: 'Reprovados / Bloqueio', value: `${totalReprovados} viaturas` },
        { label: 'Inspetor Chefe', value: options.generatedBy?.name || 'Chefia de Parque' },
      ],
      orientation
    );

    const head = [
      [
        'Nº Checklist',
        'Viatura ID',
        'Motorista ID',
        'Data / Hora Inspeção',
        'Pneus',
        'Travões',
        'Fluidos & Níveis',
        'Luzes & Sinalização',
        'Documentos a Bordo',
        'Veredicto Final',
      ],
    ];

    const body = checklists.map((c) => [
      c.id,
      c.vehicleId,
      c.driverId || 'Condutor Designado',
      this.formatDateTime(c.date),
      c.tiresOk ? 'CONFORME' : 'NÃO CONFORME',
      c.brakesOk ? 'CONFORME' : 'NÃO CONFORME',
      c.fluidsOk ? 'CONFORME' : 'NÃO CONFORME',
      c.lightsOk ? 'CONFORME' : 'NÃO CONFORME',
      c.documentsOk ? 'CONFORME' : 'NÃO CONFORME',
      c.approved ? 'APROVADO' : 'REPROVADO',
    ]);

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 2.2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [19, 28, 36],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 24, fontStyle: 'bold' },
        1: { cellWidth: 26, fontStyle: 'bold' },
        2: { cellWidth: 28 },
        3: { cellWidth: 28 },
        4: { cellWidth: 26, halign: 'center' },
        5: { cellWidth: 26, halign: 'center' },
        6: { cellWidth: 26, halign: 'center' },
        7: { cellWidth: 28, halign: 'center' },
        8: { cellWidth: 28, halign: 'center' },
        9: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
      },
    });

    const finalY = (doc as any).lastAutoTable?.finalY || startY + 60;
    if (options.includeSignatures !== false) {
      this.drawSignatures(doc, finalY);
    }
    this.drawFooters(doc, docId);

    return doc;
  }

  // ==========================================
  // 9. RELATÓRIOS GERENCIAIS (CPK, FOLHA SALARIAL)
  // ==========================================
  public exportManagementReport(
    report: SavedManagementReport,
    options: PdfExportOptions = {}
  ): jsPDF {
    const orientation = options.orientation || 'landscape';
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const docId = report.id;

    const metadataRows = [
      { label: 'Código do Relatório', value: report.id },
      { label: 'Data de Emissão', value: this.formatDateTime(report.generatedAt) },
      { label: 'Período Auditado', value: report.periodLabel },
      { label: 'Elaborado Por', value: `${report.generatedBy.name} (${report.generatedBy.role})` },
    ];

    if (report.summaryMetrics?.totalKm !== undefined) {
      metadataRows.push({
        label: 'Total Km Rodados',
        value: `${Number(report.summaryMetrics.totalKm).toLocaleString('pt-AO')} Km`,
      });
    }
    if (report.summaryMetrics?.cpkMedioAoa !== undefined) {
      metadataRows.push({
        label: 'CPK Médio',
        value: `${Number(report.summaryMetrics.cpkMedioAoa).toFixed(2)} Kz/Km`,
      });
    }
    if (report.summaryMetrics?.totalBrutoAoa !== undefined) {
      metadataRows.push({
        label: 'Massa Salarial Bruta',
        value: this.formatCurrency(Number(report.summaryMetrics.totalBrutoAoa)),
      });
    }
    if (report.summaryMetrics?.totalLiquidoAoa !== undefined) {
      metadataRows.push({
        label: 'Líquido a Pagar',
        value: this.formatCurrency(Number(report.summaryMetrics.totalLiquidoAoa)),
      });
    }

    const startY = this.drawHeader(
      doc,
      report.title,
      'Relatório Estratégico de Gestão Operacional & Controladoria Financeira',
      metadataRows.slice(0, 6),
      orientation
    );

    const head = [report.tableHeaders];
    const body = report.tableRows.map((row) =>
      row.map((cell) => (cell !== undefined && cell !== null ? String(cell) : '—'))
    );

    autoTable(doc, {
      startY,
      head,
      body,
      theme: 'grid',
      styles: {
        fontSize: 7.2,
        cellPadding: 2,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [19, 28, 36],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
    });

    const finalY = (doc as any).lastAutoTable?.finalY || startY + 60;
    if (options.includeSignatures !== false) {
      this.drawSignatures(doc, finalY);
    }
    this.drawFooters(doc, docId);

    return doc;
  }

  /**
   * Baixa diretamente o documento gerado com um nome de ficheiro amigável
   */
  public downloadPdf(doc: jsPDF, filename: string): void {
    const cleanName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    doc.save(cleanName);
  }
}

export const pdfExportService = new PdfExportService();
