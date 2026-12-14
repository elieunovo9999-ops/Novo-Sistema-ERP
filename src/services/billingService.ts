/**
 * NEXXUS BillingService
 * Enterprise Freight Calculation, Margin Optimization & Invoicing Service
 * Inclui Gestão Dinâmica de Tarifas e Modalidades pelo Diretor & Copiloto IA
 */

import { AgtCustomer, Invoice, TransportOrder } from '../types';
import { db } from './storage';
import { dbFirestore } from './firebase';
import { doc, setDoc } from 'firebase/firestore';
import { agtBillingService, SEED_CUSTOMERS_ANGOLA } from './agtBillingService';

export interface PricingConfig {
  baseRatePerKm: number; // Tarifa base em Kz/km para carga geral pesada
  cargoMultipliers: {
    geral: number;
    refrigerada: number;
    perigosa: number;
    expresso: number;
  };
  weightSurchargePerTonAbove10: number; // Kz por tonelada adicional acima de 10t
  fuelSurchargeRate: number; // Kz por km para compensação de combustível
  fuelPricePerLiter: number; // Preço do litro de gasóleo de referência (ex: Sonangol/Pumangol)
  tollRatePerKm: number; // Estimativa de portagens e taxas por km
  driverCostPerKm: number; // Custo médio de condutor por km
  fleetDepreciationPerKm: number; // Desgaste e amortização de pneus/manutenção por km
  targetMarginPercent: number; // Margem de lucro líquida alvo (%)
  lastUpdated: string;
  updatedBy: string;
}

export interface OperationalModalitiesConfig {
  maxDailyDrivingHours: number; // Limite máximo de horas contínuas de condução por dia (ex: 8.5h)
  mandatoryRestHours: number; // Período de repouso obrigatório (ex: 11h)
  fleetSpeedLimitKmh: number; // Limite de velocidade de segurança rodoviária (ex: 80 km/h)
  autoDispatchEnabled: boolean; // Despacho automático de ordens de transporte faturadas
  fuelTheftAlertThresholdLiters: number; // Queda abrupta de gasóleo para acionar alarme anti-furto (ex: 35L)
  vorInspectionStrict: boolean; // Imobilização imediata em caso de reprovação de checklist
  preventiveKmThreshold: number; // Margem preventiva de quilómetros para revisão CMMS (ex: 1500 km)
  lastUpdated: string;
  updatedBy: string;
}

export interface FreightQuoteCalculation {
  distanceKm: number;
  baseRatePerKm: number;
  freightBaseValue: number;
  weightSurcharge: number;
  cargoTypeMultiplier: number;
  fuelSurcharge: number;
  tollEstimate: number;
  subtotal: number;
  estimatedDriverCost: number;
  estimatedFleetDepreciation: number;
  estimatedNetProfit: number;
  estimatedMarginPercent: number;
}

const STORAGE_PRICING_KEY = 'NEXXUS_PRICING_CONFIG_V1';
const STORAGE_MODALITIES_KEY = 'NEXXUS_MODALITIES_CONFIG_V1';

const DEFAULT_PRICING_CONFIG: PricingConfig = {
  baseRatePerKm: 1850.0,
  cargoMultipliers: {
    geral: 1.0,
    refrigerada: 1.35,
    perigosa: 1.45,
    expresso: 1.50,
  },
  weightSurchargePerTonAbove10: 14500.0,
  fuelSurchargeRate: 550.0,
  fuelPricePerLiter: 350.0,
  tollRatePerKm: 85.0,
  driverCostPerKm: 320.0,
  fleetDepreciationPerKm: 210.0,
  targetMarginPercent: 20.0,
  lastUpdated: new Date().toISOString(),
  updatedBy: 'Sistema Inicial',
};

const DEFAULT_MODALITIES_CONFIG: OperationalModalitiesConfig = {
  maxDailyDrivingHours: 8.5,
  mandatoryRestHours: 11.0,
  fleetSpeedLimitKmh: 80.0,
  autoDispatchEnabled: true,
  fuelTheftAlertThresholdLiters: 35.0,
  vorInspectionStrict: true,
  preventiveKmThreshold: 1500,
  lastUpdated: new Date().toISOString(),
  updatedBy: 'Sistema Inicial',
};

