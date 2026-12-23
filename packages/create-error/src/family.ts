import type { StandardSchemaV1 } from '@standard-schema/spec';

import type { ErrorSchema, ValidationFunction } from './schema.js';
import type {
  CreateErrorConfig,
  ImplementOptions,
  InvariantInput,
} from './types.js';

type RuntimeImplementation = (argument: unknown) => string;

/** A concrete definition after an adapter removes its own fields. */
export interface PreparedDefinition {
  /** The value passed to the definition schema. */
  definition: unknown;

  /** The class name used when the consumer does not supply one. */
  name?: string;

  /** Fixed properties assigned to every instance of the concrete class. */
  properties: Record<string, unknown>;
}

/** Customizes the family runtime for another error ecosystem. */
export interface ErrorFamilyAdapter {
  BaseError?: new (message: string, options?: ErrorOptions) => Error;
  reservedProperties?: Iterable<PropertyKey>;
  prepareDefinition?(definition: unknown): PreparedDefinition;
}

const protectedPropertyNames: ReadonlySet<PropertyKey> = new Set([
  'name',
  'message',
  'stack',
  'cause',
  'constructor',
  'prototype',
]);

export function isObjectLike(value: unknown): value is object {
  return (
    value !== null && (typeof value === 'object' || typeof value === 'function')
  );
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return isObjectLike(value) && typeof Reflect.get(value, 'then') === 'function';
}

