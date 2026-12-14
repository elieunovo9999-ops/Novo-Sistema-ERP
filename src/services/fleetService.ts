/**
 * NEXXUS FleetService
 * Asset Management, Maintenance Orders, Tires & Fuel Consumption
 */

import {
  CmmsDiagnostic,
  CmmsQualityGate,
  CmmsSparePart,
  CmmsTechnician,
  MaintenanceOrder,
  PreTripChecklist,
  TireRecord,
  Vehicle,
} from '../types';
import { db } from './storage';
import { correlatedDataService } from './correlatedDataService';

export class FleetService {
  public async getVehicles(): Promise<Vehicle[]> {
    return db.getVehicles();
  }

  public async getVehicleById(id: string): Promise<Vehicle | undefined> {
    const vehicles = await db.getVehicles();
    return vehicles.find((v) => v.id === id);
  }

  /**
   * Submits pre-trip driver checklist.
   * If any safety component fails (e.g. brakes or tires), the vehicle is automatically
   * locked into 'manutencao' and an emergency Maintenance Order is generated.
   */
  public async submitPreTripChecklist(
    driverId: string,
    vehicleId: string,
    checklistData: {
      tiresOk: boolean;
      brakesOk: boolean;
      lightsOk: boolean;
      fluidsOk: boolean;
      documentsOk: boolean;
      notes?: string;
    }
  ): Promise<{ approved: boolean; maintenanceOrder?: MaintenanceOrder }> {
    const approved =
      checklistData.tiresOk &&
      checklistData.brakesOk &&
      checklistData.lightsOk &&
      checklistData.fluidsOk &&
      checklistData.documentsOk;

    const vehicle = await this.getVehicleById(vehicleId);
    if (!vehicle) throw new Error('Viatura não encontrada');

    let createdOrder: MaintenanceOrder | undefined;

    if (approved) {
      vehicle.checklistApproved = true;
      if (vehicle.status === 'checklist_pendente') {
        vehicle.status = 'disponivel';
      }
      await db.saveVehicle(vehicle);
    } else {
      vehicle.checklistApproved = false;
      vehicle.status = 'manutencao';
      await db.saveVehicle(vehicle);

      // Automatically spawn maintenance OS
      createdOrder = {
        id: `os-${Date.now()}`,
        vehicleId,
        type: 'CORRETIVA',
        description: `Reprovação em Checklist Pré-Viagem: ${checklistData.notes || 'Anomalia em componentes de segurança'}`,
        estimatedCost: 250000.0,
        status: 'SOLICITADA',
        openedAt: new Date().toISOString(),
      };
      await db.saveMaintenance(createdOrder);
    }

    return { approved, maintenanceOrder: createdOrder };
  }

  public async getMaintenanceOrders(): Promise<MaintenanceOrder[]> {
    return db.getMaintenance();
  }

  public async startMaintenance(orderId: string): Promise<MaintenanceOrder> {
    const orders = await db.getMaintenance();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Ordem de serviço não encontrada');

    order.status = 'EM_EXECUCAO';
    await db.saveMaintenance(order);
    return order;
  }

  public async completeMaintenance(orderId: string, finalCost: number): Promise<MaintenanceOrder> {
    return this.resolveMaintenanceOrder(orderId, finalCost);
  }

