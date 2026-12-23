import { handleWorkerMessage } from './protocol';

interface WorkerGlobal {
  addEventListener(type: 'message', listener: (event: MessageEvent<unknown>) => void): void;
  postMessage(message: unknown): void;
}

const workerGlobal = globalThis as unknown as WorkerGlobal;

workerGlobal.addEventListener('message', (event) => {
  workerGlobal.postMessage(handleWorkerMessage(event.data));
});
