---
title: Recipes
description: Normalize data, preserve causes, serialize and report errors, and assert conditions.
order: 20
---

Use constructor normalization, context transformations, causes, serialization, assertions, and error reporting to adapt errors to your application.

In this guide you will:

- Normalize constructor input.
- Transform validated context.
- Validate without a schema library.
- Preserve causes and choose JSON fields.
- Assert conditions and report errors to logs and traces.

## Normalize input with definition values

Use `data.resolve` to add shared metadata before context validation. The
constructor only needs the fields that were not supplied from the definition.

```ts
import { createError } from '@jfdevelops/create-error';
import { z } from 'zod';

const createFieldError = createError({
  definition: z.object({ section: z.literal('profile') }),
  data: {
    property: 'context',
    resolve: ({ definition, input }) => ({
      ...input,
      section: definition.section,
    }),
  },
  message: ({ data, implementation }) => implementation(data),
});

class InvalidFieldError extends createFieldError({ section: 'profile' })
  .defineContext(z.object({ field: z.string(), section: z.literal('profile') }))
  .implement(({ field, section }) => `${section}.${field} is invalid`) {}

const error = new InvalidFieldError({ field: 'email' });
error.context.section; // "profile"
```

## Transform context

The constructor accepts the context schema's input, and the implementation and
stored property receive its parsed output. This example stands alone.

```ts
import { createError } from '@jfdevelops/create-error';
import { z } from 'zod';

const createLookupError = createError({
  definition: z.object({ code: z.string() }),
  data: {
    property: 'resourceId',
    resolve: ({ input }) => input,
  },
  message: ({ data, implementation }) => implementation(data),
});

class MissingResourceError extends createLookupError({ code: 'missingResource' })
  .defineContext(z.string().trim().transform((value) => Number(value)))
  .implement((resourceId) => `Resource ${resourceId} was not found`) {}

const error = new MissingResourceError(' 42 ');
error.resourceId; // 42 (number)
```

Without `defineContext`, the same factory can infer data from an annotated
implementation parameter. This does not validate input at runtime:

```ts
class MissingSlugError extends createLookupError({ code: 'missingSlug' })
  .implement((slug: string) => `Resource ${slug} was not found`) {}

new MissingSlugError('welcome');
```

## Validate without a schema library

Pass a function to `definition` or `defineContext` when you don't want to add a
schema library to your bundle, for example inside another library. Return the
validated value, or throw to reject the input.

```ts
import { createError } from '@jfdevelops/create-error';

const createStorageError = createError({
  definition: (input: { code: string }) => {
    if (typeof input.code !== 'string') {
      throw new TypeError('code must be a string');
    }

    return { code: input.code };
  },
  data: {
    property: 'context',
    resolve: ({ input }) => input,
  },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({ code: definition.code }),
});

class MissingKeyError extends createStorageError({ code: 'missingKey' })
  .defineContext((input: { key: string }) => {
    if (typeof input.key !== 'string') {
      throw new TypeError('key must be a string');
    }

    return { key: input.key };
  })
  .implement(({ key }) => `Key ${key} was not found`) {}

const error = new MissingKeyError({ key: 'session' });
error.context.key; // "session"
```

Annotate the function's parameter. Its type is the accepted input, and the return
type is the validated value. The function must be synchronous, and a `definition`
function must return an object. Errors it throws reach the caller unchanged.

You can mix both styles, such as a function for `definition` and a schema for
`defineContext`.

> **Warning:** Return the validated value, not a pass or fail result. A
> `defineContext` function that returns nothing stores `undefined`, and one that
> returns `true` or `false` stores that boolean. A `definition` function that
> does either throws a `TypeError`.

## Preserve a cause and serialize selected fields

Choose an explicit JSON representation when sending errors to logs or clients.
Native `Error` fields are not all enumerable. Without a configured `toJSON`,
ordinary JSON serialization follows the instance's enumerable properties.

```ts
import { createError } from '@jfdevelops/create-error';
import { z } from 'zod';

const createServiceError = createError({
  definition: z.object({ code: z.string() }),
  data: {
    property: 'context',
    resolve: ({ input }) => input,
  },
  message: ({ data, implementation }) => implementation(data),
  properties: ({ definition }) => ({ code: definition.code }),
  toJSON: (error) => ({
    name: error.name,
    code: error.code,
    message: error.message,
  }),
});

class UnavailableError extends createServiceError({ code: 'unavailable' })
  .defineContext(z.object({ service: z.string() }))
  .implement(({ service }) => `${service} is unavailable`) {}

const cause = new Error('Connection refused');
const error = new UnavailableError({ service: 'billing' }, { cause });

error.cause === cause; // true
JSON.stringify(error);
// {"name":"UnavailableError","code":"unavailable","message":"billing is unavailable"}
```

The serializer above deliberately selects public fields. Include context, cause,
or stack only if they belong in your serialized contract. Parsing the JSON does
not create an `UnavailableError` instance.

## Assert a condition

Using `UnavailableError` from the preceding example:

```ts
function requireService(service: { name: string } | undefined) {
  UnavailableError.invariant(service, () => ({ service: 'billing' }));

  return service.name;
}
```

`service` is narrowed after the assertion, and the context producer runs only
when it is missing. For a generated class stored in a variable, use the
standalone assertion function:

```ts
import { invariant } from '@jfdevelops/create-error';

const OfflineError = createServiceError({ code: 'offline' })
  .defineContext(z.object({ service: z.string() }))
  .implement(({ service }) => `${service} is offline`, { name: 'OfflineError' });

function requireConnection(connection: { id: string } | undefined) {
  invariant(OfflineError, connection, () => ({ service: 'billing' }));

  return connection.id;
}
```

## Report errors at a boundary

Creating an error does not log or trace it. Report errors where your application
handles them, such as a request handler or job runner, so that errors your code
catches and recovers from are not counted as failures.

This example uses `createServiceError` from
[Preserve a cause and serialize selected fields](#preserve-a-cause-and-serialize-selected-fields),
your application's own `logger`, and the OpenTelemetry API:

```ts
import { SpanStatusCode, type Span } from '@opentelemetry/api';

import { logger } from './logger.js';

function reportError(error: unknown, span: Span) {
  span.setStatus({ code: SpanStatusCode.ERROR });

  if (createServiceError.is(error)) {
    span.setAttribute('error.type', error.code);
    logger.error({ ...error.toJSON(), stack: error.stack });

    return;
  }

  span.setAttribute('error.type', '_OTHER');
  logger.error(error);
}
```

`createServiceError.is` matches every error in the family, so one check covers
them all. Call `toJSON()` yourself, because some loggers serialize errors their
own way and can include fields you left out. Add log-only fields such as `stack`
to the logged object, not to `toJSON`, which also controls what clients receive.

`_OTHER` is OpenTelemetry's fallback value for errors you have not classified.

Group errors and label metrics by `code` or `name`. Messages and context can hold
a different value for every error, which creates too many labels, and they can
contain sensitive data.

## Next steps

- [Customize shared behavior](customize-errors.md).
- [Inspect the generated API](../reference/index.md).
