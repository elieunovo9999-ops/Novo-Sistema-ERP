import React, { useState } from 'react';
import {
  AlertTriangle,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Clock,
  MapPin,
  Truck,
  ArrowRight,
  Send,
  HelpCircle,
} from 'lucide-react';
import { IncidentRecord, Vehicle } from '../../types';
import { incidentService } from '../../services/incidentService';

interface OcorrenciasStationProps {
  incidents: IncidentRecord[];
  vehicles: Vehicle[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

export const OcorrenciasStation: React.FC<OcorrenciasStationProps> = ({
  incidents,
  vehicles,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  const [selectedIncident, setSelectedIncident] = useState<IncidentRecord | null>(incidents[0] || null);
  const [resolving, setResolving] = useState(false);

  const activeIncidents = incidents.filter((i) => i.status !== 'RESOLVIDO');
  const resolvedIncidents = incidents.filter((i) => i.status === 'RESOLVIDO');

  const handleEscalateToCore = async (incidentId: string) => {
    try {
      await incidentService.escalateToCore(incidentId);
      onRefresh();
      showToast(`Incidente ${incidentId} encaminhado para o Core com plano da IA Mestre anexado!`);
    } catch (err: any) {
      showToast(`Erro ao encaminhar para o Core: ${err.message}`);
    }
  };

  const handleResolveDirect = async (incidentId: string) => {
    setResolving(true);
    try {
      const updated = await incidentService.resolveIncident(
        incidentId,
        'Resolução operacional direta executada pelo despacho conforme recomendação da IA Mestre.'
      );
      onRefresh();
      setSelectedIncident(updated);
      showToast(`Incidente ${incidentId} marcado como RESOLVIDO!`);
    } catch (err: any) {
      showToast(`Erro ao resolver incidente: ${err.message}`);
    } finally {
      setResolving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Station Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E63946]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#E63946]">
                Módulo 14 · Cluster Inteligência &amp; Governação
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">Ocorrências &amp; IA Mestre — Sala de Gestão de Crise</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Receção de alertas críticos, motor cognitivo com plano de contingência e escalamento soberano para o Core.
            </p>
          </div>
        </div>

        {/* Incident Queue and AI Master Resolution View */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Incident List */}
          <div className="lg:col-span-6 space-y-3 font-mono text-xs">
            <div className="flex justify-between items-center text-slate-400">
              <span className="font-bold uppercase tracking-wider text-slate-200 text-[11px]">
                Fila de Ocorrências e Alertas
              </span>
              <span>{activeIncidents.length} ativas</span>
            </div>

            <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
              {incidents.map((inc) => {
                const isSelected = selectedIncident?.id === inc.id;
                const veh = vehicles.find((v) => v.id === inc.vehicleId);

                return (
                  <div
                    key={inc.id}
                    onClick={() => setSelectedIncident(inc)}
                    className={`rounded-xl border p-4 cursor-pointer transition ${
                      isSelected
                        ? 'border-rose-500/80 bg-[#182430] shadow-md shadow-rose-950/30'
                        : 'border-[#26333F] bg-[#131C24] hover:bg-[#182430]/60'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-2">
                          <strong className="text-white text-sm font-sans">{inc.type.replace('_', ' ')}</strong>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              inc.severity === 'CRITICA'
                                ? 'bg-rose-500/20 text-rose-400'
                                : inc.severity === 'MEDIA'
                                ? 'bg-amber-500/20 text-amber-400'
                                : 'bg-sky-500/20 text-sky-400'
                            }`}
                          >
                            {inc.severity}
                          </span>
                        </div>
                        <span className="text-slate-300 font-sans block mt-1">{inc.description}</span>
                        <span className="text-slate-500 text-[11px] block mt-0.5">
                          Local: {inc.location} • Viatura: {veh?.plate || inc.vehicleId}
                        </span>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          inc.status === 'RESOLVIDO'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : inc.status === 'AGUARDANDO_DIRETOR'
                            ? 'bg-purple-500/20 text-purple-300 animate-pulse'
                            : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {inc.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* AI Master Contingency Plan Box */}
          <div className="lg:col-span-6 space-y-4">
            {selectedIncident ? (
              <div className="rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-4 font-sans text-xs">
                <div className="border-b border-[#26333F] pb-3 flex justify-between items-start">
                  <div>
                    <span className="text-slate-400 font-mono text-[11px]">Incidente em Análise</span>
                    <h3 className="text-base font-bold text-white">{selectedIncident.type.replace('_', ' ')}</h3>
                    <span className="text-xs text-slate-300 font-mono">
                      {selectedIncident.location} · {selectedIncident.timestamp.replace('T', ' ').slice(0, 16)}
                    </span>
                  </div>

                  <span
                    className={`rounded px-2.5 py-1 text-xs font-bold font-mono ${
                      selectedIncident.severity === 'CRITICA'
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-amber-500/20 text-amber-400'
                    }`}
                  >
                    Severidade {selectedIncident.severity}
                  </span>
                </div>

                {/* AI Master Engine Recommendation */}
                <div className="rounded-xl border border-purple-500/40 bg-purple-950/20 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-purple-300 font-bold text-xs uppercase tracking-wider">
                    <Sparkles className="h-4 w-4 text-purple-400" />
                    <span>Plano de Contingência Proposto pela IA Mestre</span>
                  </div>

                  <p className="text-white text-xs leading-relaxed font-sans">
                    {selectedIncident.proposedSolution ||
                      'Analisando parâmetros de telemetria e disponibilidade de viaturas parceiras na região...'}
                  </p>

                  <div className="rounded bg-[#0B1119] p-3 border border-purple-500/30 text-[11px] font-mono text-purple-200">
                    Previsão de Impacto: Redução do atraso logístico em 70% e salvaguarda da segurança da carga.
                  </div>
                </div>

                {/* Actions */}
                <div className="space-y-2 pt-2">
                  {selectedIncident.status !== 'RESOLVIDO' ? (
                    <>
                      <button
                        onClick={() => handleEscalateToCore(selectedIncident.id)}
                        disabled={selectedIncident.status === 'AGUARDANDO_DIRETOR'}
                        className="w-full rounded-lg bg-purple-600 hover:bg-purple-500 py-2.5 font-bold text-white text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-purple-950"
                      >
                        <Send className="h-4 w-4" />
                        <span>
                          {selectedIncident.status === 'AGUARDANDO_DIRETOR'
                            ? 'Encaminhado para Ratificação do Diretor (Core)'
                            : 'Submeter Solução para Decisão Soberana do Core'}
                        </span>
                      </button>

                      <button
                        onClick={() => handleResolveDirect(selectedIncident.id)}
                        disabled={resolving}
                        className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 py-2 text-white font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{resolving ? 'A concluir...' : 'Aprovar e Executar Resolução Imediata'}</span>
                      </button>
                    </>
                  ) : (
                    <div className="rounded-lg bg-emerald-950/20 border border-emerald-500/40 p-3 text-emerald-300 text-xs text-center font-bold">
                      ✓ Incidente encerrado e arquivado com sucesso no histórico operacional.
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500 text-xs">
                Selecione uma ocorrência para inspecionar os alertas e a solução da IA Mestre.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
