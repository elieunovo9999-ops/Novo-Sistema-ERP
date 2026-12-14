import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Compass,
  FastForward,
  Flame,
  Gauge,
  MapPin,
  Pause,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Thermometer,
  Truck,
  Zap,
} from 'lucide-react';
import { CORRIDOR_LISBOA_PORTO, CORRIDOR_PORTO_MADRID, gpsService } from '../services/gpsService';
import { GpsTelemetryPoint, TelemetryAlert, Vehicle } from '../types';
import { fleetService } from '../services/fleetService';

interface FleetGpsDashboardProps {
  onNavigateModule?: (moduleId: string) => void;
  onBackToWorkbench?: () => void;
}

export const FleetGpsDashboard: React.FC<FleetGpsDashboardProps> = ({
  onNavigateModule,
  onBackToWorkbench,
}) => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [telemetryMap, setTelemetryMap] = useState<Record<string, GpsTelemetryPoint>>({});
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('veh-01');
  const [recentAlerts, setRecentAlerts] = useState<TelemetryAlert[]>([]);
  const [liveStreamLogs, setLiveStreamLogs] = useState<string[]>([]);
  const [isSimRunning, setIsSimRunning] = useState<boolean>(true);
  const [simSpeed, setSimSpeed] = useState<number>(1.0);

  useEffect(() => {
    // Initial fetch
    fleetService.getVehicles().then(setVehicles);
    gpsService.getLatestTelemetry().then(setTelemetryMap);

    // Subscribe to live GPS telemetry ticks
    const unsubTelemetry = gpsService.subscribeToTelemetry((point) => {
      setTelemetryMap((prev) => ({
        ...prev,
        [point.vehicleId]: point,
      }));

      // Add to live log
      const time = new Date().toLocaleTimeString('pt-PT');
      const logEntry = `[${time}] ID:${point.vehicleId} | Lat:${point.latitude.toFixed(4)} Lon:${point.longitude.toFixed(4)} | ${point.speedKmh} km/h | Ignição:${point.ignition} | Tanque:${point.fuelLevelPercent.toFixed(1)}% (${point.instantConsumptionL100km} L/100km)`;
      setLiveStreamLogs((prev) => [logEntry, ...prev.slice(0, 35)]);
    });

    // Subscribe to alerts
    const unsubAlerts = gpsService.subscribeToAlerts((alert) => {
      setRecentAlerts((prev) => [alert, ...prev.slice(0, 15)]);
    });

    return () => {
      unsubTelemetry();
      unsubAlerts();
    };
  }, []);

  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];
  const selectedTelemetry = selectedVehicle ? telemetryMap[selectedVehicle.id] : undefined;

  const handleToggleSimulation = () => {
    const nextState = gpsService.toggleSimulation();
    setIsSimRunning(nextState);
  };

  const handleSpeedChange = (mult: number) => {
    gpsService.setSimulationSpeed(mult);
    setSimSpeed(mult);
  };

  const triggerAnomaly = (type: 'overspeed' | 'harsh_brake' | 'fuel_drop') => {
    if (!selectedVehicle) return;
    gpsService.triggerSimulatedAnomaly(selectedVehicle.id, type);
  };

  // Map coordinate bounds to project Iberian points onto an SVG canvas
  // Portugal & Western Spain approx: Lat 38.0 to 42.5, Lng -9.5 to -3.0
  const mapWidth = 600;
  const mapHeight = 440;
  const minLat = 38.2;
  const maxLat = 42.4;
  const minLng = -9.6;
  const maxLng = -3.2;

  const projectToMap = (lat: number, lng: number) => {
    const x = ((lng - minLng) / (maxLng - minLng)) * mapWidth;
    const y = mapHeight - ((lat - minLat) / (maxLat - minLat)) * mapHeight;
    return { x, y };
  };

  return (
    <div className="space-y-6" id="fleet-gps-dashboard">
      {/* Global Module Navigation Bar */}
      <div className="rounded-xl border border-[#222731] bg-[#12151B] p-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {onBackToWorkbench && (
            <button
              onClick={onBackToWorkbench}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 text-xs font-mono font-bold transition shadow-sm cursor-pointer"
            >
              ← Voltar à Bancada ERP
            </button>
          )}
          <span className="text-xs font-mono text-slate-400">Ir diretamente para:</span>
        </div>

        {onNavigateModule && (
          <div className="flex items-center gap-1.5 overflow-x-auto text-xs font-mono">
            {[
              { id: 'comercial', label: '02. Comercial' },
              { id: 'proforma', label: '03. Faturação' },
              { id: 'planeamento', label: '04. Planeamento' },
              { id: 'frota', label: '07. Frota' },
              { id: 'manutencao', label: '08. CMMS Manutenção' },
              { id: 'combustivel', label: '11. Combustível' },
              { id: 'motoristas', label: '12. RH & Salários' },
              { id: 'core', label: 'Core / Direção' },
            ].map((m) => (
              <button
                key={m.id}
                onClick={() => onNavigateModule(m.id)}
                className="rounded-md bg-[#161920] hover:bg-[#202530] hover:text-white text-slate-300 border border-[#222731] px-2.5 py-1 text-[11px] transition cursor-pointer whitespace-nowrap"
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top Banner & Telematics Simulation Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#222731] bg-[#12151B] p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <Radio className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white font-mono">MONITORIZAÇÃO DE FROTA &amp; TELEMETRIA GPS</h2>
              <span className="text-[10px] font-mono text-emerald-400 bg-[#12231A] px-2 py-0.5 rounded border border-emerald-500/30">
                CANbus Streaming Ativo
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              Protocolo de telemetria OBD-II / CANbus em tempo real com dados de ignição e consumo.
            </p>
          </div>
        </div>

        {/* Engine Controls */}
        <div className="flex flex-wrap items-center gap-3 font-mono">
          <button
            onClick={handleToggleSimulation}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              isSimRunning
                ? 'bg-amber-500 text-slate-950 shadow-sm hover:bg-amber-400'
                : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            {isSimRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isSimRunning ? 'PAUSAR STREAMING' : 'RETOMAR'}
          </button>

          <div className="flex items-center rounded-lg border border-[#222731] bg-[#0E1116] p-1">
            {[1.0, 2.0, 5.0].map((mult) => (
              <button
                key={mult}
                onClick={() => handleSpeedChange(mult)}
                className={`rounded px-2.5 py-1 text-xs font-mono font-medium transition cursor-pointer ${
                  simSpeed === mult
                    ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {mult}x
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-[#222731] bg-[#14171E] px-3 py-2 text-xs text-slate-300 font-mono">
            <Truck className="h-3.5 w-3.5 text-amber-400" />
            <span>{vehicles.length} Veículos Ativos</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Interactive Iberian Map + Selected Vehicle Live Telematics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Vector Telemetry Map (7 cols) */}
        <div className="rounded-xl border border-[#222731] bg-[#12151B] p-5 shadow-sm lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 font-mono">
              <MapPin className="h-4 w-4 text-amber-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Mapa Vetorial de Telemetria (Corredores em Rota)</h3>
            </div>
            <span className="text-xs font-mono text-slate-400">Luanda · Lobito · Benguela · Corredores</span>
          </div>

          {/* SVG Map Container */}
          <div className="relative w-full flex-1 min-h-[360px] rounded-lg border border-[#1E232B] bg-[#0A0D11] overflow-hidden">
            <svg
              viewBox={`0 0 ${mapWidth} ${mapHeight}`}
              className="w-full h-full"
              style={{ background: 'radial-gradient(circle at 40% 40%, #0E1722 0%, #080D14 100%)' }}
            >
              {/* Grid overlay lines */}
              {Array.from({ length: 9 }).map((_, i) => (
                <line
                  key={`gx-${i}`}
                  x1={(mapWidth / 8) * i}
                  y1={0}
                  x2={(mapWidth / 8) * i}
                  y2={mapHeight}
                  stroke="#182430"
                  strokeWidth="0.8"
                  strokeDasharray="3 3"
                />
              ))}
              {Array.from({ length: 7 }).map((_, i) => (
                <line
                  key={`gy-${i}`}
                  x1={0}
                  y1={(mapHeight / 6) * i}
                  x2={mapWidth}
                  y2={(mapHeight / 6) * i}
                  stroke="#182430"
                  strokeWidth="0.8"
                  strokeDasharray="3 3"
                />
              ))}

              {/* Corridor A: Lisboa -> Porto (A1) */}
              <polyline
                points={CORRIDOR_LISBOA_PORTO.map((wp) => {
                  const pt = projectToMap(wp.lat, wp.lng);
                  return `${pt.x},${pt.y}`;
                }).join(' ')}
                fill="none"
                stroke="#5B8FBF"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity="0.45"
              />

              {/* Corridor B: Porto -> Madrid (A4/A62) */}
              <polyline
                points={CORRIDOR_PORTO_MADRID.map((wp) => {
                  const pt = projectToMap(wp.lat, wp.lng);
                  return `${pt.x},${pt.y}`;
                }).join(' ')}
                fill="none"
                stroke="#E2711D"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity="0.45"
              />

              {/* Waypoint hubs */}
              {[...CORRIDOR_LISBOA_PORTO, ...CORRIDOR_PORTO_MADRID].map((wp, idx) => {
                const pt = projectToMap(wp.lat, wp.lng);
                return (
                  <g key={`wp-${idx}`}>
                    <circle cx={pt.x} cy={pt.y} r={2.5} fill="#4E606F" />
                    {idx % 3 === 0 && (
                      <text
                        x={pt.x + 6}
                        y={pt.y + 3}
                        fill="#8496A8"
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {wp.name.split(' ')[0]}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Live Vehicle Positions */}
              {vehicles.map((veh) => {
                const tele = telemetryMap[veh.id];
                if (!tele) return null;
                const pt = projectToMap(tele.latitude, tele.longitude);
                const isSelected = veh.id === selectedVehicleId;
                const isMoving = tele.speedKmh > 5;

                return (
                  <g
                    key={`v-pos-${veh.id}`}
                    onClick={() => setSelectedVehicleId(veh.id)}
                    className="cursor-pointer transition-all"
                  >
                    {/* Pulsing ring if in transit */}
                    {isMoving && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={16}
                        fill="none"
                        stroke={isSelected ? '#E2711D' : '#6FA37A'}
                        strokeWidth="1.5"
                        opacity="0.4"
                        className="animate-ping"
                      />
                    )}

                    {/* Vehicle background halo */}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 11 : 8}
                      fill={isSelected ? '#E2711D' : '#182430'}
                      stroke={isSelected ? '#FFFFFF' : '#6FA37A'}
                      strokeWidth={isSelected ? 2 : 1.5}
                    />

                    {/* Heading indicator tick */}
                    <line
                      x1={pt.x}
                      y1={pt.y}
                      x2={pt.x + Math.sin((tele.headingDeg * Math.PI) / 180) * 14}
                      y2={pt.y - Math.cos((tele.headingDeg * Math.PI) / 180) * 14}
                      stroke={isSelected ? '#FFFFFF' : '#6FA37A'}
                      strokeWidth="2"
                    />

                    {/* Plate Tag */}
                    <rect
                      x={pt.x - 30}
                      y={pt.y - 28}
                      width={60}
                      height={17}
                      rx={4}
                      fill="#0B1119"
                      stroke={isSelected ? '#E2711D' : '#26333F'}
                      strokeWidth="1"
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 16}
                      textAnchor="middle"
                      fill={isSelected ? '#FFAA5A' : '#E7EDF3'}
                      fontSize="9"
                      fontWeight="bold"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {veh.plate}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Floating Live Legend */}
            <div className="absolute bottom-3 left-3 rounded-lg border border-[#26333F] bg-[#0B1119]/85 px-3 py-2 text-[11px] backdrop-blur-sm text-slate-300">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#5B8FBF]"></span> Corredor Lisboa-Porto
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#E2711D]"></span> Corredor Porto-Madrid
                </span>
              </div>
            </div>
          </div>

          {/* Quick Vehicle Selector Cards */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {vehicles.map((veh) => {
              const tele = telemetryMap[veh.id];
              const isSelected = veh.id === selectedVehicleId;
              return (
                <button
                  key={veh.id}
                  onClick={() => setSelectedVehicleId(veh.id)}
                  className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition cursor-pointer ${
                    isSelected
                      ? 'border-amber-500 bg-[#1C1A14] shadow-sm ring-1 ring-amber-500/50'
                      : 'border-[#222731] bg-[#14171E] hover:border-slate-600'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-mono text-xs font-bold text-white">{veh.plate}</span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        tele?.speedKmh && tele.speedKmh > 0 ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] text-slate-400 truncate w-full">{veh.model.split(' ')[0]}</span>
                  <div className="mt-1 flex items-center justify-between w-full text-[10px] text-slate-300 font-mono">
                    <span>{tele ? `${tele.speedKmh} km/h` : '--'}</span>
                    <span>{tele ? `${tele.fuelLevelPercent.toFixed(0)}%` : '--'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Vehicle Telemetry Details & Live Gauges (5 cols) */}
        <div className="space-y-4 lg:col-span-5">
          {selectedVehicle && selectedTelemetry ? (
            <div className="rounded-xl border border-[#222731] bg-[#12151B] p-5 shadow-sm">
              <div className="flex items-start justify-between border-b border-[#1E232B] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white font-mono">{selectedVehicle.plate}</h3>
                    <span
                      className={`rounded px-2 py-0.5 text-[10.5px] font-mono font-semibold uppercase ${
                        selectedTelemetry.ignition === 'ON'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : selectedTelemetry.ignition === 'IDLE'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}
                    >
                      IGNIÇÃO: {selectedTelemetry.ignition}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{selectedVehicle.model}</p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-500 font-mono">Odómetro</span>
                  <div className="font-mono text-sm font-bold text-amber-400">
                    {selectedTelemetry.currentOdometerKm.toLocaleString('pt-PT')} km
                  </div>
                </div>
              </div>

              {/* Dynamic Gauges Grid */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                {/* Speed Card */}
                <div className="rounded-lg border border-[#222731] bg-[#151820] p-3">
                  <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
                    <span className="flex items-center gap-1">
                      <Gauge className="h-3.5 w-3.5 text-amber-400" /> Velocidade
                    </span>
                    <span className="text-[10px] text-slate-500">Máx 90 km/h</span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span
                      className={`text-2xl font-black font-mono ${
                        selectedTelemetry.speedKmh > 90
                          ? 'text-rose-400'
                          : selectedTelemetry.speedKmh > 0
                          ? 'text-emerald-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {selectedTelemetry.speedKmh}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">km/h</span>
                  </div>
                  {/* Progress bar */}
                  <div className="mt-2 h-1.5 w-full rounded-full bg-[#0B0D10] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        selectedTelemetry.speedKmh > 90 ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, (selectedTelemetry.speedKmh / 110) * 100)}%` }}
                    />
                  </div>
                </div>

                {/* Fuel Level Card */}
                <div className="rounded-lg border border-[#222731] bg-[#151820] p-3">
                  <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
                    <span className="flex items-center gap-1">
                      <Flame className="h-3.5 w-3.5 text-amber-400" /> Nível Tanque
                    </span>
                    <span className="text-[10px] text-slate-500">{selectedVehicle.tankCapacityLiters}L</span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span
                      className={`text-2xl font-black font-mono ${
                        selectedTelemetry.fuelLevelPercent < 20 ? 'text-rose-400' : 'text-amber-400'
                      }`}
                    >
                      {selectedTelemetry.fuelLevelPercent.toFixed(1)}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">%</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-[#0B0D10] overflow-hidden">
                    <div
                      className="h-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${selectedTelemetry.fuelLevelPercent}%` }}
                    />
                  </div>
                </div>

                {/* Instant Consumption */}
                <div className="rounded-lg border border-[#222731] bg-[#151820] p-3">
                  <div className="flex items-center gap-1 text-slate-400 text-xs font-mono">
                    <Activity className="h-3.5 w-3.5 text-amber-400" /> Consumo Instantâneo
                  </div>
                  <div className="mt-2 flex items-baseline gap-1">
                    <span className="text-xl font-bold font-mono text-white">
                      {selectedTelemetry.instantConsumptionL100km}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">L/100km</span>
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 block font-mono">Média frota: 31.2 L/100km</span>
                </div>

                {/* Engine Temp & Heading */}
                <div className="rounded-lg border border-[#222731] bg-[#151820] p-3">
                  <div className="flex items-center gap-1 text-slate-400 text-xs font-mono">
                    <Thermometer className="h-3.5 w-3.5 text-rose-400" /> Temp. Motor &amp; Rumo
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <div>
                      <span className="text-xl font-bold font-mono text-rose-300">
                        {selectedTelemetry.engineTempC}ºC
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-slate-400 font-mono">
                      <Compass className="h-3.5 w-3.5 text-amber-400" />
                      <span>{selectedTelemetry.headingDeg}º</span>
                    </div>
                  </div>
                  <span className="text-[10px] text-emerald-400 mt-1 block font-mono">Faixa nominal</span>
                </div>
              </div>

              {/* Live Coordinates Pill */}
              <div className="mt-4 rounded-lg border border-[#222731] bg-[#0E1116] px-3 py-2 flex items-center justify-between text-xs font-mono text-slate-300">
                <span className="text-slate-500">Coordenadas WGS84:</span>
                <span>
                  {selectedTelemetry.latitude.toFixed(4)}º N, {Math.abs(selectedTelemetry.longitude).toFixed(4)}º W
                </span>
              </div>

              {/* Simulation Anomaly Injection Buttons */}
              <div className="mt-4 pt-3 border-t border-[#1E232B]">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2 font-mono">
                  Injeção de Telemetria / Teste de Regras de Alerta
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => triggerAnomaly('overspeed')}
                    className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-2 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20 transition font-mono font-medium cursor-pointer"
                  >
                    Excesso Vel.
                  </button>
                  <button
                    onClick={() => triggerAnomaly('harsh_brake')}
                    className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-2 py-1.5 text-xs text-amber-300 hover:bg-amber-500/20 transition font-mono font-medium cursor-pointer"
                  >
                    Travagem Brusca
                  </button>
                  <button
                    onClick={() => triggerAnomaly('fuel_drop')}
                    className="rounded-lg bg-purple-500/10 border border-purple-500/30 px-2 py-1.5 text-xs text-purple-300 hover:bg-purple-500/20 transition font-mono font-medium cursor-pointer"
                  >
                    Fuga Combustível
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#222731] bg-[#12151B] p-8 text-center text-slate-400 font-mono">
              A carregar telemetria...
            </div>
          )}

          {/* Telemetry Live Feed Stream (Console Log) */}
          <div className="rounded-xl border border-[#222731] bg-[#12151B] p-4 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 font-mono">
                <Radio className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
                Stream de Telemetria em Tempo Real (Raw Packets)
              </span>
              <span className="text-[10px] text-slate-500 font-mono">2000ms heartbeat</span>
            </div>
            <div className="h-36 overflow-y-auto space-y-1 font-mono text-[11px] text-slate-400 rounded-lg bg-[#0B0D10] p-2.5 border border-[#1E232B]">
              {liveStreamLogs.length === 0 && <span className="text-slate-600">A aguardar pacotes de dados...</span>}
              {liveStreamLogs.map((log, i) => (
                <div key={i} className="leading-relaxed hover:text-white transition">
                  {log}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Telemetry Alerts Table */}
      {recentAlerts.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <ShieldAlert className="h-5 w-5 text-amber-400" />
            <h4 className="text-sm font-bold text-amber-200 font-mono">Alertas de Telemetria Recentes Detectados pelo Sistema</h4>
          </div>
          <div className="space-y-2">
            {recentAlerts.slice(0, 4).map((alt) => (
              <div
                key={alt.id}
                className="flex items-center justify-between rounded-lg border border-amber-500/20 bg-[#12151B] px-4 py-2.5 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      alt.severity === 'critical' ? 'bg-rose-500 animate-ping' : 'bg-amber-400'
                    }`}
                  />
                  <span className="font-mono font-bold text-white">{alt.plate}</span>
                  <span className="text-slate-300">{alt.message}</span>
                </div>
                <span className="font-mono text-[11px] text-slate-500">{alt.timestamp}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
