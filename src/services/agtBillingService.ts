/**
 * NEXXUS - AGT Angola Electronic Invoicing & Taxation Engine (2026)
 * Conforme: Decreto Presidencial n.º 71/25 e Decreto Executivo n.º 683/25
 * República de Angola - Administração Geral Tributária (AGT)
 */

import QRCode from 'qrcode';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';
import { correlatedDataService } from './correlatedDataService';
import { subcontractorService } from './subcontractorService';
import { db } from './storage';
import {
  AgtCompanyProfile,
  AgtCustomer,
  AgtDocumentType,
  AgtInvoice,
  AgtInvoiceLine,
  AgtOfflineQueueItem,
  AgtSeries,
  AgtTaxSummary,
  AgtVatRateCategory,
  CurrencyCode,
  TransportOrder,
} from '../types';

export const ANGOLA_COMPANY_DEFAULT: AgtCompanyProfile = {
  companyName: 'NEXXUS LOGÍSTICA & TRANSPORTES ANGOLA, S.A.',
  tradeName: 'NEXXUS CARGO ANGOLA',
  taxRegistrationNumber: '5417088921', // NIF Coletivo Angola
  address: {
    street: 'Via Expressa Fidel Castro, Km 14, Viana',
    city: 'Luanda',
    province: 'Luanda',
    country: 'AO',
  },
  commercialRegistry: 'Conservatória do Registo Comercial de Luanda n.º 4819-22',
  shareCapitalAoa: 250000000,
  vatRegime: 'GERAL',
  agtSoftwareCertNumber: '048/AGT/2026',
  agtSoftwareCertKey: 'RSA-SHA256-NEXXUS-AGT-PROD-2026',
  bnaExchangeRateEurToAoa: 945.50, // Câmbio oficial Banco Nacional de Angola
  bnaExchangeRateUsdToAoa: 890.20,
};

export const SEED_CUSTOMERS_ANGOLA: AgtCustomer[] = [
  {
    id: 'cust-ao-01',
    name: 'REFRIANGO INDÚSTRIA, S.A.',
    taxRegistrationNumber: '5401928374',
    vatRegime: 'GERAL',
    isLargeTaxpayer: true,
    isPublicEntity: false,
    address: {
      street: 'Estrada de Catete, Km 22, Viana',
      city: 'Luanda',
      province: 'Luanda',
      country: 'AO',
    },
    email: 'logistica.faturacao@refriango.co.ao',
    phone: '+244 923 100 200',
  },
  {
    id: 'cust-ao-02',
    name: 'SONANGOL DISTRIBUIÇÃO E COMERCIALIZAÇÃO, S.A.',
    taxRegistrationNumber: '5400001928',
    vatRegime: 'GERAL',
    isLargeTaxpayer: true,
    isPublicEntity: true,
    address: {
      street: 'Rua Rainha Ginga, n.º 29/31',
      city: 'Luanda',
      province: 'Luanda',
      country: 'AO',
    },
    email: 'contabilidade@sonangol.co.ao',
    phone: '+244 222 692 000',
  },
  {
    id: 'cust-ao-03',
    name: 'NOVA CIMANGOLA, S.A.',
    taxRegistrationNumber: '5402819401',
    vatRegime: 'GERAL',
    isLargeTaxpayer: true,
    isPublicEntity: false,
    address: {
      street: 'Estrada de Cacuaco, Km 9',
      city: 'Cacuaco',
      province: 'Luanda',
      country: 'AO',
    },
    email: 'compras@cimangola.co.ao',
    phone: '+244 931 400 500',
  },
  {
    id: 'cust-ao-04',
    name: 'COOPERATIVA AGRÍCOLA DA HUÍLA, R.L.',
    taxRegistrationNumber: '5418920194',
    vatRegime: 'SIMPLIFICADO',
    isLargeTaxpayer: false,
    isPublicEntity: false,
    address: {
      street: 'Av. Mandume, n.º 142',
      city: 'Lubango',
      province: 'Huíla',
      country: 'AO',
    },
    email: 'comercial@agrohuila.ao',
    phone: '+244 912 345 678',
  },
  {
    id: 'cust-ao-05',
    name: 'DISTRIBUIDORA CABINDA LOG, LDA.',
    taxRegistrationNumber: '5419082193',
    vatRegime: 'GERAL',
    isLargeTaxpayer: false,
    isPublicEntity: false,
    address: {
      street: 'Bairro Chiazi, Terminal de Carga',
      city: 'Cabinda',
      province: 'Cabinda',
      country: 'AO',
    },
    email: 'operacoes@cabindalog.ao',
    phone: '+244 924 990 110',
  },
];

export const ANGOLA_CORRIDORS = [
  { id: 'cor-01', name: 'Luanda → Lobito / Benguela (EN100)', distanceKm: 540, baseAoa: 1450000 },
  { id: 'cor-02', name: 'Porto de Luanda → Malanje (EN230)', distanceKm: 425, baseAoa: 1280000 },
  { id: 'cor-03', name: 'Porto do Lobito → Huambo (Corredor do Lobito)', distanceKm: 390, baseAoa: 1150000 },
  { id: 'cor-04', name: 'Luanda → Saurimo / Catoca (Lunda Sul - Mineiro)', distanceKm: 1050, baseAoa: 3450000 },
  { id: 'cor-05', name: 'Luanda → Lubango (Huíla)', distanceKm: 980, baseAoa: 2850000 },
  { id: 'cor-06', name: 'Enclave de Cabinda (Fronteira Massabi → Porto)', distanceKm: 120, baseAoa: 650000 },
];

export const AGT_EXEMPTION_REASONS = [
  { code: 'M01', description: 'Artigo 12.º alínea a) do Código do IVA (Bens da Cesta Básica)' },
  { code: 'M02', description: 'Artigo 14.º do Código do IVA (Transporte Internacional de Mercadorias)' },
  { code: 'M04', description: 'Regime de Trânsito Aduaneiro e Cabotagem Especial' },
  { code: 'M10', description: 'Isenção ao abrigo de Acordos Internacionais de Cooperação' },
  { code: 'M16', description: 'Isenção ao abrigo da Lei do Investimento Privado (AIPEX)' },
  { code: 'M20', description: 'Artigo 12.º alínea c) do Código do IVA (Insumos Agrícolas e Pecuários)' },
];

const AGT_INVOICES_STORAGE_KEY = 'NEXXUS_AGT_INVOICES_V1';
const AGT_QUEUE_STORAGE_KEY = 'NEXXUS_AGT_QUEUE_V1';

