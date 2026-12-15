/** React Query hooks over `api`. Screens read data only through these. */
import { useQuery } from '@tanstack/react-query';
import { useSession } from '../store/session';
import { api } from './api';

export const useMe = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['user', userId], queryFn: () => api.getUser(userId!), enabled: !!userId });
};

export const useGym = () => {
  const gymId = useSession((s) => s.gymId);
  return useQuery({ queryKey: ['gym', gymId], queryFn: () => api.getGym(gymId!), enabled: !!gymId });
};

export const useDemoUsers = () => useQuery({ queryKey: ['demoUsers'], queryFn: api.demoUsers });
