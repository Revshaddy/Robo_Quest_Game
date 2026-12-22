type Parsed<T> = { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };

/** Checks every mission file and explains exactly what is wrong with a bad one. */
export function load<T>(files: Record<string, unknown>, sandboxes: boolean, parse: (d: unknown) => Parsed<T>): T[] {
  return Object.entries(files)
    .filter(([path]) => path.endsWith('-free.json') === sandboxes)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, data]) => {
      const r = parse(data);
      if (!r.success) throw new Error(`${path}: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
      return r.data;
    });
}