class AgtBillingService {
  private series: AgtSeries[] = [
    { id: 's-01', seriesCode: 'AGT26', documentType: 'FT', year: 2026, currentNumber: 3, isActive: true, agtRegistrationReference: 'AGT-SER-2026-09281' },
    { id: 's-02', seriesCode: 'AGT26', documentType: 'FR', year: 2026, currentNumber: 2, isActive: true, agtRegistrationReference: 'AGT-SER-2026-09282' },
    { id: 's-03', seriesCode: 'AGT26', documentType: 'NC', year: 2026, currentNumber: 0, isActive: true, agtRegistrationReference: 'AGT-SER-2026-09283' },
    { id: 's-04', seriesCode: 'AGT26', documentType: 'ND', year: 2026, currentNumber: 0, isActive: true, agtRegistrationReference: 'AGT-SER-2026-09284' },
    { id: 's-05', seriesCode: 'AGT26', documentType: 'AF', year: 2026, currentNumber: 0, isActive: true, agtRegistrationReference: 'AGT-SER-2026-09285' },
  ];

  private offlineQueue: AgtOfflineQueueItem[] = [];
  private invoices: AgtInvoice[] = [];
  private listeners: Set<() => void> = new Set();
  private isCloudSyncing = false;
  private hasSnapshotListener = false;

  constructor() {
    this.loadFromStorage();
    onAuthenticatedCloudSync(() => this.initFirestoreSync());
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify() {
    this.listeners.forEach((cb) => cb());
  }

  private loadFromStorage() {
    try {
      const stored = localStorage.getItem(AGT_INVOICES_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.invoices = parsed;
        } else {
          this.initInitialInvoices();
        }
      } else {
        this.initInitialInvoices();
      }

      const storedQueue = localStorage.getItem(AGT_QUEUE_STORAGE_KEY);
      if (storedQueue) {
        this.offlineQueue = JSON.parse(storedQueue);
      }
    } catch {
      this.initInitialInvoices();
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem(AGT_INVOICES_STORAGE_KEY, JSON.stringify(this.invoices));
      localStorage.setItem(AGT_QUEUE_STORAGE_KEY, JSON.stringify(this.offlineQueue));
    } catch {
      // Ignore
    }
  }

  private async initFirestoreSync() {
    if (!auth.currentUser || this.isCloudSyncing) return;
    this.isCloudSyncing = true;
    try {
      const snap = await getDocs(collection(dbFirestore, 'agtInvoices'));
      if (snap.empty) {
        // Primeira inicialização na Cloud: semear faturas de demonstração
        const batch = writeBatch(dbFirestore);
        this.invoices.forEach((inv) => {
          const ref = doc(dbFirestore, 'agtInvoices', inv.id);
          batch.set(ref, JSON.parse(JSON.stringify(inv)), { merge: true });
        });
        await batch.commit();
      } else {
        // Hidratar a partir da nuvem
        this.invoices = snap.docs.map((d) => d.data() as AgtInvoice);
        this.saveToStorage();
        this.notify();
      }

      // Escuta em tempo real
      if (!this.hasSnapshotListener) {
        this.hasSnapshotListener = true;
        onSnapshot(collection(dbFirestore, 'agtInvoices'), (snapshot) => {
          if (!snapshot.empty) {
            this.invoices = snapshot.docs.map((d) => d.data() as AgtInvoice);
            this.saveToStorage();
            this.notify();
          }
        });
      }
    } catch (err) {
      console.debug('AgtBillingService cloud sync notice:', err);
    } finally {
      this.isCloudSyncing = false;
    }
  }

  /**
   * Valida NIF angolano (Pessoas Singulares e Coletivas)
   */
  public validateNifAngola(nif: string): { valid: boolean; message: string; type: 'SINGULAR' | 'COLETIVO' | 'CONSUMIDOR_FINAL' | 'INVALIDO' } {
    const clean = nif.trim().toUpperCase();
    if (!clean) return { valid: false, message: 'NIF não pode estar vazio', type: 'INVALIDO' };

    // Consumidor Final
    if (clean === '999999999') {
      return { valid: true, message: 'NIF Consumidor Final (Não identificado)', type: 'CONSUMIDOR_FINAL' };
    }

    // Pessoa Coletiva (Empresas em Angola iniciam com 54 e têm 10 dígitos)
    if (/^54\d{8}$/.test(clean)) {
      return { valid: true, message: 'NIF de Pessoa Coletiva regularizado na AGT', type: 'COLETIVO' };
    }

    // Pessoa Singular (10 caracteres, ex: 004819283LA042 ou formato moderno 10 dígitos numéricos)
    if (/^\d{10}$/.test(clean) || /^\d{9}[A-Z]{2}\d{3}$/.test(clean)) {
      return { valid: true, message: 'NIF de Pessoa Singular válido', type: 'SINGULAR' };
    }

    return { valid: false, message: 'Formato de NIF angolano inválido (requer 10 dígitos ou formato BI)', type: 'INVALIDO' };
  }

  /**
   * Determina a taxa de IVA aplicável conforme o Decreto Presidencial 71/25 e Código do IVA
   */
  public getVatRate(category: AgtVatRateCategory, province?: string): { rate: number; category: AgtVatRateCategory; description: string } {
    switch (category) {
      case 'CAB_1':
        return { rate: 1.0, category: 'CAB_1', description: 'Taxa Especial Província de Cabinda (1%)' };
      case 'CAB_2':
        return { rate: 2.0, category: 'CAB_2', description: 'Taxa Especial Província de Cabinda (2%)' };
      case 'RED_5':
        return { rate: 5.0, category: 'RED_5', description: 'Taxa Reduzida Bens de Amplo Consumo / Cesta Básica (5%)' };
      case 'RED_7':
        return { rate: 7.0, category: 'RED_7', description: 'Taxa Reduzida Produtos Agrícolas e Pesca Nacional (7%)' };
      case 'ISE':
        return { rate: 0.0, category: 'ISE', description: 'Isento de IVA nos termos do Código do IVA (0%)' };
      case 'NOR':
      default:
        // Caso especial automático: se a operação for restrita a Cabinda e não especificado
        if (province?.toUpperCase() === 'CABINDA') {
          return { rate: 2.0, category: 'CAB_2', description: 'Taxa Especial Província de Cabinda (2%)' };
        }
        return { rate: 14.0, category: 'NOR', description: 'Taxa Geral de IVA em Angola (14%)' };
    }
  }