function isPlainObject(value: unknown): value is Record<PropertyKey, unknown> {
  if (!isObjectLike(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
}

function includeDefinition(
  argument: unknown,
  definition: object,
): unknown {
  if (!isPlainObject(argument)) {
    return argument;
  }

  return { ...definition, ...argument };
}

/** Callable Standard Schemas, such as ArkType types, are not plain functions. */
function isValidationFunction(schema: unknown): schema is ValidationFunction {
  return typeof schema === 'function' && !('~standard' in schema);
}

function validateSchema(schema: unknown, subject: string) {
  if (isValidationFunction(schema)) {
    return;
  }

  if (!isObjectLike(schema)) {
    throw new TypeError(
      `${subject} must be a Standard Schema object or a validation function`,
    );
  }

  const standard = Reflect.get(schema, '~standard') as unknown;

  if (
    !isObjectLike(standard) ||
    Reflect.get(standard, 'version') !== 1 ||
    typeof Reflect.get(standard, 'vendor') !== 'string' ||
    typeof Reflect.get(standard, 'validate') !== 'function'
  ) {
    throw new TypeError(`${subject} must implement Standard Schema V1`);
  }
}

function validateCallback(value: unknown, subject: string, optional = false) {
  if (optional && value === undefined) {
    return;
  }

  if (typeof value !== 'function') {
    throw new TypeError(`${subject} must be a function`);
  }
}

function validateBlueprint(
  config: CreateErrorConfig<ErrorSchema>,
  reservedProperties: ReadonlySet<PropertyKey>,
) {
  validateSchema(config.definition, 'definition');

  if (!isObjectLike(config.data)) {
    throw new TypeError('data must be an object');
  }

  validateCallback(config.data.resolve, 'data.resolve');
  validateCallback(config.message, 'message');
  validateCallback(config.properties, 'properties', true);
  validateCallback(config.toJSON, 'toJSON', true);

  if (
    typeof config.data.property !== 'string' ||
    config.data.property.length === 0
  ) {
    throw new TypeError('data.property must be a non-empty string');
  }

  if (reservedProperties.has(config.data.property)) {
    throw new TypeError(
      `data.property cannot overwrite protected property "${config.data.property}"`,
    );
  }
}

function formatIssuePath(path: StandardSchemaV1.Issue['path']) {
  if (!path?.length) {
    return '';
  }

  const keys = path.map((segment) =>
    typeof segment === 'object' ? segment.key : segment,
  );

  return `${keys.map(String).join('.')}: `;
}

function parseSchema(schema: ErrorSchema, input: unknown, subject: string) {
  if (isValidationFunction(schema)) {
    const output = schema(input as never);

    if (isPromiseLike(output)) {
      throw new TypeError(`${subject} validation must be synchronous`);
    }

    return output;
  }

  const result = schema['~standard'].validate(input);

  if (isPromiseLike(result)) {
    throw new TypeError(`${subject} schema validation must be synchronous`);
  }

  if (result.issues) {
    const details = result.issues
      .map((issue) => `${formatIssuePath(issue.path)}${issue.message}`)
      .join('; ');

    throw new TypeError(`Invalid error ${subject}: ${details}`);
  }

  return result.value;
}

function parseDefinition(schema: ErrorSchema, definition: unknown) {
  const parsedDefinition = parseSchema(schema, definition, 'definition');

  if (!isObjectLike(parsedDefinition)) {
    throw new TypeError('definition schema must produce an object');
  }

  return parsedDefinition;
}

function assignProperties(
  error: Error & Record<string, unknown>,
  properties: object,
  dataProperty: string,
  data: unknown,
  reservedProperties: ReadonlySet<PropertyKey>,
) {
  for (const key of Reflect.ownKeys(properties)) {
    if (reservedProperties.has(key)) {
      throw new TypeError(
        `Cannot overwrite protected error property "${String(key)}"`,
      );
    }

    const descriptor = Object.getOwnPropertyDescriptor(properties, key);

    if (!descriptor) {
      continue;
    }

    if (
      key === dataProperty &&
      (!('value' in descriptor) || descriptor.value !== data)
    ) {
      throw new TypeError(`Cannot overwrite resolved data property "${dataProperty}"`);
    }

    Object.defineProperty(error, key, descriptor);
  }
}

/** `captureStackTrace` is not available in every runtime. */
type StackCapturingError = ErrorConstructor & {
  captureStackTrace?(error: Error, caller: Function): void;
};

/** Starts the stack trace at the code that called `caller`, where supported. */
function trimStackTrace(error: Error, caller: Function) {
  const { captureStackTrace } = Error as StackCapturingError;

  // Capturing throws on frozen errors, which would hide the original error.
  if (typeof captureStackTrace === 'function' && Object.isExtensible(error)) {
    captureStackTrace(error, caller);
  }
}

export function throwUnless<Input>(
  ErrorClass: new (input: Input, options?: ErrorOptions) => Error,
  condition: unknown,
  input: InvariantInput<Input>,
  options: ErrorOptions | undefined,
  caller: Function,
) {
  if (condition) {
    return;
  }

  const resolvedInput =
    typeof input === 'function' ? (input as () => Input)() : (input as Input);

  const error = new ErrorClass(resolvedInput, options);

  trimStackTrace(error, caller);

  throw error;
}

/** Creates the untyped runtime shared by every `createError` entry point. */
export function createErrorFamily(
  config: CreateErrorConfig<ErrorSchema>,
  adapter: ErrorFamilyAdapter = {},
) {
  const BaseError = adapter.BaseError ?? Error;
  const reservedProperties = new Set([
    ...protectedPropertyNames,
    ...(adapter.reservedProperties ?? []),
  ]);

  validateBlueprint(config, reservedProperties);

  class FamilyError extends BaseError {
    static invariant<Condition, Input>(
      this: new (input: Input, options?: ErrorOptions) => Error,
      condition: Condition,
      input: InvariantInput<Input>,
      options?: ErrorOptions,
    ): asserts condition {
      throwUnless(this, condition, input, options, FamilyError.invariant);
    }

    constructor(message: string, options?: ErrorOptions) {
      super(message, options);
      const name = new.target.name;
      if (name) {
        this.name = name;
      }
    }
  }

  if (config.toJSON) {
    Object.defineProperty(FamilyError.prototype, 'toJSON', {
      configurable: true,
      value: function toJSON(this: Error & Record<string, unknown>) {
        return config.toJSON?.(this as never);
      },
      writable: true,
    });
  }

  function createDefinition(input: unknown) {
    const prepared: PreparedDefinition = adapter.prepareDefinition?.(input) ?? {
      definition: input,
      properties: {},
    };
    const parsedDefinition = parseDefinition(
      config.definition,
      prepared.definition,
    );

    for (const key of Object.keys(prepared.properties)) {
      if (key in parsedDefinition) {
        throw new TypeError(`definition schema cannot produce "${key}"`);
      }
    }

    function createImplementation(
      implementation: RuntimeImplementation,
      options: ImplementOptions | undefined,
      contextSchema?: ErrorSchema,
    ) {
      validateCallback(implementation, 'implementation');

      const name = options?.name;

      if (name !== undefined && (typeof name !== 'string' || name.length === 0)) {
        throw new TypeError('name must be a non-empty string');
      }

      const ImplementedError = class extends FamilyError {
        constructor(input: unknown, options?: ErrorOptions) {
          const resolvedData = config.data.resolve({
            definition: parsedDefinition,
            input,
          } as never);
          const data = contextSchema
            ? parseSchema(contextSchema, resolvedData, 'context')
            : resolvedData;
          const implementationWithDefinition: RuntimeImplementation = (
            argument,
          ) =>
            implementation(
              argument === data
                ? argument
                : includeDefinition(argument, parsedDefinition),
            );
          const message = config.message({
            data,
            definition: parsedDefinition,
            implementation: implementationWithDefinition,
          } as never);

          super(message, options);

          for (const [key, value] of Object.entries(prepared.properties)) {
            Object.defineProperty(this, key, {
              configurable: true,
              enumerable: true,
              value,
              writable: true,
            });
          }

          Object.defineProperty(this, config.data.property, {
            configurable: true,
            enumerable: true,
            value: data,
            writable: true,
          });

          const properties = config.properties?.({
            data,
            definition: parsedDefinition,
            implementation: implementationWithDefinition,
          } as never);

          if (properties) {
            assignProperties(
              this as Error & Record<string, unknown>,
              properties,
              config.data.property,
              data,
              reservedProperties,
            );
          }
        }
      };

      // Replace the name inferred from the local binding; unnamed classes fall
      // back to the native "Error" name.
      Object.defineProperty(ImplementedError, 'name', {
        configurable: true,
        value: name ?? prepared.name ?? '',
      });

      return ImplementedError;
    }

    function implement(
      implementation: RuntimeImplementation,
      options?: ImplementOptions,
    ) {
      return createImplementation(implementation, options);
    }

    function defineContext(contextSchema: ErrorSchema) {
      validateSchema(contextSchema, 'context');

      return {
        implement(
          implementation: RuntimeImplementation,
          options?: ImplementOptions,
        ) {
          return createImplementation(implementation, options, contextSchema);
        },
      };
    }

    return {
      defineContext,
      implement,
    };
  }

  return Object.assign(createDefinition, {
    Error: FamilyError,
    is: (value: unknown) => value instanceof FamilyError,
  });
}
