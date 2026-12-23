import { createError } from '@jfdevelops/create-error-effect';
import { z } from 'zod';

export const createPackageError = createError({
  definition: z.object({ code: z.string() }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation({ context: data }),
  properties: ({ definition }) => ({ code: definition.code }),
  toJSON: (error) => ({ tag: error._tag, code: error.code }),
});

export class PackageError extends createPackageError({
  _tag: 'PackageError',
  code: 'package',
})
  .defineContext(z.object({ id: z.string() }))
  .implement(({ context }) => context.id) {}

export const ConstError = createPackageError({
  _tag: 'ConstError',
  code: 'const',
}).implement(() => 'message');

export const createJsonOnlyError = createError({
  definition: z.object({ code: z.string() }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  toJSON: (error) => ({ context: error.context }),
});

export class JsonOnlyError extends createJsonOnlyError({ _tag: 'JsonOnlyError', code: 'code' })
  .defineContext(z.string())
  .implement((context) => context) {}

export const createPropertiesOnlyError = createError({
  definition: z.object({ code: z.string() }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({ code: definition.code }),
});

export class PropertiesOnlyError extends createPropertiesOnlyError({ _tag: 'PropertiesOnlyError', code: 'code' })
  .defineContext(z.string())
  .implement((context) => context) {}

export const createMinimalOnlyError = createError({
  definition: z.object({ code: z.string() }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
});

export class MinimalOnlyError extends createMinimalOnlyError({ _tag: 'MinimalOnlyError', code: 'code' })
  .defineContext(z.string())
  .implement((context) => context) {}

export const createFunctionError = createError({
  definition: (input: { code: string }) => ({ code: input.code }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
});

export class FunctionError extends createFunctionError({ _tag: 'FunctionError', code: 'code' })
  .defineContext((input: { id: string }) => ({ id: Number(input.id) }))
  .implement(({ id }) => `${id}`) {}
