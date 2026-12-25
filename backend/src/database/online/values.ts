import type { SqlValue } from './hrana';

/** How Prisma describes an argument of a statement. */
export interface ArgType {
  scalarType: string;
}

/** The same values as Prisma's adapter for a file gives to SQLite (mapArg there), so that both databases hold the same. */
export function valueOf(arg: unknown, type: ArgType | undefined): SqlValue {
  if (arg === null || arg === undefined) return null;
  if (typeof arg === 'string')
    switch (type?.scalarType) {
      case 'int':
      case 'bigint':
        return BigInt(arg);
      case 'float':
      case 'decimal':
        return Number.parseFloat(arg);
      case 'datetime':
        return asText(new Date(arg));
      case 'bytes':
        return Buffer.from(arg, 'base64');
      default:
        return arg;
    }
  if (typeof arg === 'boolean') return arg ? 1n : 0n;
  if (arg instanceof Date) return asText(arg);
  if (typeof arg === 'number' || typeof arg === 'bigint') return arg;
  if (arg instanceof Uint8Array) return arg;
  throw new Error(`Not a value for the database: ${typeof arg}`);
}

const asText = (date: Date) => date.toISOString().replace('Z', '+00:00');