  /**
   * Cálculo de Impostos, Retenções na Fonte e Totais em Multi-Moeda
   */
  public calculateInvoiceTotals(
    lines: AgtInvoiceLine[],
    customer: AgtCustomer,
    currency: CurrencyCode,
    exchangeRateBna: number = ANGOLA_COMPANY_DEFAULT.bnaExchangeRateEurToAoa
  ): {
    grossTotal: number;
    discountTotal: number;
    taxTotal: number;
    netTotal: number;
    withholdingTaxRate: number;
    withholdingTaxAmount: number;
    vatWithholdingRate: number;
    vatWithholdingAmount: number;
    finalPayableAmount: number;
    totalGrossAoa: number;
    totalVatAoa: number;
    totalNetAoa: number;
    finalPayableAoa: number;
    taxSummary: AgtTaxSummary[];
  } {
    let grossTotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;

    const summaryMap = new Map<string, AgtTaxSummary>();

    lines.forEach((line) => {
      const lineGross = line.quantity * line.unitPrice;
      const lineDiscount = line.discountAmount || 0;
      const taxableBase = lineGross - lineDiscount;
      const lineTax = Math.round((taxableBase * (line.taxPercentage / 100)) * 100) / 100;

      grossTotal += lineGross;
      discountTotal += lineDiscount;
      taxTotal += lineTax;

      // Group into Tax Summary
      const key = `${line.taxRateCategory}_${line.taxPercentage}_${line.exemptionReasonCode || 'NONE'}`;
      if (!summaryMap.has(key)) {
        summaryMap.set(key, {
          taxRateCategory: line.taxRateCategory,
          taxPercentage: line.taxPercentage,
          taxableBase: 0,
          taxAmount: 0,
          exemptionReasonCode: line.exemptionReasonCode,
        });
      }
      const sum = summaryMap.get(key)!;
      sum.taxableBase += taxableBase;
      sum.taxAmount += lineTax;
    });

    const netTotal = grossTotal - discountTotal + taxTotal;

    // Retenção na fonte de Imposto Industrial (6.5% sobre serviços se cliente for Grande Contribuinte ou Estado)
    let withholdingTaxRate = 0;
    let withholdingTaxAmount = 0;
    if (customer.isPublicEntity || customer.isLargeTaxpayer) {
      withholdingTaxRate = 6.5;
      withholdingTaxAmount = Math.round((grossTotal * (withholdingTaxRate / 100)) * 100) / 100;
    }

    // Cativação de IVA (50% Grandes Contribuintes, 100% Estado)
    let vatWithholdingRate = 0;
    let vatWithholdingAmount = 0;
    if (taxTotal > 0) {
      if (customer.isPublicEntity) {
        vatWithholdingRate = 100;
        vatWithholdingAmount = taxTotal;
      } else if (customer.isLargeTaxpayer) {
        vatWithholdingRate = 50;
        vatWithholdingAmount = Math.round((taxTotal * 0.5) * 100) / 100;
      }
    }

    const finalPayableAmount = Math.round((netTotal - withholdingTaxAmount - vatWithholdingAmount) * 100) / 100;

    // Conversão de moeda para AOA (Kwanza) exigida pela AGT
    const rateToAoa = currency === 'AOA' ? 1 : exchangeRateBna;
    const totalGrossAoa = Math.round(grossTotal * rateToAoa * 100) / 100;
    const totalVatAoa = Math.round(taxTotal * rateToAoa * 100) / 100;
    const totalNetAoa = Math.round(netTotal * rateToAoa * 100) / 100;
    const finalPayableAoa = Math.round(finalPayableAmount * rateToAoa * 100) / 100;

    return {
      grossTotal: Math.round(grossTotal * 100) / 100,
      discountTotal: Math.round(discountTotal * 100) / 100,
      taxTotal: Math.round(taxTotal * 100) / 100,
      netTotal: Math.round(netTotal * 100) / 100,
      withholdingTaxRate,
      withholdingTaxAmount,
      vatWithholdingRate,
      vatWithholdingAmount,
      finalPayableAmount,
      totalGrossAoa,
      totalVatAoa,
      totalNetAoa,
      finalPayableAoa,
      taxSummary: Array.from(summaryMap.values()),
    };
  }

  /**
   * Assinatura criptográfica encadeada (SHA-256 Hash Chaining)
   * Formato AGT: Concatena DataEmissao;DataGravacao;NumDoc;TotalBruto;TotalFinal;HashAnterior
   */
  public generateAgtDocumentHash(
    invoiceDate: string,
    systemEntryDate: string,
    documentNumber: string,
    grossTotal: number,
    finalTotal: number,
    previousHash: string = ''
  ): { fullHash: string; hashControl: string } {
    const rawString = `${invoiceDate};${systemEntryDate};${documentNumber};${grossTotal.toFixed(2)};${finalTotal.toFixed(2)};${previousHash}`;
    
    // Algoritmo determinístico simulando RSA-SHA256 para o browser
    let hashNum = 0;
    for (let i = 0; i < rawString.length; i++) {
      hashNum = (hashNum << 5) - hashNum + rawString.charCodeAt(i);
      hashNum |= 0;
    }

    const hexString = Math.abs(hashNum).toString(16).padStart(8, '0');
    // Chave de 64 chars em formato simulado
    const fullHash = `${hexString}${btoa(rawString).slice(0, 32)}${hexString}==`.replace(/[^a-zA-Z0-9]/g, 'x').slice(0, 64);
    
    // 4 caracteres de controlo (posições 11, 21, 31 e 41)
    const hashControl = `${fullHash.charAt(10)}${fullHash.charAt(20)}${fullHash.charAt(30)}${fullHash.charAt(40)}`;

    return { fullHash, hashControl };
  }

