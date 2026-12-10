export const monitoringKeys = {
  all: ['monitoring'] as const,
  daily: (date: string) => [...monitoringKeys.all, 'daily', date] as const,
  fortnight: (endDate: string) => [...monitoringKeys.all, 'fortnight', endDate] as const,
};
