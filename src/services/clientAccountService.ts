/**
 * NEXXUS ClientAccountService
 * Extrato de Conta Corrente, Extrato de Dívida (Vencida vs A Vencer por faixas de aging)
 * e Planos de Pagamento Parcelados para clientes corporativos.
 */

import { ClientPaymentPlan, ClientPaymentPlanInstallment } from '../types';
import { ClientCustomer } from './clientService';
import { agtBillingService } from './agtBillingService';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import { collection, doc, getDocs, setDoc } from 'firebase/firestore';

const PLANS_STORAGE_KEY = 'NEXXUS_CLIENT_PAYMENT_PLANS_V1';

export interface ClientStatementEntry {
  id: string;
  date: string;
  documentNumber: string;
  description: string;
  type: 'DEBITO_FATURA' | 'CREDITO_PAGAMENTO' | 'NOTA_CREDITO';
  debitAoa: number;
  creditAoa: number;
  runningBalanceAoa: number;
  status: string;
}

export interface ClientDebtAgingSummary {
  totalBilledAoa: number;
  totalPaidAoa: number;
  currentBalanceAoa: number;
  creditLimitAoa: number;
  creditExceeded: boolean;
  toDueAoa: number;       // A vencer
  overdue1to30Aoa: number;
  overdue31to60Aoa: number;
  overdue61to90Aoa: number;
  overdue90PlusAoa: number;
  totalOverdueAoa: number;
  openInvoices: {
    id: string;
    documentNumber: string;
    issueDate: string;
    dueDate: string;
    daysOverdue: number;
    totalAoa: number;
    paidAoa: number;
    openAoa: number;
    bucket: 'A_VENCER' | '1_30' | '31_60' | '61_90' | 'MAIS_90';
  }[];
}

