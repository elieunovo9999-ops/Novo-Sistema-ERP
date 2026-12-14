/**
 * NEXXUS RoutePricingService
 * Cadastro de Rotas Contratuais & Tabela de Fretes por Cliente (Angola)
 * Auto-preenchimento de preço acordado, prémio interno de motorista, distância,
 * consumo esperado (L/100km) e suporte a 2.º Contentor de 20'.
 */

import { RoutePricingEntry } from '../types';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import { collection, doc, getDocs, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';

const ROUTES_STORAGE_KEY = 'NEXXUS_ROUTES_PRICING_V1';

export const INITIAL_ROUTE_PRICING: RoutePricingEntry[] = [
  {
    id: 'rt-001',
    routeCode: 'RT-001',
    clientTaxId: '5417088921',
    clientName: 'Sonangol Distribuição S.A.',
    originCity: 'Porto de Luanda',
    destinationCity: 'Lobito (Benguela)',
    distanceKm: 510,
    cargoType: 'geral',
    cargoDescription: 'Lubrificantes e Tambores Industriais',
    defaultFreightAoa: 1775000,
    internalDriverBonusAoa: 45000,
    supportsSecondContainer20ft: true,
    secondContainerSurchargeAoa: 1450000,
    expectedConsumptionL100km: 34.5,
    isActive: true,
    notes: 'Corredor EN100. Autorizada duplicação de contentor 20 pés.',
    createdAt: '2026-01-15T09:00:00Z',
  },
  {
    id: 'rt-002',
    routeCode: 'RT-002',
    clientTaxId: '5418902145',
    clientName: 'Sociedade Mineira de Catoca, Lda.',
    originCity: 'Luanda (Cacuaco)',
    destinationCity: 'Saurimo (Lunda Sul)',
    distanceKm: 980,
    cargoType: 'perigosa',
    cargoDescription: 'Maquinaria Mineira e Reagentes Controlados',
    defaultFreightAoa: 3450000,
    internalDriverBonusAoa: 85000,
    supportsSecondContainer20ft: false,
    secondContainerSurchargeAoa: 0,
    expectedConsumptionL100km: 38.0,
    isActive: true,
    notes: 'Via Malanje EN230. Escolta obrigatória após Lucapa.',
    createdAt: '2026-01-18T10:00:00Z',
  },
  {
    id: 'rt-003',
    routeCode: 'RT-003',
    clientTaxId: '5419082341',
    clientName: 'Nova Cimangola S.A.',
    originCity: 'Fábrica Cimangola (Cacuaco)',
    destinationCity: 'Huambo (Planalto Central)',
    distanceKm: 630,
    cargoType: 'geral',
    cargoDescription: 'Cimento Ensacado Paletizado (30t)',
    defaultFreightAoa: 1580000,
    internalDriverBonusAoa: 40000,
    supportsSecondContainer20ft: true,
    secondContainerSurchargeAoa: 1200000,
    expectedConsumptionL100km: 36.5,
    isActive: true,
    notes: 'Descarga direta no entreposto ferroviário do Huambo.',
    createdAt: '2026-02-02T08:30:00Z',
  },
  {
    id: 'rt-004',
    routeCode: 'RT-004',
    clientTaxId: '5409182736',
    clientName: 'Refriango Indústria S.A.',
    originCity: 'Kikuxi (Viana, Luanda)',
    destinationCity: 'Lubango (Huíla)',
    distanceKm: 940,
    cargoType: 'refrigerada',
    cargoDescription: 'Paletes de Bebidas e Sumos (Reefer)',
    defaultFreightAoa: 2850000,
    internalDriverBonusAoa: 72000,
    supportsSecondContainer20ft: true,
    secondContainerSurchargeAoa: 2150000,
    expectedConsumptionL100km: 37.5,
    isActive: true,
    notes: 'Temperatura controlada +4ºC durante todo o percurso.',
    createdAt: '2026-02-12T11:00:00Z',
  },
  {
    id: 'rt-005',
    routeCode: 'RT-005',
    clientTaxId: '5410928374',
    clientName: 'Pumangol Industrial S.A.',
    originCity: 'Boavista (Porto de Luanda)',
    destinationCity: 'Malanje (Terminal Pumangol)',
    distanceKm: 420,
    cargoType: 'perigosa',
    cargoDescription: 'Gasóleo Rodoviário em Cisterna ADR (36.000L)',
    defaultFreightAoa: 1420000,
    internalDriverBonusAoa: 38000,
    supportsSecondContainer20ft: false,
    secondContainerSurchargeAoa: 0,
    expectedConsumptionL100km: 35.0,
    isActive: true,
    notes: 'Operação de cisterna dedicada com selo eletrónico.',
    createdAt: '2026-03-04T09:00:00Z',
  },
];

class RoutePricingService {
  private routes: RoutePricingEntry[] = [];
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
      const raw = localStorage.getItem(ROUTES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.routes = parsed;
          return;
        }
      }
    } catch {}
    this.routes = [...INITIAL_ROUTE_PRICING];
    this.saveToStorage();
  }

  private saveToStorage() {
    try {
      localStorage.setItem(ROUTES_STORAGE_KEY, JSON.stringify(this.routes));
    } catch {}
  }

  private async initFirestoreSync() {
    if (!auth.currentUser) return;
    try {
      const snap = await getDocs(collection(dbFirestore, 'routesPricing'));
      if (snap.empty) {
        const batch = writeBatch(dbFirestore);
        this.routes.forEach((r) => {
          batch.set(doc(dbFirestore, 'routesPricing', r.id), JSON.parse(JSON.stringify(r)), { merge: true });
        });
        await batch.commit();
      } else {
        this.routes = snap.docs.map((d) => d.data() as RoutePricingEntry);
        this.saveToStorage();
        this.notify();
      }
    } catch (e) {
      console.debug('RoutePricingService Firestore notice:', e);
    }
  }

  public getAll(): RoutePricingEntry[] {
    return [...this.routes];
  }

  public getByClientTaxId(taxId: string): RoutePricingEntry[] {
    const clean = (taxId || '').trim();
    return this.routes.filter((r) => r.isActive && (!clean || r.clientTaxId === clean));
  }

  public suggestNextCode(): string {
    return `RT-${String(this.routes.length + 1).padStart(3, '0')}`;
  }

  public async saveRoute(
    entry: Omit<RoutePricingEntry, 'id' | 'createdAt' | 'routeCode'> & { id?: string; routeCode?: string }
  ): Promise<RoutePricingEntry> {
    const isUpdate = Boolean(entry.id);
    const id = entry.id || `rt-${Date.now()}`;
    const routeCode = entry.routeCode?.trim() || this.suggestNextCode();

    const record: RoutePricingEntry = {
      ...entry,
      id,
      routeCode,
      createdAt: isUpdate
        ? this.routes.find((r) => r.id === id)?.createdAt || new Date().toISOString()
        : new Date().toISOString(),
    };

    const idx = this.routes.findIndex((r) => r.id === id);
    if (idx >= 0) {
      this.routes[idx] = record;
    } else {
      this.routes.unshift(record);
    }

    this.saveToStorage();
    this.notify();

    try {
      await setDoc(doc(dbFirestore, 'routesPricing', record.id), JSON.parse(JSON.stringify(record)), { merge: true });
    } catch (e) {
      console.debug('RoutePricing Firestore save notice:', e);
    }

    return record;
  }

  public async deleteRoute(id: string): Promise<void> {
    this.routes = this.routes.filter((r) => r.id !== id);
    this.saveToStorage();
    this.notify();
    try {
      await deleteDoc(doc(dbFirestore, 'routesPricing', id));
    } catch {}
  }
}

export const routePricingService = new RoutePricingService();
