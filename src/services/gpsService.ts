/**
 * NEXXUS GpsService & Mock GPS Telemetry API Client
 * Simulates high-frequency IoT / OBD-II vehicle tracking data stream
 * (Latitude, Longitude, Speed, Ignition, Fuel Level, Consumption & Alerts)
 */

import { GpsTelemetryPoint, IgnitionStatus, TelemetryAlert } from '../types';
import { db } from './storage';

export interface RouteWaypoint {
  lat: number;
  lng: number;
  name: string;
  speedLimit: number;
}

// Realistic Portuguese / Iberian Highway Corridors
export const CORRIDOR_LISBOA_PORTO: RouteWaypoint[] = [
  { lat: 38.722, lng: -9.139, name: 'Lisboa - Parque das Nações', speedLimit: 80 },
  { lat: 38.905, lng: -9.002, name: 'Vila Franca de Xira (A1)', speedLimit: 120 },
  { lat: 39.062, lng: -8.868, name: 'Azambuja - Hub Logístico', speedLimit: 100 },
  { lat: 39.236, lng: -8.685, name: 'Santarém Nó A1/A15', speedLimit: 120 },
  { lat: 39.467, lng: -8.761, name: 'Torres Novas', speedLimit: 120 },
  { lat: 39.743, lng: -8.807, name: 'Leiria Sul (A1)', speedLimit: 100 },
  { lat: 39.923, lng: -8.675, name: 'Pombal', speedLimit: 120 },
  { lat: 40.203, lng: -8.410, name: 'Coimbra Norte', speedLimit: 100 },
  { lat: 40.640, lng: -8.653, name: 'Aveiro Sul', speedLimit: 120 },
  { lat: 40.925, lng: -8.552, name: 'Santa Maria da Feira', speedLimit: 100 },
  { lat: 41.157, lng: -8.629, name: 'Porto - VCI / Freixo', speedLimit: 80 },
  { lat: 41.235, lng: -8.620, name: 'Maia - Plataforma Logística', speedLimit: 60 },
];

export const CORRIDOR_PORTO_MADRID: RouteWaypoint[] = [
  { lat: 41.157, lng: -8.629, name: 'Porto (A4)', speedLimit: 90 },
  { lat: 41.240, lng: -8.115, name: 'Amarante', speedLimit: 100 },
  { lat: 41.300, lng: -7.744, name: 'Vila Real', speedLimit: 100 },
  { lat: 41.806, lng: -6.757, name: 'Bragança', speedLimit: 100 },
  { lat: 41.503, lng: -5.744, name: 'Zamora (A-11)', speedLimit: 120 },
  { lat: 41.652, lng: -4.724, name: 'Valladolid (A-62)', speedLimit: 120 },
  { lat: 40.965, lng: -5.664, name: 'Salamanca Nó', speedLimit: 120 },
  { lat: 40.656, lng: -4.700, name: 'Ávila', speedLimit: 120 },
  { lat: 40.416, lng: -3.703, name: 'Madrid M-40', speedLimit: 90 },
  { lat: 40.428, lng: -3.535, name: 'Coslada Centro Logístico', speedLimit: 60 },
];

interface VehicleSimState {
  vehicleId: string;
  plate: string;
  route: RouteWaypoint[];
  currentIndex: number;
  progressBetween: number; // 0 to 1
  speedKmh: number;
  ignition: IgnitionStatus;
  fuelLevelPercent: number;
  instantConsumptionL100km: number;
  engineTempC: number;
  odometerKm: number;
  paused: boolean;
}

export class GpsService {
  private activeSimulations: Map<string, VehicleSimState> = new Map();
  private intervalId: any = null;
  private simulationMultiplier: number = 1.0;
  private isRunning: boolean = true;
  private telemetrySubscribers: Set<(point: GpsTelemetryPoint) => void> = new Set();
  private alertSubscribers: Set<(alert: TelemetryAlert) => void> = new Set();

  constructor() {
    this.initSimulatedFleet();
    this.startTelemetryHeartbeat();
  }

