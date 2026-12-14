/**
 * NEXXUS Circulation Expense & Receipt OCR Service
 * Gestão unificada de Despesas de Circulação (combustível, portagens, avarias, gasosas,
 * multas, alimentação, aduana/báscula) com sincronização Firestore & Leitor OCR.
 */

import { CirculationExpense, CirculationExpenseCategory } from '../types';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  query,
  limit,
} from 'firebase/firestore';

const STORAGE_KEY = 'NEXXUS_CIRCULATION_EXPENSES_V1';

const INITIAL_EXPENSES: CirculationExpense[] = [
  {
    id: 'circ-001',
    expenseNumber: 'DC-2026-001',
    date: '2026-12-08',
    category: 'COMBUSTIVEL',
    vehicleId: 'veh-01',
    vehiclePlate: '42-TX-89',
    driverId: 'drv-01',
    driverName: 'António Silva',
    orderId: 'ord-101',
    trackingCode: 'NX-2026-0891',
    description: 'Abastecimento Diesel B7 em rota (Corredor Sul)',
    location: 'Posto Sonangol Sumbe, Cuanza Sul',
    amountAoa: 147000,
    liters: 420,
    receiptNumber: 'FT-SNG-88241',
    supplierName: 'Sonangol Distribuidora',
    paymentMethod: 'CARTAO_FROTA',
    ocrExtracted: true,
    status: 'CONCILIADO',
    createdBy: 'António Silva',
    createdAt: '2026-12-08T14:20:00Z',
  },
  {
    id: 'circ-002',
    expenseNumber: 'DC-2026-002',
    date: '2026-12-09',
    category: 'PORTAGEM',
    vehicleId: 'veh-01',
    vehiclePlate: '42-TX-89',
    driverId: 'drv-01',
    driverName: 'António Silva',
    orderId: 'ord-101',
    trackingCode: 'NX-2026-0891',
    description: 'Portagem & Taxa de Circulação Pesados EN-100',
    location: 'Barra do Cuanza / Cabo Ledo',
    amountAoa: 15000,
    receiptNumber: 'PRT-2026-1192',
    supplierName: 'INAE / Portagens Nacionais',
    paymentMethod: 'FUNDO_MANEIO',
    status: 'CONCILIADO',
    createdBy: 'António Silva',
    createdAt: '2026-12-09T09:10:00Z',
  },
  {
    id: 'circ-003',
    expenseNumber: 'DC-2026-003',
    date: '2026-12-09',
    category: 'AVARIA_ESTRADA',
    vehicleId: 'veh-02',
    vehiclePlate: '78-ZM-12',
    driverId: 'drv-02',
    driverName: 'Carlos Manuel Ferreira',
    orderId: 'ord-102',
    trackingCode: 'NX-2026-0892',
    description: 'Substituição rápida de mangueira pneumática e aperto de braçadeira em trânsito',
    location: 'Ndalatando, Cuanza Norte',
    amountAoa: 42000,
    receiptNumber: 'REC-OFI-309',
    supplierName: 'Oficina Móvel Cuanza Norte',
    paymentMethod: 'FUNDO_MANEIO',
    status: 'REGISTADO',
    createdBy: 'Carlos Manuel Ferreira',
    createdAt: '2026-12-09T17:45:00Z',
  },
  {
    id: 'circ-004',
    expenseNumber: 'DC-2026-004',
    date: '2026-12-10',
    category: 'ALIMENTACAO',
    vehicleId: 'veh-02',
    vehiclePlate: '78-ZM-12',
    driverId: 'drv-02',
    driverName: 'Carlos Manuel Ferreira',
    orderId: 'ord-102',
    trackingCode: 'NX-2026-0892',
    description: 'Refeição & Pernoita Segura em Parque TIR (2 dias)',
    location: 'Malanje — Parque Logístico',
    amountAoa: 32000,
    receiptNumber: 'REST-MLJ-091',
    supplierName: 'Estalagem Rodoviária Malanje',
    paymentMethod: 'FUNDO_MANEIO',
    status: 'REGISTADO',
    createdBy: 'Carlos Manuel Ferreira',
    createdAt: '2026-12-10T07:30:00Z',
  },
  {
    id: 'circ-005',
    expenseNumber: 'DC-2026-005',
    date: '2026-12-10',
    category: 'ADUANA_BASCULA',
    vehicleId: 'veh-01',
    vehiclePlate: '42-TX-89',
    driverId: 'drv-01',
    driverName: 'António Silva',
    orderId: 'ord-101',
    trackingCode: 'NX-2026-0891',
    description: 'Pesagem oficial em báscula rodoviária à entrada do Lobito',
    location: 'Lobito — Benguela',
    amountAoa: 18500,
    receiptNumber: 'BSC-LOB-4420',
    supplierName: 'Porto do Lobito — Báscula Norte',
    paymentMethod: 'CAIXA_OPERACIONAL',
    status: 'CONCILIADO',
    createdBy: 'Operações Centrais',
    createdAt: '2026-12-10T10:15:00Z',
  },
];

