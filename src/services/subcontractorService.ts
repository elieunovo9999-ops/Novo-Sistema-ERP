/**
 * NEXXUS SubcontractorService (Back-to-Back Control)
 * Gestão de Transportadores Prestadores / Subcontratados com bloqueio financeiro estrito:
 * AGUARDANDO_CLIENTE -> LIBERADO (quando a fatura do cliente é paga) -> PAGO (com N.º Operação Bancária).
 */

import {
  SubcontractorPartner,
  SubcontractorPayable,
  SubcontractorPaymentStatus,
} from '../types';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import { collection, doc, getDocs, setDoc, writeBatch } from 'firebase/firestore';

const PARTNERS_KEY = 'NEXXUS_SUBCONTRACTOR_PARTNERS_V1';
const PAYABLES_KEY = 'NEXXUS_SUBCONTRACTOR_PAYABLES_V1';

export const INITIAL_SUBCONTRACTOR_PARTNERS: SubcontractorPartner[] = [
  {
    id: 'sub-01',
    code: 'SUB-001',
    name: 'TransSul Kwanza Transportes, Lda.',
    taxId: '5412094812',
    contactPhone: '+244 923 411 220',
    bankName: 'BAI — Banco Angolano de Investimentos',
    iban: 'AO06 0040 0000 4819 2019 3018 2',
    retentionRatePercent: 6.5,
    status: 'ativo',
  },
  {
    id: 'sub-02',
    code: 'SUB-002',
    name: 'Expresso Planalto Huambo S.A.',
    taxId: '5418820194',
    contactPhone: '+244 924 771 009',
    bankName: 'BFA — Banco de Fomento Angola',
    iban: 'AO06 0006 0000 1092 8471 0012 4',
    retentionRatePercent: 6.5,
    status: 'ativo',
  },
  {
    id: 'sub-03',
    code: 'SUB-003',
    name: 'Kwanza Norte Logística Pesada',
    taxId: '5409821734',
    contactPhone: '+244 931 660 845',
    bankName: 'BIC — Banco BIC Angola',
    iban: 'AO06 0051 0000 9281 7461 0023 9',
    retentionRatePercent: 6.5,
    status: 'ativo',
  },
];

export const INITIAL_SUBCONTRACTOR_PAYABLES: SubcontractorPayable[] = [
  {
    id: 'b2b-001',
    referenceCode: 'B2B-2026-001',
    subcontractorId: 'sub-01',
    subcontractorName: 'TransSul Kwanza Transportes, Lda.',
    subcontractorTaxId: '5412094812',
    orderId: 'ord-101',
    trackingCode: 'NX-2026-0891',
    routeSummary: 'Porto de Luanda → Lobito (Benguela)',
    clientName: 'Sonangol Distribuição S.A.',
    clientTaxId: '5417088921',
    clientInvoiceId: 'inv-ao-002',
    clientInvoiceNumber: 'FT AGT26/2',
    grossAgreedAoa: 1200000,
    retentionTaxAoa: 78000,
    netPayableAoa: 1122000,
    status: 'AGUARDANDO_CLIENTE',
    createdAt: '2026-09-16T12:00:00Z',
    notes: 'Back-to-Back retido até confirmação do recebimento bancário da Sonangol.',
  },
  {
    id: 'b2b-002',
    referenceCode: 'B2B-2026-002',
    subcontractorId: 'sub-02',
    subcontractorName: 'Expresso Planalto Huambo S.A.',
    subcontractorTaxId: '5418820194',
    orderId: 'ord-103',
    trackingCode: 'NX-2026-0893',
    routeSummary: 'Porto do Lobito → Huambo',
    clientName: 'Nova Cimangola S.A.',
    clientTaxId: '5419082341',
    clientInvoiceId: 'inv-ao-001',
    clientInvoiceNumber: 'FT AGT26/1',
    grossAgreedAoa: 950000,
    retentionTaxAoa: 61750,
    netPayableAoa: 888250,
    status: 'LIBERADO',
    unlockedAt: '2026-09-17T09:15:00Z',
    createdAt: '2026-09-15T10:30:00Z',
    notes: 'Fatura do cliente liquidada. Pagamento ao parceiro autorizado para tesouraria.',
  },
];

