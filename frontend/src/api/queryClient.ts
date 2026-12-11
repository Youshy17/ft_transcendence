import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './request';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (failureCount >= 1 || !(error instanceof ApiError)) return false;

        return error.kind === 'network' || (error.kind === 'http' && (error.status ?? 0) >= 500);
      },
    },
    mutations: { retry: false },
  },
});
