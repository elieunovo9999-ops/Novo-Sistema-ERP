/**
 * NEXXUS Transport Document Service
 * Emissão, controlo legal e impressão de documentos oficiais de transporte rodoviário:
 * 1. Guia de Transporte / Remessa Certificada (Layout AGT Angola / Fiscal)
 * 2. Manifesto de Carga TIR / Carta de Porte Internacional (CMR / SADC)
 * 3. Comprovativo Eletrónico de Entrega (POD - Proof of Delivery) com Assinatura Digital
 * 4. Gestor de Anexos e Digitalizações de Canhotos Carimbados
 */

import {
  TransportDocument,
  TransportOrder,
  Vehicle,
  Driver,
  PodDeliveryData,
  DocumentAttachment,
} from '../types';
import { correlatedDataService } from './correlatedDataService';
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

const DOCUMENTS_STORAGE_KEY = 'NEXXUS_OFFICIAL_TRANSPORT_DOCS_V1';

export class TransportDocumentService {
  private documents: TransportDocument[] = [];
  private isCloudSyncing = false;
  private hasSnapshotListener = false;

  constructor() {
    this.loadFromStorage();
    onAuthenticatedCloudSync(() => this.initFirestoreSync());
  }

  private async initFirestoreSync() {
    if (!auth.currentUser || this.isCloudSyncing) return;
    this.isCloudSyncing = true;
    try {
      const snap = await getDocs(collection(dbFirestore, 'transportDocuments'));
      if (snap.empty) {
        const batch = writeBatch(dbFirestore);
        this.documents.forEach((d) => {
          batch.set(doc(dbFirestore, 'transportDocuments', d.id), JSON.parse(JSON.stringify(d)), { merge: true });
        });
        await batch.commit();
      } else {
        this.documents = snap.docs.map((d) => d.data() as TransportDocument);
        this.saveToStorage();
      }

      if (!this.hasSnapshotListener) {
        this.hasSnapshotListener = true;
        onSnapshot(collection(dbFirestore, 'transportDocuments'), (snapshot) => {
          if (!snapshot.empty) {
            this.documents = snapshot.docs.map((d) => d.data() as TransportDocument);
            this.saveToStorage();
          }
        });
      }
    } catch (e) {
      console.debug('TransportDocumentService cloud sync notice:', e);
    } finally {
      this.isCloudSyncing = false;
    }
  }

  private loadFromStorage() {
    try {
      const saved = localStorage.getItem(DOCUMENTS_STORAGE_KEY);
      if (saved) {
        this.documents = JSON.parse(saved);
      } else {
        this.seedInitialDocuments();
      }
    } catch {
      this.seedInitialDocuments();
    }
  }

  private saveToStorage() {
    try {
      localStorage.setItem(DOCUMENTS_STORAGE_KEY, JSON.stringify(this.documents));
    } catch (err) {
      console.warn('Erro ao salvar documentos no storage:', err);
    }
  }