  public async resolveMaintenanceOrder(orderId: string, finalCost: number): Promise<MaintenanceOrder> {
    const orders = await db.getMaintenance();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Ordem de serviço não encontrada');

    order.status = 'CONCLUIDA';
    order.realCost = finalCost;
    order.actualCost = finalCost;
    order.resolvedAt = new Date().toISOString();
    await db.saveMaintenance(order);

    // Registo de Conformidade Contábil e Correlação Multi-Setorial (SSOT)
    try {
      await correlatedDataService.saveRecord({
        originModule: 'manutencao',
        originTab: 'Ordens_de_Trabalho_CMMS',
        recordType: 'custo_concluido_oficina',
        title: `Conclusão OT ${order.orderNumber || order.id} (${order.vehicleId}) - ${Math.round(finalCost).toLocaleString('pt-AO')} Kz`,
        data: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          vehicleId: order.vehicleId,
          realCost: finalCost,
          status: 'CONCLUIDA',
          technician: order.technician,
          costCenter: 'CC-FROTA-OFICINA',
          accountCodePGC: '62.2 - Conservação e Reparação de Equipamentos',
          resolvedAt: order.resolvedAt,
        },
        author: {
          id: order.technician?.id || 'user-mario',
          name: order.technician?.name || 'Eng. Mário Silva',
          role: 'chefe_oficina',
          origin_type: 'user',
        },
        crossReference: {
          vehicle_id: order.vehicleId,
          driver_id: order.technician?.id,
          driver_name: order.technician?.name,
          tags: ['CMMS_CONCLUIDO', 'OFICINA', 'AUDITORIA_CONTABIL'],
        },
      });
    } catch (e) {
      console.debug('CorrelatedData resolution notice:', e);
    }

    // Free vehicle back to available if no other open OS exists
    const openOrders = orders.filter((o) => o.vehicleId === order.vehicleId && o.status !== 'CONCLUIDA' && o.id !== orderId);
    if (openOrders.length === 0) {
      const veh = await this.getVehicleById(order.vehicleId);
      if (veh) {
        veh.status = 'disponivel';
        veh.checklistApproved = true;
        await db.saveVehicle(veh);
      }
    }

