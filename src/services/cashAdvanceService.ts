/**
 * NEXXUS Trip Cash Advance & Driver Daily Expense Service
 * Gestão do Fundo de Maneio de Viagem & Prestação de Contas do Motorista
 * Controlo financeiro de adiantamentos de viagem (portagens, básculas, estadia/refeições,
 * combustível de emergência, taxas aduaneiras e acerto final com a tesouraria).
 */

import {
  TripCashAdvance,
  TripExpense,
  ExpenseCategory,
  CirculationExpenseCategory,
} from '../types';
import { correlatedDataService } from './correlatedDataService';
import { circulationExpenseService } from './circulationExpenseService';
import { db } from './storage';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';

const CASH_ADVANCE_STORAGE_KEY = 'NEXXUS_TRIP_CASH_ADVANCES_V1';

function mapTripExpenseCategory(cat: ExpenseCategory): CirculationExpenseCategory {
  switch (cat) {
    case 'portagem':
      return 'PORTAGEM';
    case 'pesagem_bascula':
    case 'taxa_aduaneira':
      return 'ADUANA_BASCULA';
    case 'alimentacao_estadia':
      return 'ALIMENTACAO';
    case 'combustivel_emergencia':
      return 'COMBUSTIVEL';
    case 'borracheiro_mecanica':
      return 'AVARIA_ESTRADA';
    default:
      return 'OUTROS';
  }
}

