// ========== BACKWARD COMPATIBILITY RE-EXPORT ==========
// This file re-exports from the new modular API structure
// All new code should import from 'services/api' (which resolves to services/api/index.ts)
// This file maintains backward compatibility for existing imports

export * from './api/index';
export { apiService } from './api/index';
