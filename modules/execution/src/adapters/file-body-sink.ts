import { createWriteStream, type WriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { BodySink, BodySinks } from '../application/index.js';

/** A response body streamed to a file, honouring backpressure so memory stays bounded. */
class FileBodySink implements BodySink {
  private stream: WriteStream | undefined;

  public constructor(
    private readonly directory: string,
    private readonly path: string,
  ) {}

  private async open(): Promise<WriteStream> {
    if (this.stream === undefined) {
      await mkdir(this.directory, { recursive: true });
      this.stream = createWriteStream(this.path);
    }
    return this.stream;
  }

  public async write(chunk: Uint8Array): Promise<void> {
    const stream = await this.open();
    if (stream.write(chunk)) return;
    await new Promise<void>((resolve) => {
      stream.once('drain', resolve);
    });
  }

  public async finish(): Promise<string> {
    const stream = await this.open();
    await new Promise<void>((resolve) => {
      stream.end(resolve);
    });
    return this.path;
  }

  public async discard(): Promise<void> {
    const stream = this.stream;
    if (stream !== undefined) {
      await new Promise<void>((resolve) => {
        stream.once('close', resolve);
        stream.destroy();
      });
    }
    await rm(this.path, { force: true });
  }
}

/** Bodies in one folder, one file per request. */
export class FileBodySinks implements BodySinks {
  public constructor(private readonly directory: string) {}

  public open(requestId: string): BodySink {
    // The id comes from outside: only safe characters reach the file name.
    return new FileBodySink(this.directory, join(this.directory, `${requestId.replace(/[^A-Za-z0-9_-]/g, '_')}.body`));
  }
}