  private initSimulatedFleet() {
    // Vehicle 1: Scania on Lisboa -> Porto route
    this.activeSimulations.set('veh-01', {
      vehicleId: 'veh-01',
      plate: '42-TX-89',
      route: CORRIDOR_LISBOA_PORTO,
      currentIndex: 5, // Near Leiria
      progressBetween: 0.35,
      speedKmh: 84,
      ignition: 'ON',
      fuelLevelPercent: 74,
      instantConsumptionL100km: 29.4,
      engineTempC: 88,
      odometerKm: 148200,
      paused: false,
    });

    // Vehicle 2: Volvo on Porto -> Madrid route
    this.activeSimulations.set('veh-02', {
      vehicleId: 'veh-02',
      plate: '78-ZM-12',
      route: CORRIDOR_PORTO_MADRID,
      currentIndex: 6, // Near Salamanca
      progressBetween: 0.6,
      speedKmh: 88,
      ignition: 'ON',
      fuelLevelPercent: 85,
      instantConsumptionL100km: 32.8,
      engineTempC: 91,
      odometerKm: 62400,
      paused: false,
    });

    // Vehicle 3: Mercedes at Depot (Lisboa)
    this.activeSimulations.set('veh-03', {
      vehicleId: 'veh-03',
      plate: '19-AB-95',
      route: [CORRIDOR_LISBOA_PORTO[0]],
      currentIndex: 0,
      progressBetween: 0,
      speedKmh: 0,
      ignition: 'OFF',
      fuelLevelPercent: 85,
      instantConsumptionL100km: 0.0,
      engineTempC: 24,
      odometerKm: 285300,
      paused: true,
    });
  }

  private startTelemetryHeartbeat() {
    if (this.intervalId) clearInterval(this.intervalId);

    // Heartbeat every 2.0 seconds (represents 1-minute telematic bursts)
    this.intervalId = setInterval(() => {
      if (!this.isRunning) return;
      this.tick();
    }, 2000);
  }

  private tick() {
    this.activeSimulations.forEach((sim) => {
      if (sim.paused || sim.route.length <= 1) return;

      const currentWp = sim.route[sim.currentIndex];
      const nextIndex = (sim.currentIndex + 1) % sim.route.length;
      const nextWp = sim.route[nextIndex];

      // Advance progress
      const step = (0.04 + Math.random() * 0.02) * this.simulationMultiplier;
      sim.progressBetween += step;

      if (sim.progressBetween >= 1) {
        sim.progressBetween = 0;
        sim.currentIndex = nextIndex;
      }

      // Interpolate coordinates
      const lat = currentWp.lat + (nextWp.lat - currentWp.lat) * sim.progressBetween;
      const lng = currentWp.lng + (nextWp.lng - currentWp.lng) * sim.progressBetween;

      // Realistic speed variation around road limit
      const targetSpeed = Math.min(90, currentWp.speedLimit * 0.85 + (Math.random() * 8 - 4));
      sim.speedKmh = Math.round(targetSpeed);

      // Instant consumption dynamics (accelerating increases consumption)
      sim.instantConsumptionL100km = Math.round((28.5 + (sim.speedKmh / 90) * 4.5 + Math.random() * 1.5) * 10) / 10;

      // Fuel level slow drop
      sim.fuelLevelPercent = Math.max(5, Math.round((sim.fuelLevelPercent - 0.04 * this.simulationMultiplier) * 10) / 10);

      // Slight odometer increase (~0.3 km per tick)
      sim.odometerKm = Math.round(sim.odometerKm + 0.3 * this.simulationMultiplier);

      // Engine temperature stability
      sim.engineTempC = Math.round(87 + Math.random() * 3);

      // Heading calculation (bearing)
      const dy = nextWp.lat - currentWp.lat;
      const dx = Math.cos((Math.PI / 180) * currentWp.lat) * (nextWp.lng - currentWp.lng);
      let angle = (Math.atan2(dx, dy) * 180) / Math.PI;
      if (angle < 0) angle += 360;
      const headingDeg = Math.round(angle);

      // Check alert conditions (e.g. overspeed)
      let activeAlert: string | undefined = undefined;
      if (sim.speedKmh > 92) {
        activeAlert = `Excesso de velocidade: ${sim.speedKmh} km/h (limite 80)`;
        this.emitAlert({
          id: `alt-${Date.now()}-${sim.vehicleId}`,
          vehicleId: sim.vehicleId,
          plate: sim.plate,
          severity: 'warning',
          title: 'Excesso de Velocidade',
          message: `${sim.plate} detetado a ${sim.speedKmh} km/h em ${currentWp.name}.`,
          timestamp: new Date().toLocaleTimeString('pt-PT'),
          lat,
          lng,
        });
      }

      const point: GpsTelemetryPoint = {
        vehicleId: sim.vehicleId,
        timestamp: new Date().toISOString(),
        latitude: Math.round(lat * 10000) / 10000,
        longitude: Math.round(lng * 10000) / 10000,
        speedKmh: sim.speedKmh,
        headingDeg,
        ignition: sim.ignition,
        fuelLevelPercent: sim.fuelLevelPercent,
        instantConsumptionL100km: sim.instantConsumptionL100km,
        engineTempC: sim.engineTempC,
        currentOdometerKm: sim.odometerKm,
        activeAlert,
      };

      // Save to database cache
      db.updateTelemetryPoint(point);

      // Broadcast to live UI subscribers
      this.telemetrySubscribers.forEach((cb) => cb(point));
    });
  }

