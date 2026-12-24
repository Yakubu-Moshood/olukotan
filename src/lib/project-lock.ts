/** Web and phone: a project is open for writing in one tab at a time. Browsers without Web Locks behave as before. */
const name = (id: string) => `olukotan-project:${id}`;

/** Holds the project until the returned function is called. Null when another tab has it. */
export async function holdProject(id: string): Promise<(() => void) | null> {
  if (!navigator.locks) return () => undefined;
  return new Promise((resolve, reject) => {
    navigator.locks.request(name(id), { ifAvailable: true }, (lock) => {
      if (!lock) { resolve(null); return undefined; }
      return new Promise<void>((release) => resolve(release));
    }).catch(reject);
  });
}

/** Runs work while nobody else can hold the project. False when somebody does. */
export async function withProject(id: string, work: () => Promise<void>): Promise<boolean> {
  const release = await holdProject(id);
  if (!release) return false;
  try { await work(); } finally { release(); }
  return true;
}