  private seedInitialDocuments() {
    this.documents = [
      {
        id: 'doc-gt-ord-101',
        orderId: 'ord-101',
        trackingCode: 'NX-2026-101',
        type: 'GUIA_TRANSPORTE',
        docNumber: 'GT 2026/00148',
        issuedAt: new Date(Date.now() - 3600 * 1000 * 48).toISOString(),
        hashAgt: '4a9f-j8K1-NX26-0814-72b1',
        qrCodeData: 'NIF:5418092100;DOC:GT2026/00148;DATA:2026-09-19;VALOR:2450000;HASH:4a9f',
        shipperName: 'NEXXUS Transportes & Logística S.A.',
        shipperTaxId: '5418092100',
        shipperAddress: 'Polo Industrial de Viana, Km 25, Estrada de Catete, Luanda',
        recipientName: 'Unitel S.A. Angola',
        recipientTaxId: '5402019482',
        recipientAddress: 'Rua Rainha Ginga nº 29, Maculusso, Luanda',
        vehiclePlate: '42-TX-89',
        trailerPlate: 'SR-12-88-LD',
        driverName: 'António Kiala',
        driverLicenseNumber: 'LA-882190-C',
        driverEmployeeNumber: 'MOT-001',
        originCity: 'Luanda (Centro de Distribuição Viana)',
        destinationCity: 'Lobito (Porto Seco de Trânsito)',
        cargoDescription: 'Equipamentos de Telecomunicação & Rádios de Micro-ondas (26 Paletes Seladas)',
        cargoWeightTon: 24.5,
        cargoVolumeM3: 68.0,
        sealNumber: 'SEAL-NX-99124',
        customsOfficeExit: 'Aduana do Porto de Luanda (Repartição Fiscal)',
        customsOfficeDest: 'Delegação Aduaneira de Lobito',
        attachments: [
          {
            id: 'att-01',
            name: 'Guia_Despacho_Assinada_Carga.jpg',
            type: 'foto_canhoto',
            url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=500&q=80',
            uploadedAt: new Date(Date.now() - 3600 * 1000 * 40).toISOString(),
            uploadedBy: 'António Kiala (Motorista)',
            sizeKb: 420,
          },
        ],
      },
      {
        id: 'doc-cmr-ord-101',
        orderId: 'ord-101',
        trackingCode: 'NX-2026-101',
        type: 'CMR_TIR',
        docNumber: 'CMR-AO-2026-0042',
        issuedAt: new Date(Date.now() - 3600 * 1000 * 46).toISOString(),
        shipperName: 'NEXXUS Transportes & Logística S.A.',
        shipperTaxId: '5418092100',
        shipperAddress: 'Polo Industrial de Viana, Km 25, Luanda - Angola',
        recipientName: 'Unitel S.A. Angola',
        recipientTaxId: '5402019482',
        recipientAddress: 'Rua Rainha Ginga nº 29, Luanda',
        vehiclePlate: '42-TX-89',
        trailerPlate: 'SR-12-88-LD',
        driverName: 'António Kiala',
        driverLicenseNumber: 'LA-882190-C',
        originCity: 'Luanda, Angola',
        destinationCity: 'Lobito / Benguela, Angola',
        cargoDescription: 'Equipamentos de Telecomunicação em Trânsito Interprovincial e Corredor SADC',
        cargoWeightTon: 24.5,
        sealNumber: 'SEAL-NX-99124',
        customsOfficeExit: 'Porto de Luanda (DI 2026/09941)',
        customsOfficeDest: 'Armazém Geral da Barra do Dande & Lobito',
        attachments: [],
      },
      {
        id: 'doc-pod-ord-101',
        orderId: 'ord-101',
        trackingCode: 'NX-2026-101',
        type: 'POD',
        docNumber: 'POD-ORD-101',
        issuedAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
        shipperName: 'NEXXUS Transportes S.A.',
        shipperTaxId: '5418092100',
        shipperAddress: 'Viana, Luanda',
        recipientName: 'Unitel S.A. Angola',
        recipientTaxId: '5402019482',
        recipientAddress: 'Rua Rainha Ginga nº 29, Luanda',
        vehiclePlate: '42-TX-89',
        driverName: 'António Kiala',
        driverLicenseNumber: 'LA-882190-C',
        originCity: 'Luanda',
        destinationCity: 'Lobito',
        cargoDescription: '26 Paletes de Equipamento Eletrónico',
        cargoWeightTon: 24.5,
        podData: {
          recipientName: 'Eng.º Mário Domingos da Costa',
          recipientIdDoc: 'BI 004918290LA041',
          deliveredAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
          cargoCondition: 'CONFORME_SEM_RESERVAS',
          temperatureCelsius: 21.4,
          notes: 'Mercadoria descarregada na doca 3 com selos intactos (SEAL-NX-99124). Conferência 100% conforme.',
          signatureUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><path d="M 20 60 Q 60 20, 100 50 T 180 40 T 260 70" stroke="%230F172A" stroke-width="3" fill="none"/></svg>',
          stampPhotoUrl: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=400&q=80',
        },
        attachments: [],
      },
    ];
    this.saveToStorage();
  }

