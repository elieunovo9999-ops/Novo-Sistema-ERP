/**
 * NEXXUS Client & Customer Management Service
 * Registo central de clientes corporativos de transporte, gestão de NIF,
 * contas-correntes, limites de crédito e histórico de cotações em Angola.
 */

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

export interface ClientCustomer {
  id: string;
  code: string; // ex: CLI-001
  name: string; // Razão Social Oficial
  tradeName?: string; // Nome Comercial / Fantasia
  taxId: string; // NIF (Número de Identificação Fiscal Angolano)
  email: string;
  phone: string;
  province: string;
  address: string;
  contactPerson: string;
  contactPersonPhone?: string;
  segment:
    | 'PETROLEO_GAS'
    | 'GRANDE_DISTRIBUICAO'
    | 'BEBIDAS_ALIMENTAR'
    | 'CONSTRUCAO_MINAS'
    | 'TELECOMUNICACOES'
    | 'AGROINDUSTRIA'
    | 'GERAL';
  creditLimitAoa: number;
  paymentTermsDays: number; // 0 = Pronto Pagamento, 15, 30, 45, 60
  status: 'ativo' | 'inativo' | 'bloqueado';
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

const CLIENTS_STORAGE_KEY = 'NEXXUS_CLIENTS_REGISTRY_V1';

export const INITIAL_CLIENTS: ClientCustomer[] = [
  {
    id: 'cli-sonangol',
    code: 'CLI-001',
    name: 'Sonangol Distribuição S.A.',
    tradeName: 'Sonangol Logística & Distribuição',
    taxId: '5417088921',
    email: 'logistica.operacoes@sonangol.co.ao',
    phone: '+244 923 100 200',
    province: 'Luanda',
    address: 'Torres Sonangol, Rua Rainha Ginga nº 29/31, Luanda',
    contactPerson: 'Eng.º Mário Baptista (Diretor de Abastecimento)',
    contactPersonPhone: '+244 923 100 205',
    segment: 'PETROLEO_GAS',
    creditLimitAoa: 50000000,
    paymentTermsDays: 45,
    status: 'ativo',
    notes: 'Transporte dedicado de combustíveis, lubrificantes e tambores industriais para frotas provinciais.',
    createdAt: '2024-01-10T08:00:00Z',
  },
  {
    id: 'cli-catoca',
    code: 'CLI-002',
    name: 'Sociedade Mineira de Catoca, Lda.',
    tradeName: 'Mina de Catoca',
    taxId: '5418902145',
    email: 'compras.logistica@catoca.com',
    phone: '+244 924 880 120',
    province: 'Lunda Sul',
    address: 'Polo Mineiro de Catoca, Estrada Nacional 230, Saurimo',
    contactPerson: 'Dra. Sandra Muquixi (Chefe de Aquisições)',
    contactPersonPhone: '+244 924 880 125',
    segment: 'CONSTRUCAO_MINAS',
    creditLimitAoa: 75000000,
    paymentTermsDays: 30,
    status: 'ativo',
    notes: 'Transporte de cargas pesadas, peças mecânicas sobressalentes e explosivos/químicos controlados (ADR).',
    createdAt: '2024-02-15T09:30:00Z',
  },
  {
    id: 'cli-cimangola',
    code: 'CLI-003',
    name: 'Nova Cimangola S.A.',
    tradeName: 'Cimangola Cimentos de Angola',
    taxId: '5419082341',
    email: 'despacho.rodoviario@cimangola.ao',
    phone: '+244 923 700 900',
    province: 'Luanda',
    address: 'Fábrica Nova Cimangola, Estrada Direita de Cacuaco, Luanda',
    contactPerson: 'Carlos Venâncio (Coordenador de Cargas)',
    contactPersonPhone: '+244 923 700 904',
    segment: 'CONSTRUCAO_MINAS',
    creditLimitAoa: 35000000,
    paymentTermsDays: 30,
    status: 'ativo',
    notes: 'Escoamento de cimento ensacado e clínquer a granel para o corredor centro-sul (Lobito/Huambo).',
    createdAt: '2024-03-01T11:00:00Z',
  },
  {
    id: 'cli-unitel',
    code: 'CLI-004',
    name: 'Unitel S.A. Angola',
    tradeName: 'Unitel Telecomunicações',
    taxId: '5402019482',
    email: 'supplychain@unitel.co.ao',
    phone: '+244 923 160 000',
    province: 'Luanda',
    address: 'Sede Unitel, Rua Rei Katyavala nº 113, Maculusso, Luanda',
    contactPerson: 'Paulo Castilho (Gestor de Infraestruturas)',
    contactPersonPhone: '+244 923 160 045',
    segment: 'TELECOMUNICACOES',
    creditLimitAoa: 40000000,
    paymentTermsDays: 30,
    status: 'ativo',
    notes: 'Equipamentos sensíveis de antenas, geradores, baterias de lítio e módulos de fibra ótica.',
    createdAt: '2024-04-12T14:20:00Z',
  },
  {
    id: 'cli-refriango',
    code: 'CLI-005',
    name: 'Refriango Indústria S.A.',
    tradeName: 'Refriango Bebidas',
    taxId: '5409182736',
    email: 'frotas.distribuicao@refriango.com',
    phone: '+244 923 550 440',
    province: 'Luanda',
    address: 'Complexo Industrial do Kikuxi, Viana, Luanda',
    contactPerson: 'Fátima Lourenço (Supervisora de Logística Externa)',
    contactPersonPhone: '+244 923 550 448',
    segment: 'BEBIDAS_ALIMENTAR',
    creditLimitAoa: 60000000,
    paymentTermsDays: 30,
    status: 'ativo',
    notes: 'Transporte de paletes de bebidas engarrafadas e matérias-primas com carretas porta-paletes.',
    createdAt: '2024-05-20T10:15:00Z',
  },
  {
    id: 'cli-angoalissar',
    code: 'CLI-006',
    name: 'AngoAlissar Distribuição Alimentar, Lda.',
    tradeName: 'AngoAlissar Logística',
    taxId: '5412984710',
    email: 'logistica.luanda@angoalissar.com',
    phone: '+244 923 600 700',
    province: 'Luanda',
    address: 'Polo Industrial de Viana, Km 14, Luanda',
    contactPerson: 'António Gouveia (Diretor de Armazéns)',
    contactPersonPhone: '+244 923 600 710',
    segment: 'GRANDE_DISTRIBUICAO',
    creditLimitAoa: 30000000,
    paymentTermsDays: 15,
    status: 'ativo',
    notes: 'Cargas secas e refrigeradas de géneros alimentares da cesta básica para o interior de Angola.',
    createdAt: '2024-06-05T08:45:00Z',
  },
  {
    id: 'cli-pumangol',
    code: 'CLI-007',
    name: 'Pumangol Industrial S.A.',
    tradeName: 'Pumangol Bunkering & Fuels',
    taxId: '5410928374',
    email: 'transportes@pumangol.co.ao',
    phone: '+244 923 900 800',
    province: 'Luanda',
    address: 'Terminal de Combustíveis do Porto Pesqueiro da Boavista, Luanda',
    contactPerson: 'Hélder Santana (Gestor de Frota Contratada)',
    contactPersonPhone: '+244 923 900 812',
    segment: 'PETROLEO_GAS',
    creditLimitAoa: 45000000,
    paymentTermsDays: 30,
    status: 'ativo',
    notes: 'Transporte em camiões-cisterna para postos de abastecimento e frotas de aviação.',
    createdAt: '2024-07-18T16:00:00Z',
  },
];

class ClientService {
  private clients: ClientCustomer[] = [];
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

