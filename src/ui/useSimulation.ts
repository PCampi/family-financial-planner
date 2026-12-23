import { useEffect, useRef, useState } from 'react';
import type { SimulationResult } from '../domain/types';
import {
  isLatestResponse,
  parseWorkerResponse,
  type WorkerRequest,
} from '../worker/protocol';
import { scenarioToSimulationInput, type TracerScenario } from './scenarioUrl';

export type SimulationStatus = 'running' | 'ready' | 'error';

export interface SimulationState {
  readonly status: SimulationStatus;
  readonly result: SimulationResult | null;
  readonly error: string | null;
}

const DEBOUNCE_MS = 120;

export function useSimulation(scenario: TracerScenario): SimulationState {
  const [state, setState] = useState<SimulationState>({
    status: 'running',
    result: null,
    error: null,
  });

  const workerRef = useRef<Worker | null>(null);
  const activeRequestIdRef = useRef(0);
  const hasDispatchedRef = useRef(false);

  useEffect(() => {
    const worker = new Worker(
      new URL('../worker/simulation.worker.ts', import.meta.url),
      { type: 'module' },
    );

    const handleMessage = (event: MessageEvent<unknown>): void => {
      const response = parseWorkerResponse(event.data);
      if (!response || !isLatestResponse(response, activeRequestIdRef.current)) {
        return;
      }

      if (response.ok) {
        setState({ status: 'ready', result: response.result, error: null });
      } else {
        setState((prev) => ({ status: 'error', result: prev.result, error: response.error }));
      }
    };

    const handleError = (event: ErrorEvent): void => {
      setState((prev) => ({
        status: 'error',
        result: prev.result,
        error: event.message || 'Simulation worker failed',
      }));
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);
    workerRef.current = worker;

    return () => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    activeRequestIdRef.current += 1;
    const requestId = activeRequestIdRef.current;
    setState((prev) => ({ ...prev, status: 'running', error: null }));

    const dispatch = (): void => {
      const worker = workerRef.current;
      if (!worker) {
        return;
      }
      const request: WorkerRequest = {
        requestId,
        input: scenarioToSimulationInput(scenario),
      };
      worker.postMessage(request);
    };

    if (!hasDispatchedRef.current) {
      hasDispatchedRef.current = true;
      dispatch();
      return;
    }

    const timer = window.setTimeout(dispatch, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [scenario]);

  return state;
}
