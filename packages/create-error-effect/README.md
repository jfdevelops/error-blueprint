# @jfdevelops/create-error-effect

Create strongly typed error families for Effect v4.
It takes the same configuration as
[`@jfdevelops/create-error`](../create-error/README.md). Each concrete
definition also supplies a `_tag`. Every error instance exposes that tag and can
be yielded as a failed Effect.

## Install

```sh
pnpm add @jfdevelops/create-error-effect effect
```

The package is ESM only. Bring any validation library that supports Standard
Schema, or pass your own validation function to `definition` and
`defineContext`. Validation must be synchronous, and the definition must
produce an object. The example below uses Zod:

```sh
pnpm add zod
```

## Usage

```ts
import { createError } from '@jfdevelops/create-error-effect';
import { Effect } from 'effect';
import { z } from 'zod';

const createFormError = createError({
  definition: z.object({ code: z.string() }),
  data: {
    property: 'context',
    resolve: ({ input }) => input,
  },
  message: ({ data, implementation }) => implementation({ context: data }),
  properties: ({ definition }) => ({ code: definition.code }),
});

class InvalidFieldError extends createFormError({
  _tag: 'InvalidFieldError',
  code: 'invalidField',
})
  .defineContext(z.object({ field: z.string() }))
  .implement(({ context }) => `${context.field} is invalid`) {}

const program = Effect.gen(function* () {
  return yield* new InvalidFieldError({ field: 'email' });
}).pipe(
  Effect.catchTag('InvalidFieldError', (error) =>
    Effect.succeed(error.context.field),
  ),
);

await Effect.runPromise(program); // "email"
```

## Tags

- `_tag` must be one exact, non-empty string. Plain `string` values and unions
  are type errors.
- `_tag` is removed before the definition schema runs. The schema must not
  declare it, and blueprint callbacks do not receive it on `definition`.
- `properties` and `data.property` cannot replace `_tag`.
- `toJSON` can read `error._tag`.
- The factory's `is` method and `Error` class type `_tag` as `string`, because a
  family can contain many tags.

## Differences from `create-error`

- Errors can be yielded inside `Effect.gen`. They are still native `Error`s.
- Unnamed classes use their tag as `error.name`. A class name or the `name`
  option still wins.
- Errors inherit Effect's `toJSON` by default. Configure `toJSON` to replace it.
- `properties` and `data.property` also cannot replace `pipe` or
  `Effect.TypeId`. `properties` cannot replace `Symbol.iterator`.
- `invariant` and schema validation throw. Inside an Effect they become defects,
  which `catchTag` does not catch.

## License

MIT
