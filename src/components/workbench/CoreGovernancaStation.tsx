import React, { useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  FileCheck,
  AlertTriangle,
  Sparkles,
  Lock,
  Unlock,
  Building,
  UserCheck,
  Clock,
  Database,
} from 'lucide-react';
import { Driver, IncidentRecord, MaintenanceRecord, Vehicle } from '../../types';
import { fleetService } from '../../services/fleetService';
import { incidentService } from '../../services/incidentService';
import { driverService } from '../../services/driverService';
import { DatabasePersistenceModal } from '../modals/DatabasePersistenceModal';

interface CoreGovernancaStationProps {
  vehicles: Vehicle[];
  drivers: Driver[];
  maintenances: MaintenanceRecord[];
  incidents: IncidentRecord[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

export const CoreGovernancaStation: React.FC<CoreGovernancaStationProps> = ({
  vehicles,
  drivers,
  maintenances,
  incidents,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  // Pending items requiring sovereign approval
  const pendingBudgets = maintenances.filter((m) => m.estimatedCost > 200000 && !m.approvedByDirector);
  const pendingIncidents = incidents.filter((i) => i.status === 'AGUARDANDO_DIRETOR');
  const blockedDrivers = drivers.filter((d) => d.status === 'bloqueado_horas');

  const [acting, setActing] = useState(false);
  const [dbModalOpen, setDbModalOpen] = useState(false);

  const handleApproveBudget = async (osId: string) => {
    setActing(true);
    try {
      await fleetService.approveMaintenanceBudget(osId);
      onRefresh();
      showToast(`✓ Orçamento de OS ${osId} aprovado pelo Diretor! Trabalhos mecânicos autorizados.`);
    } catch (err: any) {
      showToast(`Erro ao aprovar orçamento: ${err.message}`);
    } finally {
      setActing(false);
    }
  };

  const handleRatifyIncident = async (incidentId: string) => {
    setActing(true);
    try {
      await incidentService.approveResolution(incidentId);
      onRefresh();
      showToast(`✓ Resolução do incidente ${incidentId} ratificada soberanamente pelo Diretor!`);
    } catch (err: any) {
      showToast(`Erro ao ratificar plano: ${err.message}`);
    } finally {
      setActing(false);
    }
  };

  const handleUnblockDriverExceptional = async (driverId: string, driverName: string) => {
    setActing(true);
    try {
      await driverService.unblockDriver(driverId);
      onRefresh();
      showToast(
        `⚠️ Desbloqueio excecional emitido para ${driverName} sob termo de responsabilidade da Direção!`
      );
    } catch (err: any) {
      showToast(`Erro ao desbloquear condutor: ${err.message}`);
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Station Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-400">
                Mesa de Despacho &amp; Alçadas
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">Consola de Alçadas &amp; Decisão Soberana</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Aprovações compulsórias do Diretor: despesas &gt; 200.000 Kz, contingências críticas e desbloqueios de exceção.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDbModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition cursor-pointer shadow-sm"
              title="Verificar persistência em nuvem de todos os módulos"
            >
              <Database className="h-3.5 w-3.5 text-emerald-400" />
              <span>Auditoria Banco de Dados</span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            </button>
            <button
              onClick={() => onNavigateModule('director-ai')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 text-purple-300 text-xs font-bold transition cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-purple-400" />
              <span>Orquestrador de IA</span>
            </button>
          </div>
        </div>

        {/* Pending Approval Queues */}
        <div className="mt-5 space-y-6">
          {/* Section 1: Maintenance Budgets > 200.000 Kz */}
          <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-400" />
                1. Orçamentos de Manutenção &gt; 200.000 Kz a Aguardar Despacho Diretor
              </h3>
              <span className="rounded bg-amber-500/20 text-amber-300 font-mono text-xs px-2.5 py-0.5 font-bold">
                {pendingBudgets.length} pendentes
              </span>
            </div>

            {pendingBudgets.length === 0 ? (
              <div className="p-4 text-center text-slate-500 text-xs font-mono">
                ✓ Nenhum orçamento de oficina pendente de aprovação soberana.
              </div>
            ) : (
              <div className="space-y-3 font-mono text-xs">
                {pendingBudgets.map((os) => {
                  const veh = vehicles.find((v) => v.id === os.vehicleId);
                  return (
                    <div
                      key={os.id}
                      className="rounded-xl border border-amber-500/40 bg-[#131C24] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <strong className="text-white text-sm">{os.id.toUpperCase()}</strong>
                          <span className="text-slate-400 font-sans">
                            Viatura: {veh ? `${veh.plate} (${veh.model})` : os.vehicleId}
                          </span>
                        </div>
                        <p className="text-slate-300 font-sans text-xs mt-1">{os.description}</p>
                        <span className="text-[11px] text-amber-400 font-bold block mt-0.5">
                          Orçamento Solicitado: {Math.round(os.estimatedCost).toLocaleString('pt-AO')} Kz (Excede limiar de autonomia)
                        </span>
                      </div>

                      <button
                        onClick={() => handleApproveBudget(os.id)}
                        disabled={acting}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-white font-sans font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2 shadow"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Aprovar Despesa Soberana</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 2: Critical Incident Plans from AI Master */}
          <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-purple-400" />
                2. Planos de Contingência da IA Mestre para Ratificação
              </h3>
              <span className="rounded bg-purple-500/20 text-purple-300 font-mono text-xs px-2.5 py-0.5 font-bold">
                {pendingIncidents.length} propostas
              </span>
            </div>

            {pendingIncidents.length === 0 ? (
              <div className="p-4 text-center text-slate-500 text-xs font-mono">
                ✓ Todos os planos de contingência de crise foram ratificados.
              </div>
            ) : (
              <div className="space-y-3 font-sans text-xs">
                {pendingIncidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="rounded-xl border border-purple-500/40 bg-[#131C24] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 font-mono">
                        <strong className="text-white text-sm">{inc.type.replace('_', ' ')}</strong>
                        <span className="rounded bg-rose-500/20 text-rose-400 px-2 py-0.5 text-[10px] font-bold">
                          {inc.severity}
                        </span>
                      </div>
                      <p className="text-slate-300 text-xs mt-1">{inc.description}</p>
                      <div className="rounded bg-[#0B1119] p-2.5 mt-2 border border-purple-500/30 text-purple-200 text-[11px]">
                        <strong>Proposta IA Mestre:</strong> {inc.proposedSolution}
                      </div>
                    </div>

                    <button
                      onClick={() => handleRatifyIncident(inc.id)}
                      disabled={acting}
                      className="rounded-lg bg-purple-600 hover:bg-purple-500 px-4 py-2 text-white font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2 shadow-lg shadow-purple-950 flex-shrink-0"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Ratificar Decisão</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 3: Exceptional Driver Unblock under Director Responsibility */}
          <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#26333F] pb-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Lock className="h-4 w-4 text-rose-400" />
                3. Condutores Bloqueados por Horas de Tacógrafo (Reg. CE 561)
              </h3>
              <span className="rounded bg-rose-500/20 text-rose-300 font-mono text-xs px-2.5 py-0.5 font-bold">
                {blockedDrivers.length} bloqueados
              </span>
            </div>

            {blockedDrivers.length === 0 ? (
              <div className="p-4 text-center text-slate-500 text-xs font-mono">
                ✓ Todos os motoristas ativos encontram-se dentro dos limites legais de condução.
              </div>
            ) : (
              <div className="space-y-3 font-sans text-xs">
                {blockedDrivers.map((drv) => (
                  <div
                    key={drv.id}
                    className="rounded-xl border border-rose-500/40 bg-[#131C24] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <strong className="text-white text-sm block">{drv.name}</strong>
                      <span className="text-slate-400 font-mono text-[11px]">
                        Condução diária acumulada: {drv.drivingHoursToday}h (Limite legal: 9.0h)
                      </span>
                    </div>

                    <button
                      onClick={() => handleUnblockDriverExceptional(drv.id, drv.name)}
                      disabled={acting}
                      className="rounded-lg bg-rose-600/30 hover:bg-rose-600/40 border border-rose-500/50 px-4 py-2 text-rose-200 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Unlock className="h-4 w-4" />
                      <span>Emitir Desbloqueio Excecional (Com Termo de Responsabilidade)</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal de Auditoria de Persistência em Banco de Dados */}
      <DatabasePersistenceModal
        isOpen={dbModalOpen}
        onClose={() => setDbModalOpen(false)}
        showToast={showToast}
      />
    </div>
  );
};
