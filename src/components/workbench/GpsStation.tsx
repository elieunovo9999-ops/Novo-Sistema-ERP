import React, { useState, useEffect } from 'react';
import {
  Radio,
  MapPin,
  Gauge,
  Compass,
  Fuel,
  Thermometer,
  AlertTriangle,
  Play,
  Pause,
  RefreshCw,
  Truck,
} from 'lucide-react';
import { GpsTelemetryPoint, Vehicle } from '../../types';
import { gpsService } from '../../services/gpsService';
import { db } from '../../services/storage';

interface GpsStationProps {
  vehicles: Vehicle[];
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

export const GpsStation: React.FC<GpsStationProps> = ({
  vehicles,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  const [telemetry, setTelemetry] = useState<Record<string, GpsTelemetryPoint>>({});
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(vehicles[0]?.id || 'veh-01');
  const [isLiveStreaming, setIsLiveStreaming] = useState(true);

  const fetchTelemetry = async () => {
    const data = await db.getTelemetry();
    setTelemetry(data);
  };

  useEffect(() => {
    fetchTelemetry();
    const unsub = db.subscribe('telemetry', () => {
      fetchTelemetry();
    });
    return () => unsub();
  }, []);

  const currentPoint = telemetry[selectedVehicleId];
  const currentVehicle = vehicles.find((v) => v.id === selectedVehicleId);

  const handleSimulatePing = async () => {
    if (!currentPoint) return;
    const newSpeed = Math.floor(75 + Math.random() * 20);
    const newFuel = Math.max(10, currentPoint.fuelLevelPercent - 0.2);
    const updatedPoint: GpsTelemetryPoint = {
      ...currentPoint,
      speedKmh: newSpeed,
      fuelLevelPercent: Math.round(newFuel * 10) / 10,
      currentOdometerKm: currentPoint.currentOdometerKm + 3,
      timestamp: new Date().toISOString(),
    };
    await db.updateTelemetryPoint(updatedPoint);
    showToast(`Novo pacote de telemetria CAN-Bus recebido para ${currentVehicle?.plate}! (${newSpeed} km/h)`);
  };

  return (
    <div className="space-y-6">
      {/* Station Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#6FA37A]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#6FA37A]">
                Módulo 06 · Cluster Operação
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">GPS &amp; Localização — Telemetria de Frota em Tempo Real</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Receção contínua de pacotes CAN-Bus: coordenadas, velocidade, rotação, ignição e consumo instantâneo.
            </p>
          </div>
        </div>

        {/* Live Controls and Status */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="flex h-3 w-3 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>
            <span className="text-xs font-mono font-bold text-emerald-400">
              Gateway IoT Ativo (MQTT / Protocolo Teltonika FMB)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSimulatePing}
              className="rounded-lg bg-[#26333F] hover:bg-[#334455] px-3 py-1.5 text-xs text-white font-mono font-bold transition flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Forçar Ping Telemetria</span>
            </button>
            <button
              onClick={() => onNavigateModule('dashboard')}
              className="rounded-lg bg-purple-600/30 hover:bg-purple-600/40 border border-purple-500/50 px-3 py-1.5 text-xs text-purple-200 font-mono font-bold transition"
            >
              Ver no Dashboard Executivo →
            </button>
          </div>
        </div>

        {/* Vehicles Grid Selection */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
          {vehicles.map((veh) => {
            const pt = telemetry[veh.id];
            const isSelected = selectedVehicleId === veh.id;
            return (
              <div
                key={veh.id}
                onClick={() => setSelectedVehicleId(veh.id)}
                className={`rounded-xl border p-4 cursor-pointer transition ${
                  isSelected
                    ? 'border-[#6FA37A] bg-[#182430] shadow-md shadow-[#6FA37A]/10'
                    : 'border-[#26333F] bg-[#131C24] hover:bg-[#182430]/60'
                }`}
              >
                <div className="flex justify-between items-center">
                  <span className="font-bold text-white text-sm">{veh.plate}</span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      pt?.ignition === 'ON' ? 'bg-emerald-400' : 'bg-slate-500'
                    }`}
                  />
                </div>
                <div className="text-[11px] text-slate-400 font-sans mt-0.5">{veh.model}</div>

                <div className="mt-3 space-y-1 text-[11px] border-t border-[#26333F] pt-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Velocidade:</span>
                    <strong className="text-white">{pt?.speedKmh || 0} km/h</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Combustível:</span>
                    <strong className="text-amber-400">{pt?.fuelLevelPercent || veh.fuelLevelPercent}%</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Ignição:</span>
                    <span className={pt?.ignition === 'ON' ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
                      {pt?.ignition || 'OFF'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Vehicle Telemetry Console */}
      {currentPoint && currentVehicle && (
        <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-[#6FA37A]" />
                <h3 className="text-base font-bold text-white font-mono">
                  {currentVehicle.plate} — {currentVehicle.model}
                </h3>
              </div>
              <span className="text-xs text-slate-400 font-mono">
                Última transmissão: {new Date(currentPoint.timestamp).toLocaleTimeString()}
              </span>
            </div>

            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="rounded bg-slate-800 px-2.5 py-1 text-slate-300">
                Lat: {currentPoint.latitude.toFixed(4)} • Lon: {currentPoint.longitude.toFixed(4)}
              </span>
            </div>
          </div>

          {/* Gauges Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-mono text-center">
            <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4">
              <Gauge className="h-5 w-5 text-emerald-400 mx-auto mb-1" />
              <div className="text-2xl font-bold text-white">{currentPoint.speedKmh}</div>
              <div className="text-[11px] text-slate-400">Velocidade (km/h)</div>
            </div>

            <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4">
              <Fuel className="h-5 w-5 text-amber-400 mx-auto mb-1" />
              <div className="text-2xl font-bold text-white">{currentPoint.fuelLevelPercent}%</div>
              <div className="text-[11px] text-slate-400">Nível do Depósito</div>
            </div>

            <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4">
              <Thermometer className="h-5 w-5 text-sky-400 mx-auto mb-1" />
              <div className="text-2xl font-bold text-white">{currentPoint.engineTempC} °C</div>
              <div className="text-[11px] text-slate-400">Temperatura Motor</div>
            </div>

            <div className="rounded-xl border border-[#26333F] bg-[#182430] p-4">
              <Compass className="h-5 w-5 text-purple-400 mx-auto mb-1" />
              <div className="text-2xl font-bold text-white">{currentPoint.headingDeg}°</div>
              <div className="text-[11px] text-slate-400">Rumo / Direção</div>
            </div>
          </div>

          {/* Quick Module Navigation from Telemetry */}
          <div className="pt-2 border-t border-[#26333F]/60 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
            <span className="text-slate-400">Módulos Conectados ao GPS:</span>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => onNavigateModule('planeamento')}
                className="rounded bg-[#182430] hover:bg-[#26333F] text-slate-200 px-2.5 py-1 transition cursor-pointer"
              >
                04. Planeamento Rotas →
              </button>
              <button
                onClick={() => onNavigateModule('frota')}
                className="rounded bg-[#182430] hover:bg-[#26333F] text-slate-200 px-2.5 py-1 transition cursor-pointer"
              >
                07. Gestão de Frota →
              </button>
              <button
                onClick={() => onNavigateModule('manutencao')}
                className="rounded bg-[#182430] hover:bg-[#26333F] text-slate-200 px-2.5 py-1 transition cursor-pointer"
              >
                08. CMMS Manutenção →
              </button>
              <button
                onClick={() => onNavigateModule('combustivel')}
                className="rounded bg-[#182430] hover:bg-[#26333F] text-slate-200 px-2.5 py-1 transition cursor-pointer"
              >
                11. Combustível CAN-Bus →
              </button>
              <button
                onClick={() => onNavigateModule('motoristas')}
                className="rounded bg-[#182430] hover:bg-[#26333F] text-slate-200 px-2.5 py-1 transition cursor-pointer"
              >
                12. RH & Jornadas →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
