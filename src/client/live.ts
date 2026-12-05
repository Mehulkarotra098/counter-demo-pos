import { useEffect, useState, useSyncExternalStore } from 'react';
import { mirror } from './mirror';

const subscribe = (fn: () => void) => mirror.subscribe(fn);
const version = () => mirror.version;

/**
 * Same contract as dexie-react-hooks' useLiveQuery, over the live mirror: runs `query`, returns its result
 * (undefined until the first answer), and runs it again whenever the mirror changes (this device saved something,
 * or another device's change arrived) or a dependency changes. The previous result stays on screen meanwhile.
 */
export function useLiveQuery<T>(query: () => Promise<T> | T, deps: readonly unknown[] = []): T | undefined {
  const v = useSyncExternalStore(subscribe, version, () => 0);
  const [result, setResult] = useState<{ value: T | undefined }>({ value: undefined });
  useEffect(() => {
    let alive = true;
    Promise.resolve()
      .then(query)
      .then((value) => { if (alive) setResult({ value }); }, () => { if (alive) setResult({ value: undefined }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, ...deps]);
  return result.value;
}
