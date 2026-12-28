export const machineClientKeys = {
  all: ['machine-clients'] as const,
  list: () => [...machineClientKeys.all, 'list'] as const,
  detail: (id: string) => [...machineClientKeys.all, 'detail', id] as const,
  admins: () => [...machineClientKeys.all, 'admins'] as const,
};