  private emitAlert(alert: TelemetryAlert) {
    db.addTelemetryAlert(alert);
    this.alertSubscribers.forEach((cb) => cb(alert));
  }

  /* ---------------- PUBLIC API FOR UI ---------------- */

  public subscribeToTelemetry(callback: (point: GpsTelemetryPoint) => void): () => void {
    this.telemetrySubscribers.add(callback);
    return () => this.telemetrySubscribers.delete(callback);
  }

  public subscribeToAlerts(callback: (alert: TelemetryAlert) => void): () => void {
    this.alertSubscribers.add(callback);
    return () => this.alertSubscribers.delete(callback);
  }

  public setSimulationSpeed(multiplier: number) {
    this.simulationMultiplier = Math.max(0.5, Math.min(10.0, multiplier));
  }

  public getSimulationSpeed(): number {
    return this.simulationMultiplier;
  }

  public toggleSimulation(running?: boolean) {
    this.isRunning = running !== undefined ? running : !this.isRunning;
    return this.isRunning;
  }

  public isSimulationActive(): boolean {
    return this.isRunning;
  }

  public triggerSimulatedAnomaly(vehicleId: string, anomalyType: 'overspeed' | 'harsh_brake' | 'fuel_drop') {
    const sim = this.activeSimulations.get(vehicleId);
    if (!sim) return;

    const currentWp = sim.route[sim.currentIndex] || CORRIDOR_LISBOA_PORTO[0];

    if (anomalyType === 'overspeed') {
      sim.speedKmh = 104;
      this.emitAlert({
        id: `alt-${Date.now()}`,
        vehicleId: sim.vehicleId,
        plate: sim.plate,
        severity: 'critical',
        title: 'Excesso Crítico de Velocidade',
        message: `${sim.plate} registou 104 km/h em descida com carga pesada.`,
        timestamp: new Date().toLocaleTimeString('pt-PT'),
        lat: currentWp.lat,
        lng: currentWp.lng,
      });
    } else if (anomalyType === 'harsh_brake') {
      sim.speedKmh = 15;
      this.emitAlert({
        id: `alt-${Date.now()}`,
        vehicleId: sim.vehicleId,
        plate: sim.plate,
        severity: 'warning',
        title: 'Desaceleração Brusca (-0.65g)',
        message: `${sim.plate} realizou travagem de emergência. Sistema ESP atuou.`,
        timestamp: new Date().toLocaleTimeString('pt-PT'),
        lat: currentWp.lat,
        lng: currentWp.lng,
      });
    } else if (anomalyType === 'fuel_drop') {
      sim.fuelLevelPercent = Math.max(10, sim.fuelLevelPercent - 15);
      this.emitAlert({
        id: `alt-${Date.now()}`,
        vehicleId: sim.vehicleId,
        plate: sim.plate,
        severity: 'critical',
        title: 'Variação Anómala de Combustível',
        message: `${sim.plate} detetou quebra de 15% no tanque em 2 minutos (possível fuga ou furto).`,
        timestamp: new Date().toLocaleTimeString('pt-PT'),
        lat: currentWp.lat,
        lng: currentWp.lng,
      });
    }
  }

  public async getLatestTelemetry(): Promise<Record<string, GpsTelemetryPoint>> {
    return db.getTelemetry();
  }
}

export const gpsService = new GpsService();
