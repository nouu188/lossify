/** For commands that delete every row: never on a database online, which is somebody's real club. */
export function assertFile(url = 'file:./dev.db'): void {
  if (!url.startsWith('file:'))
    throw new Error(
      'Not done: DATABASE_URL is not a file on this computer, and this deletes every row.',
    );
}
