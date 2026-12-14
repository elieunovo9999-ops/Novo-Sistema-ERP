/**
 * NEXXUS DriverComplianceService
 * Tachograph Hours Regulation (Reg. CE 561/2006) & Safety Scoring
 */

import { Driver } from '../types';
import { db } from './storage';
import { employeeService } from './employeeService';

export class DriverService {
  /**
   * Devolve os motoristas enriquecidos com os dados reais da ficha de RH (IBAN, banco, salário base, Nº funcionário)
   */
  public async getDrivers(): Promise<Driver[]> {
    const drivers = await db.getDrivers();
    const employees = employeeService.getAll();

    return drivers.map((drv) => {
      const matchedEmp = employees.find(
        (e) =>
          (drv.employeeId && e.id === drv.employeeId) ||
          drv.id === `drv-${e.id}` ||
          (drv.employeeNumber &&
            e.employeeNumber?.toUpperCase() === drv.employeeNumber.toUpperCase()) ||
          e.name.trim().toLowerCase() === drv.name.trim().toLowerCase()
      );
      if (!matchedEmp) return drv;
      return {
        ...drv,
        employeeId: matchedEmp.id,
        employeeNumber: drv.employeeNumber || matchedEmp.employeeNumber,
        iban: drv.iban || matchedEmp.iban,
        bankName: drv.bankName || matchedEmp.bankName,
        baseSalaryEur: matchedEmp.baseSalary || drv.baseSalaryEur,
        medicalExamExpiryDate: matchedEmp.medicalExamExpiryDate || drv.medicalExamExpiryDate,
      };
    });
  }

  public async getDriverById(id: string): Promise<Driver | undefined> {
    const drivers = await this.getDrivers();
    return drivers.find((d) => d.id === id);
  }

  /**
   * Evaluates tachograph rules:
   * Maximum daily driving: 9.0h (can be extended to 10h twice a week)
   * Daily rest: minimum 11h
   */
  public checkCompliance(driver: Driver): {
    isCompliant: boolean;
    remainingHoursToday: number;
    violations: string[];
  } {
    const violations: string[] = [];
    const remainingHoursToday = Math.max(0, 9.0 - driver.drivingHoursToday);

    if (driver.drivingHoursToday >= 9.0) {
      violations.push('Limite diário de condução atingido (9h00). Descanso diário obrigatório.');
    }

    if (driver.drivingHoursWeekly >= 56.0) {
      violations.push('Limite semanal de condução atingido (56h00).');
    }

    const isCompliant = violations.length === 0 && driver.status !== 'bloqueado_horas';

    return {
      isCompliant,
      remainingHoursToday: Math.round(remainingHoursToday * 10) / 10,
      violations,
    };
  }

  public async recordSafetyEvent(driverId: string, penaltyPoints: number): Promise<Driver> {
    const driver = await this.getDriverById(driverId);
    if (!driver) throw new Error('Motorista não encontrado');

    driver.safetyScore = Math.max(40, driver.safetyScore - penaltyPoints);
    await db.saveDriver(driver);
    return driver;
  }

  public async recordRestPeriod(driverId: string, restHours: number): Promise<Driver> {
    const driver = await this.getDriverById(driverId);
    if (!driver) throw new Error('Motorista não encontrado');

    driver.restTimeHoursToday += restHours;
    if (restHours >= 9.0) {
      // Daily rest resets daily driving hours (Reg CE 561/2006)
      driver.drivingHoursToday = 0;
      driver.status = 'disponivel';
    }
    await db.saveDriver(driver);
    return driver;
  }

  public async unblockDriver(driverId: string, _reason?: string): Promise<Driver> {
    const driver = await this.getDriverById(driverId);
    if (!driver) throw new Error('Motorista não encontrado');

    driver.status = 'disponivel';
    driver.drivingHoursToday = 0;
    await db.saveDriver(driver);
    return driver;
  }

  public async registerDriver(data: Partial<Driver>): Promise<Driver> {
    const driverName = data.name?.trim() || 'Novo Condutor';
    const licenseNumber = data.licenseNumber || `AO-${Math.floor(100000 + Math.random() * 899999)}-C+E`;
    const tachographCardNumber =
      data.tachographCardNumber || `AO-${Math.floor(100000000000 + Math.random() * 899999999999)}`;

    // Fonte Única de Verdade (A.2): localizar ou criar a ficha oficial de colaborador no RH (employeeService)
    const existingEmp = employeeService
      .getAll()
      .find(
        (e) =>
          (data.employeeId && e.id === data.employeeId) ||
          (data.employeeNumber &&
            e.employeeNumber?.toUpperCase() === data.employeeNumber.toUpperCase()) ||
          e.name.trim().toLowerCase() === driverName.toLowerCase()
      );

    let linkedEmp = existingEmp;
    if (!linkedEmp) {
      const empNumber = data.employeeNumber || employeeService.suggestNextEmployeeNumber('motorista');
      linkedEmp = await employeeService.registerEmployee({
        name: driverName,
        employeeNumber: empNumber,
        roleKey: 'motorista',
        baseSalary: data.baseSalaryEur || 450000,
        hasSystemAccess: true,
        driverDetails: {
          licenseNumber,
          tachographCardNumber,
          camExpiryDate: data.camExpiryDate || '2029-12-31',
          assignedVehicleId: data.assignedVehicleId,
        },
      });
    }

    const driverId = data.id || `drv-${linkedEmp.id}`;
    const newDriver: Driver = {
      id: driverId,
      employeeId: linkedEmp.id,
      employeeNumber: linkedEmp.employeeNumber,
      name: driverName,
      licenseNumber,
      tachographCardNumber,
      cardExpiryDate: data.cardExpiryDate || '2028-12-31',
      camExpiryDate: data.camExpiryDate || linkedEmp.driverDetails?.camExpiryDate,
      iban: data.iban || linkedEmp.iban,
      bankName: data.bankName || linkedEmp.bankName,
      baseSalaryEur: data.baseSalaryEur || linkedEmp.baseSalary,
      status: 'disponivel',
      drivingHoursToday: 0,
      drivingHoursWeekly: 0,
      restTimeHoursToday: 11,
      safetyScore: 100,
      assignedVehicleId: data.assignedVehicleId,
    };

    return db.saveDriver(newDriver);
  }
}

export const driverService = new DriverService();
