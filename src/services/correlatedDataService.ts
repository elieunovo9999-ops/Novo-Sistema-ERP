/**
 * NEXXUS — Correlated Data Persistence & Cross-Referencing Service
 * Garante que toda informação gerada (IA) ou introduzida (Utilizador) seja guardada
 * na base de dados (Firestore & Local) em modelos de tabela correlacionados com a origem:
 * [nome_do_modulo] ou [nome_do_modulo]__[nome_da_aba]
 * com identificadores universais para localização e cruzamento de dados.
 */

import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  limit,
} from 'firebase/firestore';

export type RecordOriginType = 'user' | 'director_ai' | 'telemetric_iot' | 'system';

export interface RecordAuthor {
  id: string;
  name: string;
  role: string;
  origin_type?: RecordOriginType;
}

export interface CrossReferenceData {
  order_id?: string;
  invoice_id?: string;
  vehicle_id?: string;
  vehicle_plate?: string;
  driver_id?: string;
  driver_name?: string;
  client_name?: string;
  client_tax_id?: string;
  tracking_code?: string;
  tags?: string[];
}

export interface CorrelatedRecord<T = any> {
  id: string; // Identificador único rastreável
  origin_module: string; // ex: "portal_do_cliente"
  origin_tab: string; // ex: "Facturas_Emitidas_&_Histórico"
  table_name: string; // ex: "portal_do_cliente__Facturas_Emitidas_&_Histórico"
  record_type: string; // ex: "fatura", "pedido", "cotacao", "manutencao", "abastecimento", "diretriz"
  title?: string;
  created_at: string; // ISO 8601
  updated_at: string;
  timestamp: number;
  generated_by: RecordOriginType;
  author: RecordAuthor;
  data: T;
  cross_reference: CrossReferenceData;
  search_index?: string;
}

export interface TableCatalogMeta {
  table_name: string;
  origin_module: string;
  origin_tab: string;
  description: string;
  records_count: number;
  last_updated: string;
}

const STORAGE_CATALOG_KEY = 'NEXXUS_TABLES_CATALOG_V1';
const STORAGE_RECORDS_CACHE_KEY = 'NEXXUS_CORRELATED_CACHE_V1';

class CorrelatedDataService {
  private tablesCatalog: Map<string, TableCatalogMeta> = new Map();
  private localCache: Map<string, CorrelatedRecord[]> = new Map();
  private listeners: Set<() => void> = new Set();
  private initialized = false;

  constructor() {
    this.loadLocalCache();
    onAuthenticatedCloudSync(() => this.initCloudCatalog());
  }

