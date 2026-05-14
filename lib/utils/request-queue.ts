export interface QueueOptions {
  concurrency: number; // 동시 처리 가능한 작업 수
  intervalMs?: number; // 작업 시작 사이 최소 간격
}

interface QueueItem {
  run: () => Promise<void>;
}

export class RequestQueue {
  private readonly concurrency: number;
  private readonly intervalMs: number;
  private runningCount = 0;
  private readonly queue: QueueItem[] = [];
  private lastStartedAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: QueueOptions) {
    this.concurrency = Math.max(1, options.concurrency);
    this.intervalMs = Math.max(0, options.intervalMs ?? 0);
  }

  enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({
        run: async () => {
          try {
            const result = await task();
            resolve(result);
          } catch (err) {
            reject(err);
          }
        },
      });
      this.tick();
    });
  }

  pending(): number {
    return this.queue.length;
  }

  running(): number {
    return this.runningCount;
  }

  private tick(): void {
    while (this.runningCount < this.concurrency && this.queue.length > 0) {
      const sinceLast = Date.now() - this.lastStartedAt;
      if (sinceLast < this.intervalMs) {
        const delay = this.intervalMs - sinceLast;
        if (this.timer === null) {
          this.timer = setTimeout(() => {
            this.timer = null;
            this.tick();
          }, delay);
        }
        return;
      }

      const item = this.queue.shift();
      if (!item) return;
      this.runningCount++;
      this.lastStartedAt = Date.now();

      // 백그라운드로 시작 (await 안 함 — 다음 슬롯도 채울 수 있게)
      item.run().finally(() => {
        this.runningCount--;
        this.tick();
      });
    }
  }
}
