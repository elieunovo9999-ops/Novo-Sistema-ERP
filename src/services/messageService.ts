/**
 * NEXXUS Realtime Inter-Department Messaging Service
 * Comunicação direta e omnicanal entre todos os módulos do sistema:
 * RH ↔ Motoristas ↔ Oficina CMMS ↔ Operações/Despacho ↔ Comercial ↔ Direção Geral
 * 
 * Sincronização em tempo real com Firebase Firestore + cache resiliente local
 */

import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import { InternalMessage, UserRole } from '../types';

const MESSAGES_STORAGE_KEY = 'NEXXUS_INTERNAL_MESSAGES_V2';
const MESSAGES_EVENT = 'nexxus-messages-updated';

// Sementes iniciais de diálogo operacional inter-departamental
export const INITIAL_MESSAGES: InternalMessage[] = [
  {
    id: 'msg-seed-1',
    senderId: 'emp-rh-01',
    senderName: 'Maria da Conceição',
    senderRole: 'rh',
    senderRoleTitle: 'Gestora de Recursos Humanos',
    senderDepartment: 'Recursos Humanos',
    senderEmployeeNumber: 'RH-001',
    senderAvatarInitials: 'MC',
    recipientId: 'emp-mot-01',
    recipientName: 'António Kiala',
    recipientEmployeeNumber: 'MOT-001',
    content: 'Olá António! Por favor não te esqueças de passar no RH antes de sair para o Huambo para assinar a renovação da apólice de seguro e o boletim médico de pesados.',
    priority: 'urgente',
    contextRef: {
      type: 'rh',
      id: 'MOT-001',
      label: 'Exame Médico & Seguro TIR',
    },
    readBy: ['emp-rh-01'],
    createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
  {
    id: 'msg-seed-2',
    senderId: 'emp-mot-01',
    senderName: 'António Kiala',
    senderRole: 'motorista',
    senderRoleTitle: 'Motorista de Pesados & Internacional TIR',
    senderDepartment: 'Motoristas & Transporte',
    senderEmployeeNumber: 'MOT-001',
    senderAvatarInitials: 'AK',
    recipientId: 'emp-rh-01',
    recipientName: 'Maria da Conceição',
    recipientEmployeeNumber: 'RH-001',
    content: 'Bom dia D. Maria! Passo aí às 14h antes do abastecimento no posto Sonangol. Obrigado pelo aviso.',
    priority: 'normal',
    readBy: ['emp-rh-01', 'emp-mot-01'],
    createdAt: new Date(Date.now() - 1000 * 60 * 100).toISOString(),
  },
  {
    id: 'msg-seed-3',
    senderId: 'emp-mot-01',
    senderName: 'António Kiala',
    senderRole: 'motorista',
    senderRoleTitle: 'Motorista de Pesados & Internacional TIR',
    senderDepartment: 'Motoristas & Transporte',
    senderEmployeeNumber: 'MOT-001',
    senderAvatarInitials: 'AK',
    recipientId: 'emp-mec-01',
    recipientName: 'Carlos Pires',
    recipientEmployeeNumber: 'MEC-001',
    content: 'Chefe Carlos, o cavalo Scania LD-45-88-HX está com leve chiado na válvula moduladora do travão do reboque ao descer o Morro do Binda. Peço verificação preventiva na chegada à oficina.',
    priority: 'urgente',
    contextRef: {
      type: 'veiculo',
      id: 'LD-45-88-HX',
      label: 'Scania R500 (LD-45-88-HX)',
    },
    readBy: ['emp-mot-01'],
    createdAt: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
  },
  {
    id: 'msg-seed-4',
    senderId: 'emp-mec-01',
    senderName: 'Carlos Pires',
    senderRole: 'chefe_oficina',
    senderRoleTitle: 'Chefe de Oficina CMMS',
    senderDepartment: 'Oficina & Manutenção Pesados',
    senderEmployeeNumber: 'MEC-001',
    senderAvatarInitials: 'CP',
    recipientId: 'emp-mot-01',
    recipientName: 'António Kiala',
    recipientEmployeeNumber: 'MOT-001',
    content: 'Recebido Kiala! Já preparei a fossa 2 da base de Viana e aloquei o mecânico Manuel para inspecionar as mangueiras pneumáticas e o módulo WABCO assim que encostares.',
    priority: 'normal',
    contextRef: {
      type: 'ordem_trabalho',
      id: 'OT-2026-004',
      label: 'Ordem de Trabalho #OT-2026-004',
    },
    readBy: ['emp-mec-01'],
    createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
  },
  {
    id: 'msg-seed-5',
    senderId: 'emp-ope-01',
    senderName: 'Paulo Bento',
    senderRole: 'operacoes',
    senderRoleTitle: 'Coordenador de Operações & Despacho',
    senderDepartment: 'Operações & Tráfego',
    senderEmployeeNumber: 'OPE-001',
    senderAvatarInitials: 'PB',
    channel: 'geral',
    content: '📢 COMUNICADO OPERACIONAL: Obras na EN100 na zona de Porto Amboim. Previsão de atraso de 40 min para as composições com destino a Benguela. Mantenham telemetria ligada.',
    priority: 'informativo',
    readBy: ['emp-ope-01'],
    createdAt: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
  },
  {
    id: 'msg-seed-6',
    senderId: 'emp-mec-01',
    senderName: 'Carlos Pires',
    senderRole: 'chefe_oficina',
    senderRoleTitle: 'Chefe de Oficina CMMS',
    senderDepartment: 'Oficina & Manutenção Pesados',
    senderEmployeeNumber: 'MEC-001',
    senderAvatarInitials: 'CP',
    channel: 'oficina',
    content: '🔧 Fossa 1 e Fossa 2 liberadas na Baía de Viana. Recebemos novo lote de pastilhas de travão originais Scania e filtros Donaldson. Prioridade hoje: revisão de 60.000 km dos cavalos 42-TX-89 e LD-45-88-HX.',
    priority: 'normal',
    readBy: ['emp-mec-01'],
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
  },
  {
    id: 'msg-seed-7',
    senderId: 'emp-mot-01',
    senderName: 'António Kiala',
    senderRole: 'motorista',
    senderRoleTitle: 'Motorista de Pesados & Internacional TIR',
    senderDepartment: 'Motoristas & Transporte',
    senderEmployeeNumber: 'MOT-001',
    senderAvatarInitials: 'AK',
    channel: 'motoristas',
    content: 'Colegas, o posto Sonangol de Viana está com fila rápida para pesados. Façam abastecimento com cartão frota e confirmem o odómetro no terminal.',
    priority: 'normal',
    readBy: ['emp-mot-01'],
    createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
  {
    id: 'msg-seed-8',
    senderId: 'emp-ope-01',
    senderName: 'Paulo Bento',
    senderRole: 'operacoes',
    senderRoleTitle: 'Coordenador de Operações & Despacho',
    senderDepartment: 'Operações & Tráfego',
    senderEmployeeNumber: 'OPE-001',
    senderAvatarInitials: 'PB',
    channel: 'operacoes',
    content: 'Despacho Luanda-Huambo concluído. Guia eletrónica emitida com assinatura digital e carimbo AGT validado.',
    priority: 'normal',
    readBy: ['emp-ope-01'],
    createdAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
  },
  {
    id: 'msg-seed-9',
    senderId: 'emp-dir-01',
    senderName: 'Eliseu Makai',
    senderRole: 'diretor_geral',
    senderRoleTitle: 'Diretor Geral & Co-Fundador',
    senderDepartment: 'Direção Geral Executiva',
    senderEmployeeNumber: 'NX-001',
    senderAvatarInitials: 'EM',
    channel: 'geral',
    content: 'Bom dia equipa! Manter foco absoluto na segurança nas descidas da serra e no cumprimento dos períodos de repouso regulamentares.',
    priority: 'informativo',
    readBy: ['emp-dir-01'],
    createdAt: new Date(Date.now() - 1000 * 60 * 10).toISOString(),
  },
];

function cleanForFirestore<T extends Record<string, any>>(obj: T): T {
  const clean: any = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        clean[key] = cleanForFirestore(value);
      } else {
        clean[key] = value;
      }
    }
  }
  return clean;
}

