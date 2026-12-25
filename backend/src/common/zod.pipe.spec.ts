import { z } from 'zod';
import { ZodPipe, ParseIdPipe } from './zod.pipe';
import { AppError } from './app-error';

describe('ZodPipe', () => {
  const schema = z.object({
    endsAt: z.string().min(3, { error: 'Too short' }),
  });

  it('returns the parsed value on success', () => {
    expect(new ZodPipe(schema, 'body').transform({ endsAt: 'abc' })).toEqual({
      endsAt: 'abc',
    });
  });

  it('throws 422 validation/failed with body.<path> entries on failure', () => {
    const pipe = new ZodPipe(schema, 'body');
    try {
      pipe.transform({ endsAt: 'a' });
      throw new Error('expected a throw');
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      const err = e as AppError;
      expect(err.status).toBe(422);
      expect(err.code).toBe('validation/failed');
      expect(err.extras.errors).toEqual([
        {
          path: 'body.endsAt',
          message: 'Too short',
          reason: 'field/wrong',
        },
      ]);
    }
  });

  it('treats a missing value as an empty object', () => {
    expect(() => new ZodPipe(schema, 'query').transform(undefined)).toThrow(
      AppError,
    );
  });
});

describe('ParseIdPipe', () => {
  it('accepts a uuid and answers 404 for anything else', () => {
    const pipe = new ParseIdPipe();
    const id = '0197a3f0-1b2c-7d4e-8f90-123456789abc';
    expect(pipe.transform(id)).toBe(id);
    try {
      pipe.transform('not-an-id');
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).status).toBe(404);
    }
  });
});