export class CashAdvanceService {
  private advances: TripCashAdvance[] = [];
  private listeners = new Set<() => void>();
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
    this.listeners.forEach((cb) => {
      try {
        cb();
      } catch {}
    });
  }

  private async initFirestoreSync() {
    if (!auth.currentUser || this.isCloudSyncing) return;
    this.isCloudSyncing = true;
    try {
      const snap = await getDocs(collection(dbFirestore, 'cashAdvances'));
      if (snap.empty) {
        const batch = writeBatch(dbFirestore);
        this.advances.forEach((adv) => {
          batch.set(doc(dbFirestore, 'cashAdvances', adv.id), JSON.parse(JSON.stringify(adv)), { merge: true });
        });
        await batch.commit();
      } else {
        this.advances = snap.docs.map((d) => d.data() as TripCashAdvance);
        this.saveToStorage();
        this.notify();
      }

      if (!this.hasSnapshotListener) {
        this.hasSnapshotListener = true;
        onSnapshot(collection(dbFirestore, 'cashAdvances'), (snapshot) => {
          if (!snapshot.empty) {
            this.advances = snapshot.docs.map((d) => d.data() as TripCashAdvance);
            this.saveToStorage();
            this.notify();
          }
        });
      }
    } catch (e) {
      console.debug('CashAdvanceService cloud sync notice:', e);
    } finally {
      this.isCloudSyncing = false;
    }
  }

  private loadFromStorage() {
    try {
      const saved = localStorage.getItem(CASH_ADVANCE_STORAGE_KEY);
      if (saved) {
        this.advances = JSON.parse(saved);
      } else {
        this.seedInitialAdvances();
      }
    } catch {
      this.seedInitialAdvances();
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem(CASH_ADVANCE_STORAGE_KEY, JSON.stringify(this.advances));
    } catch (err) {
      console.warn('Erro ao salvar fundo de maneio no storage:', err);
    }
  }

  private seedInitialAdvances() {
    this.advances = [
      {
        id: 'fnd-ord-101',
        orderId: 'ord-101',
        trackingCode: 'NX-2026-101',
        driverId: 'drv-01',
        driverName: 'António Kiala',
        driverEmployeeNumber: 'MOT-001',
        allocatedAmountAoa: 250000,
        disbursedAt: new Date(Date.now() - 3600 * 1000 * 48).toISOString(),
        disbursedBy: 'Dra. Luísa Gaspar (Tesouraria Central)',
        disbursementMethod: 'DINHEIRO_VIVO',
        expenses: [
          {
            id: 'exp-101-1',
            advanceId: 'fnd-ord-101',
            orderId: 'ord-101',
            category: 'portagem',
            description: 'Portagem Posto Fiscal de Viana (EN-230)',
            amountAoa: 5000,
            location: 'Viana, Luanda',
            receiptNumber: 'TAL-00892',
            registeredAt: new Date(Date.now() - 3600 * 1000 * 46).toISOString(),
            registeredBy: 'António Kiala',
          },
          {
            id: 'exp-101-2',
            advanceId: 'fnd-ord-101',
            orderId: 'ord-101',
            category: 'pesagem_bascula',
            description: 'Taxa de Pesagem Oficial Báscula de Dondo',
            amountAoa: 12000,
            location: 'Dondo, Cuanza Norte',
            receiptNumber: 'BSC-2026-441',
            registeredAt: new Date(Date.now() - 3600 * 1000 * 40).toISOString(),
            registeredBy: 'António Kiala',
          },
          {
            id: 'exp-101-3',
            advanceId: 'fnd-ord-101',
            orderId: 'ord-101',
            category: 'alimentacao_estadia',
            description: 'Diária de Refeição & Estadia Segura TIR (Cuanza Sul)',
            amountAoa: 25000,
            location: 'Sumbe, Cuanza Sul',
            receiptNumber: 'HOT-REST-991',
            registeredAt: new Date(Date.now() - 3600 * 1000 * 24).toISOString(),
            registeredBy: 'António Kiala',
          },
          {
            id: 'exp-101-4',
            advanceId: 'fnd-ord-101',
            orderId: 'ord-101',
            category: 'borracheiro_mecanica',
            description: 'Reparação de válvula rápida do semi-reboque em trânsito',
            amountAoa: 18000,
            location: 'Lobito, Benguela',
            receiptNumber: 'BORR-LOB-12',
            registeredAt: new Date(Date.now() - 3600 * 1000 * 10).toISOString(),
            registeredBy: 'António Kiala',
          },
        ],
        totalSpentAoa: 60000,
        balanceAoa: 190000, // 250.000 - 60.000
        status: 'EM_TRANSITO',
      },
    ];
    this.saveToStorage();
  }

  public getAdvances(): TripCashAdvance[] {
    return [...this.advances];
  }

  public getAdvanceByOrderId(orderId: string): TripCashAdvance | undefined {
    return this.advances.find((a) => a.orderId === orderId);
  }

  public getAdvancesByDriver(driverId: string): TripCashAdvance[] {
    return this.advances.filter(
      (a) => a.driverId === driverId || a.driverEmployeeNumber === driverId
    );
  }

  public async allocateAdvance(params: {
    orderId: string;
    trackingCode: string;
    driverId: string;
    driverName: string;
    driverEmployeeNumber?: string;
    allocatedAmountAoa: number;
    disbursedBy: string;
    disbursementMethod: 'DINHEIRO_VIVO' | 'CARTAO_MULTICAIXA' | 'TRANSFERENCIA';
  }): Promise<TripCashAdvance> {
    const existing = this.getAdvanceByOrderId(params.orderId);
    if (existing) {
      existing.allocatedAmountAoa = params.allocatedAmountAoa;
      existing.disbursedBy = params.disbursedBy;
      existing.disbursementMethod = params.disbursementMethod;
      existing.balanceAoa = existing.allocatedAmountAoa - existing.totalSpentAoa;
      this.saveToStorage();
      return existing;
    }

    const newAdvance: TripCashAdvance = {
      id: `fnd-${params.orderId}-${Date.now()}`,
      orderId: params.orderId,
      trackingCode: params.trackingCode,
      driverId: params.driverId,
      driverName: params.driverName,
      driverEmployeeNumber: params.driverEmployeeNumber,
      allocatedAmountAoa: params.allocatedAmountAoa,
      disbursedAt: new Date().toISOString(),
      disbursedBy: params.disbursedBy,
      disbursementMethod: params.disbursementMethod,
      expenses: [],
      totalSpentAoa: 0,
      balanceAoa: params.allocatedAmountAoa,
      status: 'ADIANTADO',
    };

    this.advances.push(newAdvance);
    this.saveToStorage();

    setDoc(doc(dbFirestore, 'cashAdvances', newAdvance.id), JSON.parse(JSON.stringify(newAdvance)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao salvar fundo de maneio no Firestore:', e));

    await correlatedDataService.saveRecord({
      originModule: 'operacao',
      originTab: 'Fundo_Maneio_Viagem',
      recordType: 'adiantamento_fundo_maneio',
      title: `Adiantamento de Viagem (${params.allocatedAmountAoa.toLocaleString('pt-AO')} Kz) — ${params.driverName}`,
      author: {
        id: 'user-tesouraria',
        name: params.disbursedBy,
        role: 'fiscal_agt',
      },
      data: newAdvance,
      crossReference: {
        order_id: params.orderId,
        tracking_code: params.trackingCode,
        driver_id: params.driverId,
        driver_name: params.driverName,
      },
    });

    return newAdvance;
  }

  public async addExpense(
    orderId: string,
    expense: {
      category: ExpenseCategory;
      description: string;
      amountAoa: number;
      location: string;
      receiptNumber?: string;
      receiptPhotoUrl?: string;
      registeredBy: string;
    }
  ): Promise<TripExpense> {
    let advance = this.getAdvanceByOrderId(orderId);
    if (!advance) {
      // Auto-create with 0 advance if not explicitly set yet
      advance = await this.allocateAdvance({
        orderId,
        trackingCode: `NX-${orderId}`,
        driverId: 'drv-01',
        driverName: expense.registeredBy || 'Motorista de Bordo',
        allocatedAmountAoa: 150000,
        disbursedBy: 'Tesouraria de Tráfego',
        disbursementMethod: 'DINHEIRO_VIVO',
      });
    }

    const newExp: TripExpense = {
      id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      advanceId: advance.id,
      orderId,
      category: expense.category,
      description: expense.description,
      amountAoa: expense.amountAoa,
      location: expense.location,
      receiptNumber: expense.receiptNumber,
      receiptPhotoUrl: expense.receiptPhotoUrl,
      registeredAt: new Date().toISOString(),
      registeredBy: expense.registeredBy,
    };

    advance.expenses.push(newExp);
    advance.totalSpentAoa = advance.expenses.reduce((acc, curr) => acc + curr.amountAoa, 0);
    advance.balanceAoa = advance.allocatedAmountAoa - advance.totalSpentAoa;
    advance.status = 'EM_TRANSITO';

    this.saveToStorage();
    this.notify();
    setDoc(doc(dbFirestore, 'cashAdvances', advance.id), JSON.parse(JSON.stringify(advance)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao atualizar despesa no Firestore:', e));

    // Sincronização automática Fundo de Maneio -> Despesas de Circulação (A.4)
    try {
      let vehicleId = 'veh-01';
      let vehiclePlate = 'FROTA-EM-ROTA';
      const [orders, vehicles] = await Promise.all([db.getOrders(), db.getVehicles()]);
      const matchedOrder = orders.find((o) => o.id === orderId);
      if (matchedOrder?.assignedVehicleId) {
        vehicleId = matchedOrder.assignedVehicleId;
        const matchedVeh = vehicles.find((v) => v.id === matchedOrder.assignedVehicleId);
        if (matchedVeh) vehiclePlate = matchedVeh.plate;
      }

      await circulationExpenseService.upsertFromCashAdvance({
        advanceId: advance.id,
        cashAdvanceExpenseId: newExp.id,
        date: newExp.registeredAt.slice(0, 10),
        category: mapTripExpenseCategory(expense.category),
        vehicleId,
        vehiclePlate,
        driverId: advance.driverId,
        driverName: advance.driverName,
        orderId,
        trackingCode: advance.trackingCode,
        description: expense.description,
        location: expense.location,
        amountAoa: expense.amountAoa,
        receiptNumber: expense.receiptNumber,
        createdBy: expense.registeredBy,
      });
    } catch (syncErr) {
      console.debug('CashAdvance -> CirculationExpense sync notice:', syncErr);
    }

    await correlatedDataService.saveRecord({
      originModule: 'app-motorista',
      originTab: 'Despesas_de_Viagem',
      recordType: 'despesa_estrada',
      title: `Despesa de Estrada: ${expense.category.toUpperCase()} (${expense.amountAoa.toLocaleString('pt-AO')} Kz) — ${expense.location}`,
      author: {
        id: 'user-mot',
        name: expense.registeredBy,
        role: 'motorista',
      },
      data: newExp,
      crossReference: {
        order_id: orderId,
      },
    });

    return newExp;
  }

  public async submitAccountability(orderId: string): Promise<TripCashAdvance> {
    const advance = this.getAdvanceByOrderId(orderId);
    if (!advance) throw new Error('Fundo de maneio não encontrado para esta ordem.');

    advance.status = 'PRESTACAO_SUBMETIDA';
    advance.closedAt = new Date().toISOString();
    this.saveToStorage();
    this.notify();
    setDoc(doc(dbFirestore, 'cashAdvances', advance.id), JSON.parse(JSON.stringify(advance)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao atualizar prestação no Firestore:', e));

    await correlatedDataService.saveRecord({
      originModule: 'app-motorista',
      originTab: 'Prestacao_Contas',
      recordType: 'prestacao_submetida',
      title: `Prestação de Contas Submetida pelo Motorista ${advance.driverName} — Saldo a Acertar: ${advance.balanceAoa.toLocaleString('pt-AO')} Kz`,
      author: {
        id: advance.driverId,
        name: advance.driverName,
        role: 'motorista',
      },
      data: advance,
      crossReference: {
        order_id: orderId,
        tracking_code: advance.trackingCode,
      },
    });

    return advance;
  }

  public async auditAndLiquidate(
    orderId: string,
    auditedBy: string,
    notes?: string
  ): Promise<TripCashAdvance> {
    const advance = this.getAdvanceByOrderId(orderId);
    if (!advance) throw new Error('Fundo de maneio não encontrado.');

    advance.status = 'AUDITADO_LIQUIDADO';
    advance.auditedBy = auditedBy;
    advance.auditNotes = notes;
    this.saveToStorage();
    this.notify();
    setDoc(doc(dbFirestore, 'cashAdvances', advance.id), JSON.parse(JSON.stringify(advance)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao liquidar fundo de maneio no Firestore:', e));

    // Conciliar automaticamente as despesas de circulação associadas (A.4)
    try {
      await circulationExpenseService.reconcileByCashAdvanceOrder(orderId, advance.id);
    } catch {}

    return advance;
  }
}

export const cashAdvanceService = new CashAdvanceService();
