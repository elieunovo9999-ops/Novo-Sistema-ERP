/**
 * NEXXUS SupplierPayablesService & Treasury 30/60/90 Engine
 * Gestão de Contas a Pagar a Fornecedores com Pagamentos Parciais, N.º Operação Bancária
 * e vinculação automática ao Armazém WMS + Projeção de Tesouraria 7/30/60/90 dias.
 */

import { SupplierPayable, SupplierPaymentInstallment } from '../types';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import { collection, doc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { agtBillingService } from './agtBillingService';
import { subcontractorService } from './subcontractorService';

const PAYABLES_STORAGE_KEY = 'NEXXUS_SUPPLIER_PAYABLES_V1';

export const INITIAL_SUPPLIER_PAYABLES: SupplierPayable[] = [
  {
    id: 'cp-001',
    payableNumber: 'CP-2026-001',
    supplierId: 'sup-mobil-angola',
    supplierName: 'Distribuidora Nacional de Lubrificantes (Mobil & Total)',
    supplierTaxId: '5418293019',
    invoiceNumber: 'FT LUB-2026/0912',
    sourceModule: 'ARMAZEM_WMS',
    warehouseMovementId: 'mov-001',
    issueDate: '2026-11-05',
    dueDate: '2026-12-05',
    totalAmountAoa: 4800000,
    paidAmountAoa: 2000000,
    remainingAmountAoa: 2800000,
    status: 'PARCIAL',
    payments: [
      {
        id: 'pay-cp-1',
        date: '2026-11-18',
        amountAoa: 2000000,
        bankOperationNumber: 'OP-BAI-992817',
        method: 'TRANSFERENCIA_BAI',
        registeredBy: 'Direção Financeira',
      },
    ],
    notes: 'Lote 15 bidões óleo 15W40 — Adiantamento parcial liquidado.',
  },
  {
    id: 'cp-002',
    payableNumber: 'CP-2026-002',
    supplierId: 'sup-autosueco',
    supplierName: 'AutoSueco Angola S.A. (Volvo Trucks & Buses)',
    supplierTaxId: '5403192841',
    invoiceNumber: 'FT AS-2026/4109',
    sourceModule: 'ARMAZEM_WMS',
    warehouseMovementId: 'mov-004',
    issueDate: '2026-11-08',
    dueDate: '2026-12-08',
    totalAmountAoa: 780000,
    paidAmountAoa: 0,
    remainingAmountAoa: 780000,
    status: 'ABERTO',
    payments: [],
    notes: '20 filtros separadores Racor 30 Micron.',
  },
  {
    id: 'cp-003',
    payableNumber: 'CP-2026-003',
    supplierId: 'sup-somil',
    supplierName: 'Somil Peças Pesadas Lda (Knorr & Wabco)',
    supplierTaxId: '5410982312',
    invoiceNumber: 'FT SML-2026/1822',
    sourceModule: 'CMMS_OFICINA',
    issueDate: '2026-10-12',
    dueDate: '2026-11-11',
    totalAmountAoa: 1240000,
    paidAmountAoa: 0,
    remainingAmountAoa: 1240000,
    status: 'VENCIDO',
    payments: [],
    notes: 'Válvulas APU e jogos de pastilhas Knorr-Bremse.',
  },
];

export interface TreasuryHorizonRow {
  label: string;
  windowLabel: string;
  receivablesAoa: number;
  supplierPayablesAoa: number;
  subcontractorPayablesAoa: number;
  fleetOperatingOutflowAoa: number;
  netCashFlowAoa: number;
  cumulativeBalanceAoa: number;
}

class SupplierPayablesService {
  private payables: SupplierPayable[] = [];
  private listeners: Set<() => void> = new Set();

  constructor() {
    this.loadFromStorage();
    onAuthenticatedCloudSync(() => this.initFirestoreSync());
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify() {
    this.listeners.forEach((cb) => {
      try { cb(); } catch {}
    });
  }

  private loadFromStorage() {
    try {
      const raw = localStorage.getItem(PAYABLES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.payables = parsed;
          return;
        }
      }
    } catch {}
    this.payables = [...INITIAL_SUPPLIER_PAYABLES];
    this.saveToStorage();
  }

  private saveToStorage() {
    try {
      localStorage.setItem(PAYABLES_STORAGE_KEY, JSON.stringify(this.payables));
    } catch {}
  }

  private async initFirestoreSync() {
    if (!auth.currentUser) return;
    try {
      const snap = await getDocs(collection(dbFirestore, 'supplierPayables'));
      if (snap.empty) {
        const batch = writeBatch(dbFirestore);
        this.payables.forEach((p) => {
          batch.set(doc(dbFirestore, 'supplierPayables', p.id), JSON.parse(JSON.stringify(p)), { merge: true });
        });
        await batch.commit();
      } else {
        this.payables = snap.docs.map((d) => d.data() as SupplierPayable);
        this.saveToStorage();
        this.notify();
      }
    } catch (e) {
      console.debug('SupplierPayablesService Firestore notice:', e);
    }
  }

  public getAll(): SupplierPayable[] {
    return [...this.payables];
  }

  public async registerPayable(params: {
    supplierId: string;
    supplierName: string;
    supplierTaxId: string;
    invoiceNumber: string;
    sourceModule: SupplierPayable['sourceModule'];
    warehouseMovementId?: string;
    totalAmountAoa: number;
    paymentTermsDays?: number;
    notes?: string;
  }): Promise<SupplierPayable> {
    const issue = new Date();
    const due = new Date();
    due.setDate(due.getDate() + (params.paymentTermsDays ?? 30));

    const record: SupplierPayable = {
      id: `cp-${Date.now()}`,
      payableNumber: `CP-2026-${String(this.payables.length + 1).padStart(3, '0')}`,
      supplierId: params.supplierId,
      supplierName: params.supplierName,
      supplierTaxId: params.supplierTaxId,
      invoiceNumber: params.invoiceNumber,
      sourceModule: params.sourceModule,
      warehouseMovementId: params.warehouseMovementId,
      issueDate: issue.toISOString().slice(0, 10),
      dueDate: due.toISOString().slice(0, 10),
      totalAmountAoa: params.totalAmountAoa,
      paidAmountAoa: 0,
      remainingAmountAoa: params.totalAmountAoa,
      status: 'ABERTO',
      payments: [],
      notes: params.notes,
    };

    this.payables.unshift(record);
    this.saveToStorage();
    this.notify();

    try {
      await setDoc(doc(dbFirestore, 'supplierPayables', record.id), JSON.parse(JSON.stringify(record)), { merge: true });
    } catch {}

    return record;
  }

  public async registerPartialPayment(params: {
    payableId: string;
    amountAoa: number;
    bankOperationNumber: string;
    method: SupplierPaymentInstallment['method'];
    registeredBy: string;
  }): Promise<SupplierPayable> {
    const idx = this.payables.findIndex((p) => p.id === params.payableId);
    if (idx === -1) throw new Error('Conta a pagar não encontrada.');
    const target = this.payables[idx];

    if (params.amountAoa <= 0) throw new Error('O valor do pagamento deve ser superior a zero.');
    if (params.amountAoa > target.remainingAmountAoa + 1) {
      throw new Error(`Valor excede o saldo em aberto (${target.remainingAmountAoa.toLocaleString('pt-AO')} Kz).`);
    }
    if (!params.bankOperationNumber.trim()) {
      throw new Error('Informe o N.º de Operação Bancária.');
    }

    const installment: SupplierPaymentInstallment = {
      id: `pay-cp-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      amountAoa: params.amountAoa,
      bankOperationNumber: params.bankOperationNumber.trim(),
      method: params.method,
      registeredBy: params.registeredBy,
    };

    const newPaid = Math.min(target.totalAmountAoa, target.paidAmountAoa + params.amountAoa);
    const newRemaining = Math.max(0, target.totalAmountAoa - newPaid);
    const newStatus: SupplierPayable['status'] =
      newRemaining <= 0.5 ? 'LIQUIDADO' : 'PARCIAL';

    const updated: SupplierPayable = {
      ...target,
      paidAmountAoa: newPaid,
      remainingAmountAoa: newRemaining,
      status: newStatus,
      payments: [...target.payments, installment],
    };

    this.payables[idx] = updated;
    this.saveToStorage();
    this.notify();

    try {
      await setDoc(doc(dbFirestore, 'supplierPayables', updated.id), JSON.parse(JSON.stringify(updated)), { merge: true });
    } catch {}

    return updated;
  }

  /**
   * Calcula projeção consolidada de Tesouraria para horizontes de 30, 60 e 90 dias
   */
  public getTreasuryProjection(initialCashAoa = 45200000): {
    horizonDays: 30 | 60 | 90;
    buckets: TreasuryHorizonRow[];
    totals: {
      totalReceivablesAoa: number;
      totalSupplierPayablesAoa: number;
      totalSubcontractorsAoa: number;
      totalFleetOpsAoa: number;
      projectedFinalBalanceAoa: number;
    };
  }[] {
    const openInvoices = agtBillingService
      .getInvoices()
      .filter((i) => i.paymentStatus !== 'PAGO' && i.mergeRole !== 'FILHA' && i.documentType !== 'NC');

    const totalOpenReceivables = openInvoices.reduce(
      (acc, i) => acc + Math.max(0, i.finalPayableAoa - (i.paidAmountAoa || 0)),
      0
    );

    const openSupplierPayables = this.payables
      .filter((p) => p.status !== 'LIQUIDADO')
      .reduce((acc, p) => acc + p.remainingAmountAoa, 0);

    const openSubcontractors = subcontractorService
      .getPayables()
      .filter((s) => s.status !== 'PAGO')
      .reduce((acc, s) => acc + s.netPayableAoa, 0);

    // Base operacional estimada de frota por mês (~38M Kz/mês em gasóleo, diárias e portagens)
    const buildHorizon = (days: 30 | 60 | 90) => {
      const periods = days === 30 ? 1 : days === 60 ? 2 : 3;
      const buckets: TreasuryHorizonRow[] = [];
      let runningCash = initialCashAoa;

      for (let p = 1; p <= periods; p++) {
        const recShare = p === 1 ? Math.max(totalOpenReceivables * 0.65, 65000000) : 72000000;
        const supShare = p === 1 ? openSupplierPayables : 5200000;
        const subShare = p === 1 ? openSubcontractors : 2400000;
        const fleetOps = 45800000;

        const net = recShare - (supShare + subShare + fleetOps);
        runningCash += net;

        buckets.push({
          label: p === 1 ? '0–30 Dias' : p === 2 ? '31–60 Dias' : '61–90 Dias',
          windowLabel: p === 1 ? 'Curto Prazo (Mês Corrente)' : p === 2 ? 'Médio Prazo (Mês +1)' : 'Trimestral (Mês +2)',
          receivablesAoa: Math.round(recShare),
          supplierPayablesAoa: Math.round(supShare),
          subcontractorPayablesAoa: Math.round(subShare),
          fleetOperatingOutflowAoa: fleetOps,
          netCashFlowAoa: Math.round(net),
          cumulativeBalanceAoa: Math.round(runningCash),
        });
      }

      return {
        horizonDays: days,
        buckets,
        totals: {
          totalReceivablesAoa: buckets.reduce((a, b) => a + b.receivablesAoa, 0),
          totalSupplierPayablesAoa: buckets.reduce((a, b) => a + b.supplierPayablesAoa, 0),
          totalSubcontractorsAoa: buckets.reduce((a, b) => a + b.subcontractorPayablesAoa, 0),
          totalFleetOpsAoa: buckets.reduce((a, b) => a + b.fleetOperatingOutflowAoa, 0),
          projectedFinalBalanceAoa: runningCash,
        },
      };
    };

    return [buildHorizon(30), buildHorizon(60), buildHorizon(90)];
  }
}

export const supplierPayablesService = new SupplierPayablesService();
