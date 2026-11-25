/** Latest-value frame scheduler; cancellation invalidates even a queued callback. */
export function createChartFrameValue<T>(port: {
  request: (callback: () => void) => number;
  cancel: (id: number) => void;
  commit: (value: T) => void;
}) {
  let frame: number | null = null;
  let pending: { value: T } | null = null;
  let generation = 0;
  const commit = () => {
    const next = pending;
    pending = null;
    if (next) port.commit(next.value);
  };
  const clear = () => {
    generation++;
    if (frame !== null) port.cancel(frame);
    frame = null;
  };
  return {
    latest: (fallback: T): T => pending ? pending.value : fallback,
    schedule(value: T) {
      pending = { value };
      if (frame !== null) return;
      const token = generation;
      frame = port.request(() => {
        if (token !== generation) return;
        frame = null;
        commit();
      });
    },
    flush() { clear(); commit(); },
    cancel() { clear(); pending = null; },
  };
}