class SubcontractorService {
  private partners: SubcontractorPartner[] = [];
  private payables: SubcontractorPayable[] = [];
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
      const pRaw = localStorage.getItem(PARTNERS_KEY);
      this.partners = pRaw ? JSON.parse(pRaw) : [...INITIAL_SUBCONTRACTOR_PARTNERS];
      if (!pRaw) this.savePartners();

      const payRaw = localStorage.getItem(PAYABLES_KEY);
      this.payables = payRaw ? JSON.parse(payRaw) : [...INITIAL_SUBCONTRACTOR_PAYABLES];
      if (!payRaw) this.savePayables();
    } catch {
      this.partners = [...INITIAL_SUBCONTRACTOR_PARTNERS];
      this.payables = [...INITIAL_SUBCONTRACTOR_PAYABLES];
    }
  }

  private savePartners() {
    try {
      localStorage.setItem(PARTNERS_KEY, JSON.stringify(this.partners));
    } catch {}
  }

  private savePayables() {
    try {
      localStorage.setItem(PAYABLES_KEY, JSON.stringify(this.payables));
    } catch {}
  }

  private async initFirestoreSync() {
    if (!auth.currentUser) return;
    try {
      const [pSnap, paySnap] = await Promise.all([
        getDocs(collection(dbFirestore, 'subcontractors')),
        getDocs(collection(dbFirestore, 'subcontractorPayables')),
      ]);

      if (pSnap.empty) {
        const batch = writeBatch(dbFirestore);
        this.partners.forEach((p) =>
          batch.set(doc(dbFirestore, 'subcontractors', p.id), JSON.parse(JSON.stringify(p)), { merge: true })
        );
        await batch.commit();
      } else {
        this.partners = pSnap.docs.map((d) => d.data() as SubcontractorPartner);
        this.savePartners();
      }

      if (paySnap.empty) {
        const batch = writeBatch(dbFirestore);
        this.payables.forEach((p) =>
          batch.set(doc(dbFirestore, 'subcontractorPayables', p.id), JSON.parse(JSON.stringify(p)), { merge: true })
        );
        await batch.commit();
      } else {
        this.payables = paySnap.docs.map((d) => d.data() as SubcontractorPayable);
        this.savePayables();
      }

      this.notify();
    } catch (e) {
      console.debug('SubcontractorService Firestore notice:', e);
    }
  }

  public getPartners(): SubcontractorPartner[] {
    return [...this.partners];
  }

  public getPayables(status?: SubcontractorPaymentStatus | 'ALL'): SubcontractorPayable[] {
    if (!status || status === 'ALL') return [...this.payables];
    return this.payables.filter((p) => p.status === status);
  }

  public async addPartner(
    data: Omit<SubcontractorPartner, 'id' | 'code'> & { code?: string }
  ): Promise<SubcontractorPartner> {
    const partner: SubcontractorPartner = {
      ...data,
      id: `sub-${Date.now()}`,
      code: data.code?.trim() || `SUB-${String(this.partners.length + 1).padStart(3, '0')}`,
    };
    this.partners.unshift(partner);
    this.savePartners();
    this.notify();
    try {
      await setDoc(doc(dbFirestore, 'subcontractors', partner.id), JSON.parse(JSON.stringify(partner)), { merge: true });
    } catch {}
    return partner;
  }

  public async registerSubcontractOrder(params: {
    subcontractorId: string;
    orderId: string;
    trackingCode: string;
    routeSummary: string;
    clientName: string;
    clientTaxId: string;
    clientInvoiceId?: string;
    clientInvoiceNumber?: string;
    grossAgreedAoa: number;
    notes?: string;
  }): Promise<SubcontractorPayable> {
    const partner = this.partners.find((p) => p.id === params.subcontractorId);
    if (!partner) throw new Error('Subcontratado não encontrado.');

    const retRate = partner.retentionRatePercent ?? 6.5;
    const retentionTaxAoa = Math.round(params.grossAgreedAoa * (retRate / 100));
    const netPayableAoa = Math.max(0, params.grossAgreedAoa - retentionTaxAoa);

    const record: SubcontractorPayable = {
      id: `b2b-${Date.now()}`,
      referenceCode: `B2B-2026-${String(this.payables.length + 1).padStart(3, '0')}`,
      subcontractorId: partner.id,
      subcontractorName: partner.name,
      subcontractorTaxId: partner.taxId,
      orderId: params.orderId,
      trackingCode: params.trackingCode,
      routeSummary: params.routeSummary,
      clientName: params.clientName,
      clientTaxId: params.clientTaxId,
      clientInvoiceId: params.clientInvoiceId,
      clientInvoiceNumber: params.clientInvoiceNumber,
      grossAgreedAoa: params.grossAgreedAoa,
      retentionTaxAoa,
      netPayableAoa,
      status: 'AGUARDANDO_CLIENTE',
      createdAt: new Date().toISOString(),
      notes: params.notes,
    };

    this.payables.unshift(record);
    this.savePayables();
    this.notify();
    try {
      await setDoc(doc(dbFirestore, 'subcontractorPayables', record.id), JSON.parse(JSON.stringify(record)), { merge: true });
    } catch {}
    return record;
  }

  /**
   * Desbloqueia automaticamente títulos Back-to-Back quando a fatura do cliente é paga
   */
  public async unlockByClientInvoicePayment(clientInvoiceId: string, clientInvoiceNumber?: string): Promise<number> {
    let unlockedCount = 0;
    const now = new Date().toISOString();

    for (let i = 0; i < this.payables.length; i++) {
      const p = this.payables[i];
      const matchesInvoice =
        p.clientInvoiceId === clientInvoiceId ||
        (clientInvoiceNumber && p.clientInvoiceNumber === clientInvoiceNumber);

      if (matchesInvoice && p.status === 'AGUARDANDO_CLIENTE') {
        const updated: SubcontractorPayable = {
          ...p,
          status: 'LIBERADO',
          unlockedAt: now,
          clientInvoiceId: p.clientInvoiceId || clientInvoiceId,
          clientInvoiceNumber: p.clientInvoiceNumber || clientInvoiceNumber,
        };
        this.payables[i] = updated;
        unlockedCount++;
        try {
          await setDoc(doc(dbFirestore, 'subcontractorPayables', updated.id), JSON.parse(JSON.stringify(updated)), { merge: true });
        } catch {}
      }
    }

    if (unlockedCount > 0) {
      this.savePayables();
      this.notify();
    }
    return unlockedCount;
  }

  public async manualUnlockWithClientInvoice(payableId: string, clientInvoiceNumber: string): Promise<SubcontractorPayable> {
    const idx = this.payables.findIndex((p) => p.id === payableId);
    if (idx === -1) throw new Error('Registo Back-to-Back não encontrado.');
    const updated: SubcontractorPayable = {
      ...this.payables[idx],
      status: 'LIBERADO',
      unlockedAt: new Date().toISOString(),
      clientInvoiceNumber: clientInvoiceNumber || this.payables[idx].clientInvoiceNumber,
    };
    this.payables[idx] = updated;
    this.savePayables();
    this.notify();
    try {
      await setDoc(doc(dbFirestore, 'subcontractorPayables', updated.id), JSON.parse(JSON.stringify(updated)), { merge: true });
    } catch {}
    return updated;
  }

  public async paySubcontractor(payableId: string, bankOperationNumber: string): Promise<SubcontractorPayable> {
    const idx = this.payables.findIndex((p) => p.id === payableId);
    if (idx === -1) throw new Error('Registo Back-to-Back não encontrado.');
    const current = this.payables[idx];
    if (current.status === 'AGUARDANDO_CLIENTE') {
      throw new Error('Bloqueio Back-to-Back: o cliente ainda não liquidou a fatura vinculada.');
    }
    if (!bankOperationNumber.trim()) {
      throw new Error('Informe o N.º de Operação Bancária para registar a liquidação.');
    }

    const updated: SubcontractorPayable = {
      ...current,
      status: 'PAGO',
      paidAt: new Date().toISOString(),
      bankOperationNumber: bankOperationNumber.trim(),
    };
    this.payables[idx] = updated;
    this.savePayables();
    this.notify();
    try {
      await setDoc(doc(dbFirestore, 'subcontractorPayables', updated.id), JSON.parse(JSON.stringify(updated)), { merge: true });
    } catch {}
    return updated;
  }
}

export const subcontractorService = new SubcontractorService();
