import React, { useState } from 'react';
import {
  Camera,
  AlertTriangle,
  EyeOff,
  Smartphone,
  ShieldAlert,
  Flame,
  Activity,
  Play,
  ArrowRight,
  TrendingDown,
} from 'lucide-react';
import { Driver, Vehicle } from '../../types';
import { incidentService } from '../../services/incidentService';
import { db } from '../../services/storage';

interface VideotelemetriaStationProps {
  vehicles: Vehicle[];
  drivers: Driver[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

export const VideotelemetriaStation: React.FC<VideotelemetriaStationProps> = ({
  vehicles,
  drivers,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  const [selectedDriverId, setSelectedDriverId] = useState(drivers[0]?.id || '');
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.id || '');
  const [simulating, setSimulating] = useState(false);

  const currentDriver = drivers.find((d) => d.id === selectedDriverId);
  const currentVehicle = vehicles.find((v) => v.id === selectedVehicleId);

  const handleSimulateAiRisk = async (
    riskType: 'FADIGA_SENSOR' | 'EXCESSO_VELOCIDADE' | 'AVARIA_MECANICA',
    desc: string,
    penaltyScore: number
  ) => {
    if (!currentDriver || !currentVehicle) return;

    setSimulating(true);
    try {
      // 1. Penalize driver safety score
      const newScore = Math.max(0, currentDriver.safetyScore - penaltyScore);
      currentDriver.safetyScore = newScore;
      await db.saveDriver(currentDriver);

      // 2. Open incident ticket in Ocorrências
      await incidentService.reportIncident(
        currentVehicle.id,
        riskType,
        penaltyScore >= 10 ? 'CRITICA' : 'MEDIA',
        `[IA Vision] ${desc} (Condutor: ${currentDriver.name}, Viatura: ${currentVehicle.plate}).`,
        'A1 km 112 (Sentido Norte)',
        currentDriver.id
      );

      onRefresh();
      showToast(
        `🚨 Deteção AI Acionada: "${desc}"! Score do motorista reduzido para ${newScore} e ocorrência criada na IA Mestre.`
      );
    } catch (err: any) {
      showToast(`Erro na simulação AI: ${err.message}`);
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Station Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#9381FF]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#9381FF]">
                Módulo 13 · Cluster Motoristas &amp; Segurança
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">Videotelemetria &amp; Segurança com Inteligência Artificial</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Câmara DMS (Driver Monitoring System) em cabine: reconhecimento neural de fadiga, distração e travagens bruscas.
            </p>
          </div>
        </div>

        {/* Camera Live Stream Cockpit Simulator */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Simulated In-Cabin Camera Screen */}
          <div className="lg:col-span-7 rounded-2xl border-2 border-[#26333F] bg-[#0A0F15] p-4 relative overflow-hidden flex flex-col justify-between min-h-[320px]">
            {/* HUD Overlay */}
            <div className="flex justify-between items-center text-[10px] font-mono text-emerald-400 border-b border-emerald-500/20 pb-2">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>AI NEURAL CAM 01 · 60 FPS • 1080p</span>
              </div>
              <span>DMS PROTOCOL: ACTIVE</span>
            </div>

            {/* Neural Bounding Box Simulated Graphic */}
            <div className="my-auto flex flex-col items-center justify-center p-6 text-center">
              <div className="relative border border-emerald-500/40 p-6 rounded-xl bg-emerald-950/10">
                <Camera className="h-12 w-12 text-emerald-400 mx-auto opacity-75 animate-pulse" />
                <div className="mt-2 text-xs font-mono text-emerald-300 font-bold">
                  {currentDriver?.name || 'Condutor'}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  Fixação Ocular: 94% • Cabeça: Alinhada • Sem Telemóvel
                </div>
                {/* Visual corners */}
                <div className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-emerald-400" />
                <div className="absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-emerald-400" />
                <div className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-emerald-400" />
                <div className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-emerald-400" />
              </div>
            </div>

            {/* Live Telemetry Bar */}
            <div className="flex justify-between items-center text-[11px] font-mono text-slate-400 border-t border-[#1D2933] pt-2">
              <span>Viatura: <strong className="text-white">{currentVehicle?.plate}</strong></span>
              <span>Força G: <strong className="text-emerald-400">+0.04g</strong></span>
              <span>Score de Segurança: <strong className="text-purple-300">{currentDriver?.safetyScore}/100</strong></span>
            </div>
          </div>

          {/* AI Risk Event Triggers (Sends to Motoristas & Ocorrências) */}
          <div className="lg:col-span-5 rounded-xl border border-[#26333F] bg-[#182430] p-5 space-y-4 font-sans text-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-[#26333F] pb-2">
                <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px] flex items-center gap-2">
                  <Activity className="h-4 w-4 text-rose-400" />
                  Simulador de Eventos de Risco AI
                </span>
                <span className="text-[10.5px] text-amber-400 font-mono font-bold">Teste em Tempo Real</span>
              </div>

              <p className="text-slate-400 text-xs mt-2 leading-relaxed">
                Ao disparar um evento, a câmara penalizará o motorista selecionado e abrirá automaticamente um incidente
                crítico com plano de contingência gerado pela <strong>IA Mestre</strong>.
              </p>

              <div className="mt-4 space-y-2.5">
                <button
                  onClick={() =>
                    handleSimulateAiRisk(
                      'FADIGA_SENSOR',
                      'Microssono Detetado: Pálpebras fechadas por mais de 2.2 segundos consecutivos',
                      15
                    )
                  }
                  disabled={simulating}
                  className="w-full rounded-lg bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/50 p-3 text-left transition flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <EyeOff className="h-4 w-4 text-rose-400 flex-shrink-0" />
                    <div>
                      <strong className="text-white block text-xs">Microssono / Fadiga Extrema</strong>
                      <span className="text-[10.5px] text-slate-400">Pálpebras &gt; 2.2s fechadas (-15 pts)</span>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-rose-400">Disparar →</span>
                </button>

                <button
                  onClick={() =>
                    handleSimulateAiRisk(
                      'FADIGA_SENSOR',
                      'Distração com Smartphone: Uso ativo do ecrã durante a condução a 85 km/h',
                      10
                    )
                  }
                  disabled={simulating}
                  className="w-full rounded-lg bg-amber-950/40 hover:bg-amber-900/50 border border-amber-500/50 p-3 text-left transition flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Smartphone className="h-4 w-4 text-amber-400 flex-shrink-0" />
                    <div>
                      <strong className="text-white block text-xs">Uso de Telemóvel ao Volante</strong>
                      <span className="text-[10.5px] text-slate-400">Distração ótica na cabine (-10 pts)</span>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-amber-400">Disparar →</span>
                </button>

                <button
                  onClick={() =>
                    handleSimulateAiRisk(
                      'EXCESSO_VELOCIDADE',
                      'Desaceleração Violenta de Emergência (-0.72g) com travagem a fundo',
                      8
                    )
                  }
                  disabled={simulating}
                  className="w-full rounded-lg bg-sky-950/40 hover:bg-sky-900/50 border border-sky-500/50 p-3 text-left transition flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Flame className="h-4 w-4 text-sky-400 flex-shrink-0" />
                    <div>
                      <strong className="text-white block text-xs">Travagem Brusca (-0.72g)</strong>
                      <span className="text-[10.5px] text-slate-400">Força G extrema e risco de capotamento (-8 pts)</span>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono font-bold text-sky-400">Disparar →</span>
                </button>
              </div>
            </div>

            <button
              onClick={() => onNavigateModule('ocorrencias')}
              className="mt-4 w-full rounded-lg border border-[#26333F] bg-[#131C24] hover:bg-[#26333F] py-2 text-slate-300 font-bold transition flex items-center justify-center gap-2 cursor-pointer font-mono"
            >
              <span>Ver Incidentes Ativos em Ocorrências →</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