    return order;
  }

  public async createCmmsWorkOrder(data: {
    vehicleId: string;
    type: 'PREVENTIVA' | 'CORRETIVA' | 'EMERGENCIA' | 'PREDITIVA' | 'INSPECAO_TACOGRAFO';
    priority?: 'BAIXA' | 'MEDIA' | 'ALTA' | 'VEICULO_IMOBILIZADO_VOR';
    description: string;
    diagnostic?: CmmsDiagnostic;
    technician?: CmmsTechnician;
    spareParts?: CmmsSparePart[];
    qualityGate?: CmmsQualityGate;
  }): Promise<MaintenanceOrder> {
    const orders = await db.getMaintenance();
    const orderNum = `OT-2026-0${orders.length + 430}`;

    const partsCost = (data.spareParts || []).reduce((acc, p) => acc + (p.totalCostEur || (p.quantity * p.unitCostEur)), 0);
    const laborCost = data.technician ? (data.technician.hoursWorked * data.technician.hourlyRateEur) : 0;
    const estimatedCost = Math.round(partsCost + laborCost) || 350000.0;

    const newOrder: MaintenanceOrder = {
      id: `os-${Date.now()}`,
      orderNumber: orderNum,
      vehicleId: data.vehicleId,
      type: data.type,
      priority: data.priority || 'MEDIA',
      description: data.description,
      estimatedCost,
      status: 'EM_EXECUCAO',
      openedAt: new Date().toISOString(),
      diagnostic: data.diagnostic,
      technician: data.technician,
      spareParts: data.spareParts,
      qualityGate: data.qualityGate,
    };

    // If VOR or corrective, put vehicle into maintenance state
    if (data.priority === 'VEICULO_IMOBILIZADO_VOR' || data.type === 'CORRETIVA' || data.type === 'EMERGENCIA') {
      const veh = await this.getVehicleById(data.vehicleId);
      if (veh) {
        veh.status = 'manutencao';
        veh.checklistApproved = false;
        await db.saveVehicle(veh);
      }
    }

    await db.saveMaintenance(newOrder);

    // Registo de Conformidade Contábil e Correlação Multi-Setorial (SSOT)
    try {
      await correlatedDataService.saveRecord({
        originModule: 'manutencao',
        originTab: 'Ordens_de_Trabalho_CMMS',
        recordType: 'custo_manutencao_oficina',
        title: `Ordem de Trabalho ${newOrder.orderNumber} (${data.vehicleId})`,
        data: {
          orderNumber: newOrder.orderNumber,
          vehicleId: newOrder.vehicleId,
          type: newOrder.type,
          priority: newOrder.priority,
          estimatedCost,
          laborCost,
          partsCost,
          technician: data.technician,
          costCenter: 'CC-FROTA-OFICINA',
          accountCodePGC: '62.2 - Conservação e Reparação de Equipamentos',
        },
        author: {
          id: data.technician?.id || 'user-mario',
          name: data.technician?.name || 'Eng. Mário Silva',
          role: 'chefe_oficina',
          origin_type: 'user',
        },
        crossReference: {
          vehicle_id: data.vehicleId,
          driver_id: data.technician?.id,
          driver_name: data.technician?.name,
          tags: ['CMMS', 'OFICINA', 'MANUTENCAO', data.type, 'PGC-62'],
        },
      });
    } catch (e) {
      console.debug('CorrelatedData maintenance save notice:', e);
    }

    return newOrder;
  }

  public async updateOrderQualityGate(orderId: string, qg: Partial<CmmsQualityGate>): Promise<MaintenanceOrder> {
    const orders = await db.getMaintenance();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Ordem de serviço não encontrada');

    order.qualityGate = {
      airPressureBar: 11.5,
      wheelTorqueNm: 600,
      roadTestPassed: true,
      dtcCleared: true,
      workshopSupervisor: 'Eng. Mário Silva (Chefe de Manutenção & Oficina CMMS / MEC-001)',
      ...(order.qualityGate || {}),
      ...qg,
    };

    await db.saveMaintenance(order);
    return order;
  }

  public async submitChecklist(
    arg1: any,
    arg2?: any,
    arg3?: any,
    arg4?: any
  ): Promise<{ approved: boolean; maintenanceOrder?: MaintenanceOrder }> {
    if (typeof arg1 === 'object' && arg1 !== null && 'driverId' in arg1) {
      return this.submitPreTripChecklist(arg1.driverId, arg1.vehicleId, arg1);
    }
    const vehicleId = arg1;
    const driverId = arg2;
    const items = arg3;
    const notes = arg4;

    let tiresOk = true;
    let brakesOk = true;
    let lightsOk = true;
    let fluidsOk = true;
    let documentsOk = true;

    if (Array.isArray(items)) {
      tiresOk = items[0]?.passed ?? true;
      brakesOk = items[1]?.passed ?? true;
      lightsOk = items[2]?.passed ?? true;
      fluidsOk = items[3]?.passed ?? true;
      documentsOk = items[4]?.passed ?? true;
    }

    return this.submitPreTripChecklist(driverId, vehicleId, {
      tiresOk,
      brakesOk,
      lightsOk,
      fluidsOk,
      documentsOk,
      notes,
    });
  }

  public async getTires(): Promise<TireRecord[]> {
    return db.getTires();
  }

  public async requestTireService(
    arg1: string,
    arg2: string,
    arg3?: string,
    arg4?: number
  ): Promise<MaintenanceOrder> {
    const tireId = arg3 ? arg2 : arg1;
    const tires = await db.getTires();
    const tire = tires.find((t) => t.id === tireId);
    if (!tire) throw new Error('Pneu não encontrado');

    tire.status = 'SUBSTITUIR';
    await db.saveTire(tire);

    const desc = arg3
      ? `Intervenção em Pneu (${arg3}, sulco ${arg4 || tire.treadDepthMm}mm)`
      : `Intervenção em Pneu (${tire.position}, ${tire.brand}): ${arg2}`;

    const os: MaintenanceOrder = {
      id: `os-${Date.now()}`,
      vehicleId: tire.vehicleId,
      type: 'CORRETIVA',
      description: desc,
      estimatedCost: 180000.0,
      actualCost: 180000.0,
      status: 'SOLICITADA',
      openedAt: new Date().toISOString(),
    };
    await db.saveMaintenance(os);
    return os;
  }

  public async approveMaintenanceBudget(orderId: string): Promise<MaintenanceOrder> {
    const orders = await db.getMaintenance();
    const order = orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Ordem de serviço não encontrada');

    order.approvedByDirector = true;
    await db.saveMaintenance(order);
    return order;
  }

  public async getFuelRecords() {
    return db.getFuelRecords();
  }

  public async addFuelRecord(data: {
    vehicleId: string;
    liters: number;
    costEur?: number;
    costPerLiter?: number;
    station?: string;
    stationName?: string;
    odometerKm: number;
  }) {
    const station = data.station || data.stationName || 'Posto Sonangol Viana (Luanda)';
    const costEur = data.costEur ?? (data.costPerLiter ? data.costPerLiter * data.liters : data.liters * 350.0);
    const costPerLiter = data.costPerLiter ?? (costEur / data.liters);

    const record = {
      id: `fuel-${Date.now()}`,
      vehicleId: data.vehicleId,
      date: new Date().toISOString().split('T')[0],
      timestamp: new Date().toISOString(),
      liters: data.liters,
      costEur,
      totalCost: costEur,
      costPerLiter,
      station,
      stationName: station,
      odometerKm: data.odometerKm,
      kmPerLiter: 3.2,
    };

    // Update vehicle fuel and odometer
    const vehicle = await this.getVehicleById(data.vehicleId);
    if (vehicle) {
      vehicle.currentOdometerKm = Math.max(vehicle.currentOdometerKm, data.odometerKm);
      vehicle.currentFuelLiters = Math.min(vehicle.tankCapacityLiters, vehicle.currentFuelLiters + data.liters);
      vehicle.fuelLevelPercent = Math.round((vehicle.currentFuelLiters / vehicle.tankCapacityLiters) * 100);
      await db.saveVehicle(vehicle);
    }

    return db.saveFuelRecord(record);
  }

  public async addVehicle(data: Partial<Vehicle>): Promise<Vehicle> {
    const tankCap = data.tankCapacityLiters || 600;
    const fuelLiters = data.currentFuelLiters ?? Math.round(tankCap * 0.75);
    const newVehicle: Vehicle = {
      id: `veh-${Date.now()}`,
      plate: data.plate || '00-AA-00',
      model: data.model || 'Scania 500S',
      type: data.type || 'Trator',
      year: data.year || new Date().getFullYear(),
      currentOdometerKm: data.currentOdometerKm || 0,
      status: data.status || 'disponivel',
      inspectionDueDate: data.inspectionDueDate || '2027-12-31',
      insuranceDueDate: data.insuranceDueDate || '2027-12-31',
      fuelType: data.fuelType || 'Diesel B7',
      tankCapacityLiters: tankCap,
      currentFuelLiters: fuelLiters,
      fuelLevelPercent: Math.round((fuelLiters / (tankCap || 1)) * 100),
      checklistApproved: data.checklistApproved ?? true,
      ownershipType: data.ownershipType || 'PROPRIA',
      leasingEntity: data.leasingEntity,
      leasingContractRef: data.leasingContractRef,
      leasingMonthlyAoa: data.leasingMonthlyAoa,
      leasingDueDate: data.leasingDueDate,
      transportLicenseNumber: data.transportLicenseNumber,
      transportLicenseDueDate: data.transportLicenseDueDate,
      insuranceCompany: data.insuranceCompany,
      insurancePolicyNumber: data.insurancePolicyNumber,
      insuranceAnnualAoa: data.insuranceAnnualAoa,
      accidentDetails: data.accidentDetails,
    };
    return db.saveVehicle(newVehicle);
  }

  public async updateVehicle(vehicleId: string, patch: Partial<Vehicle>): Promise<Vehicle> {
    const vehicles = await db.getVehicles();
    const existing = vehicles.find((v) => v.id === vehicleId);
    if (!existing) throw new Error('Viatura não encontrada na frota.');

    const updated: Vehicle = {
      ...existing,
      ...patch,
      checklistApproved:
        patch.status === 'manutencao' || patch.status === 'acidentada_ald' || patch.status === 'imobilizada'
          ? false
          : patch.checklistApproved ?? existing.checklistApproved,
    };
    return db.saveVehicle(updated);
  }

  public async getChecklists(): Promise<PreTripChecklist[]> {
    return db.getChecklists();
  }
}

export const fleetService = new FleetService();
