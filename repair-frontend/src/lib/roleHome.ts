import { Role } from '../types';

export function roleHome(role: Role): string {
  switch (role) {
    case 'CUSTOMER':
      return '/app';
    case 'WORKER':
      return '/worker';
    case 'CONTRACTOR':
    case 'COMPANY':
    case 'LABOUR_SUPPLIER':
      return '/contractor';
    case 'ADMIN':
      return '/admin';
    default:
      return '/';
  }
}