  /**
   * Constrói o nome canónico da tabela baseado no módulo e na aba de origem,
   * garantindo que a correlação visual coincida perfeitamente com a persistência.
   * Exemplo: "portal_do_cliente" e "Facturas_Emitidas_&_Histórico"
   * -> "portal_do_cliente__Facturas_Emitidas_&_Histórico"
   */
  public buildTableName(originModule: string, originTab?: string): string {
    const cleanMod = originModule.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!originTab || originTab.trim() === '') {
      return cleanMod;
    }
    const cleanTab = originTab.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${cleanMod}__${cleanTab}`;
  }

  private loadLocalCache() {
    try {
      const catalogRaw = localStorage.getItem(STORAGE_CATALOG_KEY);
      if (catalogRaw) {
        const parsed = JSON.parse(catalogRaw);
        Object.entries(parsed).forEach(([k, v]) => {
          this.tablesCatalog.set(k, v as TableCatalogMeta);
        });
      }

      const cacheRaw = localStorage.getItem(STORAGE_RECORDS_CACHE_KEY);
      if (cacheRaw) {
        const parsed = JSON.parse(cacheRaw);
        Object.entries(parsed).forEach(([table, recs]) => {
          this.localCache.set(table, recs as CorrelatedRecord[]);
        });
      }
    } catch {
      // Ignore initial parse errors
    }
  }

  private persistLocalCache() {
    try {
      const catalogObj: Record<string, TableCatalogMeta> = {};
      this.tablesCatalog.forEach((v, k) => {
        catalogObj[k] = v;
      });
      localStorage.setItem(STORAGE_CATALOG_KEY, JSON.stringify(catalogObj));

      const cacheObj: Record<string, CorrelatedRecord[]> = {};
      this.localCache.forEach((v, k) => {
        // Limit each table cache to 150 items to avoid quota issues
        cacheObj[k] = v.slice(0, 150);
      });
      localStorage.setItem(STORAGE_RECORDS_CACHE_KEY, JSON.stringify(cacheObj));
    } catch (e) {
      console.warn('LocalStorage quota warning in CorrelatedDataService', e);
    }
    this.notify();
  }

  private notify() {
    this.listeners.forEach((cb) => cb());
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private async initCloudCatalog() {
    if (!auth.currentUser || this.initialized) return;
    this.initialized = true;

    try {
      const snap = await getDocs(collection(dbFirestore, 'system_tables_catalog'));
      if (!snap.empty) {
        snap.docs.forEach((d) => {
          const meta = d.data() as TableCatalogMeta;
          this.tablesCatalog.set(meta.table_name, meta);
        });
        this.persistLocalCache();
      }

      // Escuta mudanças no catálogo
      onSnapshot(collection(dbFirestore, 'system_tables_catalog'), (snapshot) => {
        if (!snapshot.empty) {
          snapshot.docs.forEach((d) => {
            const meta = d.data() as TableCatalogMeta;
            this.tablesCatalog.set(meta.table_name, meta);
          });
          this.notify();
        }
      });
    } catch (err) {
      console.debug('Cloud catalog notice:', err);
    }
  }

  /**
   * Salva qualquer informação na tabela correlacionada correspondente à origem
   */
  public async saveRecord<T = any>(params: {
    originModule: string; // ex: "portal_do_cliente"
    originTab?: string; // ex: "Facturas_Emitidas_&_Histórico"
    recordType: string; // ex: "fatura", "pedido", "cotacao"
    title?: string;
    data: T;
    author: RecordAuthor;
    customId?: string;
    crossReference?: CrossReferenceData;
  }): Promise<CorrelatedRecord<T>> {
    const originModule = params.originModule;
    const originTab = params.originTab || 'Principal';
    const tableName = this.buildTableName(originModule, originTab);

    const nowIso = new Date().toISOString();
    const id =
      params.customId ||
      `REC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    const crossRef: CrossReferenceData = params.crossReference || {};