class ClientAccountService {
  private plans: ClientPaymentPlan[] = [];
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
      const raw = localStorage.getItem(PLANS_STORAGE_KEY);
      if (raw) {
        this.plans = JSON.parse(raw);
      }
    } catch {
      this.plans = [];
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(this.plans));
    } catch {}
  }

  private async initFirestoreSync() {
    if (!auth.currentUser) return;
    try {
      const snap = await getDocs(collection(dbFirestore, 'clientPaymentPlans'));
      if (!snap.empty) {
        this.plans = snap.docs.map((d) => d.data() as ClientPaymentPlan);
        this.saveToStorage();
        this.notify();
      }
    } catch (e) {
      console.debug('ClientAccountService Firestore notice:', e);
    }
  }

  private computeDueDate(issueDate: string, termsDays: number): string {
    const base = new Date(issueDate);
    if (Number.isNaN(base.getTime())) return issueDate;
    base.setDate(base.getDate() + (termsDays || 30));
    return base.toISOString().slice(0, 10);
  }

  public getClientStatement(client: ClientCustomer): ClientStatementEntry[] {
    const allInvoices = agtBillingService.getInvoices();
    const cleanTax = client.taxId.trim();
    const clientInvs = allInvoices.filter(
      (i) =>
        i.customer.taxRegistrationNumber.trim() === cleanTax ||
        i.customer.name.toLowerCase().includes(client.name.toLowerCase().slice(0, 10))
    );

    const rawEntries: Omit<ClientStatementEntry, 'runningBalanceAoa'>[] = [];

    clientInvs.forEach((inv) => {
      const isCreditNote = inv.documentType === 'NC';
      if (isCreditNote) {
        rawEntries.push({
          id: `${inv.id}-nc`,
          date: inv.invoiceDate,
          documentNumber: inv.documentNumber,
          description: `Nota de Crédito (${inv.referencedDocumentNumber || 'Retificação'})`,
          type: 'NOTA_CREDITO',
          debitAoa: 0,
          creditAoa: inv.finalPayableAoa,
          status: inv.submissionStatus,
        });
      } else {
        rawEntries.push({
          id: `${inv.id}-ft`,
          date: inv.invoiceDate,
          documentNumber: inv.documentNumber,
          description: `${inv.documentType} — ${inv.lines[0]?.itemDescription || 'Serviço de Transporte'}`,
          type: 'DEBITO_FATURA',
          debitAoa: inv.finalPayableAoa,
          creditAoa: 0,
          status: inv.paymentStatus === 'PAGO' ? 'Liquidada' : 'Em Aberto',
        });
      }

      const paid = inv.paidAmountAoa ?? (inv.paymentStatus === 'PAGO' ? inv.finalPayableAoa : 0);
      if (paid > 0) {
        rawEntries.push({
          id: `${inv.id}-pg`,
          date: inv.paidAt ? inv.paidAt.slice(0, 10) : inv.invoiceDate,
          documentNumber: inv.paymentBankRef || `RC-${inv.documentNumber}`,
          description: `Recebimento Bancário referente a ${inv.documentNumber}`,
          type: 'CREDITO_PAGAMENTO',
          debitAoa: 0,
          creditAoa: paid,
          status: 'Liquidado',
        });
      }
    });

    rawEntries.sort((a, b) => a.date.localeCompare(b.date));

    let running = 0;
    return rawEntries.map((entry) => {
      running += entry.debitAoa - entry.creditAoa;
      return {
        ...entry,
        runningBalanceAoa: Math.round(running * 100) / 100,
      };
    });
  }

  public getClientDebtAging(client: ClientCustomer): ClientDebtAgingSummary {
    const allInvoices = agtBillingService.getInvoices();
    const cleanTax = client.taxId.trim();
    const clientInvs = allInvoices.filter(
      (i) =>
        i.documentType !== 'NC' &&
        i.mergeRole !== 'FILHA' &&
        (i.customer.taxRegistrationNumber.trim() === cleanTax ||
          i.customer.name.toLowerCase().includes(client.name.toLowerCase().slice(0, 10)))
    );

    const today = new Date();
    let totalBilledAoa = 0;
    let totalPaidAoa = 0;
    let toDueAoa = 0;
    let overdue1to30Aoa = 0;
    let overdue31to60Aoa = 0;
    let overdue61to90Aoa = 0;
    let overdue90PlusAoa = 0;

    const openInvoices: ClientDebtAgingSummary['openInvoices'] = [];

    clientInvs.forEach((inv) => {
      const totalAoa = inv.finalPayableAoa;
      const paidAoa = inv.paidAmountAoa ?? (inv.paymentStatus === 'PAGO' ? totalAoa : 0);
      const openAoa = Math.max(0, totalAoa - paidAoa);

      totalBilledAoa += totalAoa;
      totalPaidAoa += paidAoa;

      if (openAoa > 0.01) {
        const dueDate = inv.dueDate || this.computeDueDate(inv.invoiceDate, client.paymentTermsDays);
        const diffMs = today.getTime() - new Date(dueDate).getTime();
        const daysOverdue = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        let bucket: 'A_VENCER' | '1_30' | '31_60' | '61_90' | 'MAIS_90' = 'A_VENCER';
        if (daysOverdue <= 0) {
          toDueAoa += openAoa;
          bucket = 'A_VENCER';
        } else if (daysOverdue <= 30) {
          overdue1to30Aoa += openAoa;
          bucket = '1_30';
        } else if (daysOverdue <= 60) {
          overdue31to60Aoa += openAoa;
          bucket = '31_60';
        } else if (daysOverdue <= 90) {
          overdue61to90Aoa += openAoa;
          bucket = '61_90';
        } else {
          overdue90PlusAoa += openAoa;
          bucket = 'MAIS_90';
        }

        openInvoices.push({
          id: inv.id,
          documentNumber: inv.documentNumber,
          issueDate: inv.invoiceDate,
          dueDate,
          daysOverdue: Math.max(0, daysOverdue),
          totalAoa,
          paidAoa,
          openAoa,
          bucket,
        });
      }
    });

    const currentBalanceAoa = Math.max(0, totalBilledAoa - totalPaidAoa);
    const totalOverdueAoa = overdue1to30Aoa + overdue31to60Aoa + overdue61to90Aoa + overdue90PlusAoa;

    return {
      totalBilledAoa,
      totalPaidAoa,
      currentBalanceAoa,
      creditLimitAoa: client.creditLimitAoa,
      creditExceeded: currentBalanceAoa > client.creditLimitAoa,
      toDueAoa,
      overdue1to30Aoa,
      overdue31to60Aoa,
      overdue61to90Aoa,
      overdue90PlusAoa,
      totalOverdueAoa,
      openInvoices,
    };
  }

  public getPaymentPlans(clientId?: string): ClientPaymentPlan[] {
    if (!clientId) return [...this.plans];
    return this.plans.filter((p) => p.clientId === clientId);
  }

  public async createPaymentPlan(params: {
    client: ClientCustomer;
    totalDebtAoa: number;
    installmentsCount: number;
    frequency: 'MENSAL' | 'QUINZENAL';
    startDate: string;
    notes?: string;
  }): Promise<ClientPaymentPlan> {
    const count = Math.max(1, params.installmentsCount);
    const baseVal = Math.floor((params.totalDebtAoa / count) * 100) / 100;
    const installments: ClientPaymentPlanInstallment[] = [];

    for (let i = 0; i < count; i++) {
      const d = new Date(params.startDate);
      if (params.frequency === 'MENSAL') {
        d.setMonth(d.getMonth() + i);
      } else {
        d.setDate(d.getDate() + i * 15);
      }
      const isLast = i === count - 1;
      const amountAoa = isLast
        ? Math.round((params.totalDebtAoa - baseVal * (count - 1)) * 100) / 100
        : baseVal;
      installments.push({
        number: i + 1,
        dueDate: d.toISOString().slice(0, 10),
        amountAoa,
        status: 'PENDENTE',
      });
    }

    const plan: ClientPaymentPlan = {
      id: `plan-${Date.now()}`,
      clientId: params.client.id,
      clientCode: params.client.code,
      clientName: params.client.name,
      clientTaxId: params.client.taxId,
      totalDebtAoa: params.totalDebtAoa,
      installmentsCount: count,
      frequency: params.frequency,
      startDate: params.startDate,
      status: 'ATIVO',
      installments,
      notes: params.notes,
      createdAt: new Date().toISOString(),
    };

    this.plans.unshift(plan);
    this.saveToStorage();
    this.notify();
    try {
      await setDoc(doc(dbFirestore, 'clientPaymentPlans', plan.id), JSON.parse(JSON.stringify(plan)), { merge: true });
    } catch {}
    return plan;
  }

  public async markInstallmentPaid(planId: string, installmentNumber: number, bankRef: string): Promise<ClientPaymentPlan> {
    const idx = this.plans.findIndex((p) => p.id === planId);
    if (idx === -1) throw new Error('Plano de pagamento não encontrado.');
    const plan = { ...this.plans[idx] };
    plan.installments = plan.installments.map((inst) =>
      inst.number === installmentNumber
        ? { ...inst, status: 'PAGO', paidAt: new Date().toISOString(), bankRef }
        : inst
    );
    const allPaid = plan.installments.every((i) => i.status === 'PAGO');
    if (allPaid) plan.status = 'CONCLUIDO';

    this.plans[idx] = plan;
    this.saveToStorage();
    this.notify();
    try {
      await setDoc(doc(dbFirestore, 'clientPaymentPlans', plan.id), JSON.parse(JSON.stringify(plan)), { merge: true });
    } catch {}
    return plan;
  }
}

export const clientAccountService = new ClientAccountService();
