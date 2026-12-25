import { useEffect, useState } from 'react';
import type { UpdateState } from '../types';

/** The state of Check for Updates; the work happens in the main process. */
export function useUpdates(): UpdateState | null {
  const [state, setState] = useState<UpdateState | null>(null);
  useEffect(() => {
    void window.nexa.updates.get().then(setState);
    return window.nexa.updates.onState(setState);
  }, []);
  return state;
}
