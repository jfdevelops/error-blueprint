import { Cause, Effect, Exit } from 'effect';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { z } from 'zod';

import { createError, invariant } from '../src/index.js';

const createFormError = createError({
  definition: z.strictObject({ code: z.string(), scope: z.string() }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation({ context: data }),
  properties: ({ definition }) => ({ code: definition.code }),
  toJSON: (error) => ({
    tag: error._tag,
    code: error.code,
    context: error.context,
  }),
});

class InvalidFieldError extends createFormError({
  _tag: 'InvalidFieldError',
  code: 'invalidField',
  scope: 'field',
})
  .defineContext(z.object({ field: z.string() }))
  .implement(({ code, context }) => `${code}: ${context.field}`) {}

class MissingFormError extends createFormError({
  _tag: 'MissingFormError',
  code: 'missingForm',
  scope: 'form',
})
  .defineContext(z.object({ formId: z.string() }))
  .implement(({ context }) => context.formId) {}

const createPlainError = createError({
  definition: z.object({ code: z.string() }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
});

describe('tags', () => {
  it('keeps a different literal tag on each class in a family', () => {
    const error = new InvalidFieldError({ field: 'email' });

    expectTypeOf(error._tag).toEqualTypeOf<'InvalidFieldError'>();
    expectTypeOf(error.context).toEqualTypeOf<{ field: string }>();
    expect(error._tag).toBe('InvalidFieldError');
    expect(new MissingFormError({ formId: 'a' })._tag).toBe('MissingFormError');
    expect(error.message).toBe('invalidField: email');
  });

  it('rejects tags that are not one exact string', () => {
    const widened = String('Widened');
    const union = String('A') as 'A' | 'B';
    const pattern = String('xA') as `x${string}`;

    // @ts-expect-error A tag is required.
    expect(() => createPlainError({ code: 'a' })).toThrow('_tag');
    // @ts-expect-error A tag cannot be empty.
    expect(() => createPlainError({ _tag: '', code: 'a' })).toThrow('_tag');
    // @ts-expect-error A tag cannot be a plain string.
    createPlainError({ _tag: widened, code: 'a' });
    // @ts-expect-error A tag cannot be a union.
    createPlainError({ _tag: union, code: 'a' });
    // @ts-expect-error A tag cannot be a pattern.
    createPlainError({ _tag: pattern, code: 'a' });
    // @ts-expect-error Unknown definition fields are rejected.
    createPlainError({ _tag: 'A', code: 'a', extra: true });
    // @ts-expect-error Definition fields are still checked.
    expect(() => createPlainError({ _tag: 'A', code: 1 })).toThrow(/code/);
  });

  it('owns the _tag field', () => {
    createError({
      // @ts-expect-error The schema cannot declare _tag.
      definition: z.object({ _tag: z.string() }),
      data: { property: 'context', resolve: ({ input }) => input },
      message: () => 'message',
    });

    const createProducedError = createError({
      // @ts-expect-error The schema cannot produce _tag.
      definition: z
        .object({ code: z.string() })
        .transform((value) => ({ ...value, _tag: 'other' })),
      data: { property: 'context', resolve: ({ input }) => input },
      message: () => 'message',
    });

    expect(() =>
      createProducedError({ _tag: 'A', code: 'a' } as never),
    ).toThrow('cannot produce "_tag"');

    for (const property of ['_tag', 'pipe']) {
      expect(() =>
        createError({
          definition: z.object({ code: z.string() }),
          data: { property, resolve: ({ input }) => input },
          message: () => 'message',
        }),
      ).toThrow('protected property');
    }

    const createOverwriteError = createError({
      definition: z.object({ code: z.string() }),
      data: { property: 'context', resolve: ({ input }) => input },
      message: () => 'message',
      properties: () => ({ _tag: 'other' }),
    });
    const OverwriteError = createOverwriteError({
      _tag: 'A',
      code: 'a',
    }).implement(() => 'message');

    expect(() => new OverwriteError(undefined)).toThrow('"_tag"');
  });
});

describe('Effect behavior', () => {
  it('fails when yielded and narrows in catchTags', async () => {
    const program = Effect.gen(function* () {
      if (Date.now() < 0) {
        return yield* new MissingFormError({ formId: 'form' });
      }

      return yield* new InvalidFieldError({ field: 'email' });
    });

    expectTypeOf<Effect.Error<typeof program>>().toEqualTypeOf<
      InvalidFieldError | MissingFormError
    >();

    const recovered = program.pipe(
      Effect.catchTags({
        InvalidFieldError: (error) => Effect.succeed(error.context.field),
        MissingFormError: (error) => Effect.succeed(error.context.formId),
      }),
    );

    expectTypeOf<Effect.Error<typeof recovered>>().toBeNever();
    expect(await Effect.runPromise(recovered)).toBe('email');
  });

  it('narrows errors stored in a const in catchTag', async () => {
    const OfflineError = createPlainError({ _tag: 'OfflineError', code: 'a' })
      .defineContext(z.string())
      .implement((service) => service);
    const result = Effect.fail(new OfflineError('billing')).pipe(
      Effect.catchTag('OfflineError', (error) => Effect.succeed(error.context)),
    );

    expectTypeOf(result).toEqualTypeOf<Effect.Effect<string>>();
    expect(await Effect.runPromise(result)).toBe('billing');
  });

  it('turns a failed invariant into a defect', async () => {
    const exit = await Effect.runPromiseExit(
      Effect.sync(() => {
        InvalidFieldError.invariant(false, { field: 'email' });
      }),
    );

    expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true);
  });
});

describe('core behavior', () => {
  it('keeps native error and family identity', () => {
    const cause = new Error('cause');
    const error: unknown = new InvalidFieldError({ field: 'email' }, { cause });

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(createFormError.Error);
    expect(createPlainError.is(error)).toBe(false);

    if (!createFormError.is(error)) {
      throw new Error('expected a form error');
    }

    expectTypeOf(error._tag).toEqualTypeOf<string>();
    expect(error.cause).toBe(cause);
    expect(error.stack).toContain('invalidField: email');
  });

  it.each([undefined, null, 0, 'cause'])('keeps cause %s native', (cause) => {
    const error = new InvalidFieldError({ field: 'email' }, { cause });

    expect(Object.getOwnPropertyDescriptor(error, 'cause')).toEqual({
      configurable: true,
      enumerable: false,
      value: cause,
      writable: true,
    });
    expect(Object.keys(error)).not.toContain('message');
  });

  it('only adds a cause when one is supplied', () => {
    expect(Object.hasOwn(new InvalidFieldError({ field: 'a' }), 'cause')).toBe(
      false,
    );
  });

  it('resolves the name from the class, then the option, then the tag', () => {
    const builder = createPlainError({ _tag: 'Tag', code: 'a' });
    const Unnamed = builder.implement(() => 'message');
    const Named = builder.implement(() => 'message', { name: 'Named' });

    class Subclass extends Unnamed {}

    expect(new Unnamed(undefined).name).toBe('Tag');
    expect(new Named(undefined).name).toBe('Named');
    expect(new Subclass(undefined).name).toBe('Subclass');
    expect(new Subclass(undefined)._tag).toBe('Tag');
  });

  it('types configured JSON and otherwise uses the Effect default', () => {
    const json = new InvalidFieldError({ field: 'email' }).toJSON();

    expectTypeOf(json.tag).toEqualTypeOf<'InvalidFieldError'>();
    expectTypeOf(json.context).toEqualTypeOf<{ field: string }>();
    expect(json).toEqual({
      tag: 'InvalidFieldError',
      code: 'invalidField',
      context: { field: 'email' },
    });

    const PlainError = createPlainError({
      _tag: 'PlainError',
      code: 'a',
    }).implement((value: string) => value);

    expect(new PlainError('value').toJSON()).toMatchObject({
      _tag: 'PlainError',
      context: 'value',
      message: 'value',
    });
  });

  it('narrows with the standalone invariant', () => {
    const value = 'value' as string | undefined;

    invariant(InvalidFieldError, value, { field: 'email' });
    expectTypeOf(value).toEqualTypeOf<string>();
    expect(() =>
      invariant(InvalidFieldError, false, () => ({ field: 'email' })),
    ).toThrow(InvalidFieldError);
  });

  it('starts invariant stack traces at the caller', () => {
    function callStandaloneInvariant() {
      invariant(InvalidFieldError, false, { field: 'email' });
    }

    function callStaticInvariant() {
      InvalidFieldError.invariant(false, { field: 'email' });
    }

    for (const caller of [callStandaloneInvariant, callStaticInvariant]) {
      let thrown: unknown;

      try {
        caller();
      } catch (error) {
        thrown = error;
      }

      const [header, firstFrame] = (thrown as Error).stack?.split('\n') ?? [];

      expect(header).toContain('invalidField: email');
      expect(firstFrame).toContain(caller.name);
    }
  });
});

describe('validation functions', () => {
  it('validates without a schema library', () => {
    const createFunctionError = createError({
      definition: (input: { code: string }) => {
        expect(input).not.toHaveProperty('_tag');

        return { code: input.code };
      },
      data: { property: 'context', resolve: ({ input }) => input },
      message: ({ data, implementation }) => implementation({ context: data }),
    });

    class FunctionError extends createFunctionError({
      _tag: 'FunctionError',
      code: 'a',
    })
      .defineContext((input: { id: string }) => ({ id: Number(input.id) }))
      .implement(({ code, context }) => `${code}: ${context.id}`) {}

    const error = new FunctionError({ id: '1' });

    expectTypeOf(error._tag).toEqualTypeOf<'FunctionError'>();
    expectTypeOf(error.context).toEqualTypeOf<{ id: number }>();
    expect(error).toMatchObject({ _tag: 'FunctionError', message: 'a: 1' });
  });

  it('rejects functions that claim the tag', () => {
    const createTaggedError = createError({
      // @ts-expect-error `_tag` belongs to the adapter
      definition: (input: { code: string }) => ({ ...input, _tag: 'Claimed' }),
      data: { property: 'context', resolve: ({ input }) => input },
      message: () => 'message',
    });

    expect(() => createTaggedError({ _tag: 'A', code: 'a' })).toThrow(
      'definition schema cannot produce "_tag"',
    );
  });
});
