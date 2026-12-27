/* global setInterval, clearInterval, setTimeout, clearTimeout, performance */
// Only a timely, previously unseen echo to one of our own probes renews a
// lease. Both endpoints run this state machine, independent of log traffic.
export const PROBE_MS = 15000;
export const LEASE_MS = 60000;

export function heartbeat({ send, renew = () => {}, expire, now = () => performance.now() }) {
  let issued = 0,
    ack = 0,
    last = now(),
    wall = Date.now(),
    dead = false;
  const sent = new Map();
  let deadline;
  function expired() {
    if (!dead && (now() - last >= LEASE_MS || Date.now() - wall >= LEASE_MS || Date.now() < wall - LEASE_MS)) {
      dead = true;
      expire();
    }
    return dead;
  }
  function probe() {
    if (expired()) return;
    if (issued !== ack) renew(false);
    sent.set(++issued, now());
    send({ ping: issued });
  }
  // A delayed echo moves the lease deadline off the probe interval. Do
  // not grant up to one extra interval of runtime to a silent task pipe.
  function arm() {
    clearTimeout(deadline);
    const remaining = LEASE_MS - Math.max(now() - last, Date.now() - wall);
    deadline = setTimeout(
      () => {
        if (!expired()) arm();
      },
      Math.max(1, Math.ceil(remaining))
    );
    deadline.unref();
  }
  arm();
  const timer = setInterval(probe, PROBE_MS);
  timer.unref();
  return {
    probe,
    receive(message) {
      if (expired()) return true;
      if (Number.isSafeInteger(message.ping)) {
        send({ pong: message.ping });
        return true;
      }
      if (!Object.hasOwn(message, 'pong')) return false;
      const n = message.pong;
      if (sent.has(n) && n > ack && now() - sent.get(n) < PROBE_MS) {
        ack = n;
        last = now();
        wall = Date.now();
        arm();
        for (const p of sent.keys()) if (p <= ack) sent.delete(p);
        renew(true);
      }
      return true;
    },
    close() {
      dead = true;
      clearInterval(timer);
      clearTimeout(deadline);
    },
  };
}