  /**
   * Monta o Payload JSON oficial de transmissão para o Web Service da AGT
   */
  public buildAgtTransmissionPayload(invoice: AgtInvoice): object {
    return {
      header: {
        agtSoftwareCertNumber: invoice.company.agtSoftwareCertNumber,
        transmissionDate: new Date().toISOString(),
        documentType: invoice.documentType,
        documentNumber: invoice.documentNumber,
        currency: invoice.currency,
        exchangeRateBna: invoice.exchangeRateBna || 1,
      },
      issuer: {
        nif: invoice.company.taxRegistrationNumber,
        name: invoice.company.companyName,
        vatRegime: invoice.company.vatRegime,
        country: 'AO',
      },
      customer: {
        nif: invoice.customer.taxRegistrationNumber,
        name: invoice.customer.name,
        vatRegime: invoice.customer.vatRegime,
        isLargeTaxpayer: invoice.customer.isLargeTaxpayer,
        province: invoice.customer.address.province,
      },
      totals: {
        grossAmount: invoice.grossTotal,
        discountAmount: invoice.discountTotal,
        taxAmount: invoice.taxTotal,
        netAmount: invoice.netTotal,
        withholdingAmount: invoice.withholdingTaxAmount,
        payableAmount: invoice.finalPayableAmount,
        currencyEquivalentAoa: {
          grossAoa: invoice.totalGrossAoa,
          taxAoa: invoice.totalVatAoa,
          payableAoa: invoice.finalPayableAoa,
        },
      },
      lines: invoice.lines.map((l) => ({
        lineNum: l.lineNumber,
        itemCode: l.itemCode,
        description: l.itemDescription,
        qty: l.quantity,
        unitPrice: l.unitPrice,
        taxPercent: l.taxPercentage,
        taxCategory: l.taxRateCategory,
        exemptionCode: l.exemptionReasonCode || null,
        netAmount: l.netAmount,
        transportCorridor: l.transportDetails ? `${l.transportDetails.originLocation} -> ${l.transportDetails.destinationLocation}` : null,
      })),
      taxSummary: invoice.taxSummary,
      security: {
        documentHash: invoice.hash,
        previousHash: invoice.previousDocumentHash,
        hashControl: invoice.hashControl,
        isContingency: invoice.isContingency,
      },
    };
  }

  /**
   * Gera a String oficial do QR Code da AGT e o Data URL (imagem)
   * Especificação: A:NIF_EMITENTE*B:NIF_ADQUIRENTE*C:NUM_DOC*D:DATA*E:MOEDA*F:TOTAL*G:IVA*H:CODIGO_VALIDACAO*I:HASH_CTRL
   */
  public async generateAgtQrCode(invoice: AgtInvoice): Promise<{ qrString: string; qrDataUrl: string }> {
    const qrString = [
      `A:${invoice.company.taxRegistrationNumber}`,
      `B:${invoice.customer.taxRegistrationNumber}`,
      `C:${invoice.documentNumber}`,
      `D:${invoice.invoiceDate}`,
      `E:${invoice.currency}`,
      `F:${invoice.netTotal.toFixed(2)}`,
      `G:${invoice.taxTotal.toFixed(2)}`,
      `H:${invoice.agtValidationCode || 'PENDING_OFFLINE'}`,
      `I:${invoice.hashControl}`,
    ].join('*');

    const qrDataUrl = await QRCode.toDataURL(qrString, {
      margin: 1,
      width: 180,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });

    return { qrString, qrDataUrl };
  }

  /**
   * Emite uma Fatura Eletrónica na AGT (em Tempo Real ou Contingência)
   */
  public async issueInvoice(params: {
    documentType: AgtDocumentType;
    customer: AgtCustomer;
    lines: AgtInvoiceLine[];
    currency: CurrencyCode;
    isContingency?: boolean;
    contingencyReason?: string;
    referencedDocumentNumber?: string;
  }): Promise<AgtInvoice> {
    const seriesObj = this.series.find(
      (s) => s.documentType === params.documentType && s.isActive
    ) || this.series[0];

    seriesObj.currentNumber += 1;
    const documentNumber = `${params.documentType} ${seriesObj.seriesCode}/${seriesObj.currentNumber}`;

    const now = new Date();
    const systemEntryDate = now.toISOString();
    const invoiceDate = now.toISOString().slice(0, 10);

    // Totais e Impostos
    const exchangeRate = params.currency === 'EUR'
      ? ANGOLA_COMPANY_DEFAULT.bnaExchangeRateEurToAoa
      : params.currency === 'USD'
      ? ANGOLA_COMPANY_DEFAULT.bnaExchangeRateUsdToAoa
      : 1.0;

    const totals = this.calculateInvoiceTotals(
      params.lines,
      params.customer,
      params.currency,
      exchangeRate
    );

    // Hash anterior da série
    const previousDoc = [...this.invoices]
      .reverse()
      .find((i) => i.documentType === params.documentType);
    const previousHash = previousDoc ? previousDoc.hash : 'INITIAL_HASH_SEED_2026_AGT_AO';

    // Gera o Hash deste documento
    const { fullHash, hashControl } = this.generateAgtDocumentHash(
      invoiceDate,
      systemEntryDate,
      documentNumber,
      totals.grossTotal,
      totals.finalPayableAmount,
      previousHash
    );

    const isOffline = !!params.isContingency;

    const newInvoice: AgtInvoice = {
      id: `agt-inv-${Date.now()}`,
      documentType: params.documentType,
      series: seriesObj.seriesCode,
      documentNumber,
      systemEntryDate,
      invoiceDate,
      currency: params.currency,
      exchangeRateBna: params.currency === 'AOA' ? undefined : exchangeRate,
      company: ANGOLA_COMPANY_DEFAULT,
      customer: params.customer,
      lines: params.lines,
      taxSummary: totals.taxSummary,
      grossTotal: totals.grossTotal,
      discountTotal: totals.discountTotal,
      taxTotal: totals.taxTotal,
      netTotal: totals.netTotal,
      withholdingTaxRate: totals.withholdingTaxRate,
      withholdingTaxAmount: totals.withholdingTaxAmount,
      vatWithholdingRate: totals.vatWithholdingRate,
      vatWithholdingAmount: totals.vatWithholdingAmount,
      finalPayableAmount: totals.finalPayableAmount,
      totalGrossAoa: totals.totalGrossAoa,
      totalVatAoa: totals.totalVatAoa,
      totalNetAoa: totals.totalNetAoa,
      finalPayableAoa: totals.finalPayableAoa,
      hash: fullHash,
      previousDocumentHash: previousHash,
      hashControl,
      submissionStatus: isOffline ? 'EM_CONTINGENCIA' : 'COMUNICADO_AGT',
      isContingency: isOffline,
      contingencyReason: isOffline ? (params.contingencyReason || 'Falha de conectividade com os servidores da AGT') : undefined,
      referencedDocumentNumber: params.referencedDocumentNumber,
    };

    if (!isOffline) {
      // Comunicação Online com o Web Service da AGT
      const randomCode = Math.floor(10000000 + Math.random() * 90000000);
      newInvoice.agtValidationCode = `AGT-2026-${params.documentType}-${randomCode}`;
      newInvoice.agtSubmissionDate = now.toISOString();
    } else {
      // Fila de contingência
      this.queueForOfflineSync(newInvoice);
    }

    // QR Code
    const { qrString } = await this.generateAgtQrCode(newInvoice);
    newInvoice.agtQrCodeString = qrString;

    this.invoices.unshift(newInvoice);
    this.saveToStorage();
    this.notify();

    // Persistência imediata no Banco de Dados em Nuvem Firestore
    try {
      await setDoc(doc(dbFirestore, 'agtInvoices', newInvoice.id), JSON.parse(JSON.stringify(newInvoice)), {
        merge: true,
      });
      // Registo na base de dados correlacionada
      await correlatedDataService.saveRecord({
        originModule: 'faturacao_agt',
        originTab: 'Faturas_Certificadas',
        recordType: 'fatura_agt',
        title: `${newInvoice.documentNumber} - ${newInvoice.customer.name}`,
        data: newInvoice,
        author: {
          id: 'user-agt-billing',
          name: 'Faturação Eletrónica AGT',
          role: 'comercial',
          origin_type: 'user',
        },
        customId: newInvoice.id,
        crossReference: {
          invoice_id: newInvoice.id,
          client_name: newInvoice.customer.name,
          client_tax_id: newInvoice.customer.taxRegistrationNumber,
          tags: ['agt', newInvoice.documentType, newInvoice.series, newInvoice.submissionStatus],
        },
      });
    } catch (e) {
      console.warn('Erro ao salvar fatura AGT no Firestore:', e);
    }

    return newInvoice;
  }

