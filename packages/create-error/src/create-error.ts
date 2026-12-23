import type {
  ErrorConfigWithProperties,
  ErrorConfigWithoutProperties,
  ExactCreateErrorConfig,
  SerializedCreateErrorConfig,
} from './config.js';
import { createErrorFamily, throwUnless } from './family.js';
import type { ErrorSchema } from './schema.js';
import type {
  CreateErrorConfig,
  ErrorFamilyFactory,
  InvariantInput,
} from './types.js';

/**
 * Throws `ErrorClass` when `condition` is falsy.
 *
 * Works like the static `ErrorClass.invariant`, but can also be used with
 * classes stored in a `const`, where TypeScript does not allow assertion
 * methods. A function can be supplied as `input` to avoid constructing error
 * data unless the invariant fails.
 *
 * @example
 * ```ts
 * const MissingUserError = createRequestError({ code: 'missingUser' })
 *   .implement(({ code }) => `${code}: user was not found`);
 *
 * invariant(MissingUserError, user, () => ({ userId }));
 *
 * user.id; // narrowed to the truthy branch
 * ```
 */
export function invariant<Condition, Input>(
  ErrorClass: new (input: Input, options?: ErrorOptions) => Error,
  condition: Condition,
  input: InvariantInput<Input>,
  options?: ErrorOptions,
): asserts condition {
  throwUnless(ErrorClass, condition, input, options, invariant);
}

/**
 * Creates an error family with additional instance properties and typed JSON
 * serialization.
 *
 * @param config Defines the family, its public properties, and its serialized
 * representation.
 * @returns A callable factory with a shared `.Error` base class.
 *
 * @example
 * ```ts
 * const createApiError = createError({
 *   definition: z.object({ code: z.string() }),
 *   data: {
 *     property: 'context',
 *     resolve: ({ input }) => input,
 *   },
 *   message: ({ data, implementation }) => implementation(data),
 *   properties: ({ definition }) => ({ code: definition.code }),
 *   toJSON: (error) => ({
 *     code: error.code,
 *     context: error.context,
 *     message: error.message,
 *   }),
 * });
 * ```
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
    ErrorConfigWithProperties<
      Schema,
      DataConfig,
      MessageCallback,
      Properties
    >,
    Json
  >,
): ErrorFamilyFactory<Schema, typeof config>;

/**
 * Creates an error family with typed JSON serialization and no additional
 * instance properties.
 *
 * @param config Defines the family and its serialized representation.
 * @returns A callable factory with a shared `.Error` base class.
 *
 * @example
 * ```ts
 * const createLogError = createError({
 *   definition: z.object({ code: z.string() }),
 *   data: {
 *     property: 'details',
 *     resolve: ({ input }) => input,
 *   },
 *   message: ({ data, implementation }) => implementation(data),
 *   toJSON: (error) => ({
 *     details: error.details,
 *     message: error.message,
 *   }),
 * });
 * ```
 */
export function createError<
  const Schema extends ErrorSchema,
  const DataConfig extends CreateErrorConfig<Schema>['data'],
  const MessageCallback extends CreateErrorConfig<Schema>['message'],
  Json,
>(
  config: SerializedCreateErrorConfig<
    Schema,
    ErrorConfigWithoutProperties<Schema, DataConfig, MessageCallback>,
    Json
  >,
): ErrorFamilyFactory<Schema, typeof config>;

/**
 * Creates a configurable family of strongly typed error classes.
 *
 * Callback execution order is `data.resolve`, optional context validation,
 * `message`, then `properties`. Parsed definition output and constructor data
 * are inferred without explicit generic arguments or `as const`.
 *
 * `definition` accepts a Standard Schema or a function that returns the
 * validated definition.
 *
 * @param config Defines the family's validation, data lifecycle, message, and
 * optional public properties.
 * @returns A callable factory with a shared `.Error` base class.
 *
 * @example
 * ```ts
 * const createRequestError = createError({
 *   definition: z.object({ code: z.string() }),
 *   data: {
 *     property: 'context',
 *     resolve: ({ input }) => input,
 *   },
 *   message: ({ data, implementation }) => implementation(data),
 *   properties: ({ definition }) => ({ code: definition.code }),
 * });
 * ```
 */
export function createError<
  const Schema extends ErrorSchema,
  const Config extends Omit<CreateErrorConfig<Schema>, 'definition'>,
>(
  config: ExactCreateErrorConfig<Schema, Config>,
): ErrorFamilyFactory<Schema, typeof config>;
export function createError<
  const Schema extends ErrorSchema,
  const Config extends Omit<CreateErrorConfig<Schema>, 'definition'>,
>(
  config: ExactCreateErrorConfig<Schema, Config>,
): ErrorFamilyFactory<Schema, typeof config> {
  return createErrorFamily(
    config as CreateErrorConfig<ErrorSchema>,
  ) as unknown as ErrorFamilyFactory<Schema, typeof config>;
}
