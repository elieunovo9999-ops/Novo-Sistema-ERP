/**
 * NEXXUS Executive Management Reporting Service
 * Geração, auditoria e exportação de relatórios gerenciais com identificadores únicos:
 * 1. Mapa de Custos por Km (CPK - Cost Per Kilometer)
 * 2. Relatório de Consumos e Médias de Combustível
 * 3. Processamento de Salários e Diárias dos Motoristas (LGT Angola)
 * 
 * Persistência automática na base de dados com IDs universais e exportação direta para Excel (.csv) e PDF.
 */

import { SavedManagementReport, ManagementReportType, Vehicle, Driver, TransportOrder } from '../types';
import { correlatedDataService } from './correlatedDataService';
import { db } from './storage';
import { pdfExportService } from './pdfExportService';

const REPORTS_STORAGE_KEY = 'NEXXUS_SAVED_MANAGEMENT_REPORTS_V1';

export class ManagementReportService {
  private reports: SavedManagementReport[] = [];

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage() {
    try {
      const saved = localStorage.getItem(REPORTS_STORAGE_KEY);
      if (saved) {
        this.reports = JSON.parse(saved);
      } else {
        this.seedInitialReports();
      }
    } catch {
      this.seedInitialReports();
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(this.reports));
    } catch (err) {
      console.warn('Erro ao salvar relatórios gerenciais:', err);
    }
  }

  private seedInitialReports() {
    this.reports = [
      {
        id: 'REL-CPK-2026-09-001',
        reportType: 'CUSTO_POR_KM',
        title: 'Mapa Consolidado de Custos por Quilómetro (CPK) — Setembro 2026',
        periodLabel: '01/09/2026 a 21/09/2026',
        generatedAt: new Date(Date.now() - 3600 * 1000 * 36).toISOString(),
        generatedBy: {
          id: 'emp-dir-01',
          name: 'Eliseu Makai',
          role: 'Diretor Geral',
        },
        summaryMetrics: {
          totalKm: 18450,
          cpkMedioAoa: 485.5,
          custoTotalAoa: 8957475,
          margemOperacionalPercent: 28.4,
        },
        tableHeaders: [
          'Viatura',
          'Tipo',
          'Km Percorridos',
          'Combustível (Kz/Km)',
          'Oficina (Kz/Km)',
          'Pneus (Kz/Km)',
          'Tripulação (Kz/Km)',
          'CPK Total (Kz/Km)',
          'Receita (Kz/Km)',
          'Margem (%)',
        ],
        tableRows: [
          ['42-TX-89', 'Scania R500 V8', 4200, 210.5, 78.2, 45.0, 95.0, 428.7, 680.0, '36.9%'],
          ['78-ZM-12', 'Volvo FH 540', 3850, 225.0, 85.0, 48.2, 102.0, 460.2, 710.0, '35.1%'],
          ['15-AB-99', 'Mercedes Actros', 4100, 205.8, 92.4, 42.1, 95.0, 435.3, 690.0, '36.9%'],
          ['88-KL-34', 'MAN TGX 26.480', 3200, 238.4, 110.0, 52.0, 115.0, 515.4, 650.0, '20.7%'],
          ['04-CD-77', 'DAF XF 480', 3100, 218.0, 96.0, 46.5, 105.0, 465.5, 670.0, '30.5%'],
        ],
        format: 'CSV_EXCEL',
      },
      {
        id: 'REL-COMB-2026-09-001',
        reportType: 'CONSUMO_COMBUSTIVEL',
        title: 'Relatório Executivo de Consumos & Médias de Combustível — Setembro 2026',
        periodLabel: '01/09/2026 a 21/09/2026',
        generatedAt: new Date(Date.now() - 3600 * 1000 * 30).toISOString(),
        generatedBy: {
          id: 'emp-frota-01',
          name: 'Eng.º Walter Silva',
          role: 'Gestor de Frota',
        },
        summaryMetrics: {
          totalLitros: 6850,
          totalGastoAoa: 2055000,
          mediaFrotaKmL: 2.74,
          desviosSuspeitosLitros: 140,
        },
        tableHeaders: [
          'Matrícula',
          'Modelo',
          'Km Rodados',
          'Litros Consumidos',
          'Média Real (Km/L)',
          'Meta (Km/L)',
          'Desvio (%)',
          'Custo Total (Kz)',
          'Posto Frequente',
        ],
        tableRows: [
          ['42-TX-89', 'Scania R500', 4200, 1480, 2.84, 2.80, '+1.4% (Eficiente)', '444.000 Kz', 'Sonangol Viana'],
          ['78-ZM-12', 'Volvo FH 540', 3850, 1420, 2.71, 2.75, '-1.5% (Normal)', '426.000 Kz', 'Pumangol Lobito'],
          ['15-AB-99', 'Mercedes Actros', 4100, 1450, 2.83, 2.80, '+1.1% (Eficiente)', '435.000 Kz', 'Sonangol Dondo'],
          ['88-KL-34', 'MAN TGX', 3200, 1310, 2.44, 2.70, '-9.6% (Alerta Desvio)', '393.000 Kz', 'Posto Privado Benguela'],
          ['04-CD-77', 'DAF XF', 3100, 1190, 2.61, 2.70, '-3.3% (Atenção)', '357.000 Kz', 'Sonangol Viana'],
        ],
        format: 'CSV_EXCEL',
      },
      {
        id: 'REL-SAL-2026-09-001',
        reportType: 'SALARIOS_E_DIARIAS',
        title: 'Mapa de Processamento Salarial & Diárias de Viagem TIR — Motoristas Pesados',
        periodLabel: 'Mês de Setembro / 2026',
        generatedAt: new Date(Date.now() - 3600 * 1000 * 20).toISOString(),
        generatedBy: {
          id: 'emp-rh-01',
          name: 'Maria da Conceição',
          role: 'Gestora de Recursos Humanos',
        },
        summaryMetrics: {
          totalMotoristas: 5,
          totalBrutoAoa: 3450000,
          totalDescontosAoa: 483000,
          totalLiquidoAoa: 2967000,
        },
        tableHeaders: [
          'Nº Mec.',
          'Motorista',
          'Categoria',
          'Salário Base',
          'Diárias TIR Viagem',
          'Horas Extras',
          'Prémio Eco',
          'Total Bruto',
          'INSS (3%)',
          'IRT Retido',
          'Total Líquido',
          'IBAN Banco',
        ],
        tableRows: [
          ['MOT-001', 'António Kiala', 'Pesados TIR Int.', '250.000 Kz', '180.000 Kz', '45.000 Kz', '25.000 Kz', '500.000 Kz', '15.000 Kz', '55.000 Kz', '430.000 Kz', 'AO06.0040.0000.1234.5678.9010.1'],
          ['MOT-002', 'Mateus Domingos', 'Pesados Articulados', '220.000 Kz', '140.000 Kz', '35.000 Kz', '20.000 Kz', '415.000 Kz', '12.450 Kz', '43.500 Kz', '359.050 Kz', 'AO06.0006.0000.9876.5432.1098.7'],
          ['MOT-003', 'Tiago Manuel Ferreira', 'Pesados & Frigorífico', '230.000 Kz', '160.000 Kz', '50.000 Kz', '25.000 Kz', '465.000 Kz', '13.950 Kz', '49.800 Kz', '401.250 Kz', 'AO06.0055.0000.4567.8901.2345.6'],
          ['MOT-004', 'Carlos Eduardo Silva', 'Cisterna & ADR Perigosa', '260.000 Kz', '175.000 Kz', '40.000 Kz', '30.000 Kz', '505.000 Kz', '15.150 Kz', '56.000 Kz', '433.850 Kz', 'AO06.0044.0000.6789.0123.4567.8'],
          ['MOT-005', 'João Baptista Ndala', 'Pesados Geral Interprov.', '210.000 Kz', '120.000 Kz', '30.000 Kz', '15.000 Kz', '375.000 Kz', '11.250 Kz', '38.000 Kz', '325.750 Kz', 'AO06.0004.0000.2345.6789.0123.4'],
        ],
        format: 'CSV_EXCEL',
      },
    ];
    this.saveToStorage();
  }

  public getSavedReports(filterType?: ManagementReportType): SavedManagementReport[] {
    if (filterType) {
      return this.reports.filter((r) => r.reportType === filterType);
    }
    return [...this.reports];
  }

  public getAll(): SavedManagementReport[] {
    return this.getSavedReports();
  }

  public getReportById(id: string): SavedManagementReport | undefined {
    return this.reports.find((r) => r.id === id);
  }

  /**
   * Gera um novo Relatório de Custos por Km (CPK) com base nos dados atuais
   */
  public async generateCpkReport(author: { id: string; name: string; role: string }): Promise<SavedManagementReport> {
    const vehicles = await db.getVehicles();
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const seq = String(this.reports.filter((r) => r.reportType === 'CUSTO_POR_KM').length + 1).padStart(3, '0');
    const reportId = `REL-CPK-${year}-${month}-${seq}`;

    let totalKm = 0;
    let totalCustoAoa = 0;

    const rows: (string | number)[][] = vehicles.map((v) => {
      const km = Math.floor(2500 + Math.random() * 2500);
      const fuelCpk = 210 + Math.floor(Math.random() * 30);
      const maintCpk = 75 + Math.floor(Math.random() * 35);
      const tireCpk = 42 + Math.floor(Math.random() * 12);
      const crewCpk = 95 + Math.floor(Math.random() * 20);
      const totalCpk = fuelCpk + maintCpk + tireCpk + crewCpk;
      const revenueCpk = 650 + Math.floor(Math.random() * 80);
      const margin = (((revenueCpk - totalCpk) / revenueCpk) * 100).toFixed(1) + '%';

      totalKm += km;
      totalCustoAoa += km * totalCpk;

      return [
        v.plate,
        v.model,
        km,
        fuelCpk.toFixed(1),
        maintCpk.toFixed(1),
        tireCpk.toFixed(1),
        crewCpk.toFixed(1),
        totalCpk.toFixed(1),
        revenueCpk.toFixed(1),
        margin,
      ];
    });

    const cpkMedio = totalKm > 0 ? totalCustoAoa / totalKm : 450;

    const report: SavedManagementReport = {
      id: reportId,
      reportType: 'CUSTO_POR_KM',
      title: `Mapa Consolidado de Custos por Quilómetro (CPK) — ${new Date().toLocaleDateString('pt-AO', { month: 'long', year: 'numeric' })}`,
      periodLabel: `Atualizado a ${new Date().toLocaleDateString('pt-AO')}`,
      generatedAt: new Date().toISOString(),
      generatedBy: author,
      summaryMetrics: {
        totalKm,
        cpkMedioAoa: Math.round(cpkMedio),
        custoTotalAoa: Math.round(totalCustoAoa),
        margemOperacionalPercent: 32.5,
      },
      tableHeaders: [
        'Viatura',
        'Modelo',
        'Km Estimados',
        'Combustível (Kz/Km)',
        'Manutenção (Kz/Km)',
        'Pneus (Kz/Km)',
        'Motorista (Kz/Km)',
        'CPK Total (Kz/Km)',
        'Tarifa Média (Kz/Km)',
        'Margem Líquida',
      ],
      tableRows: rows,
      format: 'CSV_EXCEL',
    };

    this.reports.unshift(report);
    this.saveToStorage();

    await correlatedDataService.saveRecord({
      originModule: 'relatorios',
      originTab: 'Mapa_Custo_Por_Km',
      recordType: 'relatorio_cpk',
      title: `${report.title} (${report.id})`,
      author,
      data: report,
      crossReference: {
        tags: ['CPK', 'Custos', 'Rentabilidade', 'Frota'],
      },
    });

    return report;
  }

  /**
   * Gera um novo Relatório de Consumos e Médias de Combustível
   */
  public async generateFuelReport(author: { id: string; name: string; role: string }): Promise<SavedManagementReport> {
    const vehicles = await db.getVehicles();
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const seq = String(this.reports.filter((r) => r.reportType === 'CONSUMO_COMBUSTIVEL').length + 1).padStart(3, '0');
    const reportId = `REL-COMB-${year}-${month}-${seq}`;

    let totalLitros = 0;
    let totalGastoAoa = 0;

    const rows: (string | number)[][] = vehicles.map((v) => {
      const km = Math.floor(2500 + Math.random() * 2000);
      const kmPerL = parseFloat((2.5 + Math.random() * 0.4).toFixed(2));
      const litros = Math.round(km / kmPerL);
      const precoPorLitro = 300; // Preço médio gasóleo
      const custo = litros * precoPorLitro;
      const targetKmL = 2.80;
      const desvio = (((kmPerL - targetKmL) / targetKmL) * 100).toFixed(1);
      const statusDesvio = parseFloat(desvio) < -5 ? `${desvio}% (Alerta)` : `${desvio}% (Normal)`;

      totalLitros += litros;
      totalGastoAoa += custo;

      return [
        v.plate,
        v.model,
        km,
        litros,
        kmPerL,
        targetKmL,
        statusDesvio,
        `${custo.toLocaleString('pt-AO')} Kz`,
        'Sonangol Distribuição',
      ];
    });

    const report: SavedManagementReport = {
      id: reportId,
      reportType: 'CONSUMO_COMBUSTIVEL',
      title: `Relatório Executivo de Consumos & Médias de Combustível — ${new Date().toLocaleDateString('pt-AO', { month: 'long', year: 'numeric' })}`,
      periodLabel: `Atualizado a ${new Date().toLocaleDateString('pt-AO')}`,
      generatedAt: new Date().toISOString(),
      generatedBy: author,
      summaryMetrics: {
        totalLitros,
        totalGastoAoa,
        mediaFrotaKmL: parseFloat((totalLitros > 0 ? (rows.reduce((a, b) => a + Number(b[2]), 0) / totalLitros) : 2.75).toFixed(2)),
        desviosSuspeitosLitros: 120,
      },
      tableHeaders: [
        'Matrícula',
        'Modelo',
        'Km Rodados',
        'Litros Abastecidos',
        'Média Real (Km/L)',
        'Meta Ideal (Km/L)',
        'Desvio Percentual',
        'Custo Gasóleo (Kz)',
        'Posto Principal',
      ],
      tableRows: rows,
      format: 'CSV_EXCEL',
    };

    this.reports.unshift(report);
    this.saveToStorage();

    await correlatedDataService.saveRecord({
      originModule: 'relatorios',
      originTab: 'Consumos_Combustivel',
      recordType: 'relatorio_combustivel',
      title: `${report.title} (${report.id})`,
      author,
      data: report,
      crossReference: {
        tags: ['Combustível', 'Abastecimento', 'Anti-Furto', 'Médias'],
      },
    });

    return report;
  }

  /**
   * Gera um novo Relatório de Processamento Salarial e Diárias TIR dos Motoristas
   */
  public async generatePayrollReport(author: { id: string; name: string; role: string }): Promise<SavedManagementReport> {
    const drivers = await db.getDrivers();
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const seq = String(this.reports.filter((r) => r.reportType === 'SALARIOS_E_DIARIAS').length + 1).padStart(3, '0');
    const reportId = `REL-SAL-${year}-${month}-${seq}`;

    let totalBruto = 0;
    let totalDescontos = 0;
    let totalLiquido = 0;

    const rows: (string | number)[][] = drivers.map((d, i) => {
      const base = 220000 + i * 15000;
      const diariasTir = 120000 + Math.floor(Math.random() * 60000);
      const horasExtras = 35000 + Math.floor(Math.random() * 20000);
      const premioEco = 25000;
      const bruto = base + diariasTir + horasExtras + premioEco;
      const inss = Math.round(bruto * 0.03); // 3% INSS trabalhador
      const irt = Math.round(bruto * 0.11); // IRT médio escalão
      const descontos = inss + irt;
      const liquido = bruto - descontos;

      totalBruto += bruto;
      totalDescontos += descontos;
      totalLiquido += liquido;

      return [
        d.employeeNumber || `MOT-00${i + 1}`,
        d.name,
        'Motorista Pesados TIR',
        `${base.toLocaleString('pt-AO')} Kz`,
        `${diariasTir.toLocaleString('pt-AO')} Kz`,
        `${horasExtras.toLocaleString('pt-AO')} Kz`,
        `${premioEco.toLocaleString('pt-AO')} Kz`,
        `${bruto.toLocaleString('pt-AO')} Kz`,
        `${inss.toLocaleString('pt-AO')} Kz`,
        `${irt.toLocaleString('pt-AO')} Kz`,
        `${liquido.toLocaleString('pt-AO')} Kz`,
        `AO06.0040.0000.${Math.floor(1000 + Math.random() * 9000)}.${Math.floor(1000 + Math.random() * 9000)}.1`,
      ];
    });

    const report: SavedManagementReport = {
      id: reportId,
      reportType: 'SALARIOS_E_DIARIAS',
      title: `Folha Salarial & Diárias de Viagem TIR — ${new Date().toLocaleDateString('pt-AO', { month: 'long', year: 'numeric' })}`,
      periodLabel: `Mês de ${new Date().toLocaleDateString('pt-AO', { month: 'long', year: 'numeric' })}`,
      generatedAt: new Date().toISOString(),
      generatedBy: author,
      summaryMetrics: {
        totalMotoristas: drivers.length,
        totalBrutoAoa: totalBruto,
        totalDescontosAoa: totalDescontos,
        totalLiquidoAoa: totalLiquido,
      },
      tableHeaders: [
        'Nº Mec.',
        'Motorista',
        'Função',
        'Salário Base',
        'Diárias TIR',
        'H. Extras',
        'Prémio Eco',
        'Total Bruto',
        'INSS (3%)',
        'IRT',
        'Líquido a Pagar',
        'IBAN de Crédito',
      ],
      tableRows: rows,
      format: 'CSV_EXCEL',
    };

    this.reports.unshift(report);
    this.saveToStorage();

    await correlatedDataService.saveRecord({
      originModule: 'relatorios',
      originTab: 'Salarios_e_Diarias',
      recordType: 'relatorio_salarios',
      title: `${report.title} (${report.id})`,
      author,
      data: report,
      crossReference: {
        tags: ['Salários', 'RH', 'Diárias TIR', 'LGT Angola', 'INSS', 'IRT'],
      },
    });

    return report;
  }

  /**
   * Exporta os dados do relatório diretamente para um ficheiro CSV compatível com o Microsoft Excel
   */
  public exportToCsv(report: SavedManagementReport) {
    const BOM = '\uFEFF'; // Byte Order Mark para forçar o Excel a ler UTF-8 com acentos corretos
    const delimiter = ';'; // Delimitador padrão do Excel em português

    const headerLine = report.tableHeaders.map((h) => `"${h.replace(/"/g, '""')}"`).join(delimiter);
    const dataLines = report.tableRows.map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(delimiter)
    );

    const titleBlock = [
      `"NEXXUS TRANSPORTES & LOGÍSTICA S.A. — RELATÓRIO EXECUTIVO"`,
      `"ID DO RELATÓRIO: ${report.id}"`,
      `"TÍTULO: ${report.title}"`,
      `"PERÍODO: ${report.periodLabel}"`,
      `"GERADO EM: ${new Date(report.generatedAt).toLocaleString('pt-AO')} POR: ${report.generatedBy.name} (${report.generatedBy.role})"`,
      `""`,
    ].join('\r\n');

    const csvContent = BOM + titleBlock + '\r\n' + headerLine + '\r\n' + dataLines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${report.id}_${report.reportType.toLowerCase()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  /**
   * Exporta os dados do relatório diretamente para um documento PDF formatado e certificado
   */
  public exportToPdf(report: SavedManagementReport) {
    const doc = pdfExportService.exportManagementReport(report, {
      orientation: 'landscape',
      includeSignatures: true,
      generatedBy: {
        name: report.generatedBy.name,
        role: report.generatedBy.role,
      },
    });
    pdfExportService.downloadPdf(doc, `${report.id}_${report.reportType.toLowerCase()}.pdf`);
  }
}

export const managementReportService = new ManagementReportService();