export interface OcrReceiptParseResult {
  supplierName: string;
  receiptNumber: string;
  date: string;
  category: CirculationExpenseCategory;
  amountAoa: number;
  liters?: number;
  location: string;
  description: string;
  source: 'gemini_vision' | 'deterministic_parser';
}

class CirculationExpenseService {
  private expenses: CirculationExpense[] = [];
  private listeners = new Set<() => void>();
  private initialized = false;

  constructor() {
    this.loadFromStorage();
    onAuthenticatedCloudSync(() => this.initFirestore());
  }

  private loadFromStorage() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        this.expenses = JSON.parse(saved);
      } else {
        this.expenses = [...INITIAL_EXPENSES];
        this.saveToStorage();
      }
    } catch {
      this.expenses = [...INITIAL_EXPENSES];
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.expenses));
    } catch (e) {
      console.warn('Erro ao guardar despesas de circulação:', e);
    }
  }

  private notify() {
    this.listeners.forEach((cb) => cb());
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private async initFirestore() {
    if (!auth.currentUser || this.initialized) return;
    this.initialized = true;
    try {
      const colRef = collection(dbFirestore, 'circulationExpenses');
      const snap = await getDocs(query(colRef, limit(200)));
      if (snap.empty) {
        const batch = writeBatch(dbFirestore);
        this.expenses.slice(0, 10).forEach((exp) => {
          batch.set(doc(colRef, exp.id), JSON.parse(JSON.stringify(exp)), { merge: true });
        });
        await batch.commit();
      } else {
        const loaded = snap.docs.map((d) => d.data() as CirculationExpense);
        loaded.sort((a, b) => b.date.localeCompare(a.date));
        this.expenses = loaded;
        this.saveToStorage();
        this.notify();
      }

      onSnapshot(
        query(colRef, limit(200)),
        (snapshot) => {
          if (!snapshot.empty) {
            const loaded = snapshot.docs.map((d) => d.data() as CirculationExpense);
            loaded.sort((a, b) => b.date.localeCompare(a.date));
            this.expenses = loaded;
            this.saveToStorage();
            this.notify();
          }
        },
        (error) => {
          console.debug('CirculationExpenses onSnapshot notice:', error);
        }
      );
    } catch (err) {
      console.debug('CirculationExpenses sync notice:', err);
    }
  }

  public getAll(): CirculationExpense[] {
    return [...this.expenses];
  }

  public getByVehicle(vehicleId: string): CirculationExpense[] {
    return this.expenses.filter((e) => e.vehicleId === vehicleId);
  }

  public async createExpense(
    payload: Omit<CirculationExpense, 'id' | 'expenseNumber' | 'createdAt' | 'status'> & {
      status?: CirculationExpense['status'];
    }
  ): Promise<CirculationExpense> {
    const nextNum = this.expenses.length + 1;
    const item: CirculationExpense = {
      ...payload,
      id: `circ-${Date.now()}`,
      expenseNumber: `DC-2026-${String(nextNum).padStart(3, '0')}`,
      status: payload.status || 'REGISTADO',
      createdAt: new Date().toISOString(),
    };
    this.expenses.unshift(item);
    this.saveToStorage();
    this.notify();

    try {
      await setDoc(doc(dbFirestore, 'circulationExpenses', item.id), JSON.parse(JSON.stringify(item)), {
        merge: true,
      });
    } catch (err) {
      console.debug('CirculationExpense setDoc notice:', err);
    }

    return item;
  }

  public async markReconciled(id: string): Promise<void> {
    const target = this.expenses.find((e) => e.id === id);
    if (!target) return;
    target.status = 'CONCILIADO';
    this.saveToStorage();
    this.notify();

    try {
      await setDoc(doc(dbFirestore, 'circulationExpenses', target.id), JSON.parse(JSON.stringify(target)), {
        merge: true,
      });
    } catch (err) {
      console.debug('CirculationExpense reconcile notice:', err);
    }
  }

  /**
   * Espelha automaticamente uma despesa lançada pelo motorista no Fundo de Maneio
   * para o livro unificado de Despesas de Circulação sem duplicar registos (A.4).
   */
  public async upsertFromCashAdvance(params: {
    advanceId: string;
    cashAdvanceExpenseId: string;
    date: string;
    category: CirculationExpenseCategory;
    vehicleId: string;
    vehiclePlate: string;
    driverId?: string;
    driverName?: string;
    orderId: string;
    trackingCode?: string;
    description: string;
    location: string;
    amountAoa: number;
    receiptNumber?: string;
    createdBy: string;
  }): Promise<CirculationExpense> {
    const existing = this.expenses.find(
      (e) => e.linkedCashAdvanceExpenseId === params.cashAdvanceExpenseId
    );
    if (existing) return existing;

    return this.createExpense({
      date: params.date,
      category: params.category,
      vehicleId: params.vehicleId,
      vehiclePlate: params.vehiclePlate,
      driverId: params.driverId,
      driverName: params.driverName,
      orderId: params.orderId,
      trackingCode: params.trackingCode,
      description: params.description,
      location: params.location,
      amountAoa: params.amountAoa,
      receiptNumber: params.receiptNumber,
      supplierName: 'Fundo de Maneio (App Motorista)',
      paymentMethod: 'FUNDO_MANEIO',
      linkedCashAdvanceId: params.advanceId,
      linkedCashAdvanceExpenseId: params.cashAdvanceExpenseId,
      status: 'REGISTADO',
      createdBy: params.createdBy,
    });
  }

  /**
   * Concilia automaticamente todas as Despesas de Circulação vinculadas ao Fundo de Maneio de uma ordem (A.4)
   */
  public async reconcileByCashAdvanceOrder(orderId: string, advanceId?: string): Promise<number> {
    let count = 0;
    for (const exp of this.expenses) {
      const matches =
        (advanceId && exp.linkedCashAdvanceId === advanceId) ||
        (exp.orderId === orderId && exp.paymentMethod === 'FUNDO_MANEIO');
      if (matches && exp.status !== 'CONCILIADO') {
        exp.status = 'CONCILIADO';
        count++;
        try {
          await setDoc(doc(dbFirestore, 'circulationExpenses', exp.id), JSON.parse(JSON.stringify(exp)), {
            merge: true,
          });
        } catch {}
      }
    }
    if (count > 0) {
      this.saveToStorage();
      this.notify();
    }
    return count;
  }

  public async deleteExpense(id: string): Promise<void> {
    this.expenses = this.expenses.filter((e) => e.id !== id);
    this.saveToStorage();
    this.notify();
    try {
      await deleteDoc(doc(dbFirestore, 'circulationExpenses', id));
    } catch (err) {
      console.debug('CirculationExpense delete notice:', err);
    }
  }

  /**
   * Parser inteligente de talão/fatura via /api/ocr/receipt (com fallback determinístico local)
   */
  public async extractFromReceipt(params: {
    imageBase64?: string;
    mimeType?: string;
    rawText?: string;
    fileName?: string;
  }): Promise<OcrReceiptParseResult> {
    try {
      const resp = await fetch('/api/ocr/receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data && typeof data.amountAoa === 'number') {
          return data as OcrReceiptParseResult;
        }
      }
    } catch {
      // Fallback determinístico local
    }

    return this.parseTextLocally(params.rawText || params.fileName || '');
  }

  public parseTextLocally(text: string): OcrReceiptParseResult {
    const clean = text.trim();
    const lower = clean.toLowerCase();

    let category: CirculationExpenseCategory = 'OUTROS';
    if (lower.includes('gasoleo') || lower.includes('gasóleo') || lower.includes('diesel') || lower.includes('sonangol') || lower.includes('pumangol') || lower.includes('litro')) {
      category = 'COMBUSTIVEL';
    } else if (lower.includes('portagem') || lower.includes('pedagio')) {
      category = 'PORTAGEM';
    } else if (lower.includes('avaria') || lower.includes('pneu') || lower.includes('borrach') || lower.includes('oficina') || lower.includes('mecan')) {
      category = 'AVARIA_ESTRADA';
    } else if (lower.includes('multa') || lower.includes('infrac') || lower.includes('policia')) {
      category = 'MULTA';
    } else if (lower.includes('gasosa') || lower.includes('gratific')) {
      category = 'GASOSA';
    } else if (lower.includes('refei') || lower.includes('almo') || lower.includes('jantar') || lower.includes('hotel') || lower.includes('restaur')) {
      category = 'ALIMENTACAO';
    } else if (lower.includes('bascula') || lower.includes('báscula') || lower.includes('aduana') || lower.includes('porto')) {
      category = 'ADUANA_BASCULA';
    }

    // Extrair montante em Kz / AOA
    const amountMatch = clean.match(/(?:total|valor|montante|kz|aoa)?[:\s]*([\d.,]{3,12})\s*(?:kz|aoa)/i)
      || clean.match(/(?:total|valor|montante)[:\s]+([\d.,]{3,12})/i);
    let amountAoa = 85000;
    if (amountMatch && amountMatch[1]) {
      const normalized = amountMatch[1].replace(/\./g, '').replace(',', '.');
      const val = parseFloat(normalized);
      if (!isNaN(val) && val > 0) amountAoa = Math.round(val);
    }

    // Extrair litros
    const litersMatch = clean.match(/(\d+(?:[.,]\d+)?)\s*(?:l|litros)\b/i);
    const liters = litersMatch ? parseFloat(litersMatch[1].replace(',', '.')) : category === 'COMBUSTIVEL' ? Math.round(amountAoa / 350) : undefined;

    // Extrair data
    const dateMatch = clean.match(/(\d{4}-\d{2}-\d{2})|(\d{2}\/\d{2}\/\d{4})/);
    let date = new Date().toISOString().slice(0, 10);
    if (dateMatch) {
      if (dateMatch[1]) date = dateMatch[1];
      else if (dateMatch[2]) {
        const [d, m, y] = dateMatch[2].split('/');
        date = `${y}-${m}-${d}`;
      }
    }

    // Extrair nº documento / talão
    const docMatch = clean.match(/(?:ft|fac|tal|rec|doc|nº|no)[:\s#-]*([a-z0-9/-]{4,20})/i);
    const receiptNumber = docMatch ? docMatch[1].toUpperCase() : `OCR-${Math.floor(10000 + Math.random() * 89999)}`;

    // Extrair fornecedor
    const firstLine = clean.split(/\r?\n/).find((l) => l.trim().length > 3)?.trim();
    const supplierName =
      lower.includes('sonangol')
        ? 'Sonangol Distribuidora'
        : lower.includes('pumangol')
        ? 'Pumangol Angola'
        : firstLine?.slice(0, 48) || 'Fornecedor em Trânsito (OCR)';

    return {
      supplierName,
      receiptNumber,
      date,
      category,
      amountAoa,
      liters,
      location: lower.includes('lobito') ? 'Lobito, Benguela' : lower.includes('viana') ? 'Viana, Luanda' : 'Corredor Rodoviário Nacional',
      description: firstLine ? `Leitura OCR: ${firstLine.slice(0, 80)}` : 'Despesa de circulação extraída por OCR',
      source: 'deterministic_parser',
    };
  }
}

export const circulationExpenseService = new CirculationExpenseService();
