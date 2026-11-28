import { describe, expect, it } from 'vitest';
import { CancelledError, RequestChannel, Supervisor, serve, type ChildHandle, type Port } from './index.js';

function pair(): [Port, Port] {
  const listeners: [((m: unknown) => void)[], ((m: unknown) => void)[]] = [[], []];
  const make = (me: 0 | 1): Port => ({
    postMessage: (message) => {
      queueMicrotask(() => {
        listeners[me === 0 ? 1 : 0].forEach((listener) => {
          listener(message);
        });
      });
    },
    onMessage: (listener) => listeners[me].push(listener),
  });
  return [make(0), make(1)];
}

class FakeChild implements ChildHandle {
  public killed = false;
  private listener: (code: number | null) => void = () => undefined;
  public onExit(listener: (code: number | null) => void): void {
    this.listener = listener;
  }
  public kill(): void {
    this.killed = true;
  }
  public crash(): void {
    this.listener(1);
  }
}

function supervisor(maxRestarts: number): {
  sup: Supervisor;
  children: FakeChild[];
  delays: number[];
  run: () => void;
} {
  const children: FakeChild[] = [];
  const delays: number[] = [];
  const scheduled: (() => void)[] = [];
  const sup = new Supervisor({
    start: () => {
      const child = new FakeChild();
      children.push(child);
      return child;
    },
    maxRestarts,
    backoffMs: (attempt) => attempt * 100,
    schedule: (action, delay) => {
      delays.push(delay);
      scheduled.push(action);
    },
  });
  return { sup, children, delays, run: () => scheduled.shift()?.() };
}

describe('supervisor', () => {
  it('Given a crashed child, when it exits, then it restarts with growing delays', () => {
    const { sup, children, delays, run } = supervisor(3);
    sup.start();
    children[0]?.crash();
    run();
    children[1]?.crash();
    run();
    expect(children).toHaveLength(3);
    expect(delays).toEqual([100, 200]);
    expect(sup.state).toBe('running');
    expect(sup.restartCount).toBe(2);
  });

  it('Given more crashes than the limit, when the child exits again, then the supervisor stops restarting and is failed', () => {
    const { sup, children, run } = supervisor(1);
    sup.start();
    children[0]?.crash();
    run();
    children[1]?.crash();
    expect(sup.state).toBe('failed');
    expect(children).toHaveLength(2);
  });

  it('Given a stop, when the child exits afterwards or a restart was already scheduled, then nothing restarts and the child is killed', () => {
    const { sup, children, run } = supervisor(3);
    sup.start();
    children[0]?.crash();
    sup.stop();
    run();
    children[0]?.crash();
    expect(children).toHaveLength(1);
    expect(sup.state).toBe('stopped');
  });

  it('Given a running child, when stopped, then it is killed', () => {
    const { sup, children } = supervisor(3);
    sup.start();
    sup.stop();
    expect(children[0]?.killed).toBe(true);
  });

  it('Given a stop before any start, when stopped, then nothing is killed and the state is stopped', () => {
    const { sup } = supervisor(3);
    sup.stop();
    expect(sup.state).toBe('stopped');
  });

  it('Given an old child that exits after a newer one started, when it exits, then it is ignored', () => {
    const { sup, children } = supervisor(3);
    sup.start();
    sup.start();
    children[0]?.crash();
    expect(children).toHaveLength(2);
  });
});

describe('request channel', () => {
  it('Given a handler, when a request is sent, then the response resolves with the value', async () => {
    const [a, b] = pair();
    serve(b, (payload) => Promise.resolve({ echo: payload }));
    expect(await new RequestChannel(a).request({ x: 1 })).toEqual({ echo: { x: 1 } });
  });

  it('Given a handler that fails, when a request is sent, then the promise rejects with the error text', async () => {
    const [a, b] = pair();
    serve(b, () => Promise.reject(new Error('boom')));
    await expect(new RequestChannel(a).request({})).rejects.toThrow('Error: boom');
  });

  it('Given a request cancelled while running, when aborted, then the caller rejects with CancelledError and the handler signal aborts', async () => {
    const [a, b] = pair();
    let seen: AbortSignal | undefined;
    serve(b, (_payload, signal) => {
      seen = signal;
      return new Promise(() => undefined);
    });
    const controller = new AbortController();
    const promise = new RequestChannel(a).request({}, controller.signal);
    await new Promise((resolve) => setTimeout(resolve, 5));
    controller.abort();
    await expect(promise).rejects.toBeInstanceOf(CancelledError);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(seen?.aborted).toBe(true);
  });

  it('Given a signal that is already aborted, when requesting, then it rejects at once and nothing is sent', async () => {
    const [a] = pair();
    const controller = new AbortController();
    controller.abort();
    await expect(new RequestChannel(a).request({}, controller.signal)).rejects.toBeInstanceOf(CancelledError);
  });

  it('Given an abort after the response, when the signal fires, then nothing happens', async () => {
    const [a, b] = pair();
    serve(b, () => Promise.resolve(1));
    const controller = new AbortController();
    expect(await new RequestChannel(a).request({}, controller.signal)).toBe(1);
    controller.abort();
  });

  it('Given a stale response with an unknown id and non-response messages, when received, then they are dropped', async () => {
    const [a, b] = pair();
    const channel = new RequestChannel(a);
    b.postMessage({ kind: 'response', id: 99, ok: true, value: 'late' });
    b.postMessage({ kind: 'request', id: 5, payload: 1 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    serve(b, () => Promise.resolve('fresh'));
    expect(await channel.request({})).toBe('fresh');
  });

  it('Given a cancel for an unknown request and a response sent to a server, when received, then the server ignores them', async () => {
    const [a, b] = pair();
    serve(b, () => Promise.resolve('ok'));
    a.postMessage({ kind: 'cancel', id: 42 });
    a.postMessage({ kind: 'response', id: 1, ok: true, value: 0 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await new RequestChannel(a).request({})).toBe('ok');
  });
});
