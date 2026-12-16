// antd6.6.7 throttleByAnimationFrame保留同一帧的第一次调用参数。
export function createScrollThrottle<T>(callback: (value: T) => void) {
  let frame = 0,
    pending: { value: T } | undefined;
  const cancel = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pending = undefined;
  };
  return {
    request(value: T) {
      if (pending) return;
      const task = { value };
      pending = task;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (pending !== task) return;
        pending = undefined;
        callback(task.value);
      });
    },
    cancel,
    snapshot: () => pending,
  };
}
