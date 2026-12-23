import { z } from 'zod';

import { createError } from '@jfdevelops/create-error';

export const createPackageError = createError({
  definition: z.object({
    code: z.string(),
    scope: z.string(),
  }),
  data: {
    property: 'context',
    resolve({ definition, input }) {
      return { ...input, scope: definition.scope };
    },
  },
  message({ definition, data, implementation }) {
    return implementation({
      context: data,
      scope: definition.scope,
    });
  },
  properties({ definition, data }) {
    return {
      code: definition.code,
      context: data,
      scope: definition.scope,
    };
  },
});

export const PackageError = createPackageError.Error;

export class MissingValueError extends createPackageError({
  code: 'missingValue',
  scope: 'package',
})
  .defineContext(
    z.object({
      scope: z.literal('package'),
      value: z.string(),
    }),
  )
  .implement(({ code, context }) => `${code}: ${context.value}`) {}

export const createJsonOnlyError = createError({
  definition: z.object({ code: z.string() }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  toJSON: (error) => ({ context: error.context }),
});

export class JsonOnlyError extends createJsonOnlyError({ code: 'code' })
  .defineContext(z.string())
  .implement((context) => context) {}

export const createPropertiesAndJsonError = createError({
  definition: z.object({ code: z.string() }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({ code: definition.code }),
  toJSON: (error) => ({ code: error.code, context: error.context }),
});

export class PropertiesAndJsonError extends createPropertiesAndJsonError({
  code: 'code',
})
  .defineContext(z.string())
  .implement((context) => context) {}

export const createPropertiesOnlyError = createError({
  definition: z.object({ code: z.string() }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({ code: definition.code }),
});

export class PropertiesOnlyError extends createPropertiesOnlyError({ code: 'code' })
  .defineContext(z.string())
  .implement((context) => context) {}

export const createMinimalOnlyError = createError({
  definition: z.object({ code: z.string() }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
});

export class MinimalOnlyError extends createMinimalOnlyError({ code: 'code' })
  .defineContext(z.string())
  .implement((context) => context) {}

export const createFunctionError = createError({
  definition: (input: { code: string }) => ({ code: input.code }),
  data: { property: 'context', resolve: ({ input }) => input },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({ code: definition.code }),
});

export class FunctionError extends createFunctionError({ code: 'code' })
  .defineContext((input: { id: string }) => ({ id: Number(input.id) }))
  .implement(({ id }) => `${id}`) {}
