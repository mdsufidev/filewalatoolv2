/**
 * NeuralWorkerClient.ts
 * Manages background Web Worker for ONNX Runtime Web.
 * Keeps heavy GFPGAN v1.4 quantized model processing
 * off the main UI thread to eliminate browser freezes and "Page Not Responding" alerts.
 */

import { NEURAL_WORKER_CODE } from './neuralWorkerScript';

export interface RestoredPatchResult {
  buffer: ArrayBuffer;
  width: number;
  height: number;
}

export class NeuralWorkerClient {
  private worker: Worker | null = null;
  private workerBlobUrl: string | null = null;
  private currentTaskId = 0;
  private activeRejects = new Map<number, (err: any) => void>();

  constructor() {
    this.initWorker();
  }

  private initWorker(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const blob = new Blob([NEURAL_WORKER_CODE], { type: 'application/javascript' });
      this.workerBlobUrl = URL.createObjectURL(blob);
      this.worker = new Worker(this.workerBlobUrl);
      return true;
    } catch (e) {
      console.warn('[NeuralWorkerClient] Worker init failed, will use main thread fallback:', e);
      this.worker = null;
      return false;
    }
  }

  public isAvailable(): boolean {
    return this.worker !== null;
  }

  public restorePatch(options: {
    patchBuffer: ArrayBuffer;
    patchDim: number;
    patchWidth?: number;
    patchHeight?: number;
    modelKey: string;
    modelUrl: string;
    hasWebGPU: boolean;
    inputRange?: 'minus1_1' | 'zero_1';
    onProgress?: (percent: number, stage: string) => void;
  }): Promise<RestoredPatchResult> {
    const {
      patchBuffer,
      patchDim,
      patchWidth,
      patchHeight,
      modelKey,
      modelUrl,
      hasWebGPU,
      inputRange = 'minus1_1',
      onProgress,
    } = options;

    if (!this.worker) {
      const success = this.initWorker();
      if (!success || !this.worker) {
        return Promise.reject(new Error('Web Worker not supported in this environment'));
      }
    }

    const taskId = ++this.currentTaskId;

    return new Promise<RestoredPatchResult>((resolve, reject) => {
      this.activeRejects.set(taskId, reject);

      const handleMessage = (e: MessageEvent) => {
        const msg = e.data;
        if (!msg || msg.id !== taskId) return;

        if (msg.type === 'progress') {
          if (onProgress) {
            onProgress(msg.percent, msg.stage);
          }
        } else if (msg.type === 'complete') {
          if (this.worker) {
            this.worker.removeEventListener('message', handleMessage);
            this.worker.removeEventListener('error', handleError);
          }
          this.activeRejects.delete(taskId);
          resolve({
            buffer: msg.buffer,
            width: msg.width,
            height: msg.height,
          });
        } else if (msg.type === 'error') {
          if (this.worker) {
            this.worker.removeEventListener('message', handleMessage);
            this.worker.removeEventListener('error', handleError);
          }
          this.activeRejects.delete(taskId);
          reject(new Error(msg.error || 'Neural worker enhancement failed'));
        }
      };

      const handleError = (e: ErrorEvent) => {
        if (this.worker) {
          this.worker.removeEventListener('message', handleMessage);
          this.worker.removeEventListener('error', handleError);
        }
        this.activeRejects.delete(taskId);
        reject(new Error(e.message || 'Neural worker thread encountered an unexpected error'));
      };

      if (this.worker) {
        this.worker.addEventListener('message', handleMessage);
        this.worker.addEventListener('error', handleError);

        this.worker.postMessage(
          {
            type: 'restore_patch',
            id: taskId,
            patchBuffer: patchBuffer,
            patchDim: patchDim,
            patchWidth: patchWidth || patchDim,
            patchHeight: patchHeight || patchDim,
            modelKey: modelKey,
            modelUrl: modelUrl,
            hasWebGPU: hasWebGPU,
            inputRange: inputRange,
          },
          [patchBuffer]
        );
      }
    });
  }

  public releaseSession(modelKey: string): Promise<void> {
    if (!this.worker) return Promise.resolve();
    const taskId = ++this.currentTaskId;
    return new Promise<void>((resolve) => {
      const worker = this.worker;
      if (!worker) return resolve();
      const timeout = setTimeout(() => {
        worker.removeEventListener('message', onMsg);
        resolve();
      }, 1500);
      const onMsg = (e: MessageEvent) => {
        if (e.data && e.data.type === 'released' && e.data.id === taskId) {
          clearTimeout(timeout);
          worker.removeEventListener('message', onMsg);
          resolve();
        }
      };
      worker.addEventListener('message', onMsg);
      worker.postMessage({ type: 'release_session', id: taskId, modelKey });
    });
  }

  public terminate() {
    this.activeRejects.forEach((rej) => rej(new Error('Neural task cancelled')));
    this.activeRejects.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.workerBlobUrl) {
      URL.revokeObjectURL(this.workerBlobUrl);
      this.workerBlobUrl = null;
    }
  }
}
