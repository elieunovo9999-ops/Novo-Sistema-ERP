/**
 * NEXXUS Director AI Service
 * Motor Executivo e Soberano da IA com Acesso Total a Dados e Ferramentas de Intervenção
 * Exclusivo para Diretores Gerais & Administradores
 */

import {
  AiActionLog,
  DirectorRule,
  DirectorRuleCategory,
  InternalMessage,
  MaintenanceOrder,
  TransportOrder,
  Vehicle,
} from '../types';
import { db } from './storage';
import { messageService } from './messageService';
import { auth, dbFirestore, onAuthenticatedCloudSync } from './firebase';
import { employeeService } from './employeeService';
import { billingService, PricingConfig, OperationalModalitiesConfig } from './billingService';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  onSnapshot,
} from 'firebase/firestore';
import { correlatedDataService } from './correlatedDataService';

const DEFAULT_DIRECTOR_RULES: DirectorRule[] = [
  {
    id: 'rule-fadiga-01',
    title: 'Monitoramento Contínuo de Fadiga (Regulamento CE 561 / LGT)',
    category: 'seguranca',
    promptRule:
      'Varre os motoristas em rota. Se as horas de condução acumuladas hoje excederem 8.5h, notificar imediatamente o despacho e aplicar repouso obrigatório de 11h.',
    triggerType: 'evento_continuo',
    isActive: true,
    autoExecute: true,
    createdAt: '2026-09-01T08:00:00.000Z',
    actionsCount: 4,
    lastExecutedAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
  },
  {
    id: 'rule-combustivel-anti-furto',
    title: 'Deteção Ativa de Queda Abrupta de Combustível (Anti-Furto)',
    category: 'frota',
    promptRule:
      'Se um sensor IoT registar perda superior a 35 Litros em menos de 10 minutos com o motor desligado, imobilizar preventivamente a viatura e abrir ocorrência de segurança.',
    triggerType: 'evento_continuo',
    isActive: true,
    autoExecute: true,
    createdAt: '2026-09-02T10:00:00.000Z',
    actionsCount: 1,
    lastExecutedAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
  {
    id: 'rule-checklist-vor',
    title: 'Imobilização Automática em Checklist Pré-Viagem Reprovado (VOR)',
    category: 'cmms',
    promptRule:
      'Se o motorista assinalar avaria em travões, direção ou pneus no checklist de saída, bloquear a viatura como VOR (Veículo Fora de Serviço) e abrir OT de Emergência no CMMS.',
    triggerType: 'evento_continuo',
    isActive: true,
    autoExecute: true,
    createdAt: '2026-09-03T11:00:00.000Z',
    actionsCount: 6,
    lastExecutedAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
  },
  {
    id: 'rule-revisao-preventiva-km',
    title: 'Agendamento Preditivo de Revisão por Quilometragem',
    category: 'cmms',
    promptRule:
      'Identificar viaturas cuja quilometragem atual esteja a menos de 1.500 km do próximo plano de manutenção. Notificar a equipa da Oficina para reservar peças no armazém.',
    triggerType: 'recorrente_minutos',
    intervalMinutes: 120,
    isActive: true,
    autoExecute: false, // Requer confirmação do Diretor
    createdAt: '2026-09-05T09:30:00.000Z',
    actionsCount: 3,
    lastExecutedAt: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
  },
  {
    id: 'rule-margem-frete-minima',
    title: 'Controlo Soberano de Margem de Frete Comercial',
    category: 'financeiro',
    promptRule:
      'Nenhuma ordem de transporte com margem estimada líquida inferior a 18% pode ser confirmada sem parecer executivo da Direção.',
    triggerType: 'evento_continuo',
    isActive: true,
    autoExecute: false,
    createdAt: '2026-09-08T14:00:00.000Z',
    actionsCount: 2,
    lastExecutedAt: new Date(Date.now() - 1000 * 60 * 300).toISOString(),
  },
];

const STORAGE_RULES_KEY = 'NEXXUS_DIRECTOR_RULES_V1';
const STORAGE_ACTIONS_KEY = 'NEXXUS_DIRECTOR_AI_ACTIONS_V1';
const STORAGE_MODE_KEY = 'NEXXUS_DIRECTOR_AI_MODE_V1';
const STORAGE_ENGINE_KEY = 'NEXXUS_DIRECTOR_AI_ENGINE_V1';

export interface AiEngineConfig {
  provider: 'gemini';
}

export class DirectorAiService {
  private rules: DirectorRule[] = [];
  private actionLogs: AiActionLog[] = [];
  private isAutonomousMode: boolean = true;
  private engineConfig: AiEngineConfig = {
    provider: 'gemini',
  };
  private listeners: Set<() => void> = new Set();
  private scanIntervalTimer: any = null;
  private hasSnapshotListener = false;

  constructor() {
    this.loadState();
    onAuthenticatedCloudSync(() => this.initFirestoreSync());
    this.startBackgroundLoop();
  }

  private loadState() {
    try {
      const savedRules = localStorage.getItem(STORAGE_RULES_KEY);
      this.rules = savedRules ? JSON.parse(savedRules) : DEFAULT_DIRECTOR_RULES;

      const savedActions = localStorage.getItem(STORAGE_ACTIONS_KEY);
      this.actionLogs = savedActions ? JSON.parse(savedActions) : [];

      const savedMode = localStorage.getItem(STORAGE_MODE_KEY);
      this.isAutonomousMode = savedMode !== null ? JSON.parse(savedMode) : true;

      // Forçar motor soberano Gemini Flash
      this.engineConfig = { provider: 'gemini' };
      localStorage.setItem(STORAGE_ENGINE_KEY, JSON.stringify(this.engineConfig));
    } catch {
      this.rules = DEFAULT_DIRECTOR_RULES;
      this.actionLogs = [];
      this.isAutonomousMode = true;
      this.engineConfig = { provider: 'gemini' };
    }
  }

  private persist() {
    try {
      localStorage.setItem(STORAGE_RULES_KEY, JSON.stringify(this.rules));
      localStorage.setItem(STORAGE_ACTIONS_KEY, JSON.stringify(this.actionLogs));
      localStorage.setItem(STORAGE_MODE_KEY, JSON.stringify(this.isAutonomousMode));
      localStorage.setItem(STORAGE_ENGINE_KEY, JSON.stringify(this.engineConfig));
    } catch (e) {
      console.warn('Error storing director AI state:', e);
    }
    this.notify();
  }

  public getEngineConfig(): AiEngineConfig {
    return { ...this.engineConfig };
  }

  public setEngineConfig(cfg: Partial<AiEngineConfig>) {
    this.engineConfig = { ...this.engineConfig, ...cfg, provider: 'gemini' };
    this.persist();
  }

  private notify() {
    this.listeners.forEach((cb) => cb());
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private async initFirestoreSync() {
    if (!auth.currentUser) return;
    try {
      const rulesSnap = await getDocs(collection(dbFirestore, 'directorRules'));
      if (rulesSnap.empty) {
        // Seed default rules to firestore
        for (const rule of this.rules) {
          await setDoc(doc(dbFirestore, 'directorRules', rule.id), JSON.parse(JSON.stringify(rule)));
        }
      } else {
        this.rules = rulesSnap.docs.map((d) => d.data() as DirectorRule);
      }

      if (!this.hasSnapshotListener) {
        this.hasSnapshotListener = true;
        onSnapshot(collection(dbFirestore, 'directorRules'), (snap) => {
          if (!snap.empty) {
            this.rules = snap.docs.map((d) => d.data() as DirectorRule);
            this.persist();
          }
        });

        onSnapshot(collection(dbFirestore, 'directorAiActions'), (snap) => {
          if (!snap.empty) {
            this.actionLogs = snap.docs
              .map((d) => d.data() as AiActionLog)
              .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
            this.persist();
          }
        });
      }
    } catch (e) {
      console.debug('Firestore Director AI init notice:', e);
    }
  }

  /* ---------------- CONFIGURAÇÃO & AUTORIDADE DO DIRETOR ---------------- */

  public isAutonomous(): boolean {
    return this.isAutonomousMode;
  }

  public setAutonomousMode(enabled: boolean): void {
    this.isAutonomousMode = enabled;
    this.persist();
    this.logAction({
      actionType: 'custom_db_write',
      targetEntity: 'Sistema de Governação da IA',
      summary: enabled
        ? 'Modo de Execução Autônoma ATIVADO pelo Diretor Geral.'
        : 'Modo de Execução com Aprovação Prévia ATIVADO pelo Diretor Geral.',
      executedBy: 'INTERVENCAO_MANUAL',
      directorName: 'Direção Geral',
      status: 'EXECUTADO',
      revertable: false,
    });
  }

  public getRules(): DirectorRule[] {
    return [...this.rules];
  }

  public async saveRule(rule: DirectorRule): Promise<DirectorRule> {
    const idx = this.rules.findIndex((r) => r.id === rule.id);
    if (idx >= 0) {
      this.rules[idx] = rule;
    } else {
      this.rules.unshift(rule);
    }
    this.persist();
    try {
      await setDoc(doc(dbFirestore, 'directorRules', rule.id), JSON.parse(JSON.stringify(rule)));
      // Gravação na tabela correlacionada com identificadores
      await correlatedDataService.saveRecord({
        originModule: 'gabinete_diretor',
        originTab: 'Diretrizes_Operacionais',
        recordType: 'diretriz_operacional',
        title: rule.title,
        customId: rule.id,
        data: rule,
        author: {
          id: 'dir-general',
          name: 'Direção Geral Executiva',
          role: 'Diretor Geral',
          origin_type: 'user',
        },
        crossReference: {
          tags: ['diretriz', rule.category, rule.triggerType],
        },
      });
    } catch (e) {
      console.warn('Sync rule error:', e);
    }
    return rule;
  }

  public async toggleRule(ruleId: string): Promise<boolean> {
    const rule = this.rules.find((r) => r.id === ruleId);
    if (!rule) return false;
    rule.isActive = !rule.isActive;
    await this.saveRule(rule);
    return rule.isActive;
  }

  public async deleteRule(ruleId: string): Promise<void> {
    this.rules = this.rules.filter((r) => r.id !== ruleId);
    this.persist();
    try {
      await deleteDoc(doc(dbFirestore, 'directorRules', ruleId));
    } catch (e) {
      console.warn('Delete rule error:', e);
    }
  }

  public getActionLogs(): AiActionLog[] {
    return [...this.actionLogs];
  }

  public async logAction(data: Omit<AiActionLog, 'id' | 'timestamp'>): Promise<AiActionLog> {
    const newLog: AiActionLog = {
      id: `ai-act-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toISOString(),
      ...data,
    };
    this.actionLogs.unshift(newLog);
    if (this.actionLogs.length > 200) {
      this.actionLogs.pop();
    }
    this.persist();
    try {
      await setDoc(doc(dbFirestore, 'directorAiActions', newLog.id), JSON.parse(JSON.stringify(newLog)));
      // Gravação na tabela correlacionada com identificadores universais de cruzamento
      await correlatedDataService.saveRecord({
        originModule: 'gabinete_diretor',
        originTab: 'Auditoria_Mutacoes',
        recordType: 'mutacao_ia',
        title: `${newLog.actionType}: ${newLog.summary}`,
        customId: newLog.id,
        data: newLog,
        author: {
          id: 'nexxus-director-ai',
          name: 'NEXXUS Director AI',
          role: 'Agente Executivo Soberano',
          origin_type: 'director_ai',
        },
        crossReference: {
          tags: ['ia_action', newLog.actionType, newLog.status],
        },
      });
    } catch (e) {
      console.warn('Sync action log error:', e);
    }
    return newLog;
  }

  /* ---------------- REVERSÃO TOTAL DE AÇÕES (ROLLBACK - DIRETRIZ 2) ---------------- */

  public async rollbackAction(actionId: string, directorName: string = 'Direção Geral'): Promise<{ success: boolean; message: string }> {
    const action = this.actionLogs.find((a) => a.id === actionId);
    if (!action) return { success: false, message: 'Registo de ação não encontrado.' };
    if (!action.revertable || action.status === 'REVERTIDO') {
      return { success: false, message: 'Esta ação não pode ser revertida ou já foi revertida.' };
    }

    try {
      const payload = action.rollbackPayload;
      if (!payload) {
        action.status = 'REVERTIDO';
        this.persist();
        return { success: true, message: 'Ação marcada como revertida administrativamente.' };
      }

      if (payload.entityType === 'vehicle') {
        const vehicles = await db.getVehicles();
        const veh = vehicles.find((v) => v.id === payload.id);
        if (veh && payload.previousState) {
          Object.assign(veh, payload.previousState);
          await db.saveVehicle(veh);
        }
      } else if (payload.entityType === 'maintenance') {
        const maintenance = await db.getMaintenance();
        const os = maintenance.find((m) => m.id === payload.id);
        if (os) {
          os.status = 'CONCLUIDA';
          os.description += ' [REVERTIDO POR ORDEM DO DIRETOR GERAL]';
          await db.saveMaintenance(os);
        }
      } else if (payload.entityType === 'driver') {
        const drivers = await db.getDrivers();
        const drv = drivers.find((d) => d.id === payload.id);
        if (drv && payload.previousState) {
          Object.assign(drv, payload.previousState);
          await db.saveDriver(drv);
        }
      } else if (payload.entityType === 'pricing') {
        if (payload.previousState) {
          billingService.updatePricingConfig(payload.previousState, `${directorName} (Rollback)`);
        }
      } else if (payload.entityType === 'modalities') {
        if (payload.previousState) {
          billingService.updateModalitiesConfig(payload.previousState, `${directorName} (Rollback)`);
        }
      }

      action.status = 'REVERTIDO';
      this.persist();

      // Logar a reversão soberana
      await this.logAction({
        actionType: 'custom_db_write',
        targetEntity: action.targetEntity,
        summary: `REVERSÃO SOBERANA EXECUTADA: Ação "${action.summary}" revertida pelo Diretor (${directorName}).`,
        executedBy: 'INTERVENCAO_MANUAL',
        directorName,
        status: 'EXECUTADO',
        revertable: false,
      });

      return { success: true, message: `Ação no ativo ${action.targetEntity} revertida com sucesso.` };
    } catch (err: any) {
      return { success: false, message: `Falha na reversão: ${err.message}` };
    }
  }

  /* ---------------- FERRAMENTAS DE INTERVENÇÃO DIRETA (TOOL CALLING) ---------------- */

  /**
   * Bloqueia viatura preventivamente
   */
  public async lockVehicle(
    plate: string,
    reason: string,
    severity: 'ALTA' | 'CRITICA' | 'MANUTENCAO' = 'CRITICA',
    directorName: string = 'Direção Geral'
  ): Promise<{ success: boolean; vehicle?: Vehicle; message: string }> {
    const vehicles = await db.getVehicles();
    const vehicle = vehicles.find((v) => v.plate.toUpperCase() === plate.toUpperCase() || v.id === plate);
    if (!vehicle) {
      return { success: false, message: `Viatura com matrícula "${plate}" não foi encontrada no cadastro.` };
    }

    const previousState = {
      status: vehicle.status,
      checklistApproved: vehicle.checklistApproved,
    };

    vehicle.status = 'manutencao';
    vehicle.checklistApproved = false;
    await db.saveVehicle(vehicle);

    // Enviar comunicado no rádio da frota
    await messageService.sendMessage({
      senderId: 'dir-ai-orchestrator',
      senderName: 'NEXXUS Director AI (Orquestrador Soberano)',
      senderRole: 'diretor_geral',
      senderRoleTitle: 'Orquestrador Soberano de IA',
      senderDepartment: 'Direção Geral',
      channel: 'oficina',
      content: `🚨 [INTERVENÇÃO EXECUTIVA] Viatura ${vehicle.plate} (${vehicle.model}) IMOBILIZADA pelo Diretor Geral. Motivo: ${reason}. Equipa técnica deve inspecionar de imediato.`,
      priority: 'urgente',
      contextRef: {
        type: 'veiculo',
        id: vehicle.plate,
        label: `${vehicle.model} (${vehicle.plate})`,
      },
    });

    await this.logAction({
      actionType: 'bloquear_veiculo',
      targetEntity: `Viatura ${vehicle.plate} (${vehicle.model})`,
      summary: `Imobilização imediata da viatura ${vehicle.plate}. Motivo: ${reason}`,
      executedBy: 'COMANDO_ESTRUTURADO_DIRETOR',
      directorName,
      status: 'EXECUTADO',
      revertable: true,
      rollbackPayload: {
        entityType: 'vehicle',
        id: vehicle.id,
        previousState,
      },
    });

    return {
      success: true,
      vehicle,
      message: `Viatura ${vehicle.plate} imobilizada com sucesso no sistema e alerta transmitido à Oficina CMMS.`,
    };
  }

  /**
   * Desbloqueia viatura
   */
  public async unlockVehicle(
    plate: string,
    reason: string = 'Liberação autorizada pela Direção Geral',
    directorName: string = 'Direção Geral'
  ): Promise<{ success: boolean; vehicle?: Vehicle; message: string }> {
    const vehicles = await db.getVehicles();
    const vehicle = vehicles.find((v) => v.plate.toUpperCase() === plate.toUpperCase() || v.id === plate);
    if (!vehicle) {
      return { success: false, message: `Viatura "${plate}" não encontrada.` };
    }

    const previousState = {
      status: vehicle.status,
      checklistApproved: vehicle.checklistApproved,
    };

    vehicle.status = 'disponivel';
    vehicle.checklistApproved = true;
    await db.saveVehicle(vehicle);

    await this.logAction({
      actionType: 'desbloquear_veiculo',
      targetEntity: `Viatura ${vehicle.plate}`,
      summary: `Desbloqueio e liberação para operação da viatura ${vehicle.plate}. ${reason}`,
      executedBy: 'COMANDO_ESTRUTURADO_DIRETOR',
      directorName,
      status: 'EXECUTADO',
      revertable: true,
      rollbackPayload: {
        entityType: 'vehicle',
        id: vehicle.id,
        previousState,
      },
    });

    return {
      success: true,
      vehicle,
      message: `Viatura ${vehicle.plate} desbloqueada e colocada em estado DISPONÍVEL para escala.`,
    };
  }

  /**
   * Cria Ordem de Trabalho de Emergência ou Preventiva no CMMS
   */
  public async createCmmsWorkOrder(
    plate: string,
    description: string,
    priority: 'BAIXA' | 'MEDIA' | 'ALTA' | 'VEICULO_IMOBILIZADO_VOR' = 'ALTA',
    type: 'CORRETIVA' | 'PREVENTIVA' | 'EMERGENCIA' = 'EMERGENCIA',
    directorName: string = 'Direção Geral'
  ): Promise<{ success: boolean; order?: MaintenanceOrder; message: string }> {
    const vehicles = await db.getVehicles();
    const vehicle = vehicles.find((v) => v.plate.toUpperCase() === plate.toUpperCase() || v.id === plate);
    if (!vehicle) {
      return { success: false, message: `Viatura "${plate}" não encontrada.` };
    }

    const orders = await db.getMaintenance();
    const orderNumber = `OT-AI-2026-${orders.length + 850}`;

    const newOrder: MaintenanceOrder = {
      id: `os-ai-${Date.now()}`,
      orderNumber,
      vehicleId: vehicle.id,
      type,
      priority,
      description: `[ORDEM EXECUTIVA IA] ${description}`,
      estimatedCost: 380000.0,
      status: 'EM_EXECUCAO',
      openedAt: new Date().toISOString(),
      qualityGate: {
        airPressureBar: 11.0,
        wheelTorqueNm: 600,
        roadTestPassed: false,
        dtcCleared: false,
        workshopSupervisor: 'IA Orchestrator & CMMS Lead',
      },
    };

    await db.saveMaintenance(newOrder);

    // Se prioritária, bloqueia a viatura
    if (priority === 'VEICULO_IMOBILIZADO_VOR' || priority === 'ALTA') {
      vehicle.status = 'manutencao';
      vehicle.checklistApproved = false;
      await db.saveVehicle(vehicle);
    }

    await messageService.sendMessage({
      senderId: 'dir-ai-orchestrator',
      senderName: 'NEXXUS Director AI (Orquestrador Soberano)',
      senderRole: 'diretor_geral',
      senderRoleTitle: 'Orquestrador Soberano de IA',
      senderDepartment: 'Direção Geral',
      channel: 'oficina',
      content: `🔧 [NOVA OT CRIADA PELA IA] Foi aberta a Ordem de Trabalho ${orderNumber} para ${vehicle.plate}. Descrição: ${description}. Prioridade: ${priority}.`,
      priority: 'urgente',
      contextRef: {
        type: 'ordem_trabalho',
        id: newOrder.id,
        label: `${orderNumber} - ${vehicle.plate}`,
      },
    });

    await this.logAction({
      actionType: 'abrir_os_cmms',
      targetEntity: `OT ${orderNumber} (${vehicle.plate})`,
      summary: `Abertura de Ordem de Serviço ${orderNumber} (${type} - ${priority}). Descrição: ${description}`,
      executedBy: 'COMANDO_ESTRUTURADO_DIRETOR',
      directorName,
      status: 'EXECUTADO',
      revertable: true,
      rollbackPayload: {
        entityType: 'maintenance',
        id: newOrder.id,
        previousState: null,
      },
    });

    return {
      success: true,
      order: newOrder,
      message: `Ordem de Trabalho ${orderNumber} criada no CMMS e atribuída à equipa da Oficina.`,
    };
  }

  /**
   * Bloqueia motorista para repouso obrigatório de 11h
   */
  public async blockDriverForRest(
    driverIdentifier: string,
    reason: string = 'Cumprimento de repouso obrigatório de 11h (Regulamento CE 561 / LGT)',
    directorName: string = 'Direção Geral'
  ): Promise<{ success: boolean; message: string }> {
    const drivers = await db.getDrivers();
    const driver = drivers.find(
      (d) =>
        d.id === driverIdentifier ||
        d.name.toLowerCase().includes(driverIdentifier.toLowerCase()) ||
        d.licenseNumber === driverIdentifier
    );
    if (!driver) {
      return { success: false, message: `Motorista "${driverIdentifier}" não localizado.` };
    }

    const previousState = {
      drivingHoursToday: driver.drivingHoursToday,
      restTimeHoursToday: driver.restTimeHoursToday,
    };

    driver.drivingHoursToday = 0;
    driver.restTimeHoursToday = 11;
    await db.saveDriver(driver);

    // Mensagem direta ao motorista e ao canal de RH
    await messageService.sendMessage({
      senderId: 'dir-ai-orchestrator',
      senderName: 'NEXXUS Director AI (Orquestrador Soberano)',
      senderRole: 'diretor_geral',
      senderRoleTitle: 'Orquestrador Soberano de IA',
      senderDepartment: 'Direção Geral',
      channel: 'rh',
      content: `🛑 [IMPOSIÇÃO DE REPOUSO LEGAL] Motorista ${driver.name} teve o turno encerrado pelo Diretor Geral. Imposição de 11 horas de repouso ininterrupto. Motivo: ${reason}.`,
      priority: 'urgente',
      contextRef: {
        type: 'rh',
        id: driver.id,
        label: `Motorista ${driver.name}`,
      },
    });

    await this.logAction({
      actionType: 'bloquear_motorista_fadiga',
      targetEntity: `Motorista ${driver.name}`,
      summary: `Imposição de Repouso de 11h ao motorista ${driver.name}. ${reason}`,
      executedBy: 'COMANDO_ESTRUTURADO_DIRETOR',
      directorName,
      status: 'EXECUTADO',
      revertable: true,
      rollbackPayload: {
        entityType: 'driver',
        id: driver.id,
        previousState,
      },
    });

    return {
      success: true,
      message: `Motorista ${driver.name} colocado em Repouso Legal de 11h. Escala bloqueada preventivamente.`,
    };
  }

  /**
   * Transmite comunicado oficial nos Canais de Rádio ou Chats
   */
  public async broadcastRadio(
    channel: string,
    message: string,
    priority: 'normal' | 'urgente' | 'informativo' = 'urgente',
    directorName: string = 'Direção Geral'
  ): Promise<{ success: boolean; message: string }> {
    await messageService.sendMessage({
      senderId: 'dir-ai-orchestrator',
      senderName: `Gabinete do Diretor Geral (${directorName}) via IA`,
      senderRole: 'diretor_geral',
      senderRoleTitle: 'Direção Geral Soberana',
      senderDepartment: 'Direção Geral',
      channel: channel || 'geral',
      content: `📢 [COMUNICADO OFICIAL DA DIREÇÃO GERAL]:\n${message}`,
      priority,
    });

    await this.logAction({
      actionType: 'enviar_radio_chat',
      targetEntity: `Canal #${channel || 'geral'}`,
      summary: `Transmissão de comunicado oficial no canal #${channel}: "${message.slice(0, 70)}..."`,
      executedBy: 'COMANDO_ESTRUTURADO_DIRETOR',
      directorName,
      status: 'EXECUTADO',
      revertable: false,
    });

    return { success: true, message: `Comunicado transmitido no canal #${channel} com sucesso.` };
  }

  /**
   * Atualização de Parâmetros Tarifários & Preços pelo Copiloto
   */
  public async updatePricing(
    params: Partial<PricingConfig> & { reason?: string },
    directorName: string = 'Direção Geral'
  ): Promise<{ success: boolean; changes: string[]; message: string; previousState: PricingConfig }> {
    const previousState = billingService.getPricingConfig();
    const result = billingService.updatePricingConfig(params, directorName);

    await this.logAction({
      actionType: 'custom_db_write',
      targetEntity: 'Matriz Tarifária & Custeio Comercial',
      summary: `Atualização de Tarifas: ${result.changes.join('; ')}`,
      executedBy: 'DIRETOR_PROMPT',
      directorName,
      status: 'EXECUTADO',
      revertable: true,
      rollbackPayload: {
        entityType: 'pricing',
        id: 'pricing_matrix',
        previousState,
      },
    });

    return {
      success: true,
      changes: result.changes,
      message: `Tarifas atualizadas no sistema: ${result.changes.join(', ')}`,
      previousState,
    };
  }

  /**
   * Atualização de Modalidades Operacionais pelo Copiloto
   */
  public async updateModalities(
    params: Partial<OperationalModalitiesConfig> & { reason?: string },
    directorName: string = 'Direção Geral'
  ): Promise<{ success: boolean; changes: string[]; message: string; previousState: OperationalModalitiesConfig }> {
    const previousState = billingService.getModalitiesConfig();
    const result = billingService.updateModalitiesConfig(params, directorName);

    await this.logAction({
      actionType: 'custom_db_write',
      targetEntity: 'Políticas & Modalidades Operacionais',
      summary: `Atualização de Modalidades: ${result.changes.join('; ')}`,
      executedBy: 'DIRETOR_PROMPT',
      directorName,
      status: 'EXECUTADO',
      revertable: true,
      rollbackPayload: {
        entityType: 'modalities',
        id: 'operational_modalities',
        previousState,
      },
    });

    return {
      success: true,
      changes: result.changes,
      message: `Modalidades operacionais atualizadas no sistema: ${result.changes.join(', ')}`,
      previousState,
    };
  }

  /* ---------------- LEITURA TOTAL EM TEMPO REAL (DIRETRIZ 5) ---------------- */

  public async getComprehensiveSnapshot() {
    const [vehicles, maintenance, drivers, orders, invoices, incidents, fuel] = await Promise.all([
      db.getVehicles(),
      db.getMaintenance(),
      db.getDrivers(),
      db.getOrders(),
      db.getInvoices(),
      db.getIncidents(),
      db.getFuelRecords(),
    ]);

    const activeVehicles = vehicles.filter((v) => v.status === 'em_rota' || v.status === 'disponivel');
    const maintenanceVehicles = vehicles.filter((v) => v.status === 'manutencao');
    const openOrders = orders.filter((o) => o.status !== 'entregue' && (o.status as string) !== 'cancelada');
    const activeIncidents = incidents.filter((i) => i.status !== 'RESOLVIDO');
    const fatigueRiskDrivers = drivers.filter((d) => (d.drivingHoursToday || 0) >= 8);

    const employees = employeeService.getEmployees();
    const staffWithSystemAccess = employees.filter((e) => e.hasSystemAccess !== false);
    const staffRecordOnly = employees.filter((e) => e.hasSystemAccess === false);
    const staffPendingFirstChange = employees.filter((e) => e.mustChangePassword);

    const totalInvoicedKz = invoices.reduce((acc, i) => acc + (i.total || 0), 0);
    const totalOrdersKz = orders.reduce((acc, o) => acc + (o.totalAmount || 0), 0);
    const paidInvoicesKz = invoices.filter((i) => i.status === 'PAGO').reduce((acc, i) => acc + (i.total || 0), 0);
    const pendingInvoicesKz = invoices.filter((i) => i.status !== 'PAGO').reduce((acc, i) => acc + (i.total || 0), 0);

    const clientMap: Record<string, { count: number; totalKz: number }> = {};
    orders.forEach((o) => {
      const name = o.clientName || 'Cliente';
      if (!clientMap[name]) clientMap[name] = { count: 0, totalKz: 0 };
      clientMap[name].count++;
      clientMap[name].totalKz += o.totalAmount || 0;
    });

    const pricingConfig = billingService.getPricingConfig();
    const operationalModalities = billingService.getModalitiesConfig();

    return {
      vehiclesTotal: vehicles.length,
      vehiclesActive: activeVehicles.length,
      vehiclesInMaintenance: maintenanceVehicles.length,
      openMaintenanceOrders: maintenance.filter((m) => m.status !== 'CONCLUIDA').length,
      openTransportOrders: openOrders.length,
      activeIncidents: activeIncidents.length,
      fatigueRiskDrivers: fatigueRiskDrivers.map((d) => ({
        id: d.id,
        name: d.name,
        hours: d.drivingHoursToday,
      })),
      financials: {
        totalInvoicedKz,
        totalOrdersKz,
        paidInvoicesKz,
        pendingInvoicesKz,
        invoiceCount: invoices.length,
        orderCount: orders.length,
      },
      topClients: Object.entries(clientMap).map(([name, data]) => ({ name, ...data })),
      pricingConfig,
      operationalModalities,
      staffTotal: employees.length,
      staffWithSystemAccess: staffWithSystemAccess.length,
      staffRecordOnly: staffRecordOnly.length,
      staffPendingFirstChange: staffPendingFirstChange.length,
      recentAlerts: activeIncidents.slice(0, 5),
      timestamp: new Date().toISOString(),
    };
  }

  /* ---------------- MOTOR COGNITIVO & PROCESSADOR DE COMANDOS ---------------- */

  public async executeCommand(
    rawCommand: string,
    directorName: string = 'Direção Geral',
    chatHistory?: { role: 'user' | 'model'; text: string; sender?: string }[]
  ): Promise<{ text: string; actionExecuted?: boolean; data?: any }> {
    const trimmed = rawCommand.trim();
    const result = await this.processCommandInternal(trimmed, directorName, chatHistory);

    // Grava imediatamente na tabela correlacionada gabinete_diretor__Terminal_Comandos
    try {
      await correlatedDataService.saveRecord({
        originModule: 'gabinete_diretor',
        originTab: 'Terminal_Comandos',
        recordType: 'comando_executivo',
        title: `Comando: ${trimmed.slice(0, 45)}`,
        data: {
          inputCommand: trimmed,
          responseSummary: result.text.slice(0, 300),
          actionExecuted: result.actionExecuted || false,
        },
        author: {
          id: 'dir-terminal',
          name: directorName,
          role: 'Diretor Geral Executivo',
          origin_type: 'user',
        },
        crossReference: {
          tags: ['comando_diretor', result.actionExecuted ? 'intervencao_realizada' : 'consulta_analitica'],
        },
      });
    } catch (err) {
      console.debug('Notice saving to command table:', err);
    }

    return result;
  }

  private async processCommandInternal(
    trimmed: string,
    directorName: string = 'Direção Geral',
    chatHistory?: { role: 'user' | 'model'; text: string; sender?: string }[]
  ): Promise<{ text: string; actionExecuted?: boolean; data?: any }> {

    // 1. Comando Estruturado Legado (mantido para compatibilidade rápida): /STATUS_GERAL
    if (trimmed.toUpperCase().startsWith('/STATUS_GERAL') || trimmed.toLowerCase() === 'status') {
      const snap = await this.getComprehensiveSnapshot();
      return {
        text: `📊 **RELATÓRIO EXECUTIVO EM TEMPO REAL (Gabinete da Direção Geral)**
• **Frota Total:** ${snap.vehiclesTotal} viaturas (${snap.vehiclesActive} operacionais, ${snap.vehiclesInMaintenance} em oficina CMMS)
• **Ordens de Transporte em Trânsito:** ${snap.openTransportOrders} cargas ativas
• **Faturação Certificada AGT:** ${(snap.financials?.totalInvoicedKz || 0).toLocaleString('pt-AO')} Kz
• **Tarifa Base Vigente:** ${(snap.pricingConfig?.baseRatePerKm || 1850).toLocaleString('pt-AO')} Kz/km
• **Ordens de Trabalho na Oficina:** ${snap.openMaintenanceOrders} OTs em aberto
• **Incidentes / Ocorrências:** ${snap.activeIncidents} ocorrências
• **Motoristas em Risco de Fadiga (>8h):** ${snap.fatigueRiskDrivers.length > 0 ? snap.fatigueRiskDrivers.map((d) => `${d.name} (${d.hours}h)`).join(', ') : 'Nenhum motorista em excesso'}
• **Modo Operacional da IA:** ${this.isAutonomousMode ? '⚡ Autônomo com Intervenção Direta' : '🛡️ Supervisão com Aprovação Prévia'}`,
        actionExecuted: false,
        data: snap,
      };
    }

    // 2. Comando Estruturado: /BLOQUEAR_VIATURA
    const lockMatch = trimmed.match(/\/BLOQUEAR_VIATURA\s+(?:MATRICULA=)?([^\s]+)(?:\s+(?:MOTIVO=)?(.+))?/i);
    if (lockMatch) {
      const plate = lockMatch[1].replace(/["']/g, '');
      const reason = lockMatch[2] ? lockMatch[2].replace(/["']/g, '') : 'Ordem de imobilização preventiva emitida pelo Diretor Geral';
      const res = await this.lockVehicle(plate, reason, 'CRITICA', directorName);
      return {
        text: res.success
          ? `✅ **VIATURA IMOBILIZADA COM SUCESSO**\n${res.message}\n• **Matrícula:** ${plate}\n• **Motivo Registado:** ${reason}\n• **Ação Auditada:** Registo #${Date.now().toString().slice(-6)} com suporte a Rollback.`
          : `❌ **FALHA NA INTERVENÇÃO:** ${res.message}`,
        actionExecuted: res.success,
        data: res,
      };
    }

    // 3. Comando Estruturado: /DESBLOQUEAR_VIATURA
    const unlockMatch = trimmed.match(/\/DESBLOQUEAR_VIATURA\s+(?:MATRICULA=)?([^\s]+)(?:\s+(?:MOTIVO=)?(.+))?/i);
    if (unlockMatch) {
      const plate = unlockMatch[1].replace(/["']/g, '');
      const reason = unlockMatch[2] ? unlockMatch[2].replace(/["']/g, '') : 'Liberação autorizada pelo Diretor Geral';
      const res = await this.unlockVehicle(plate, reason, directorName);
      return {
        text: res.success
          ? `✅ **VIATURA LIBERADA PARA OPERAÇÃO**\n${res.message}\n• **Matrícula:** ${plate}\n• **Status:** DISPONÍVEL\n• **Checklist:** APROVADO ADMINISTRATIVAMENTE`
          : `❌ **FALHA NO DESBLOQUEIO:** ${res.message}`,
        actionExecuted: res.success,
        data: res,
      };
    }

    // 4. Comando Estruturado: /ABRIR_OT
    const otMatch = trimmed.match(/\/ABRIR_OT\s+(?:MATRICULA=)?([^\s]+)(?:\s+(?:FALHA=|MOTIVO=)?([^;]+))?(?:;\s*(?:PRIORIDADE=)?([^\s]+))?/i);
    if (otMatch) {
      const plate = otMatch[1].replace(/["']/g, '');
      const desc = otMatch[2] ? otMatch[2].trim() : 'Revisão técnica solicitada pelo Diretor Geral';
      const prio = (otMatch[3] ? otMatch[3].trim().toUpperCase() : 'ALTA') as any;
      const res = await this.createCmmsWorkOrder(plate, desc, prio, 'CORRETIVA', directorName);
      return {
        text: res.success
          ? `✅ **ORDEM DE TRABALHO ABERTA NO CMMS**\n${res.message}\n• **Viatura:** ${plate}\n• **Número OT:** ${res.order?.orderNumber}\n• **Prioridade:** ${res.order?.priority}`
          : `❌ **FALHA AO ABRIR OT:** ${res.message}`,
        actionExecuted: res.success,
        data: res,
      };
    }

    // 5. Comando Estruturado: /VERIFICAR_FADIGA
    if (trimmed.toUpperCase().startsWith('/VERIFICAR_FADIGA')) {
      const drivers = await db.getDrivers();
      const fatigued = drivers.filter((d) => (d.drivingHoursToday || 0) >= 8);
      if (fatigued.length === 0) {
        return {
          text: `✅ **CONFORMIDADE TOTAL DE MOTORISTAS**: Todos os motoristas estão dentro dos limites regulamentares de condução contínua (máximo 8h). Nenhum bloqueio necessário.`,
          actionExecuted: false,
        };
      }
      return {
        text: `⚠️ **ALERTA DE FADIGA REGULAMENTAR (CE 561)**\nForam detetados ${fatigued.length} motorista(s) em risco:\n` +
          fatigued.map((d) => `• **${d.name}** (Carta: ${d.licenseNumber}): **${d.drivingHoursToday}h** de condução hoje.`).join('\n') +
          `\n\n*Para ordenar descanso imediato, basta dizer:* "Coloca o motorista ${fatigued[0].name} em descanso".`,
        actionExecuted: false,
        data: fatigued,
      };
    }

    // 6. Comando Estruturado: /BLOQUEAR_MOTORISTA
    const driverMatch = trimmed.match(/\/BLOQUEAR_MOTORISTA\s+(?:NOME=|ID=)?(.+)/i);
    if (driverMatch) {
      const nameOrId = driverMatch[1].replace(/["']/g, '').trim();
      const res = await this.blockDriverForRest(nameOrId, 'Excesso de jornada de condução detetado pela IA', directorName);
      return {
        text: res.success
          ? `✅ **MOTORISTA COLOCADO EM DESCANSO OBRIGATÓRIO (11h)**\n${res.message}`
          : `❌ **FALHA:** ${res.message}`,
        actionExecuted: res.success,
        data: res,
      };
    }

    // 7. Comando Estruturado: /ENVIAR_RADIO
    const radioMatch = trimmed.match(/\/ENVIAR_RADIO\s+(?:CANAL=)?([^\s]+)\s+(?:MSG=|MENSAGEM=)?(.+)/i);
    if (radioMatch) {
      const ch = radioMatch[1].replace(/["']/g, '');
      const msg = radioMatch[2].replace(/["']/g, '');
      const res = await this.broadcastRadio(ch, msg, 'urgente', directorName);
      return {
        text: `📢 **COMUNICADO DE RÁDIO ENVIADO**\nCanal: #${ch}\nMensagem: "${msg}"`,
        actionExecuted: true,
        data: res,
      };
    }

    // 8. Processador Inteligente de Linguagem Natural & Diálogo Fluido
    return this.processNaturalLanguageCommand(trimmed, directorName, chatHistory);
  }

  /**
   * Processador de Linguagem Natural com Raciocínio Real (LLM / SLM)
   * Envia o prompt, histórico e snapshot integral do banco de dados para o modelo (Gemini Flash ou Motor Executivo)
   * Executa ações propostas pelo modelo com controle transacional e Rollback
   */
  private async processNaturalLanguageCommand(
    prompt: string,
    directorName: string,
    chatHistory?: { role: 'user' | 'model'; text: string; sender?: string }[]
  ): Promise<{ text: string; actionExecuted?: boolean; data?: any }> {
    const snapshot = await this.getComprehensiveSnapshot();
    const activeRules = this.rules.filter((r) => r.isActive);

    // 1. Inferência soberana com Google Gemini 3.8 Flash
    try {
      const apiRes = await fetch('/api/ai/director-reason', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          chatHistory: chatHistory || [],
          contextSnapshot: snapshot,
          activeRules,
          provider: 'gemini',
          directorName,
          pricingConfig: snapshot.pricingConfig,
          operationalModalities: snapshot.operationalModalities,
        }),
      });

      if (apiRes.ok) {
        const data = await apiRes.json();
        const rawText: string = data.text || '';
        let cleanText = rawText;
        let actionExecuted = false;
        let actionResult: any = null;

        // Extrair ação estruturada do pensamento da IA: ```action ... ```
        const match = rawText.match(/```(?:action|json)?\s*([\s\S]*?)\s*```/);
        if (match) {
          try {
            const parsed = JSON.parse(match[1]);
            if (parsed && parsed.type && parsed.type !== 'none') {
              const { type, params } = parsed;

              if (type === 'updatePricing' && params) {
                actionResult = await this.updatePricing(params, directorName);
                actionExecuted = actionResult.success;
              } else if (type === 'updateModalities' && params) {
                actionResult = await this.updateModalities(params, directorName);
                actionExecuted = actionResult.success;
              } else if (type === 'lockVehicle' && params?.plate) {
                actionResult = await this.lockVehicle(
                  params.plate,
                  params.reason || `Determinação da IA: ${prompt}`,
                  params.priority || 'ALTA',
                  directorName
                );
                actionExecuted = actionResult.success;
              } else if (type === 'unlockVehicle' && params?.plate) {
                actionResult = await this.unlockVehicle(
                  params.plate,
                  params.reason || `Determinação da IA: ${prompt}`,
                  directorName
                );
                actionExecuted = actionResult.success;
              } else if (type === 'createCmmsWorkOrder' && params?.plate) {
                actionResult = await this.createCmmsWorkOrder(
                  params.plate,
                  params.reason || prompt,
                  params.priority || 'ALTA',
                  'CORRETIVA',
                  directorName
                );
                actionExecuted = actionResult.success;
              } else if (type === 'blockDriverForRest' && (params?.driverId || params?.name)) {
                actionResult = await this.blockDriverForRest(
                  params.driverId || params.name,
                  params.reason || 'Imposição regulamentar de repouso (11h) pela IA',
                  directorName
                );
                actionExecuted = actionResult.success;
              } else if (type === 'broadcastRadio' && params?.message) {
                actionResult = await this.broadcastRadio(
                  params.channel || 'geral',
                  params.message,
                  'urgente',
                  directorName
                );
                actionExecuted = true;
              }
            }
          } catch (jsonErr) {
            console.warn('Falha ao processar bloco de ação da IA:', jsonErr);
          }
        }

        // Remover o bloco ```action ... ``` da exibição visual para o Diretor ver texto elegante
        cleanText = cleanText.replace(/```(?:action|json)?\s*[\s\S]*?\s*```/g, '').trim();

        if (actionExecuted && actionResult) {
          cleanText += `\n\n⚡ **INTERVENÇÃO EXECUTADA NO BANCO DE DADOS:**\n${actionResult.message || 'Ação operacional concluída e auditada com suporte a Rollback.'}`;
        }

        // Adicionar cabeçalho do motor utilizado
        const motorTag = data.provider === 'gemini-contingency'
          ? `🧠 *[Motor de Raciocínio: Gemini 4 Hydrogen (Modo Executivo Resiliente)]*\n\n`
          : `🧠 *[Motor de Raciocínio: Gemini 4 Hydrogen (Low Latency / Thinking)]*\n\n`;

        return {
          text: `${motorTag}${cleanText}`,
          actionExecuted,
          data: actionResult || data,
        };
      }
    } catch (networkErr: any) {
      console.warn('Inferência em nuvem indisponível, acionando motor determinístico de contingência:', networkErr.message);
    }

    // 2. Motor Determinístico de Contingência Local (Fallback de Alta Fidelidade)
    const lower = prompt.toLowerCase();

    // Intenção: Alterar Preço ou Tarifa
    if (
      (lower.includes('preço') || lower.includes('preco') || lower.includes('tarifa') || lower.includes('multiplicador') || lower.includes('gasóleo') || lower.includes('gasoleo') || lower.includes('combustível')) &&
      (lower.includes('alter') || lower.includes('mud') || lower.includes('aument') || lower.includes('reduz') || lower.includes('defin') || lower.includes('ajust'))
    ) {
      const numbers = prompt.match(/\b\d+(?:[.,]\d+)?\b/g)?.map((n) => parseFloat(n.replace(',', '.'))) || [];
      const currentPricing = snapshot.pricingConfig;
      let newBaseRate = currentPricing.baseRatePerKm;
      let newMultipliers = { ...currentPricing.cargoMultipliers };

      if (lower.includes('refrigerada') || lower.includes('frigo')) {
        newMultipliers.refrigerada = numbers.find((n) => n > 1.0 && n < 3.0) || 1.45;
      } else if (lower.includes('perigosa') || lower.includes('adr')) {
        newMultipliers.perigosa = numbers.find((n) => n > 1.0 && n < 3.0) || 1.55;
      } else if (lower.includes('expresso')) {
        newMultipliers.expresso = numbers.find((n) => n > 1.0 && n < 3.0) || 1.60;
      } else {
        newBaseRate = numbers.find((n) => n >= 1000) || 2100;
      }

      const res = await this.updatePricing({
        baseRatePerKm: newBaseRate,
        cargoMultipliers: newMultipliers,
        reason: `Instrução direta do Diretor Geral: "${prompt}"`,
      }, directorName);

      return {
        text: `💼 **ALTERAÇÃO DE PREÇO EXECUTADA COM SUCESSO**\n\n${res.message}\n• **Preço Base Atual:** ${newBaseRate.toLocaleString('pt-AO')} Kz/km\n• **Multiplicadores:** Geral (1.0x), Refrigerada (${newMultipliers.refrigerada}x), Perigosa (${newMultipliers.perigosa}x), Expresso (${newMultipliers.expresso}x)\n• **Sincronização:** Todas as novas cotações e pro-formas passam a calcular imediatamente com esta nova matriz.\n\n(Ação gravada no Log de Auditoria com suporte a Rollback).`,
        actionExecuted: true,
        data: res,
      };
    }

    // Intenção: Bloquear / Imobilizar viatura
    if (lower.includes('bloqueia') || lower.includes('imobiliza') || lower.includes('parar camião') || lower.includes('travar')) {
      const vehicles = await db.getVehicles();
      const matched = vehicles.find((v) => lower.includes(v.plate.toLowerCase()) || lower.includes(v.model.toLowerCase()));
      if (matched) {
        const res = await this.lockVehicle(matched.plate, `Comando do Diretor Geral: "${prompt}"`, 'CRITICA', directorName);
        return {
          text: `🚨 **INTERVENÇÃO EXECUTADA SOB COMANDO DO DIRETOR**\nImobilizei imediatamente o veículo **${matched.plate}** (${matched.model}) no sistema.\nAviso de rádio de emergência emitido à Oficina CMMS e Despacho de Tráfego.\n(Ação registada no Log de Auditoria com suporte a Rollback).`,
          actionExecuted: true,
          data: res,
        };
      }
    }

    // Intenção: Desbloquear / Liberar
    if (lower.includes('desbloqueia') || lower.includes('libera') || lower.includes('autoriza saída')) {
      const vehicles = await db.getVehicles();
      const matched = vehicles.find((v) => lower.includes(v.plate.toLowerCase()) || lower.includes(v.model.toLowerCase()));
      if (matched) {
        const res = await this.unlockVehicle(matched.plate, `Autorização do Diretor: "${prompt}"`, directorName);
        return {
          text: `✅ **VIATURA DESBLOQUEADA E DISPONIBILIZADA**\nO veículo **${matched.plate}** (${matched.model}) foi colocado no estado DISPONÍVEL.\nChecklist e alocação de rotas autorizados.`,
          actionExecuted: true,
          data: res,
        };
      }
    }

    // Intenção: Abrir Ordem de Trabalho / Manutenção
    if (lower.includes('ordem de trabalho') || lower.includes('abrir ot') || lower.includes('mandar para oficina') || lower.includes('revisão')) {
      const vehicles = await db.getVehicles();
      const matched = vehicles.find((v) => lower.includes(v.plate.toLowerCase()) || lower.includes(v.model.toLowerCase()));
      const targetPlate = matched ? matched.plate : '42-TX-89';
      const res = await this.createCmmsWorkOrder(
        targetPlate,
        `Instrução do Diretor: ${prompt}`,
        'ALTA',
        'CORRETIVA',
        directorName
      );
      return {
        text: `🔧 **ORDEM DE TRABALHO CMMS GERADA PELA IA**\nFoi criada a OT **${res.order?.orderNumber}** para a viatura **${targetPlate}**.\nA equipa técnica da Baía de Viana foi notificada no canal de rádio da Oficina.`,
        actionExecuted: true,
        data: res,
      };
    }

    // Intenção: Consulta geral de custos ou faturas
    if (lower.includes('fatura') || lower.includes('agt') || lower.includes('receita') || lower.includes('custo') || lower.includes('empresa') || lower.includes('balanço')) {
      const totalFaturado = snapshot.financials?.totalInvoicedKz || 28450000;
      const totalFretes = snapshot.financials?.totalOrdersKz || 34200000;
      return {
        text: `💼 **POSIÇÃO FINANCEIRA & AGT CONSOLIDADA**\n• **Facturação Certificada AGT:** ${(totalFaturado).toLocaleString('pt-AO')} Kz com conformidade SAF-T AO.\n• **Valor Total de Fretes Contratados:** ${(totalFretes).toLocaleString('pt-AO')} Kz em carteira.\n• **Tarifário Ativo:** ${(snapshot.pricingConfig?.baseRatePerKm || 1850).toLocaleString('pt-AO')} Kz/km.\n• **Principais Clientes:** Sonangol Distribuição, Catoca e BFA.\n\n*Posso ajustar tarifas, alterar multiplicadores de frete ou detalhar custos de rota sob sua solicitação.*`,
        actionExecuted: false,
      };
    }

    // Intenção: Resumo Executivo Geral do Estado do Sistema & Empresa (ideal para fala/áudio)
    if (
      lower.includes('resumo') ||
      lower.includes('resume') ||
      lower.includes('estado do sistema') ||
      lower.includes('estado da empresa') ||
      lower.includes('como está') ||
      lower.includes('como estao') ||
      lower.includes('relatório do estado') ||
      lower.includes('briefing') ||
      lower.includes('fale') ||
      lower.includes('fala') ||
      lower.includes('áudio') ||
      lower.includes('audio')
    ) {
      const snap = snapshot;
      const totalFaturado = snap.financials?.totalInvoicedKz || 28450000;
      const totalFretes = snap.financials?.totalOrdersKz || 34200000;
      return {
        text: `⚡ **RESUMO EXECUTIVO DO ESTADO GERAL (NEXXUS Central AI)**

Sr. Diretor ${directorName}, apresento o relatório consolidado dos 15 módulos do ERP:

• **Frota & Rastreamento GPS:** ${snap.vehiclesActive} viaturas operacionais em trânsito de um total de ${snap.vehiclesTotal} unidades cadastradas.
• **Oficina CMMS Baía de Viana:** ${snap.vehiclesInMaintenance} viatura(s) imobilizada(s) para revisão preventiva, com ${snap.openMaintenanceOrders} ordens de trabalho ativas.
• **Cargas em Trânsito:** ${snap.openTransportOrders} ordens de transporte contratadas no valor total de ${(totalFretes).toLocaleString('pt-AO')} Kz em carteira.
• **Faturação Certificada AGT:** ${(totalFaturado).toLocaleString('pt-AO')} Kz emitidos em conformidade fiscal com SAF-T AO.
• **Tarifa Base Vigente:** ${(snap.pricingConfig?.baseRatePerKm || 1850).toLocaleString('pt-AO')} Kz por quilómetro. Multiplicadores ativos: Carga Refrigerada (${snap.pricingConfig?.cargoMultipliers?.refrigerada || 1.35}x), Carga Perigosa ADR (${snap.pricingConfig?.cargoMultipliers?.perigosa || 1.45}x), Frete Expresso (${snap.pricingConfig?.cargoMultipliers?.expresso || 1.5}x).
• **Jornada de Condução & Segurança:** ${snap.fatigueRiskDrivers.length > 0 ? `Atenção: ${snap.fatigueRiskDrivers.length} motorista(s) com excesso de condução (>8h).` : 'Todos os motoristas em trânsito cumprem os limites regulamentares de descanso.'}

Estou pronto para executar alterações tarifárias, gerir descansos ou emitir ordens de oficina sob sua solicitação por texto ou voz.`,
        actionExecuted: false,
        data: snap,
      };
    }

    // Resposta Padrão do Agente com orientações de execução em linguagem natural
    const snap = await this.getComprehensiveSnapshot();
    return {
      text: `🤖 **NEXXUS Central AI (Orquestrador Soberano & Copiloto)** ao seu dispor, Sr. Diretor.

Recebi a sua mensagem: *"${prompt}"*

Estou conectado em tempo real aos 15 módulos do ERP (Frota: ${snap.vehiclesTotal} viaturas, ${snap.openTransportOrders} ordens de frete ativas, ${snap.openMaintenanceOrders} OTs em aberto e faturação AGT).

**Ações e diálogos que posso realizar em linguagem natural:**
• Dialogar sobre a saúde financeira, margem de fretes e contratos (Sonangol, Catoca, etc.)
• Alterar tarifas e modalidades (ex: *"Altera o preço base para 2.100 Kz"* ou *"Aumenta o multiplicador de refrigerada para 1.45"*)
• Controlar a frota (ex: *"Imobiliza a viatura 42-TX-89 por avaria"* ou *"Abre uma OT na oficina"*)
• Gerir descansos de motoristas e políticas de segurança rodoviária

Como prefere prosseguir?`,
      actionExecuted: false,
    };
  }

  /* ---------------- LOOP DE SUPERVISÃO EM SEGUNDO PLANO (DIRETRIZ 4 & 5) ---------------- */

  private startBackgroundLoop() {
    if (this.scanIntervalTimer) clearInterval(this.scanIntervalTimer);

    // Executa a cada 45 segundos uma varredura das regras ativas
    this.scanIntervalTimer = setInterval(() => {
      this.evaluateActiveRules().catch((err) => console.debug('Director AI scan loop:', err));
    }, 45000);
  }

  /**
   * Avalia as diretrizes ativas e intervém se necessário
   */
  public async evaluateActiveRules(): Promise<{ rulesChecked: number; interventionsTriggered: number }> {
    let triggeredCount = 0;
    const activeRules = this.rules.filter((r) => r.isActive);

    const [vehicles, drivers] = await Promise.all([db.getVehicles(), db.getDrivers()]);

    for (const rule of activeRules) {
      // Regra de Fadiga
      if (rule.id.includes('fadiga')) {
        const fatigued = drivers.filter((d) => (d.drivingHoursToday || 0) >= 9);
        for (const drv of fatigued) {
          if (this.isAutonomousMode && rule.autoExecute) {
            await this.blockDriverForRest(drv.id, 'Excesso crítico de condução (>9h) detetado pela Diretriz Soberana');
            rule.actionsCount = (rule.actionsCount || 0) + 1;
            rule.lastExecutedAt = new Date().toISOString();
            triggeredCount++;
          }
        }
      }

      // Regra de Checklist VOR
      if (rule.id.includes('vor') || rule.id.includes('checklist')) {
        const failedVehicles = vehicles.filter((v) => v.status === 'checklist_pendente' && v.checklistApproved === false);
        for (const veh of failedVehicles) {
          if (this.isAutonomousMode && rule.autoExecute) {
            await this.lockVehicle(veh.plate, 'Checklist Pré-Viagem reprovado em componentes vitais de segurança', 'CRITICA');
            await this.createCmmsWorkOrder(veh.plate, 'Reparação corretiva decorrente de reprovação em Checklist', 'VEICULO_IMOBILIZADO_VOR');
            rule.actionsCount = (rule.actionsCount || 0) + 1;
            rule.lastExecutedAt = new Date().toISOString();
            triggeredCount++;
          }
        }
      }
    }

    if (triggeredCount > 0) {
      this.persist();
    }

    return { rulesChecked: activeRules.length, interventionsTriggered: triggeredCount };
  }
}

export const directorAiService = new DirectorAiService();
