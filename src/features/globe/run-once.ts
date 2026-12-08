export function runOnce(work: () => void): () => void {
  let hasRun = false;

  return () => {
    if (hasRun) return;

    hasRun = true;
    work();
  };
}