  private async initFirestoreSync() {
    if (!auth.currentUser || this.isCloudSyncing) return;
    this.isCloudSyncing = true;
    try {
      const snap = await getDocs(collection(dbFirestore, 'clients'));
      if (snap.empty) {
        // Primeira inicialização na Cloud: carregar clientes corporativos de referência
        const batch = writeBatch(dbFirestore);
        const seedItems = this.clients.length > 0 ? this.clients : INITIAL_CLIENTS;
        seedItems.forEach((c) => {
          const ref = doc(dbFirestore, 'clients', c.id);
          batch.set(ref, JSON.parse(JSON.stringify(c)), { merge: true });
        });
        await batch.commit();
      } else {
        // Hidratar a partir do banco de dados na Cloud
        this.clients = snap.docs.map((d) => d.data() as ClientCustomer);
        this.saveToStorage();
        this.notify();
      }

      // Escuta em tempo real para sincronização cross-device
      if (!this.hasSnapshotListener) {
        this.hasSnapshotListener = true;
        onSnapshot(collection(dbFirestore, 'clients'), (snapshot) => {
          if (!snapshot.empty) {
            this.clients = snapshot.docs.map((d) => d.data() as ClientCustomer);
            this.saveToStorage();
            this.notify();
          }
        });
      }
    } catch (err) {
      console.debug('ClientService cloud sync notice:', err);
    } finally {
      this.isCloudSyncing = false;
    }
  }

  private loadFromStorage() {
    try {
      const stored = localStorage.getItem(CLIENTS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.clients = parsed;
          return;
        }
      }
    } catch {
      // Ignora erro de parse
    }
    this.clients = [...INITIAL_CLIENTS];
    this.saveToStorage();
  }

