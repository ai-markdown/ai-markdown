/** One pending task per owner. A task without a scope (the public host API)
 * needs exclusive access, since we cannot know which Mermaid it will use. */
export function createRenderQueue() {
  type Scope = object | undefined;
  type Job = { scope: Scope; run: () => Promise<void>; resolve: () => void; reject: (error: unknown) => void };
  const pending = new Map<object, Job>();
  // A host job is a barrier. Assign each earlier owner to its runtime once,
  // instead of rescanning every blocked diagram on each enqueue and finish.
  const waiting = new Set<object>();
  const running = new Map<Scope, Set<object>>();

  async function execute(scope: Scope, owners: Set<object>) {
    // Set iteration also visits owners appended while this runtime is busy.
    for (const owner of owners) {
      owners.delete(owner);
      const job = pending.get(owner)!;
      pending.delete(owner);
      try {
        await job.run();
        job.resolve();
      } catch (error) {
        job.reject(error);
      }
    }
    running.delete(scope);
    drain();
  }

  function drain() {
    if (running.has(undefined)) return;
    for (const owner of waiting) {
      const { scope } = pending.get(owner)!;
      if (!scope && running.size) return;
      waiting.delete(owner);
      const owners = running.get(scope);
      if (owners) owners.add(owner);
      else {
        const queue = new Set([owner]);
        running.set(scope, queue);
        void execute(scope, queue);
      }
      if (!scope) return;
    }
  }

  function cancel(owner: object) {
    const job = pending.get(owner);
    if (!job) return;
    pending.delete(owner);
    waiting.delete(owner);
    running.get(job.scope)?.delete(owner);
    job.resolve();
    if (!job.scope) drain();
  }

  return {
    enqueue(owner: object, run: () => Promise<void>, scope?: object): Promise<void> {
      const previous = pending.get(owner);
      // A replacement on the same runtime keeps its place, including its
      // position relative to a waiting host. A new runtime must queue afresh.
      if (previous && previous.scope === scope) previous.resolve();
      else {
        cancel(owner);
        waiting.add(owner);
      }
      const promise = new Promise<void>((resolve, reject) => pending.set(owner, { scope, run, resolve, reject }));
      drain();
      return promise;
    },
    cancel,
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
