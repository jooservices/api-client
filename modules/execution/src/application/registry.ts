import { ExecutionError } from '../domain/index.js';
import type { ProtocolAdapter } from './ports.js';

/** The adapters by protocol; a request type without an adapter is refused with a typed error. */
export class ProtocolRegistry {
  private readonly adapters = new Map<string, ProtocolAdapter>();

  public register(adapter: ProtocolAdapter): void {
    this.adapters.set(adapter.protocol, adapter);
  }

  public get(protocol: string): ProtocolAdapter {
    const adapter = this.adapters.get(protocol);
    if (adapter === undefined)
      throw new ExecutionError('invalid', `There is no adapter for the protocol "${protocol}".`);
    return adapter;
  }
}
