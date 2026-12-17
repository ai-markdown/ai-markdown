/** One pending task per owner. A task without a scope (the public host API)
 * needs exclusive access, since we cannot know which Mermaid it will use. */
export function createRenderQueue() {
  type Job = {
    scope: object | undefined;
    run: () => Promise<void>;
    resolve: () => void;
    reject: (error: unknown) => void;
  };
  const pending = new Map<object, Job>();
  const running = new Set<object | undefined>();

  async function execute(job: Job) {
    running.add(job.scope);
    try {
      await job.run();
      job.resolve();
    } catch (error) {
      job.reject(error);
    } finally {
      running.delete(job.scope);
      drain();
    }
  }

  function drain() {
    if (running.has(undefined)) return;
    for (const [owner, job] of pending) {
      // Do not overtake a waiting host, even with a different runtime.
      if (!job.scope && running.size) return;
      if (running.has(job.scope)) continue;
      pending.delete(owner);
      void execute(job);
      if (!job.scope) return;
    }
  }

  return {
    enqueue(owner: object, run: () => Promise<void>, scope?: object): Promise<void> {
      pending.get(owner)?.resolve();
      const promise = new Promise<void>((resolve, reject) => pending.set(owner, { scope, run, resolve, reject }));
      drain();
      return promise;
    },
    cancel(owner: object) {
      pending.get(owner)?.resolve();
      if (pending.delete(owner)) drain();
    },
  };
}

const shared = createRenderQueue();
export const mermaidRenderQueue = {
  enqueue(owner: object, run: () => Promise<void>) {
    return shared.enqueue(owner, run);
  },
  cancel(owner: object) {
    shared.cancel(owner);
  },
};

/** Only the component knows its runtime before entering the queue. */
export const enqueueMermaid = shared.enqueue;
