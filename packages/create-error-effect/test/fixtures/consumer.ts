import { Effect } from 'effect';
import { expectTypeOf } from 'vitest';

import { ConstError, PackageError } from './declarations.js';

const program = Effect.gen(function* () {
  if (Date.now() > 0) {
    return yield* new ConstError(undefined);
  }

  return yield* new PackageError({ id: 'id' });
}).pipe(
  Effect.catchTag('PackageError', (error) => Effect.succeed(error.context.id)),
);
const json = new PackageError({ id: 'id' }).toJSON();

expectTypeOf<Effect.Error<typeof program>>().toEqualTypeOf<
  InstanceType<typeof ConstError>
>();
expectTypeOf(json.tag).toEqualTypeOf<'PackageError'>();
