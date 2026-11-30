import { useEffect, useReducer } from 'react';
import { reducer } from './app';
import { loadState, saveState } from './storage';

export function useAppState() {
  const [state, dispatch] = useReducer(reducer, undefined, () => loadState());
  useEffect(() => saveState(state), [state]);
  return [state, dispatch] as const;
}
