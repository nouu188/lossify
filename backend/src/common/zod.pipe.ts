import { Body, Param, PipeTransform, Query } from '@nestjs/common';
import type { z } from 'zod';
import { idSchema } from '../contracts/api';
import { fieldError, notFound, validation } from './app-error';

/** Validates body or query with a contract schema. Failure → 422 validation/failed with dot paths. */
export class ZodPipe implements PipeTransform {
  constructor(
    private readonly schema: z.ZodType,
    private readonly location: 'body' | 'query',
  ) {}

  transform(value: unknown): unknown {
    const r = this.schema.safeParse(value ?? {});
    if (r.success) return r.data;
    throw validation(
      r.error.issues.map((i) =>
        fieldError([this.location, ...i.path.map(String)].join('.'), i.message),
      ),
    );
  }
}

/** A malformed id is "not found" (users follow bad links). */
export class ParseIdPipe implements PipeTransform {
  transform(value: unknown): string {
    if (!idSchema.safeParse(value).success) throw notFound();
    return value as string;
  }
}

export const IdParam = (name: string) => Param(name, new ParseIdPipe());
export const Body$ = (schema: z.ZodType) => Body(new ZodPipe(schema, 'body'));
export const Query$ = (schema: z.ZodType) =>
  Query(new ZodPipe(schema, 'query'));