    // Constrói índice de busca concatenado
    const searchTerms = [
      id,
      originModule,
      originTab,
      params.recordType,
      params.title || '',
      params.author.name,
      params.author.role,
      crossRef.order_id || '',
      crossRef.invoice_id || '',
      crossRef.vehicle_id || '',
      crossRef.vehicle_plate || '',
      crossRef.driver_name || '',
      crossRef.client_name || '',
      crossRef.client_tax_id || '',
      crossRef.tracking_code || '',
      ...(crossRef.tags || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const record: CorrelatedRecord<T> = {
      id,
      origin_module: originModule,
      origin_tab: originTab,
      table_name: tableName,
      record_type: params.recordType,
      title: params.title || `${params.recordType.toUpperCase()} #${id}`,
      created_at: nowIso,
      updated_at: nowIso,
      timestamp: Date.now(),
      generated_by: params.author.origin_type || 'user',
      author: params.author,
      data: params.data,
      cross_reference: crossRef,
      search_index: searchTerms,
    };

    // 1. Atualizar cache local da tabela
    const current = this.localCache.get(tableName) || [];
    const existingIdx = current.findIndex((r) => r.id === id);
    if (existingIdx >= 0) {
      current[existingIdx] = record;
    } else {
      current.unshift(record);
    }
    this.localCache.set(tableName, current);

    // 2. Atualizar metadados no catálogo de tabelas
    const existingMeta = this.tablesCatalog.get(tableName);
    const updatedMeta: TableCatalogMeta = {
      table_name: tableName,
      origin_module: originModule,
      origin_tab: originTab,
      description: `Tabela correlacionada de ${originModule} · Aba ${originTab}`,
      records_count: current.length,
      last_updated: nowIso,
    };
    this.tablesCatalog.set(tableName, updatedMeta);
    this.persistLocalCache();

    // 3. Persistir no Firestore na coleção exata [modulo]__[aba]
    try {
      const cleanRecord = JSON.parse(JSON.stringify(record));
      await setDoc(doc(dbFirestore, tableName, id), cleanRecord, { merge: true });

      // Atualiza o documento no catálogo geral
      await setDoc(doc(dbFirestore, 'system_tables_catalog', tableName), JSON.parse(JSON.stringify(updatedMeta)), {
        merge: true,
      });
    } catch (cloudErr) {
      console.warn(`Firestore save to ${tableName}/${id} notice:`, cloudErr);
    }

    return record;
  }

  /**
   * Obtém todos os registros de uma tabela correlacionada específica
   */
  public async getRecords(tableName: string, forceCloud = false): Promise<CorrelatedRecord[]> {
    const cached = this.localCache.get(tableName);
    if (cached && cached.length > 0 && !forceCloud) {
      return [...cached];
    }

    try {
      const snap = await getDocs(collection(dbFirestore, tableName));
      if (!snap.empty) {
        const records = snap.docs.map((d) => d.data() as CorrelatedRecord);
        records.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        this.localCache.set(tableName, records);

        // Atualiza contagem no catálogo
        const meta = this.tablesCatalog.get(tableName);
        if (meta) {
          meta.records_count = records.length;
          this.tablesCatalog.set(tableName, meta);
        }
        this.persistLocalCache();
        return records;
      }
    } catch (err) {
      console.debug(`Notice fetching table ${tableName}:`, err);
    }

    return cached ? [...cached] : [];
  }

  /**
   * Lista todas as tabelas catalogadas no sistema
   */
  public getTablesCatalog(): TableCatalogMeta[] {
    return Array.from(this.tablesCatalog.values()).sort((a, b) =>
      a.table_name.localeCompare(b.table_name)
    );
  }

  /**
   * Cruzamento universal de dados:
   * Localiza instantaneamente todos os registos em QUALQUER tabela correlacionada
   * que contenham um determinado critério (ex: matrícula '42-TX-89', NIF do cliente,
   * ID da ordem de transporte, condutor ou termo livre).
   */
  public async crossReferenceSearch(term: string): Promise<CorrelatedRecord[]> {
    if (!term || !term.trim()) return [];
    const lower = term.trim().toLowerCase();

    const results: CorrelatedRecord[] = [];

    // Primeiro busca em todas as tabelas em cache
    this.localCache.forEach((records) => {
      records.forEach((rec) => {
        const idx = rec.search_index || '';
        const cross = rec.cross_reference || {};
        const matches =
          rec.id.toLowerCase().includes(lower) ||
          idx.includes(lower) ||
          (cross.vehicle_plate && cross.vehicle_plate.toLowerCase().includes(lower)) ||
          (cross.vehicle_id && cross.vehicle_id.toLowerCase().includes(lower)) ||
          (cross.client_tax_id && cross.client_tax_id.toLowerCase().includes(lower)) ||
          (cross.client_name && cross.client_name.toLowerCase().includes(lower)) ||
          (cross.order_id && cross.order_id.toLowerCase().includes(lower)) ||
          (cross.invoice_id && cross.invoice_id.toLowerCase().includes(lower)) ||
          (cross.driver_name && cross.driver_name.toLowerCase().includes(lower));

        if (matches) {
          results.push(rec);
        }
      });
    });

    results.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    return results;
  }

  /**
   * Remove um registro específico de uma tabela
   */
  public async deleteRecord(tableName: string, recordId: string): Promise<boolean> {
    const list = this.localCache.get(tableName) || [];
    const filtered = list.filter((r) => r.id !== recordId);
    this.localCache.set(tableName, filtered);

    const meta = this.tablesCatalog.get(tableName);
    if (meta) {
      meta.records_count = filtered.length;
      meta.last_updated = new Date().toISOString();
      this.tablesCatalog.set(tableName, meta);
    }
    this.persistLocalCache();

    try {
      await deleteDoc(doc(dbFirestore, tableName, recordId));
    } catch (e) {
      console.warn(`Error deleting from ${tableName}/${recordId}:`, e);
    }
    return true;
  }

  /**
   * Sincronização e Povoamento Inicial das Tabelas Correlacionadas:
   * Garante que os dados existentes de facturas, pedidos, OTs e diretrizes
   * sejam imediatamente indexados nas suas respetivas tabelas:
   * - portal_do_cliente__Facturas_Emitidas_&_Histórico
   * - portal_do_cliente__Submissao_Novos_Pedidos
   * - cmms_oficina__Ordens_Trabalho_OT
   * - gabinete_diretor__Diretrizes_Operacionais
   */
  public async bootstrapEnterpriseTables(existingData: {
    invoices: any[];
    orders: any[];
    maintenances: any[];
    fuelRecords: any[];
    directorRules: any[];
  }) {
    // 1. Facturas Emitidas & Histórico no Portal do Cliente
    const invoiceTable = 'portal_do_cliente__Facturas_Emitidas_&_Histórico';
    if (!this.localCache.has(invoiceTable) || (this.localCache.get(invoiceTable) || []).length === 0) {
      for (const inv of existingData.invoices || []) {
        await this.saveRecord({
          originModule: 'portal_do_cliente',
          originTab: 'Facturas_Emitidas_&_Histórico',
          recordType: 'fatura',
          title: `Fatura ${inv.invoiceNumber} · ${inv.clientName}`,
          customId: inv.id || `inv-${inv.invoiceNumber}`,
          data: inv,
          author: {
            id: 'system-agt',
            name: 'Módulo de Faturação AGT / Portal',
            role: 'Serviço Central',
            origin_type: 'system',
          },
          crossReference: {
            invoice_id: inv.id,
            order_id: inv.orderId,
            client_name: inv.clientName,
            client_tax_id: inv.clientTaxId,
            tags: ['fatura', inv.status, inv.type],
          },
        });
      }
    }

    // 2. Submissão de Pedidos no Portal do Cliente
    const ordersTable = 'portal_do_cliente__Submissao_Novos_Pedidos';
    if (!this.localCache.has(ordersTable) || (this.localCache.get(ordersTable) || []).length === 0) {
      for (const ord of existingData.orders || []) {
        await this.saveRecord({
          originModule: 'portal_do_cliente',
          originTab: 'Submissao_Novos_Pedidos',
          recordType: 'pedido_transporte',
          title: `Pedido ${ord.trackingCode} · ${ord.clientName}`,
          customId: ord.id || `ord-${ord.trackingCode}`,
          data: ord,
          author: {
            id: 'client-portal',
            name: ord.clientName || 'Cliente Autenticado',
            role: 'Portal Cliente',
            origin_type: 'user',
          },
          crossReference: {
            order_id: ord.id,
            tracking_code: ord.trackingCode,
            client_name: ord.clientName,
            client_tax_id: ord.clientTaxId,
            vehicle_id: ord.assignedVehicleId,
            driver_id: ord.assignedDriverId,
            tags: ['pedido', ord.status, ord.cargoType],
          },
        });
      }
    }

    // 3. CMMS Oficina · Ordens de Trabalho
    const cmmsTable = 'cmms_oficina__Ordens_Trabalho_OT';
    if (!this.localCache.has(cmmsTable) || (this.localCache.get(cmmsTable) || []).length === 0) {
      for (const m of existingData.maintenances || []) {
        await this.saveRecord({
          originModule: 'cmms_oficina',
          originTab: 'Ordens_Trabalho_OT',
          recordType: 'ordem_manutencao',
          title: `OT ${m.orderNumber || m.id} · Viatura ${m.vehicleId}`,
          customId: m.id,
          data: m,
          author: {
            id: 'tech-supervisor',
            name: m.technician?.name || 'Chefe de Oficina',
            role: 'Técnico CMMS',
            origin_type: 'user',
          },
          crossReference: {
            vehicle_id: m.vehicleId,
            tags: ['manutencao', m.type, m.status, m.priority],
          },
        });
      }
    }

    // 4. Gabinete do Diretor · Diretrizes Operacionais
    const directorRulesTable = 'gabinete_diretor__Diretrizes_Operacionais';
    if (!this.localCache.has(directorRulesTable) || (this.localCache.get(directorRulesTable) || []).length === 0) {
      for (const rule of existingData.directorRules || []) {
        await this.saveRecord({
          originModule: 'gabinete_diretor',
          originTab: 'Diretrizes_Operacionais',
          recordType: 'diretriz_operacional',
          title: rule.title,
          customId: rule.id,
          data: rule,
          author: {
            id: 'director-general',
            name: 'Direção Geral Executiva',
            role: 'Diretor Geral',
            origin_type: 'user',
          },
          crossReference: {
            tags: ['diretriz', rule.category, rule.triggerType],
          },
        });
      }
    }
  }
}

export const correlatedDataService = new CorrelatedDataService();
