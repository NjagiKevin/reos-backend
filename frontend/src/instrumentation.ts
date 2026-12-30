export async function register() {
  if (process.env.VERCEL || process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build')
    return;
  const globalJobs = globalThis as typeof globalThis & { lanaiBilling?: NodeJS.Timeout };
  if (globalJobs.lanaiBilling) return;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const { scheduledBilling } = await import('./lib/database');
      await scheduledBilling();
    } catch {
      console.error('Lanai billing check failed. Will retry in five minutes.');
    } finally {
      running = false;
    }
  };
  globalJobs.lanaiBilling = setInterval(run, 300000);
  globalJobs.lanaiBilling.unref();
  setTimeout(run, 5000).unref();
}
