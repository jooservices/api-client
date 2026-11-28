export interface ChildHandle {
  onExit(listener: (code: number | null) => void): void;
  kill(): void;
}

export interface SupervisorOptions {
  readonly start: () => ChildHandle;
  readonly maxRestarts: number;
  readonly backoffMs: (attempt: number) => number;
  readonly schedule: (action: () => void, delayMs: number) => void;
}

export type SupervisorState = 'idle' | 'running' | 'stopped' | 'failed';

/** Keeps a utility process alive: restarts a crashed child with growing delays and gives up after a limit. */
export class Supervisor {
  private current: ChildHandle | null = null;
  private restarts = 0;
  private status: SupervisorState = 'idle';

  public constructor(private readonly options: SupervisorOptions) {}

  public get state(): SupervisorState {
    return this.status;
  }

  public get restartCount(): number {
    return this.restarts;
  }

  public start(): void {
    this.status = 'running';
    const child = this.options.start();
    this.current = child;
    child.onExit(() => {
      this.handleExit(child);
    });
  }

  /** Stops for good: a child that exits afterwards is not restarted. */
  public stop(): void {
    this.status = 'stopped';
    this.current?.kill();
    this.current = null;
  }

  private handleExit(child: ChildHandle): void {
    if (this.status !== 'running' || child !== this.current) return;
    if (this.restarts >= this.options.maxRestarts) {
      this.status = 'failed';
      return;
    }
    this.restarts += 1;
    this.options.schedule(() => {
      if (this.status === 'running') this.start();
    }, this.options.backoffMs(this.restarts));
  }
}
