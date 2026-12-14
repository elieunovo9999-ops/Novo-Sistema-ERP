/**
 * NEXXUS IncidentService & Governance Bridge
 * Incident triage, AI mitigation proposals, and Director Core sign-offs
 */

import { Incident } from '../types';
import { db } from './storage';

export class IncidentService {
  public async getIncidents(): Promise<Incident[]> {
    return db.getIncidents();
  }

  public async reportIncident(
    vehicleId: string,
    type: Incident['type'],
    severity: Incident['severity'],
    description: string,
    location: string,
    driverId?: string
  ): Promise<Incident> {
    let aiProposal = 'Investigação inicial em curso pela telemetria.';
    if (type === 'AVARIA_MECANICA') {
      aiProposal =
        'IA Mestre: Desviar viatura para oficina autorizada mais próxima num raio de 18 km. Acionar transbordo de carga se atraso exceder 2h.';
    } else if (type === 'EXCESSO_VELOCIDADE') {
      aiProposal =
        'IA Mestre: Enviar notificação sonora via App do Motorista. Reduzir score de condução em 4 pontos e alertar gestor de tráfego.';
    } else if (type === 'FADIGA_SENSOR') {
      aiProposal =
        'IA Mestre: Sugerir paragem obrigatória de 45 min na próxima estação de serviço a 6 km. Bloquear nova atribuição de carga se não houver registo de pausa.';
    }

    const incident: Incident = {
      id: `inc-${Date.now()}`,
      vehicleId,
      driverId,
      type,
      severity,
      description,
      location,
      status: 'AGUARDA_DECISAO_CORE',
      aiProposal,
      proposedSolution: aiProposal,
      timestamp: new Date().toISOString(),
    };

    await db.saveIncident(incident);
    return incident;
  }

  public async escalateToCore(incidentId: string): Promise<Incident> {
    const incidents = await db.getIncidents();
    const inc = incidents.find((i) => i.id === incidentId);
    if (!inc) throw new Error('Incidente não encontrado');

    inc.status = 'AGUARDANDO_DIRETOR';
    await db.saveIncident(inc);
    return inc;
  }

  public async approveResolution(incidentId: string): Promise<Incident> {
    return this.approveGovernanceResolution(incidentId);
  }

  public async resolveIncident(incidentId: string, notes?: string): Promise<Incident> {
    const incidents = await db.getIncidents();
    const inc = incidents.find((i) => i.id === incidentId);
    if (!inc) throw new Error('Incidente não encontrado');

    inc.status = 'RESOLVIDO';
    if (notes) {
      inc.description += ` [${notes}]`;
    }
    await db.saveIncident(inc);
    return inc;
  }

  /**
   * Governance decision (Director / Core node)
   */
  public async approveGovernanceResolution(incidentId: string): Promise<Incident> {
    const incidents = await db.getIncidents();
    const inc = incidents.find((i) => i.id === incidentId);
    if (!inc) throw new Error('Incidente não encontrado');

    inc.status = 'RESOLVIDO';
    inc.directorApproved = true;
    await db.saveIncident(inc);

    return inc;
  }
}

export const incidentService = new IncidentService();