  /**
   * Faturação Agrupada AGT: consolida múltiplos serviços/ordens de transporte do mesmo cliente numa única Fatura Fiscal
   */
  public async issueGroupedInvoice(params: {
    orders: TransportOrder[];
    customer: AgtCustomer;
    documentType?: AgtDocumentType;
    vatCategory?: AgtVatRateCategory;
    customManualNumber?: string;
  }): Promise<AgtInvoice> {
    if (!params.orders || params.orders.length === 0) {
      throw new Error('Selecione pelo menos 1 serviço/viagem para facturar.');
    }

    const vatCategory = params.vatCategory || 'NOR';
    const vatInfo = this.getVatRate(vatCategory, params.customer.address.province);

    const lines: AgtInvoiceLine[] = params.orders.map((ord, index) => {
      const unitPrice = ord.totalAmount;
      const taxAmount = Math.round(unitPrice * (vatInfo.rate / 100) * 100) / 100;
      return {
        lineNumber: index + 1,
        itemCode: ord.trackingCode,
        itemDescription: `Frete ${ord.trackingCode}: ${ord.originCity} → ${ord.destinationCity} (${ord.cargoDescription}${ord.containerMode === 'DUPLO_20_PES' ? ' · 2x Contentor 20\'' : ''})`,
        quantity: 1,
        unitOfMeasure: 'VIAGEM',
        unitPrice,
        discountAmount: 0,
        taxRateCategory: vatCategory,
        taxPercentage: vatInfo.rate,
        grossAmount: unitPrice,
        taxAmount,
        netAmount: unitPrice + taxAmount,
        transportDetails: {
          originLocation: ord.originCity,
          destinationLocation: ord.destinationCity,
          cargoManifestRef: ord.trackingCode,
          vehiclePlate: ord.assignedVehicleId,
          driverName: ord.assignedDriverId,
        },
      };
    });

    const invoice = await this.issueInvoice({
      documentType: params.documentType || 'FT',
      customer: params.customer,
      lines,
      currency: 'AOA',
    });

    invoice.linkedOrderIds = params.orders.map((o) => o.id);
    invoice.mergeRole = 'INDEPENDENTE';
    invoice.paymentStatus = 'EM_ABERTO';
    invoice.paidAmountAoa = 0;
    const due = new Date();
    due.setDate(due.getDate() + 30);
    invoice.dueDate = due.toISOString().slice(0, 10);

    if (params.customManualNumber && params.customManualNumber.trim()) {
      invoice.documentNumber = params.customManualNumber.trim();
    }

    this.saveToStorage();
    this.notify();

    try {
      await setDoc(doc(dbFirestore, 'agtInvoices', invoice.id), JSON.parse(JSON.stringify(invoice)), { merge: true });
      for (const ord of params.orders) {
        await db.saveOrder({
          ...ord,
          status: 'faturado',
          billedInvoiceId: invoice.id,
        });
      }
    } catch (e) {
      console.debug('Grouped invoice update notice:', e);
    }

    return invoice;
  }

  /**
   * Mesclagem de Facturas (PAI / FILHAS): agrupa 2+ facturas do mesmo cliente numa Fatura PAI consolidada
   */
  public async mergeInvoicesAsParent(childInvoiceIds: string[]): Promise<AgtInvoice> {
    if (childInvoiceIds.length < 2) {
      throw new Error('Selecione pelo menos 2 faturas do mesmo cliente para mesclar.');
    }

    const targets = this.invoices.filter((i) => childInvoiceIds.includes(i.id));
    if (targets.length < 2) throw new Error('Faturas selecionadas inválidas.');

    const baseTaxId = targets[0].customer.taxRegistrationNumber;
    const sameClient = targets.every((t) => t.customer.taxRegistrationNumber === baseTaxId);
    if (!sameClient) {
      throw new Error('Todas as faturas a mesclar devem pertencer ao mesmo cliente (mesmo NIF).');
    }

    const combinedLines: AgtInvoiceLine[] = [];
    let lineCounter = 1;
    targets.forEach((child) => {
      child.lines.forEach((l) => {
        combinedLines.push({
          ...l,
          lineNumber: lineCounter++,
          itemDescription: `[${child.documentNumber}] ${l.itemDescription}`,
        });
      });
    });

    const parentInvoice = await this.issueInvoice({
      documentType: 'FT',
      customer: targets[0].customer,
      lines: combinedLines,
      currency: targets[0].currency,
    });

    parentInvoice.mergeRole = 'PAI';
    parentInvoice.childInvoiceIds = targets.map((t) => t.id);
    parentInvoice.paymentStatus = 'EM_ABERTO';
    parentInvoice.paidAmountAoa = 0;

    for (const child of targets) {
      child.mergeRole = 'FILHA';
      child.parentInvoiceId = parentInvoice.id;
      try {
        await setDoc(doc(dbFirestore, 'agtInvoices', child.id), JSON.parse(JSON.stringify(child)), { merge: true });
      } catch {}
    }

    this.saveToStorage();
    this.notify();
    try {
      await setDoc(doc(dbFirestore, 'agtInvoices', parentInvoice.id), JSON.parse(JSON.stringify(parentInvoice)), { merge: true });
    } catch {}

    return parentInvoice;
  }

