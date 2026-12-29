import { useQuery } from '@tanstack/react-query';
import { useSession } from '@gymo/store/session';
import { adminApi } from './adminApi';

/** Whether the signed-in person is on the Gymo team. Asked again for each account. */
export const useIsGymoAdmin = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({ queryKey: ['gymoAdmin', userId], queryFn: () => adminApi.isGymoAdmin(), enabled: !!userId, staleTime: 10 * 60 * 1000 });
};

export const useAdminGyms = () => useQuery({ queryKey: ['admin', 'gyms'], queryFn: adminApi.adminGyms });

export const useAdminPayments = () => useQuery({ queryKey: ['admin', 'payments'], queryFn: adminApi.adminPayments });

export const useAdminIncome = () => useQuery({ queryKey: ['admin', 'income'], queryFn: adminApi.adminIncomeByMonth });

export const useAdminMessages = () => useQuery({ queryKey: ['admin', 'messages'], queryFn: adminApi.adminMessages });
