export type ConfirmState = { clicked: boolean; loading: boolean; pending: boolean };
type Options<E> = {
  confirm: (event: E) => unknown;
  close: () => void;
  loading: (value: boolean) => void;
  transaction: (action: () => void) => void;
  current: () => boolean;
};

// HTTP binding 返回真实 Promise；本地动作返回 undefined，与 ActionButton 的两条路径一致。
export function createConfirmAction<E>(options: Options<E>) {
  let clicked = false,
    loading = false,
    pending = false,
    sequence = 0;
  const setLoading = (value: boolean) => {
    loading = value;
    options.loading(value);
  };
  return {
    click(event: E): Promise<void> | undefined {
      if (clicked) return;
      clicked = true;
      const value = options.confirm(event);
      const then =
        value !== null && value !== undefined ? Reflect.get(Object(value), "then") : undefined;
      if (typeof then !== "function") {
        clicked = false;
        options.close();
        return;
      }
      setLoading(true);
      const request = ++sequence;
      pending = true;
      return new Promise<void>((resolve, reject) => {
        then.call(
          value,
          () => {
            if (request !== sequence || !options.current()) {
              resolve();
              return;
            }
            try {
              options.transaction(() => {
                setLoading(false);
                options.close();
                clicked = false;
                pending = false;
              });
              resolve();
            } catch (error) {
              reject(error);
            }
          },
          (error: unknown) => {
            if (request !== sequence || !options.current()) {
              resolve();
              return;
            }
            try {
              options.transaction(() => {
                setLoading(false);
                clicked = false;
                pending = false;
              });
            } catch (cleanup) {
              reject(new AggregateError([error, cleanup], "popconfirm: rejection cleanup failed"));
              return;
            }
            reject(error);
          },
        );
      });
    },
    snapshot: (): ConfirmState => ({ clicked, loading, pending }),
    restore(state: ConfirmState): void {
      // 重挂后的原 HTTP owner 已取消；不制造一个没有对应 Promise 的永久 loading。
      const continuing = state.pending && pending;
      clicked = state.pending ? continuing : state.clicked;
      loading = state.pending ? continuing && state.loading : state.loading;
      pending = continuing;
      options.loading(loading);
    },
    dispose(): void {
      sequence++;
      pending = false;
    },
  };
}