  private saveToStorage() {
    try {
      localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(this.clients));
    } catch {
      // Ignora erro
    }
  }

  public getAll(): ClientCustomer[] {
    if (this.clients.length === 0) {
      this.loadFromStorage();
    }
    return [...this.clients];
  }

  public getById(id: string): ClientCustomer | undefined {
    return this.getAll().find((c) => c.id === id);
  }

  public getByTaxId(taxId: string): ClientCustomer | undefined {
    if (!taxId) return undefined;
    const clean = taxId.trim().replace(/\s+/g, '');
    return this.getAll().find(
      (c) => c.taxId.trim().replace(/\s+/g, '') === clean
    );
  }

  public suggestNextCode(): string {
    const existing = this.getAll();
    const nextSeq = existing.length + 1;
    return `CLI-${nextSeq.toString().padStart(3, '0')}`;
  }

  public async createClient(
    params: Omit<ClientCustomer, 'id' | 'code' | 'createdAt'> & { code?: string }
  ): Promise<ClientCustomer> {
    const code = params.code?.trim().toUpperCase() || this.suggestNextCode();
    const newClient: ClientCustomer = {
      id: `cli-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      code,
      name: params.name.trim(),
      tradeName: params.tradeName?.trim() || params.name.trim(),
      taxId: params.taxId.trim(),
      email: params.email.trim(),
      phone: params.phone.trim(),
      province: params.province.trim() || 'Luanda',
      address: params.address.trim(),
      contactPerson: params.contactPerson.trim(),
      contactPersonPhone: params.contactPersonPhone?.trim() || params.phone.trim(),
      segment: params.segment || 'GERAL',
      creditLimitAoa: Number(params.creditLimitAoa) || 10000000,
      paymentTermsDays: Number(params.paymentTermsDays) ?? 30,
      status: params.status || 'ativo',
      notes: params.notes?.trim() || '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Previne NIF duplicado substituindo ou adicionando ao topo
    const existingIndex = this.clients.findIndex(
      (c) => c.taxId.trim().replace(/\s+/g, '') === newClient.taxId.replace(/\s+/g, '')
    );

    let savedClient: ClientCustomer;

    if (existingIndex >= 0) {
      savedClient = {
        ...this.clients[existingIndex],
        ...newClient,
        id: this.clients[existingIndex].id,
        code: this.clients[existingIndex].code,
        updatedAt: new Date().toISOString(),
      };
      this.clients[existingIndex] = savedClient;
    } else {
      savedClient = newClient;
      this.clients.unshift(newClient);
    }

    this.saveToStorage();
    this.notify();

    // Persistência imediata no Banco de Dados em Nuvem Firestore
    try {
      await setDoc(doc(dbFirestore, 'clients', savedClient.id), JSON.parse(JSON.stringify(savedClient)), {
        merge: true,
      });
      // Registo na base de dados correlacionada com identificador
      await correlatedDataService.saveRecord({
        originModule: 'comercial',
        originTab: 'Clientes_Corporativos',
        recordType: 'cliente',
        title: `${savedClient.name} (${savedClient.code})`,
        data: savedClient,
        author: {
          id: 'user-comercial',
          name: 'Gestão Comercial',
          role: 'comercial',
          origin_type: 'user',
        },
        customId: savedClient.id,
        crossReference: {
          client_name: savedClient.name,
          client_tax_id: savedClient.taxId,
          tags: ['cliente', savedClient.segment, savedClient.province],
        },
      });
    } catch (e) {
      console.warn('Erro ao sincronizar cliente com Firestore:', e);
    }

    return savedClient;
  }

  public async updateClient(
    id: string,
    data: Partial<Omit<ClientCustomer, 'id' | 'createdAt'>>
  ): Promise<ClientCustomer> {
    const idx = this.clients.findIndex((c) => c.id === id);
    if (idx === -1) {
      throw new Error(`Cliente com ID ${id} não encontrado.`);
    }

    const updated: ClientCustomer = {
      ...this.clients[idx],
      ...data,
      updatedAt: new Date().toISOString(),
    };

    this.clients[idx] = updated;
    this.saveToStorage();
    this.notify();

    // Sincronizar com Firestore
    try {
      await setDoc(doc(dbFirestore, 'clients', updated.id), JSON.parse(JSON.stringify(updated)), {
        merge: true,
      });
    } catch (e) {
      console.warn('Erro ao atualizar cliente no Firestore:', e);
    }

    return updated;
  }

  public async deleteClient(id: string): Promise<boolean> {
    const prevLen = this.clients.length;
    this.clients = this.clients.filter((c) => c.id !== id);
    if (this.clients.length !== prevLen) {
      this.saveToStorage();
      this.notify();
      try {
        await deleteDoc(doc(dbFirestore, 'clients', id));
      } catch (e) {
        console.warn('Erro ao eliminar cliente no Firestore:', e);
      }
      return true;
    }
    return false;
  }

  public async toggleStatus(id: string): Promise<ClientCustomer> {
    const client = this.getById(id);
    if (!client) throw new Error('Cliente não encontrado.');
    const nextStatus: ClientCustomer['status'] =
      client.status === 'ativo' ? 'bloqueado' : 'ativo';
    return this.updateClient(id, { status: nextStatus });
  }
}

export const clientService = new ClientService();