class MessageService {
  private messages: InternalMessage[] = [];
  private isInitialized = false;
  private unsubscribeFirestore: (() => void) | null = null;
  private listeners: ((messages: InternalMessage[]) => void)[] = [];
  private pollIntervalId: any = null;
  private firestoreConnected = false;
  private lastServerSyncAt = 0;

  constructor() {
    this.init();
  }

  private init() {
    if (this.isInitialized) return;
    this.isInitialized = true;

    // 1. Carregar do localStorage
    try {
      const stored = localStorage.getItem(MESSAGES_STORAGE_KEY);
      if (stored) {
        this.messages = JSON.parse(stored);
      } else {
        this.messages = [...INITIAL_MESSAGES];
        this.saveLocal();
      }
    } catch {
      this.messages = [...INITIAL_MESSAGES];
    }

    // 2. Ouvir eventos locais de outras abas
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === MESSAGES_STORAGE_KEY && e.newValue) {
          try {
            this.messages = JSON.parse(e.newValue);
            this.notifyListeners();
          } catch {
            // ignore
          }
        }
      });
    }

    // 3. Conectar ao Firestore em tempo real após autenticação Google
    onAuthenticatedCloudSync(() => this.connectFirestore());

    // 4. Iniciar sincronização com o servidor (contingência para redes móveis e múltiplos dispositivos)
    this.startServerSync();
  }

  private mergeMessages(incoming: InternalMessage[]) {
    if (!incoming || incoming.length === 0) return;

    let hasNewOrUpdated = false;
    const msgMap = new Map<string, InternalMessage>();
    this.messages.forEach((m) => msgMap.set(m.id, m));

    for (const msg of incoming) {
      const existing = msgMap.get(msg.id);
      if (!existing) {
        msgMap.set(msg.id, msg);
        hasNewOrUpdated = true;
      } else {
        // Verificar se houve atualização de leituras
        const existingRead = new Set(existing.readBy || []);
        const incomingRead = msg.readBy || [];
        const hasNewRead = incomingRead.some((r) => !existingRead.has(r));
        if (hasNewRead) {
          const mergedRead = Array.from(new Set([...existingRead, ...incomingRead]));
          msgMap.set(msg.id, { ...existing, ...msg, readBy: mergedRead });
          hasNewOrUpdated = true;
        }
      }
    }

    if (hasNewOrUpdated) {
      const merged = Array.from(msgMap.values()).sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      this.messages = merged;
      this.saveLocal();
      this.notifyListeners();
    }
  }

  private startServerSync() {
    if (typeof window === 'undefined') return;

    const syncWithServer = async (force = false) => {
      const now = Date.now();
      // Quando Firestore realtime está ativo, faz apenas reconciliação suave a cada 60s;
      // em modo contingência offline do Firestore, sincroniza a cada 15s.
      const minIntervalMs = this.firestoreConnected ? 60_000 : 15_000;
      if (!force && now - this.lastServerSyncAt < minIntervalMs) return;
      this.lastServerSyncAt = now;

      try {
        const res = await fetch('/api/messages');
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.messages)) {
            this.mergeMessages(data.messages);
          }
        }
      } catch {
        // modo offline tolerante
      }
    };

    // Sincronização inicial de saída com armazenamento persistente em disco do servidor
    fetch('/api/messages/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: this.messages }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success && Array.isArray(data.messages)) {
          this.mergeMessages(data.messages);
        }
      })
      .catch(() => {});

    syncWithServer(true);
    if (!this.pollIntervalId) {
      this.pollIntervalId = setInterval(() => syncWithServer(false), 15_000);
    }
  }

  private connectFirestore() {
    if (!auth.currentUser) return;
    if (this.unsubscribeFirestore) {
      this.unsubscribeFirestore();
      this.unsubscribeFirestore = null;
    }
    try {
      const msgsCol = collection(dbFirestore, 'messages');
      const q = query(msgsCol, orderBy('createdAt', 'asc'), limit(300));

      this.unsubscribeFirestore = onSnapshot(
        q,
        (snapshot) => {
          this.firestoreConnected = true;
          if (!snapshot.empty) {
            const firestoreMsgs: InternalMessage[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data() as InternalMessage;
              firestoreMsgs.push({
                ...data,
                id: docSnap.id,
              });
            });

            this.mergeMessages(firestoreMsgs);
          }
        },
        (error) => {
          this.firestoreConnected = false;
          // Fallback gracioso caso Firestore esteja temporariamente inacessível
          console.warn('Firestore messages stream notice:', error.message);
        }
      );
    } catch (err: any) {
      this.firestoreConnected = false;
      console.warn('Firestore messages init error:', err?.message);
    }
  }

  private saveLocal() {
    try {
      localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(this.messages));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(MESSAGES_EVENT, { detail: this.messages }));
      }
    } catch (e) {
      console.error('Falha ao guardar mensagens locais:', e);
    }
  }

  private notifyListeners() {
    const copy = [...this.messages];
    this.listeners.forEach((l) => l(copy));
  }

  public subscribe(listener: (messages: InternalMessage[]) => void): () => void {
    this.listeners.push(listener);
    listener([...this.messages]);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  public getAllMessages(): InternalMessage[] {
    return [...this.messages];
  }

  /**
   * Envia uma nova mensagem direta ou de canal
   */
  public async sendMessage(params: {
    senderId: string;
    senderName: string;
    senderRole: UserRole;
    senderRoleTitle: string;
    senderDepartment: string;
    senderEmployeeNumber?: string;
    senderAvatarInitials?: string;
    recipientId?: string;
    recipientName?: string;
    recipientEmployeeNumber?: string;
    channel?: string;
    content: string;
    priority?: 'normal' | 'urgente' | 'informativo';
    contextRef?: {
      type: 'veiculo' | 'ordem_trabalho' | 'viagem' | 'rh';
      id: string;
      label: string;
    };
  }): Promise<InternalMessage> {
    if (!params.content.trim()) {
      throw new Error('O conteúdo da mensagem não pode estar vazio.');
    }

    const newMessage: InternalMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      senderId: params.senderId,
      senderName: params.senderName,
      senderRole: params.senderRole,
      senderRoleTitle: params.senderRoleTitle,
      senderDepartment: params.senderDepartment,
      senderEmployeeNumber: params.senderEmployeeNumber,
      senderAvatarInitials: params.senderAvatarInitials || params.senderName.substring(0, 2).toUpperCase(),
      recipientId: params.recipientId,
      recipientName: params.recipientName,
      recipientEmployeeNumber: params.recipientEmployeeNumber,
      channel: params.channel,
      content: params.content.trim(),
      priority: params.priority || 'normal',
      contextRef: params.contextRef,
      readBy: [params.senderId],
      createdAt: new Date().toISOString(),
    };

    // 1. Gravação local imediata (Zero latência de interface)
    this.messages = [...this.messages, newMessage];
    this.saveLocal();
    this.notifyListeners();
    this.playAudioNotification(true);

    // 2. Gravação assíncrona no Firestore (limpa de valores undefined)
    try {
      const sanitized = cleanForFirestore(newMessage);
      const docRef = doc(dbFirestore, 'messages', newMessage.id);
      await setDoc(docRef, sanitized);
    } catch (err: any) {
      console.warn('Gravação assíncrona Firestore pendente/offline:', err?.message);
    }

    // 3. Gravação redundante no servidor Express (sincronização cross-device instantânea)
    try {
      await fetch('/api/messages/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: newMessage }),
      });
    } catch {
      // non-blocking
    }

    return newMessage;
  }

  /**
   * Marca mensagens como lidas por um utilizador específico
   */
  public async markAsRead(messageIds: string[], userId: string): Promise<void> {
    if (!userId || messageIds.length === 0) return;

    let changed = false;
    this.messages = this.messages.map((m) => {
      if (messageIds.includes(m.id)) {
        const readBy = m.readBy || [];
        if (!readBy.includes(userId)) {
          changed = true;
          return { ...m, readBy: [...readBy, userId] };
        }
      }
      return m;
    });

    if (changed) {
      this.saveLocal();
      this.notifyListeners();

      // Atualizar no Firestore
      for (const id of messageIds) {
        try {
          const docRef = doc(dbFirestore, 'messages', id);
          const target = this.messages.find((m) => m.id === id);
          if (target) {
            await setDoc(docRef, { readBy: target.readBy }, { merge: true });
          }
        } catch {
          // non-blocking
        }
      }

      // Atualizar no Servidor
      try {
        await fetch('/api/messages/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messageIds, userId }),
        });
      } catch {
        // non-blocking
      }
    }
  }

  /**
   * Devolve o número de mensagens por ler para o utilizador atual
   */
  public getUnreadCount(userId: string | undefined): number {
    if (!userId) return 0;
    return this.messages.filter((m) => {
      // É para o utilizador diretamente e não foi lida por ele
      if (m.recipientId === userId && (!m.readBy || !m.readBy.includes(userId))) {
        return true;
      }
      // Ou é de um canal público e não foi enviada por ele nem lida por ele
      if (m.channel && m.senderId !== userId && (!m.readBy || !m.readBy.includes(userId))) {
        return true;
      }
      return false;
    }).length;
  }

  /**
   * Notificação sonora sutil sintetizada via Web Audio API (sem assets externos)
   */
  public playAudioNotification(isSent = false) {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      if (isSent) {
        // Tom suave de envio (600Hz -> 900Hz)
        osc.frequency.setValueAtTime(600, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(900, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.04, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      } else {
        // Tom de receção (800Hz -> 520Hz)
        osc.frequency.setValueAtTime(800, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      }

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + (isSent ? 0.16 : 0.26));
    } catch {
      // Audio autoplay policy or silent mode
    }
  }
}

export const messageService = new MessageService();
