import { useSearchParams } from 'react-router';

export type Tab<T extends string> = { id: T; label: string; count?: number };

// The open tab lives in the address (?tab=table), so a link can open a page on it and Back still leaves the page.
export function useTab<T extends string>(tabs: readonly Tab<T>[], fallback: T): [T, (id: T) => void] {
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const current = tabs.find((tab) => tab.id === asked)?.id ?? fallback;
  const select = (id: T) => setParams((value) => {
    if (id === fallback) value.delete('tab'); else value.set('tab', id);
    return value;
  }, { replace: true, preventScrollReset: true });
  return [current, select];
}
