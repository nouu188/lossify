import { BeforeApplicationShutdown, Injectable } from '@nestjs/common';
import { because } from '../../contracts/problems';
import { AppError } from '../../common/app-error';

interface Slot {
  abort: AbortController;
  finished: Promise<void>;
}

/** The answers being written right now, at most one per person. In memory: the API is one process. */
@Injectable()
export class AiActiveRuns implements BeforeApplicationShutdown {
  private readonly slots = new Map<string, Slot>();

  /** Takes the person's only slot. 409 while another answer is being written. */
  async take(
    userId: string,
  ): Promise<{ abort: AbortController; release: () => void }> {
    const current = this.slots.get(userId);
    // Stopped a moment ago: it only has to save what it has.
    if (current?.abort.signal.aborted) await current.finished;
    if (this.slots.has(userId)) {
      throw new AppError(409, 'ai/busy', because('ai/busy'));
    }
    const abort = new AbortController();
    let resolve = () => {};
    const finished = new Promise<void>((done) => (resolve = done));
    this.slots.set(userId, { abort, finished });
    return {
      abort,
      release: () => {
        this.slots.delete(userId);
        resolve();
      },
    };
  }

  /** Stops the person's answer, if there is one, and waits until it is saved. */
  async stop(userId: string): Promise<void> {
    const slot = this.slots.get(userId);
    slot?.abort.abort();
    await slot?.finished;
  }

  /** An open answer would keep the server from closing. */
  async beforeApplicationShutdown(): Promise<void> {
    await Promise.all([...this.slots.keys()].map((id) => this.stop(id)));
  }
}