  public getDocumentsForOrder(orderId: string): TransportDocument[] {
    return this.documents.filter((d) => d.orderId === orderId);
  }

  public getDocumentById(id: string): TransportDocument | undefined {
    return this.documents.find((d) => d.id === id);
  }

  public async generateOfficialGuide(
    order: TransportOrder,
    vehicle?: Vehicle,
    driver?: Driver
  ): Promise<TransportDocument> {
    const year = new Date().getFullYear();
    const seq = Math.floor(100 + Math.random() * 900);
    const docNumber = `GT ${year}/00${seq}`;
    const hash = `${Math.random().toString(36).substring(2, 6)}-${Math.random().toString(36).substring(2, 6)}-NX${year.toString().slice(-2)}-${seq}`;
    const qrCodeData = `AGT-TRANSPORT:NIF=5418092100;DOC=${docNumber};HASH=${hash};ORIGEM=${order.originCity};DEST=${order.destinationCity};DATA=${new Date().toISOString().split('T')[0]}`;

    const newDoc: TransportDocument = {
      id: `doc-gt-${order.id}-${Date.now()}`,
      orderId: order.id,
      trackingCode: order.trackingCode || `NX-${order.id}`,
      type: 'GUIA_TRANSPORTE',
      docNumber,
      issuedAt: new Date().toISOString(),
      hashAgt: hash,
      qrCodeData,
      shipperName: 'NEXXUS Transportes & Logística S.A.',
      shipperTaxId: '5418092100',
      shipperAddress: 'Polo Industrial de Viana, Km 25, Estrada de Catete, Luanda - Angola',
      recipientName: order.clientName,
      recipientTaxId: order.clientTaxId || '9999999999',
      recipientAddress: `${order.destinationCity}, Instalações do Cliente / Armazém de Descarga`,
      vehiclePlate: vehicle?.plate || '42-TX-89',
      trailerPlate: vehicle?.type === 'Trator' ? 'SR-90-12-LD' : undefined,
      driverName: driver?.name || 'Motorista Designado NEXXUS',
      driverLicenseNumber: driver?.licenseNumber || 'LA-009182-C',
      driverEmployeeNumber: driver?.employeeNumber || 'MOT-001',
      originCity: order.originCity,
      destinationCity: order.destinationCity,
      cargoDescription: order.cargoDescription,
      cargoWeightTon: order.cargoWeightTon,
      cargoVolumeM3: Math.round(order.cargoWeightTon * 2.8),
      sealNumber: `SEAL-AGT-${Math.floor(10000 + Math.random() * 90000)}`,
      customsOfficeExit: 'Aduana Central de Viana / Luanda',
      customsOfficeDest: `Alfândega Provincial de ${order.destinationCity.split(' ')[0]}`,
      attachments: [],
    };

    // Remove existing if any, then insert
    this.documents = this.documents.filter(
      (d) => !(d.orderId === order.id && d.type === 'GUIA_TRANSPORTE')
    );
    this.documents.push(newDoc);
    this.saveToStorage();
    setDoc(doc(dbFirestore, 'transportDocuments', newDoc.id), JSON.parse(JSON.stringify(newDoc)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao salvar guia de transporte no Firestore:', e));

    // Persist in Correlated Database
    await correlatedDataService.saveRecord({
      originModule: 'planeamento',
      originTab: 'Guias_e_Documentos_Oficiais',
      recordType: 'guia_transporte',
      title: `Guia de Transporte Certificada ${docNumber} — ${order.clientName}`,
      author: {
        id: 'user-op-despacho',
        name: 'Despacho Central de Tráfego',
        role: 'operador',
      },
      data: newDoc,
      crossReference: {
        order_id: order.id,
        tracking_code: order.trackingCode,
        client_name: order.clientName,
        client_tax_id: order.clientTaxId,
        vehicle_plate: vehicle?.plate,
        driver_name: driver?.name,
      },
    });

    return newDoc;
  }

  public async generateCmrManifest(
    order: TransportOrder,
    vehicle?: Vehicle,
    driver?: Driver
  ): Promise<TransportDocument> {
    const year = new Date().getFullYear();
    const seq = Math.floor(10 + Math.random() * 90);
    const docNumber = `CMR-AO-${year}-00${seq}`;

    const newDoc: TransportDocument = {
      id: `doc-cmr-${order.id}-${Date.now()}`,
      orderId: order.id,
      trackingCode: order.trackingCode || `NX-${order.id}`,
      type: 'CMR_TIR',
      docNumber,
      issuedAt: new Date().toISOString(),
      shipperName: 'NEXXUS Transportes & Logística S.A. (Trans-African Logistics)',
      shipperTaxId: '5418092100',
      shipperAddress: 'Polo Industrial de Viana, Luanda - República de Angola',
      recipientName: order.clientName,
      recipientTaxId: order.clientTaxId,
      recipientAddress: `${order.destinationCity}, Angola`,
      vehiclePlate: vehicle?.plate || '42-TX-89',
      trailerPlate: vehicle?.type === 'Trator' ? 'SR-90-12-LD' : undefined,
      driverName: driver?.name || 'Motorista Internacional TIR',
      driverLicenseNumber: driver?.licenseNumber || 'LA-009182-C',
      driverEmployeeNumber: driver?.employeeNumber,
      originCity: order.originCity,
      destinationCity: order.destinationCity,
      cargoDescription: `${order.cargoDescription} (Transporte em Regime de Trânsito Aduaneiro)`,
      cargoWeightTon: order.cargoWeightTon,
      cargoVolumeM3: Math.round(order.cargoWeightTon * 2.8),
      sealNumber: `SEAL-CMR-${Math.floor(10000 + Math.random() * 90000)}`,
      customsOfficeExit: 'Direcção dos Serviços Aduaneiros de Luanda',
      customsOfficeDest: `Delegação Aduaneira de ${order.destinationCity.split(' ')[0]}`,
      attachments: [],
    };

    this.documents = this.documents.filter(
      (d) => !(d.orderId === order.id && d.type === 'CMR_TIR')
    );
    this.documents.push(newDoc);
    this.saveToStorage();
    setDoc(doc(dbFirestore, 'transportDocuments', newDoc.id), JSON.parse(JSON.stringify(newDoc)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao salvar manifesto CMR no Firestore:', e));

    await correlatedDataService.saveRecord({
      originModule: 'planeamento',
      originTab: 'Guias_e_Documentos_Oficiais',
      recordType: 'cmr_tir',
      title: `Carta de Porte CMR / Manifesto TIR ${docNumber}`,
      author: {
        id: 'user-op-despacho',
        name: 'Despacho Central de Tráfego',
        role: 'operador',
      },
      data: newDoc,
      crossReference: {
        order_id: order.id,
        tracking_code: order.trackingCode,
        client_name: order.clientName,
        vehicle_plate: vehicle?.plate,
        driver_name: driver?.name,
      },
    });

    return newDoc;
  }

  public async saveOrUpdatePod(
    order: TransportOrder,
    podData: PodDeliveryData
  ): Promise<TransportDocument> {
    const existing = this.documents.find(
      (d) => d.orderId === order.id && d.type === 'POD'
    );

    const docNumber = existing?.docNumber || `POD-${order.trackingCode || order.id}`;

    const podDoc: TransportDocument = {
      id: existing?.id || `doc-pod-${order.id}-${Date.now()}`,
      orderId: order.id,
      trackingCode: order.trackingCode || `NX-${order.id}`,
      type: 'POD',
      docNumber,
      issuedAt: podData.deliveredAt || new Date().toISOString(),
      shipperName: 'NEXXUS Transportes & Logística S.A.',
      shipperTaxId: '5418092100',
      shipperAddress: 'Polo Industrial de Viana, Luanda',
      recipientName: order.clientName,
      recipientTaxId: order.clientTaxId,
      recipientAddress: `${order.destinationCity}`,
      vehiclePlate: order.assignedVehicleId || 'Frota NEXXUS',
      driverName: order.assignedDriverId || 'Motorista NEXXUS',
      driverLicenseNumber: 'LA-CERT-TIR',
      originCity: order.originCity,
      destinationCity: order.destinationCity,
      cargoDescription: order.cargoDescription,
      cargoWeightTon: order.cargoWeightTon,
      podData,
      attachments: existing?.attachments || [],
    };

    this.documents = this.documents.filter(
      (d) => !(d.orderId === order.id && d.type === 'POD')
    );
    this.documents.push(podDoc);
    this.saveToStorage();
    setDoc(doc(dbFirestore, 'transportDocuments', podDoc.id), JSON.parse(JSON.stringify(podDoc)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao salvar POD no Firestore:', e));

    await correlatedDataService.saveRecord({
      originModule: 'app-motorista',
      originTab: 'Comprovativo_Entrega_POD',
      recordType: 'pod_comprovativo',
      title: `Comprovativo de Entrega (POD) ${docNumber} — Recebedor: ${podData.recipientName}`,
      author: {
        id: 'user-mot-tiago',
        name: 'Motorista de Bordo',
        role: 'motorista',
      },
      data: podDoc,
      crossReference: {
        order_id: order.id,
        tracking_code: order.trackingCode,
        client_name: order.clientName,
      },
    });

    return podDoc;
  }

  public async addAttachment(
    orderId: string,
    attachment: Omit<DocumentAttachment, 'id' | 'uploadedAt'>
  ): Promise<DocumentAttachment> {
    const newAtt: DocumentAttachment = {
      ...attachment,
      id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      uploadedAt: new Date().toISOString(),
    };

    // Attach to the Guia or create a generic document container
    let targetDoc = this.documents.find((d) => d.orderId === orderId && d.type === 'GUIA_TRANSPORTE') ||
      this.documents.find((d) => d.orderId === orderId);

    if (!targetDoc) {
      targetDoc = {
        id: `doc-anexo-${orderId}-${Date.now()}`,
        orderId,
        trackingCode: `NX-${orderId}`,
        type: 'ANEXO_DIGITALIZADO',
        docNumber: `ANX-${orderId.toUpperCase()}`,
        issuedAt: new Date().toISOString(),
        shipperName: 'NEXXUS Transportes S.A.',
        shipperTaxId: '5418092100',
        shipperAddress: 'Luanda',
        recipientName: 'Destinatário da Carga',
        recipientTaxId: '9999999999',
        recipientAddress: 'Destino',
        vehiclePlate: '42-TX-89',
        driverName: 'Motorista',
        driverLicenseNumber: 'LA-001',
        originCity: 'Origem',
        destinationCity: 'Destino',
        cargoDescription: 'Anexos de Viagem',
        cargoWeightTon: 0,
        attachments: [],
      };
      this.documents.push(targetDoc);
    }

    targetDoc.attachments = [...(targetDoc.attachments || []), newAtt];
    this.saveToStorage();
    setDoc(doc(dbFirestore, 'transportDocuments', targetDoc.id), JSON.parse(JSON.stringify(targetDoc)), {
      merge: true,
    }).catch((e) => console.warn('Erro ao atualizar anexo no Firestore:', e));

    await correlatedDataService.saveRecord({
      originModule: 'operacao',
      originTab: 'Canhotos_e_Anexos_Fisicos',
      recordType: 'canhoto_digitalizado',
      title: `Anexo Carregado: ${newAtt.name} (${newAtt.type})`,
      author: {
        id: 'user-upload',
        name: newAtt.uploadedBy,
        role: 'operador',
      },
      data: newAtt,
      crossReference: {
        order_id: orderId,
      },
    });

    return newAtt;
  }
}

export const transportDocumentService = new TransportDocumentService();
