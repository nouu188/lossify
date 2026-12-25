/** Runs a command and prints what it answers, or why it could not do it. */
export function say(work: () => Promise<string>): void {
  // What it writes, a database above all, is for this account only.
  process.umask(0o077);
  work().then(
    (answer) => console.log(answer),
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    },
  );
}