export class BillingService {
  private pricingConfig: PricingConfig = DEFAULT_PRICING_CONFIG;
  private modalitiesConfig: OperationalModalitiesConfig = DEFAULT_MODALITIES_CONFIG;
  private listeners: Set<() => void> = new Set();

  constructor() {
    this.loadConfigs();
  }

  private loadConfigs() {
    try {
      const storedPricing = localStorage.getItem(STORAGE_PRICING_KEY);
      if (storedPricing) {
        this.pricingConfig = { ...DEFAULT_PRICING_CONFIG, ...JSON.parse(storedPricing) };
      }
    } catch {
      this.pricingConfig = DEFAULT_PRICING_CONFIG;
    }

    try {
      const storedMod = localStorage.getItem(STORAGE_MODALITIES_KEY);
      if (storedMod) {
        this.modalitiesConfig = { ...DEFAULT_MODALITIES_CONFIG, ...JSON.parse(storedMod) };
      }
    } catch {
      this.modalitiesConfig = DEFAULT_MODALITIES_CONFIG;
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    this.listeners.forEach((cb) => {
      try { cb(); } catch (err) { console.warn('BillingService subscriber error:', err); }
    });
  }

  public getPricingConfig(): PricingConfig {
    return { ...this.pricingConfig, cargoMultipliers: { ...this.pricingConfig.cargoMultipliers } };
  }

  public getModalitiesConfig(): OperationalModalitiesConfig {
    return { ...this.modalitiesConfig };
  }

  public updatePricingConfig(
    partial: Partial<PricingConfig>,
    updatedBy: string = 'Diretor Geral / Copiloto IA'
  ): { updated: PricingConfig; changes: string[] } {
    const changes: string[] = [];
    const prev = this.pricingConfig;

    if (partial.baseRatePerKm !== undefined && partial.baseRatePerKm !== prev.baseRatePerKm) {
      changes.push(`Preço base por km alterado de ${prev.baseRatePerKm.toLocaleString('pt-AO')} Kz para ${Number(partial.baseRatePerKm).toLocaleString('pt-AO')} Kz/km`);
    }

    if (partial.cargoMultipliers) {
      const mergedMultipliers = { ...prev.cargoMultipliers, ...partial.cargoMultipliers };
      for (const [key, val] of Object.entries(partial.cargoMultipliers)) {
        const k = key as keyof typeof prev.cargoMultipliers;
        if (val !== undefined && val !== prev.cargoMultipliers[k]) {
          changes.push(`Multiplicador modalidade [${k}] ajustado de ${prev.cargoMultipliers[k]}x para ${val}x`);
        }
      }
      partial.cargoMultipliers = mergedMultipliers;
    }

    if (partial.fuelSurchargeRate !== undefined && partial.fuelSurchargeRate !== prev.fuelSurchargeRate) {
      changes.push(`Sobretaxa de combustível ajustada de ${prev.fuelSurchargeRate} Kz para ${partial.fuelSurchargeRate} Kz/km`);
    }

    if (partial.fuelPricePerLiter !== undefined && partial.fuelPricePerLiter !== prev.fuelPricePerLiter) {
      changes.push(`Preço de referência do gasóleo ajustado de ${prev.fuelPricePerLiter} Kz/L para ${partial.fuelPricePerLiter} Kz/L`);
    }

    if (partial.weightSurchargePerTonAbove10 !== undefined && partial.weightSurchargePerTonAbove10 !== prev.weightSurchargePerTonAbove10) {
      changes.push(`Taxa de excesso de peso (>10t) alterada de ${prev.weightSurchargePerTonAbove10.toLocaleString('pt-AO')} Kz para ${partial.weightSurchargePerTonAbove10.toLocaleString('pt-AO')} Kz/ton`);
    }

    if (partial.tollRatePerKm !== undefined && partial.tollRatePerKm !== prev.tollRatePerKm) {
      changes.push(`Taxa de portagens/trânsito alterada de ${prev.tollRatePerKm} Kz para ${partial.tollRatePerKm} Kz/km`);
    }

    if (partial.targetMarginPercent !== undefined && partial.targetMarginPercent !== prev.targetMarginPercent) {
      changes.push(`Margem de lucro alvo ajustada de ${prev.targetMarginPercent}% para ${partial.targetMarginPercent}%`);
    }

    this.pricingConfig = {
      ...prev,
      ...partial,
      lastUpdated: new Date().toISOString(),
      updatedBy,
    };

    try {
      localStorage.setItem(STORAGE_PRICING_KEY, JSON.stringify(this.pricingConfig));
      const ref = doc(dbFirestore, 'system_config', 'pricing_matrix');
      setDoc(ref, this.pricingConfig, { merge: true }).catch(() => {});
    } catch {}

    this.notify();
    return { updated: this.getPricingConfig(), changes };
  }

  public updateModalitiesConfig(
    partial: Partial<OperationalModalitiesConfig>,
    updatedBy: string = 'Diretor Geral / Copiloto IA'
  ): { updated: OperationalModalitiesConfig; changes: string[] } {
    const changes: string[] = [];
    const prev = this.modalitiesConfig;

    if (partial.maxDailyDrivingHours !== undefined && partial.maxDailyDrivingHours !== prev.maxDailyDrivingHours) {
      changes.push(`Limite diário de condução contínua alterado de ${prev.maxDailyDrivingHours}h para ${partial.maxDailyDrivingHours}h`);
    }

    if (partial.mandatoryRestHours !== undefined && partial.mandatoryRestHours !== prev.mandatoryRestHours) {
      changes.push(`Período de repouso obrigatório alterado de ${prev.mandatoryRestHours}h para ${partial.mandatoryRestHours}h`);
    }

    if (partial.fleetSpeedLimitKmh !== undefined && partial.fleetSpeedLimitKmh !== prev.fleetSpeedLimitKmh) {
      changes.push(`Limite de velocidade da frota alterado de ${prev.fleetSpeedLimitKmh} km/h para ${partial.fleetSpeedLimitKmh} km/h`);
    }

    if (partial.autoDispatchEnabled !== undefined && partial.autoDispatchEnabled !== prev.autoDispatchEnabled) {
      changes.push(`Auto-despacho de ordens pagas alterado para ${partial.autoDispatchEnabled ? 'ATIVO' : 'DESATIVADO'}`);
    }

    if (partial.fuelTheftAlertThresholdLiters !== undefined && partial.fuelTheftAlertThresholdLiters !== prev.fuelTheftAlertThresholdLiters) {
      changes.push(`Sensibilidade de alarme anti-furto de gasóleo alterada para queda > ${partial.fuelTheftAlertThresholdLiters}L`);
    }

    this.modalitiesConfig = {
      ...prev,
      ...partial,
      lastUpdated: new Date().toISOString(),
      updatedBy,
    };

    try {
      localStorage.setItem(STORAGE_MODALITIES_KEY, JSON.stringify(this.modalitiesConfig));
      const ref = doc(dbFirestore, 'system_config', 'operational_modalities');
      setDoc(ref, this.modalitiesConfig, { merge: true }).catch(() => {});
    } catch {}

    this.notify();
    return { updated: this.getModalitiesConfig(), changes };
  }

  /**
   * Calculates freight according to dynamic Angolan road transport cost matrices
   * Base rate, multipliers and fuel index are dynamically pulled from PricingConfig.
   */
  public calculateFreight(
    distanceKm: number,
    weightTon: number,
    cargoType: 'geral' | 'refrigerada' | 'perigosa' | 'expresso'
  ): FreightQuoteCalculation {
    const cfg = this.pricingConfig;
    const baseRatePerKm = cfg.baseRatePerKm;
    const multiplier = cfg.cargoMultipliers[cargoType] ?? 1.0;

    const rawDistanceCost = distanceKm * baseRatePerKm * multiplier;
    const weightSurcharge = Math.max(0, (weightTon - 10) * cfg.weightSurchargePerTonAbove10);
    const freightBaseValue = Math.round(rawDistanceCost + weightSurcharge);

    // Sobretaxa de combustível vinculada ao índice do gasóleo
    const fuelSurcharge = Math.round(distanceKm * cfg.fuelSurchargeRate * (multiplier >= 1.3 ? 1.25 : 1.0));

    // Portagens e taxas rodoviárias interprovinciais
    const tollEstimate = Math.round(distanceKm * cfg.tollRatePerKm);

    const subtotal = Math.round(freightBaseValue + fuelSurcharge + tollEstimate);

    // Modelo de Custo Direto Operacional:
    // Gasóleo Direto: distância * (35L/100km) * Preço/L
    const estimatedDirectFuel = (distanceKm * 0.35 * cfg.fuelPricePerLiter) * (cargoType === 'refrigerada' ? 1.15 : 1.0);
    // Vencimento e diárias de motorista: ~cfg.driverCostPerKm Kz/km
    const estimatedDriverCost = distanceKm * cfg.driverCostPerKm;
    // Desgaste de pneus e manutenção preventiva: ~cfg.fleetDepreciationPerKm Kz/km
    const estimatedFleetDepreciation = distanceKm * cfg.fleetDepreciationPerKm;
    const totalEstimatedDirectCost = estimatedDirectFuel + tollEstimate + estimatedDriverCost + estimatedFleetDepreciation;

    const estimatedNetProfit = Math.round(subtotal - totalEstimatedDirectCost);
    const estimatedMarginPercent = Math.round((estimatedNetProfit / subtotal) * 1000) / 10;

    return {
      distanceKm,
      baseRatePerKm,
      freightBaseValue,
      weightSurcharge,
      cargoTypeMultiplier: multiplier,
      fuelSurcharge,
      tollEstimate,
      subtotal,
      estimatedDriverCost: Math.round(estimatedDriverCost),
      estimatedFleetDepreciation: Math.round(estimatedFleetDepreciation),
      estimatedNetProfit,
      estimatedMarginPercent,
    };
  }

  /**
   * Generates a Proforma invoice for a newly created transport order
   */
  public async generateProforma(order: TransportOrder): Promise<Invoice> {
    const isExempt = order.clientTaxId.startsWith('AO-ISE');
    const vatRate = isExempt ? 0 : 14; // IVA padrão de Angola (14%)
    const vatAmount = Math.round((order.totalAmount * (vatRate / 100)) * 100) / 100;
    const total = Math.round((order.totalAmount + vatAmount) * 100) / 100;

    const serial = Math.floor(100 + Math.random() * 900);
    const invoice: Invoice = {
      id: `inv-${Date.now()}`,
      orderId: order.id,
      invoiceNumber: `PRF NX2026/${serial}`,
      clientName: order.clientName,
      clientTaxId: order.clientTaxId,
      type: 'PROFORMA',
      subtotal: order.totalAmount,
      taxVatRate: vatRate,
      taxVatAmount: vatAmount,
      total,
      issuedAt: new Date().toISOString(),
      status: 'PENDENTE',
    };

    await db.saveInvoice(invoice);
    return invoice;
  }

  /**
   * Confirms payment of Proforma and issues Certified Tax Invoice (Fatura Final AGT)
   * Unifica automaticamente com agtBillingService (A.1) e liberta o pedido para Operação & Despacho!
   */
  public async convertToFinalTaxInvoice(invoiceId: string): Promise<{ invoice: Invoice; order: TransportOrder }> {
    const invoices = await db.getInvoices();
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv) throw new Error('Fatura não encontrada');

    const orders = await db.getOrders();
    const order = orders.find((o) => o.id === inv.orderId);
    if (!order) throw new Error('Pedido associado não encontrado');

    // Sincronizar / emitir Fatura Certificada AGT unificada (evita duplicação se já existir)
    let linkedAgt = agtBillingService
      .getInvoices()
      .find(
        (a) =>
          (inv.agtInvoiceId && a.id === inv.agtInvoiceId) ||
          (order.billedInvoiceId && a.id === order.billedInvoiceId) ||
          (a.linkedOrderIds && a.linkedOrderIds.includes(order.id))
      );

    if (!linkedAgt) {
      const matchedSeed = SEED_CUSTOMERS_ANGOLA.find(
        (c) =>
          c.taxRegistrationNumber.trim().toLowerCase() === order.clientTaxId.trim().toLowerCase() ||
          c.name.trim().toLowerCase() === order.clientName.trim().toLowerCase()
      );

      const customer: AgtCustomer = matchedSeed || {
        id: `cli-auto-${order.clientTaxId.replace(/[^a-zA-Z0-9]/g, '') || Date.now()}`,
        name: order.clientName,
        taxRegistrationNumber: order.clientTaxId || '999999999',
        vatRegime: 'GERAL',
        isLargeTaxpayer: false,
        isPublicEntity: false,
        address: {
          street: order.originCity || 'Luanda',
          city: order.originCity || 'Luanda',
          province: 'Luanda',
          country: 'AO',
        },
        email: '',
        phone: '',
      };

      try {
        linkedAgt = await agtBillingService.issueGroupedInvoice({
          orders: [order],
          customer,
          documentType: 'FT',
          vatCategory: inv.taxVatRate === 0 ? 'ISE' : 'NOR',
        });
      } catch (err) {
        console.warn('Aviso ao sincronizar fatura AGT unificada:', err);
      }
    }

    if (linkedAgt && linkedAgt.paymentStatus !== 'PAGO') {
      try {
        const remaining = Math.max(0, linkedAgt.finalPayableAoa - (linkedAgt.paidAmountAoa || 0));
        if (remaining > 0) {
          await agtBillingService.registerInvoicePayment(
            linkedAgt.id,
            remaining,
            `PAG-${inv.invoiceNumber.replace('PRF', 'FT')}`
          );
        }
      } catch (err) {
        console.warn('Aviso ao liquidar fatura AGT unificada:', err);
      }
    }

    // Upgrade legacy invoice record pointing to certified AGT invoice
    inv.type = 'FATURA_FINAL';
    inv.invoiceNumber = linkedAgt ? linkedAgt.documentNumber : inv.invoiceNumber.replace('PRF', 'FT');
    inv.status = 'PAGO';
    if (linkedAgt) {
      inv.agtInvoiceId = linkedAgt.id;
      inv.agtDocumentNumber = linkedAgt.documentNumber;
      inv.hashAgt = linkedAgt.hashControl;
      order.billedInvoiceId = linkedAgt.id;
    }
    await db.saveInvoice(inv);

    // Manter order.status = 'pago' para libertar despacho em Operações
    order.status = 'pago';
    order.paidAt = new Date().toISOString();
    await db.saveOrder(order);

    this.notify();
    return { invoice: inv, order };
  }

