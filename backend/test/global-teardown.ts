export default function globalTeardown(): void {
  globalThis.standIn?.kill();
}
