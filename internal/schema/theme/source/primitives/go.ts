// Go algorithms only execute in the application's explicit server registry.
export function run(name: string): never {
  throw new Error(`theme: ${name} requires the configured theme endpoint`);
}