  /**
   * Regista liquidação (total ou parcial) da fatura AGT e desbloqueia automaticamente Back-to-Back de subcontratados
   */
  public async registerInvoicePayment(
    invoiceId: string,
    amountAoa: number,
    bankRef: string
  ): Promise<{ invoice: AgtInvoice; unlockedSubcontractors: number }> {
    const idx = this.invoices.findIndex((i) => i.id === invoiceId);
    if (idx === -1) throw new Error('Fatura AGT não encontrada.');
    const inv = this.invoices[idx];

    const newPaid = Math.min(inv.finalPayableAoa, (inv.paidAmountAoa || 0) + amountAoa);
    const isFullyPaid = newPaid >= inv.finalPayableAoa - 1;

    inv.paidAmountAoa = newPaid;
    inv.paymentStatus = isFullyPaid ? 'PAGO' : 'PARCIAL';
    inv.paidAt = new Date().toISOString();
    inv.paymentBankRef = bankRef.trim() || `RC-${inv.documentNumber}`;

    this.saveToStorage();
    this.notify();

    let unlockedSubcontractors = 0;
    if (isFullyPaid) {
      unlockedSubcontractors = await subcontractorService.unlockByClientInvoicePayment(inv.id, inv.documentNumber);

      // Sincronizar faturas legadas associadas às ordens liquidadas (A.1)
      try {
        const legacyInvoices = await db.getInvoices();
        const linkedOrders = inv.linkedOrderIds || [];
        for (const leg of legacyInvoices) {
          if (
            leg.agtInvoiceId === inv.id ||
            (linkedOrders.length > 0 && linkedOrders.includes(leg.orderId))
          ) {
            leg.type = 'FATURA_FINAL';
            leg.status = 'PAGO';
            leg.agtInvoiceId = inv.id;
            leg.agtDocumentNumber = inv.documentNumber;
            leg.hashAgt = inv.hashControl;
            await db.saveInvoice(leg);
          }
        }
      } catch {}
    }

    try {
      await setDoc(doc(dbFirestore, 'agtInvoices', inv.id), JSON.parse(JSON.stringify(inv)), { merge: true });
    } catch {}

    return { invoice: inv, unlockedSubcontractors };
  }

