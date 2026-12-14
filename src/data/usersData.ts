import { NexxusUser, ModuleId } from '../types';
import { employeeService, INITIAL_EMPLOYEES } from '../services/employeeService';

export const DEFAULT_USERS: NexxusUser[] = INITIAL_EMPLOYEES;

export const AUTH_STORAGE_KEY = 'nexxus_authenticated_user_v2';

export function isDirector(user: NexxusUser | null | undefined): boolean {
  if (!user) return false;
  return user.role === 'diretor_geral' || user.role === 'administrador';
}

export function isModuleAllowedForUser(
  user: NexxusUser | null | undefined,
  moduleId: ModuleId | 'core'
): boolean {
  // Diretriz 1: O módulo de IA do Diretor é estritamente exclusivo para diretores gerais e administradores
  if (moduleId === 'director-ai') {
    return isDirector(user);
  }

  if (!user) return true;
  if (user.role === 'diretor_geral' || user.role === 'administrador') return true;

  // Strict role boundaries
  if (user.role === 'motorista') {
    return moduleId === 'app-motorista';
  }

  if (user.role === 'rh') {
    return moduleId === 'motoristas';
  }

  if (user.role === 'comercial') {
    return moduleId === 'portal-cliente' || moduleId === 'comercial' || moduleId === 'proforma';
  }

  return user.allowedModules.includes(moduleId);
}

export function isViewAllowedForUser(
  user: NexxusUser | null | undefined,
  view: 'dashboard' | 'workbench' | 'gps' | 'overview' | 'roadmap'
): boolean {
  if (!user) return true;
  if (user.role === 'diretor_geral' || user.role === 'administrador') return true;

  // Motorista and RH can only see workbench view
  if (user.role === 'motorista' || user.role === 'rh' || user.role === 'comercial') {
    return view === 'workbench';
  }

  return user.allowedViews.includes(view);
}