  /**
   * Real-time Cost Reconciliation using actual GPS Telemetry (100% em AOA / Kwanzas)
   * Compares the estimated fuel surcharge against the actual fuel burned detected by GPS.
   */
  public async reconcileInvoiceWithGps(
    invoiceId: string,
    realFuelLitersBurned: number,
    fuelPricePerLiter?: number
  ): Promise<Invoice> {
    const invoices = await db.getInvoices();
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv) throw new Error('Fatura não encontrada');

    const effectiveFuelPriceAoa =
      fuelPricePerLiter && fuelPricePerLiter > 0
        ? fuelPricePerLiter
        : this.pricingConfig.fuelPricePerLiter;

    const actualFuelCost = Math.round(realFuelLitersBurned * effectiveFuelPriceAoa * 100) / 100;
    inv.fuelCostDetectedGps = actualFuelCost;
    inv.status = 'CONCILIADO';

    // Calculate actual margin realized strictly in AOA (Kwanzas)
    const orders = await db.getOrders();
    const order = orders.find((o) => o.id === inv.orderId);
    if (order && order.totalAmount > 0) {
      const operationalKmCostAoa =
        order.distanceKm *
        (this.pricingConfig.driverCostPerKm + this.pricingConfig.fleetDepreciationPerKm);
      const remainingMargin =
        order.totalAmount - actualFuelCost - (order.tollEstimate || 0) - operationalKmCostAoa;
      inv.realizedMarginPercent = Math.round((remainingMargin / order.totalAmount) * 1000) / 10;
    }

    await db.saveInvoice(inv);
    this.notify();
    return inv;
  }

  public async getInvoices(): Promise<Invoice[]> {
    return db.getInvoices();
  }
}

export const billingService = new BillingService();
