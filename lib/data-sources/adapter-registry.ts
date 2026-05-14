import type { DataSourceAdapter } from './types';

const registry = new Map<string, DataSourceAdapter>();

export function registerAdapter(adapter: DataSourceAdapter): void {
  registry.set(adapter.country.toUpperCase(), adapter);
}

export function getAdapterByCountry(
  country: string,
): DataSourceAdapter | undefined {
  return registry.get(country.toUpperCase());
}
