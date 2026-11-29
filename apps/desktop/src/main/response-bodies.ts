/** A response body that is still on disk: a finished request, or a history entry that was opened again. */
export interface StoredBody {
  readonly file: string;
  readonly sizeBytes: number;
  readonly suggestedName: string;
}

/** The bodies of the responses the window can still read or save, by request id. */
export class ResponseBodies {
  private readonly bodies = new Map<string, StoredBody>();

  public set(requestId: string, body: StoredBody): void {
    this.bodies.set(requestId, body);
  }

  public get(requestId: string): StoredBody | undefined {
    return this.bodies.get(requestId);
  }
}
