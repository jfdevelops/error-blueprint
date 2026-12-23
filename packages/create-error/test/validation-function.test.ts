import { describe, expect, expectTypeOf, it } from 'vitest';
import { z } from 'zod';

import { createError } from '../src/index.js';

function parseDefinition(input: { code: string }) {
  if (typeof input.code !== 'string') {
    throw new TypeError('code must be a string');
  }

  return { code: input.code.toUpperCase(), length: input.code.length };
}

function parseContext(input: { id: string }) {
  if (typeof input.id !== 'string') {
    throw new RangeError('id must be a string');
  }

  return { id: Number(input.id) };
}

const createLookupError = createError({
  definition: parseDefinition,
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation({ context: data }),
  properties: ({ definition }) => ({
    code: definition.code,
    length: definition.length,
  }),
  toJSON: (error) => ({ code: error.code, context: error.context }),
});

class MissingError extends createLookupError({ code: 'missing' })
  .defineContext(parseContext)
  .implement(({ code, context }) => `${code}: ${context.id}`) {}

describe('validation functions', () => {
  it('uses the returned values and infers their types', () => {
    const error = new MissingError({ id: '42' });

    expectTypeOf(error.code).toEqualTypeOf<string>();
    expectTypeOf(error.length).toEqualTypeOf<number>();
    expectTypeOf(error.context).toEqualTypeOf<{ id: number }>();
    expectTypeOf(error.toJSON()).toEqualTypeOf<{
      code: string;
      context: { id: number };
    }>();
    expectTypeOf(MissingError).constructorParameters.toEqualTypeOf<
      [input: { id: string }, options?: ErrorOptions]
    >();
    expect(error).toMatchObject({
      code: 'MISSING',
      length: 7,
      context: { id: 42 },
      message: 'MISSING: 42',
    });
  });

  it('propagates thrown errors unchanged', () => {
    // @ts-expect-error definition fields must match the function input
    expect(() => createLookupError({ code: 1 })).toThrow(
      new TypeError('code must be a string'),
    );
    // @ts-expect-error constructor input must match the function input
    expect(() => new MissingError({ id: 1 })).toThrow(
      new RangeError('id must be a string'),
    );
  });

  it('can be combined with a Standard Schema', () => {
    const SchemaContextError = createLookupError({ code: 'a' })
      .defineContext(z.object({ id: z.string() }))
      .implement(({ context }) => context.id);
    const createSchemaError = createError({
      definition: z.object({ code: z.string() }),
      data: { property: 'context', resolve: ({ input }) => input },
      message: ({ data, implementation }) => implementation(data),
    });
    const FunctionContextError = createSchemaError({ code: 'a' })
      .defineContext(parseContext)
      .implement(({ id }) => id.toFixed(1));

    expect(new SchemaContextError({ id: 'x' }).message).toBe('x');
    expect(new FunctionContextError({ id: '2' }).message).toBe('2.0');
  });

  it('omits definition fields injected by data.resolve', () => {
    const createScopedError = createError({
      definition: (input: { scope: string }) => ({ scope: input.scope }),
      data: {
        property: 'context',
        resolve: ({ definition, input }) => ({
          ...input,
          scope: definition.scope,
        }),
      },
      message: ({ data, implementation }) => implementation(data),
    });
    const ScopedError = createScopedError({ scope: 'form' })
      .defineContext((input: { field: string; scope: string }) => input)
      .implement(({ field, scope }) => `${scope}.${field}`);

    expect(new ScopedError({ field: 'email' }).message).toBe('form.email');
  });

  it('prefers Standard Schema for callable schemas', () => {
    const schema = z.object({ code: z.string() });
    const callableSchema = Object.assign(
      (_input: number): { wrong: true } => {
        throw new Error('must not be called');
      },
      { '~standard': schema['~standard'] },
    );
    const createCallableError = createError({
      definition: callableSchema,
      data: { property: 'context', resolve: ({ input }) => input },
      message: ({ data, implementation }) => implementation(data),
      properties: ({ definition }) => ({ code: definition.code }),
    });
    const CallableError = createCallableError({ code: 'a' })
      .defineContext(Object.assign(() => 1, { '~standard': schema['~standard'] }))
      .implement(({ code }) => code);

    expect(new CallableError({ code: 'b' })).toMatchObject({
      code: 'a',
      context: { code: 'b' },
    });
  });

  it('rejects asynchronous functions', () => {
    const createAsyncError = createError({
      definition: async (input: { code: string }) => input,
      data: { property: 'context', resolve: ({ input }) => input },
      message: () => 'message',
    });
    const AsyncContextError = createLookupError({ code: 'a' })
      .defineContext(async (input: string) => input)
      .implement(() => 'message');

    expect(() => createAsyncError({ code: 'a' })).toThrow(
      'definition validation must be synchronous',
    );
    expect(() => new AsyncContextError('a')).toThrow(
      'context validation must be synchronous',
    );
  });

  it('requires definition functions to return an object', () => {
    const createInvalidError = createError({
      // @ts-expect-error definitions must be objects
      definition: (input: { code: string }) => input.code,
      data: { property: 'context', resolve: ({ input }) => input },
      message: () => 'message',
    });

    expect(() => createInvalidError({ code: 'a' })).toThrow(
      'definition schema must produce an object',
    );
  });
});
