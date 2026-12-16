// AntGo's portable entry. Derivative and alias rules are the pinned upstream sources.
import defaultAlgorithm from './themes/default';
import darkAlgorithm from './themes/dark';
import compactAlgorithm from './themes/compact';
import seed from './themes/seed';
import alias from './util/alias';
import { run } from '@antgo/go-algorithm';

export { seed };
export function compute(override: Record<string, unknown>, algorithms: string[]) {
  const token = { ...seed, ...override };
  return derive(token, override, algorithms);
}
export function builtin(name, token, previous) {
  const implementations = { default: defaultAlgorithm, dark: darkAlgorithm, compact: compactAlgorithm };
  return implementations[name](token, previous);
}
export function derive(token, override, algorithms, component = '') {
  let result;
  algorithms.forEach((name) => {
    if (name === 'default' || name === 'dark' || name === 'compact') result = builtin(name, token, result);
    else result = run(name, token, result, component);
  });
  return alias({ ...result, override });
}