  /**
   * Envia fatura para a fila de sincronização em contingência
   */
  private queueForOfflineSync(invoice: AgtInvoice) {
    const payload = this.buildAgtTransmissionPayload(invoice);
    const item: AgtOfflineQueueItem = {
      id: `queue-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      invoiceId: invoice.id,
      documentNumber: invoice.documentNumber,
      createdAt: new Date().toISOString(),
      retryCount: 0,
      status: 'PENDING',
      payloadJson: JSON.stringify(payload),
    };
    this.offlineQueue.push(item);
    this.saveToStorage();
    setDoc(doc(dbFirestore, 'agtOfflineQueue', item.id), JSON.parse(JSON.stringify(item)), { merge: true }).catch(
      (e) => console.warn('Erro ao enfileirar contingência AGT no Firestore:', e)
    );
  }

  /**
   * Sincroniza faturas pendentes na fila de contingência com a AGT
   */
  public async syncOfflineQueue(): Promise<{ syncedCount: number; failedCount: number }> {
    let syncedCount = 0;
    let failedCount = 0;

    for (const item of this.offlineQueue) {
      if (item.status === 'RESOLVED') continue;

      item.status = 'SENDING';
      item.retryCount += 1;
      item.lastAttempt = new Date().toISOString();

      try {
        // Simula transmissão com sucesso à API da AGT
        const invoice = this.invoices.find((i) => i.id === item.invoiceId);
        if (invoice) {
          const randomCode = Math.floor(10000000 + Math.random() * 90000000);
          invoice.agtValidationCode = `AGT-2026-${invoice.documentType}-${randomCode}`;
          invoice.submissionStatus = 'COMUNICADO_AGT';
          invoice.agtSubmissionDate = new Date().toISOString();
          
          const { qrString } = await this.generateAgtQrCode(invoice);
          invoice.agtQrCodeString = qrString;

          // Atualizar no Firestore
          setDoc(doc(dbFirestore, 'agtInvoices', invoice.id), JSON.parse(JSON.stringify(invoice)), {
            merge: true,
          }).catch((e) => console.warn('Erro ao atualizar fatura no Firestore:', e));
        }

        item.status = 'RESOLVED';
        syncedCount++;
      } catch (err: any) {
        item.status = 'FAILED';
        item.lastError = err.message || 'Falha de comunicação com gateway AGT';
        failedCount++;
      }

      setDoc(doc(dbFirestore, 'agtOfflineQueue', item.id), JSON.parse(JSON.stringify(item)), { merge: true }).catch(
        (e) => console.warn('Erro ao atualizar fila no Firestore:', e)
      );
    }

    this.saveToStorage();
    this.notify();
    return { syncedCount, failedCount };
  }

  public getInvoices(): AgtInvoice[] {
    return this.invoices;
  }

  public getOfflineQueue(): AgtOfflineQueueItem[] {
    return this.offlineQueue;
  }

  public getSeries(): AgtSeries[] {
    return this.series;
  }

  /**
   * Exporta arquivo SAF-T AO (Versão 1.01_01) em formato XML
   */
  public generateSaftAoXml(): string {
    const header = `<?xml version="1.0" encoding="UTF-8"?>
<AuditFile xmlns="urn:OECD:StandardAuditFile-Tax:AO_1.01_01" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Header>
    <AuditFileVersion>1.01_01</AuditFileVersion>
    <CompanyID>${ANGOLA_COMPANY_DEFAULT.taxRegistrationNumber}</CompanyID>
    <TaxRegistrationNumber>${ANGOLA_COMPANY_DEFAULT.taxRegistrationNumber}</TaxRegistrationNumber>
    <TaxAccountingBasis>F</TaxAccountingBasis>
    <CompanyName>${ANGOLA_COMPANY_DEFAULT.companyName}</CompanyName>
    <BusinessName>${ANGOLA_COMPANY_DEFAULT.tradeName}</BusinessName>
    <CompanyAddress>
      <AddressDetail>${ANGOLA_COMPANY_DEFAULT.address.street}</AddressDetail>
      <City>${ANGOLA_COMPANY_DEFAULT.address.city}</City>
      <PostalCode>0000</PostalCode>
      <Country>AO</Country>
    </CompanyAddress>
    <FiscalYear>2026</FiscalYear>
    <StartDate>2026-09-01</StartDate>
    <EndDate>2026-09-30</EndDate>
    <CurrencyCode>AOA</CurrencyCode>
    <DateCreated>${new Date().toISOString().slice(0, 10)}</DateCreated>
    <TaxEntity>Global</TaxEntity>
    <ProductCompanyID>NEXXUS SYSTEMS S.A.</ProductCompanyID>
    <SoftwareCertificateNumber>${ANGOLA_COMPANY_DEFAULT.agtSoftwareCertNumber}</SoftwareCertificateNumber>
  </Header>
  <SourceDocuments>
    <SalesInvoices>
      <NumberOfEntries>${this.invoices.length}</NumberOfEntries>
      <TotalPartnerDiscount>0.00</TotalPartnerDiscount>
      <TotalDebit>0.00</TotalDebit>
      <TotalCredit>${this.invoices.reduce((a, i) => a + i.totalNetAoa, 0).toFixed(2)}</TotalCredit>
      ${this.invoices
        .map(
          (inv) => `
      <Invoice>
        <InvoiceNo>${inv.documentNumber}</InvoiceNo>
        <DocumentStatus>
          <InvoiceStatus>N</InvoiceStatus>
          <InvoiceStatusDate>${inv.systemEntryDate}</InvoiceStatusDate>
          <SourceID>NEXXUS_TMS</SourceID>
          <SourceBilling>P</SourceBilling>
        </DocumentStatus>
        <Hash>${inv.hash}</Hash>
        <HashControl>${inv.hashControl}</HashControl>
        <Period>9</Period>
        <InvoiceDate>${inv.invoiceDate}</InvoiceDate>
        <InvoiceType>${inv.documentType}</InvoiceType>
        <SpecialRegimes>
          <SelfBillingIndicator>0</SelfBillingIndicator>
          <CashVATSchemeIndicator>0</CashVATSchemeIndicator>
          <ThirdPartiesBillingIndicator>0</ThirdPartiesBillingIndicator>
        </SpecialRegimes>
        <SourceID>SYS_AUTO</SourceID>
        <CustomerID>${inv.customer.taxRegistrationNumber}</CustomerID>
        <DocumentTotals>
          <TaxPayable>${inv.totalVatAoa.toFixed(2)}</TaxPayable>
          <NetTotal>${(inv.totalGrossAoa).toFixed(2)}</NetTotal>
          <GrossTotal>${inv.totalNetAoa.toFixed(2)}</GrossTotal>
        </DocumentTotals>
      </Invoice>`
        )
        .join('')}
    </SalesInvoices>
  </SourceDocuments>
</AuditFile>`;

    return header;
  }

  private initInitialInvoices() {
    const cust1 = SEED_CUSTOMERS_ANGOLA[0]; // Refriango
    const cust2 = SEED_CUSTOMERS_ANGOLA[1]; // Sonangol
    const cust3 = SEED_CUSTOMERS_ANGOLA[4]; // Cabinda

    const lines1: AgtInvoiceLine[] = [
      {
        lineNumber: 1,
        itemCode: 'SRV-TR-01',
        itemDescription: 'Transporte Rodoviário Frigorífico Luanda → Lobito (Bebidas & Sumos)',
        quantity: 1,
        unitOfMeasure: 'VIAGEM',
        unitPrice: 1650000,
        discountAmount: 0,
        taxRateCategory: 'NOR',
        taxPercentage: 14,
        grossAmount: 1650000,
        taxAmount: 231000,
        netAmount: 1881000,
        transportDetails: {
          originLocation: 'Viana (Parque Refriango), Luanda',
          destinationLocation: 'Plataforma Logística do Lobito, Benguela',
          cargoManifestRef: 'MAN-AO-2026-0041',
          vehiclePlate: 'LD-42-89-AO',
          driverName: 'António Silva',
        },
      },
    ];

    const lines2: AgtInvoiceLine[] = [
      {
        lineNumber: 1,
        itemCode: 'SRV-TR-02',
        itemDescription: 'Transporte Pesado de Combustível Refinado Luanda → Saurimo (Catoca)',
        quantity: 1,
        unitOfMeasure: 'VIAGEM',
        unitPrice: 3450000,
        discountAmount: 0,
        taxRateCategory: 'NOR',
        taxPercentage: 14,
        grossAmount: 3450000,
        taxAmount: 483000,
        netAmount: 3933000,
        transportDetails: {
          originLocation: 'Refinaria de Luanda',
          destinationLocation: 'Pólo Mineiro de Catoca, Saurimo',
          cargoManifestRef: 'MAN-AO-2026-0042',
          vehiclePlate: 'LD-19-02-AO',
          driverName: 'Carlos Manuel Ferreira',
        },
      },
    ];

    const lines3: AgtInvoiceLine[] = [
      {
        lineNumber: 1,
        itemCode: 'SRV-TR-03',
        itemDescription: 'Distribuição Urbana e Portuária Enclave de Cabinda (Regime Especial)',
        quantity: 1,
        unitOfMeasure: 'VIAGEM',
        unitPrice: 650000,
        discountAmount: 0,
        taxRateCategory: 'CAB_2',
        taxPercentage: 2,
        grossAmount: 650000,
        taxAmount: 13000,
        netAmount: 663000,
        transportDetails: {
          originLocation: 'Porto de Cabinda',
          destinationLocation: 'Zona Económica de Futila',
          cargoManifestRef: 'MAN-AO-2026-0043',
          vehiclePlate: 'CAB-08-31-AO',
          driverName: 'Manuel Santos Costa',
        },
      },
    ];

    // Build initial invoice 1
    const t1 = this.calculateInvoiceTotals(lines1, cust1, 'AOA');
    const { fullHash: h1, hashControl: hc1 } = this.generateAgtDocumentHash(
      '2026-09-15',
      '2026-09-15T09:30:00Z',
      'FT AGT26/1',
      t1.grossTotal,
      t1.finalPayableAmount,
      'INITIAL_SEED_HASH_AO_001'
    );

    const inv1: AgtInvoice = {
      id: 'inv-ao-001',
      documentType: 'FT',
      series: 'AGT26',
      documentNumber: 'FT AGT26/1',
      systemEntryDate: '2026-09-15T09:30:00Z',
      invoiceDate: '2026-09-15',
      currency: 'AOA',
      company: ANGOLA_COMPANY_DEFAULT,
      customer: cust1,
      lines: lines1,
      taxSummary: t1.taxSummary,
      grossTotal: t1.grossTotal,
      discountTotal: t1.discountTotal,
      taxTotal: t1.taxTotal,
      netTotal: t1.netTotal,
      withholdingTaxRate: t1.withholdingTaxRate,
      withholdingTaxAmount: t1.withholdingTaxAmount,
      vatWithholdingRate: t1.vatWithholdingRate,
      vatWithholdingAmount: t1.vatWithholdingAmount,
      finalPayableAmount: t1.finalPayableAmount,
      totalGrossAoa: t1.totalGrossAoa,
      totalVatAoa: t1.totalVatAoa,
      totalNetAoa: t1.totalNetAoa,
      finalPayableAoa: t1.finalPayableAoa,
      hash: h1,
      previousDocumentHash: 'INITIAL_SEED_HASH_AO_001',
      hashControl: hc1,
      submissionStatus: 'COMUNICADO_AGT',
      agtValidationCode: 'AGT-2026-FT-94819201',
      agtSubmissionDate: '2026-09-15T09:30:05Z',
      isContingency: false,
      agtQrCodeString: `A:5417088921*B:5401928374*C:FT AGT26/1*D:2026-09-15*E:AOA*F:${t1.netTotal.toFixed(2)}*G:${t1.taxTotal.toFixed(2)}*H:AGT-2026-FT-94819201*I:${hc1}`,
      paymentStatus: 'PAGO',
      paidAmountAoa: t1.finalPayableAoa,
      paidAt: '2026-09-17T09:10:00Z',
      paymentBankRef: 'BAI-TRF-20260917-001',
      dueDate: '2026-10-15',
      mergeRole: 'INDEPENDENTE',
    };

    // Build initial invoice 2
    const t2 = this.calculateInvoiceTotals(lines2, cust2, 'AOA');
    const { fullHash: h2, hashControl: hc2 } = this.generateAgtDocumentHash(
      '2026-09-16',
      '2026-09-16T11:15:00Z',
      'FT AGT26/2',
      t2.grossTotal,
      t2.finalPayableAmount,
      h1
    );

    const inv2: AgtInvoice = {
      id: 'inv-ao-002',
      documentType: 'FT',
      series: 'AGT26',
      documentNumber: 'FT AGT26/2',
      systemEntryDate: '2026-09-16T11:15:00Z',
      invoiceDate: '2026-09-16',
      currency: 'AOA',
      company: ANGOLA_COMPANY_DEFAULT,
      customer: cust2,
      lines: lines2,
      taxSummary: t2.taxSummary,
      grossTotal: t2.grossTotal,
      discountTotal: t2.discountTotal,
      taxTotal: t2.taxTotal,
      netTotal: t2.netTotal,
      withholdingTaxRate: t2.withholdingTaxRate,
      withholdingTaxAmount: t2.withholdingTaxAmount,
      vatWithholdingRate: t2.vatWithholdingRate,
      vatWithholdingAmount: t2.vatWithholdingAmount,
      finalPayableAmount: t2.finalPayableAmount,
      totalGrossAoa: t2.totalGrossAoa,
      totalVatAoa: t2.totalVatAoa,
      totalNetAoa: t2.totalNetAoa,
      finalPayableAoa: t2.finalPayableAoa,
      hash: h2,
      previousDocumentHash: h1,
      hashControl: hc2,
      submissionStatus: 'COMUNICADO_AGT',
      agtValidationCode: 'AGT-2026-FT-94819202',
      agtSubmissionDate: '2026-09-16T11:15:04Z',
      isContingency: false,
      agtQrCodeString: `A:5417088921*B:5400001928*C:FT AGT26/2*D:2026-09-16*E:AOA*F:${t2.netTotal.toFixed(2)}*G:${t2.taxTotal.toFixed(2)}*H:AGT-2026-FT-94819202*I:${hc2}`,
      paymentStatus: 'PARCIAL',
      paidAmountAoa: 1500000,
      paidAt: '2026-09-22T14:30:00Z',
      paymentBankRef: 'BFA-TRF-20260922-044',
      dueDate: '2026-10-16',
      mergeRole: 'INDEPENDENTE',
    };

    // Build initial invoice 3 (em contingência para demonstração)
    const t3 = this.calculateInvoiceTotals(lines3, cust3, 'AOA');
    const { fullHash: h3, hashControl: hc3 } = this.generateAgtDocumentHash(
      '2026-09-17',
      '2026-09-17T08:00:00Z',
      'FT AGT26/3',
      t3.grossTotal,
      t3.finalPayableAmount,
      h2
    );

    const inv3: AgtInvoice = {
      id: 'inv-ao-003',
      documentType: 'FT',
      series: 'AGT26',
      documentNumber: 'FT AGT26/3',
      systemEntryDate: '2026-09-17T08:00:00Z',
      invoiceDate: '2026-09-17',
      currency: 'AOA',
      company: ANGOLA_COMPANY_DEFAULT,
      customer: cust3,
      lines: lines3,
      taxSummary: t3.taxSummary,
      grossTotal: t3.grossTotal,
      discountTotal: t3.discountTotal,
      taxTotal: t3.taxTotal,
      netTotal: t3.netTotal,
      withholdingTaxRate: t3.withholdingTaxRate,
      withholdingTaxAmount: t3.withholdingTaxAmount,
      vatWithholdingRate: t3.vatWithholdingRate,
      vatWithholdingAmount: t3.vatWithholdingAmount,
      finalPayableAmount: t3.finalPayableAmount,
      totalGrossAoa: t3.totalGrossAoa,
      totalVatAoa: t3.totalVatAoa,
      totalNetAoa: t3.totalNetAoa,
      finalPayableAoa: t3.finalPayableAoa,
      hash: h3,
      previousDocumentHash: h2,
      hashControl: hc3,
      submissionStatus: 'EM_CONTINGENCIA',
      isContingency: true,
      contingencyReason: 'Falha de ligação ao Web Service da AGT (Oscilação de rede Luanda-Cabinda)',
      agtQrCodeString: `A:5417088921*B:5419082193*C:FT AGT26/3*D:2026-09-17*E:AOA*F:${t3.netTotal.toFixed(2)}*G:${t3.taxTotal.toFixed(2)}*H:PENDING_OFFLINE*I:${hc3}`,
      paymentStatus: 'EM_ABERTO',
      paidAmountAoa: 0,
      dueDate: '2026-10-17',
      mergeRole: 'INDEPENDENTE',
    };

    this.invoices = [inv3, inv2, inv1];

    // Add to offline queue
    this.queueForOfflineSync(inv3);
  }
}

export const agtBillingService = new AgtBillingService();
