import {
  createErrorFamily,
  isObjectLike,
  type CreateErrorConfig,
  type ErrorConfigWithoutProperties,
  type ErrorConfigWithProperties,
  type ErrorSchema,
  type ErrorSchemaInput,
  type ErrorSchemaOutput,
  type ExactCreateErrorConfig,
  type SerializedCreateErrorConfig,
} from '@jfdevelops/create-error/internal';
import { Effect } from 'effect';

import type { ErrorFamilyFactory, TagSlot } from './types.js';
import { YieldableError } from './yieldable-error.js';

type KeysOfUnion<Type> = Type extends unknown ? keyof Type : never;

/** Rejects schemas that claim the adapter's `_tag` field. */
type WithoutTag<Schema extends ErrorSchema> = '_tag' extends
  | KeysOfUnion<ErrorSchemaInput<Schema>>
  | KeysOfUnion<ErrorSchemaOutput<Schema>>
  ? { definition: never }
  : unknown;

const reservedProperties: PropertyKey[] = [
  '_tag',
  'pipe',
  Effect.TypeId,
  Symbol.iterator,
];

function prepareDefinition(input: unknown) {
  if (!isObjectLike(input)) {
    throw new TypeError('definition must be an object with a _tag');
  }

  const { _tag: tag, ...definition } = input as Record<string, unknown>;

  if (typeof tag !== 'string' || tag.length === 0) {
    throw new TypeError('definition _tag must be a non-empty string');
  }

  return { definition, name: tag, properties: { _tag: tag } };
}

/**
 * Creates a family of tagged Effect errors with additional properties and
 * typed JSON serialization.
 */
export function createError<
  const Schema extends ErrorSchema,
  const DataConfig extends CreateErrorConfig<Schema>['data'],
  const MessageCallback extends CreateErrorConfig<Schema>['message'],
  const Properties extends object,
  Json,
>(
  config: SerializedCreateErrorConfig<
    Schema,
    ErrorConfigWithProperties<Schema, DataConfig, MessageCallback, Properties>,
    Json,
    TagSlot
  > &
    WithoutTag<Schema>,
): ErrorFamilyFactory<Schema, typeof config>;

/** Creates a family of tagged Effect errors with typed JSON serialization. */
export function createError<
  const Schema extends ErrorSchema,
  const DataConfig extends CreateErrorConfig<Schema>['data'],
  const MessageCallback extends CreateErrorConfig<Schema>['message'],
  Json,
>(
  config: SerializedCreateErrorConfig<
    Schema,
    ErrorConfigWithoutProperties<Schema, DataConfig, MessageCallback>,
    Json,
    TagSlot
  > &
    WithoutTag<Schema>,
): ErrorFamilyFactory<Schema, typeof config>;

/**
 * Creates a family of strongly typed Effect errors.
 *
 * Takes the same configuration as `@jfdevelops/create-error`. Each concrete
 * definition also sets `_tag`, which Effect uses to identify the error.
 *
 * @example
 * ```ts
 * class MissingUserError extends createRequestError({
 *   _tag: 'MissingUserError',
 *   code: 'missingUser',
 * })
 *   .defineContext(z.object({ userId: z.string() }))
 *   .implement(({ userId }) => `User ${userId} was not found`) {}
 *
 * const program = Effect.gen(function* () {
 *   return yield* new MissingUserError({ userId: 'user_123' });
 * });
 * ```
 */
export function createError<
  const Schema extends ErrorSchema,
  const Config extends Omit<CreateErrorConfig<Schema>, 'definition'>,
>(
  config: ExactCreateErrorConfig<Schema, Config> & WithoutTag<Schema>,
): ErrorFamilyFactory<Schema, typeof config>;
export function createError<
  const Schema extends ErrorSchema,
  const Config extends Omit<CreateErrorConfig<Schema>, 'definition'>,
>(
  config: ExactCreateErrorConfig<Schema, Config> & WithoutTag<Schema>,
): ErrorFamilyFactory<Schema, typeof config> {
  return createErrorFamily(
    config as unknown as CreateErrorConfig<ErrorSchema>,
    { BaseError: YieldableError, prepareDefinition, reservedProperties },
  ) as unknown as ErrorFamilyFactory<Schema, typeof config>;
}
