import type {
  ErrorSchema,
  ErrorSchemaInput,
  ErrorSchemaOutput,
} from './schema.js';

export declare const typeSlot: unique symbol;

/** Marks a blueprint value that is resolved by a later builder stage. */
export type TypeSlot<Kind extends string, Payload = never> = {
  readonly [typeSlot]: {
    readonly kind: Kind;
    readonly payload: Payload;
  };
};

export type DefinitionInput<Schema extends ErrorSchema> =
  ErrorSchemaInput<Schema>;

type DefinitionOutput<Schema extends ErrorSchema> =
  ErrorSchemaOutput<Schema>;

export type ExactDefinition<Input, Definition> = Input extends object
  ? Definition & Record<Exclude<keyof Definition, keyof Input>, never>
  : Definition;

type DefinitionTemplate<Schema extends ErrorSchema> =
  DefinitionOutput<Schema> extends object
    ? {
        readonly [Key in keyof DefinitionOutput<Schema>]: DefinitionOutput<Schema>[Key] &
          TypeSlot<'definition', Key>;
      }
    : never;

export type ConcreteDefinition<Schema extends ErrorSchema> =
  DefinitionOutput<Schema> extends object
    ? {
        readonly [Key in keyof DefinitionOutput<Schema>]: DefinitionOutput<Schema>[Key];
      }
    : never;

export type DataSlot = TypeSlot<'data'>;

type ImplementationSlot = TypeSlot<'implementation'> & {
  <const Argument>(
    argument: Argument,
  ): string & TypeSlot<'implementationArgument', Argument>;
};

/** Values available while an error instance is being created. */
export interface BlueprintContext<Schema extends ErrorSchema> {
  /** The parsed definition captured by the concrete error class. */
  definition: DefinitionTemplate<Schema>;

  /** The resolved, and optionally validated, constructor data. */
  data: DataSlot;

  /**
   * Calls the concrete error's implementation with one argument.
   *
   * The argument passed here defines the implementation callback's parameter
   * type. Concrete definition fields are included automatically when the
   * argument is a plain object.
   */
  implementation: ImplementationSlot;
}

/** Values available when resolving a concrete error's constructor input. */
export interface ResolveContext<Schema extends ErrorSchema> {
  /** The parsed definition captured by the concrete error class. */
  definition: DefinitionTemplate<Schema>;

  /** The value passed to the concrete error constructor. */
  input: object;
}

/**
 * Configuration accepted by {@link createError}.
 *
 * @example
 * ```ts
 * const config = {
 *   definition,
 *   data: {
 *     property: 'context',
 *     resolve: ({ input }) => input,
 *   },
 *   message: ({ data, implementation }) => implementation(data),
 * } satisfies CreateErrorConfig<typeof definition>;
 * ```
 */
export interface CreateErrorConfig<Schema extends ErrorSchema> {
  /**
   * A Standard Schema object, or a function that returns the validated value,
   * that parses every concrete error definition. A function rejects a
   * definition by throwing.
   *
   * Validation must be synchronous because class creation is synchronous.
   *
   * @example Validate without a schema library
   * ```ts
   * definition: (input: { code: string }) => {
   *   if (typeof input.code !== 'string') {
   *     throw new TypeError('code must be a string');
   *   }
   *
   *   return { code: input.code };
   * }
   * ```
   */
  definition: Schema;

  /**
   * Controls how constructor input becomes the error's stored data.
   *
   * Use `resolve` to normalize input or combine it with the concrete
   * definition. The resulting value is validated by `defineContext`, when
   * present, and then stored under `property` on every error instance.
   *
   * @example Preserve input while adding a definition value
   * ```ts
   * data: {
   *   property: 'context',
   *   resolve: ({ definition, input }) => ({
   *     ...input,
   *     scope: definition.scope,
   *   }),
   * }
   * ```
   */
  data: {
    /**
     * The public instance property that receives the final resolved data.
     *
     * For example, `property: 'context'` makes `error.context` available.
     */
    property: string;

    /**
     * Converts constructor input into the value used by the error blueprint.
     *
     * This callback runs first. It can return the input unchanged, normalize
     * it, or add values from the concrete definition. Its result becomes the
     * input to the optional context validation.
     */
    resolve(context: ResolveContext<Schema>): unknown;
  };

  /**
   * Creates the native `Error.message` after data resolution and validation.
   */
  message(context: BlueprintContext<Schema>): string;

  /**
   * Creates additional public fields and methods for each error instance.
   *
   * Use this to expose definition values such as `code`, derive fields from
   * resolved data, or attach convenience methods. It does not transform or
   * validate constructor input; use `data.resolve` and `defineContext` for
   * that.
   *
   * `data` is typed separately by each concrete error, so the blueprint can
   * pass it along but cannot read its fields. Use `definition` values or the
   * `implementation` callback for anything derived from it.
   *
   * @example Expose definition and resolved-data values
   * ```ts
   * properties: ({ definition, data, implementation }) => ({
   *   code: definition.code,
   *   context: data,
   *   describe: () => `${definition.code}: ${implementation(data)}`,
   * })
   * ```
   */
  properties?(context: BlueprintContext<Schema>): object;

  /**
   * Serializes every error in the family when `toJSON()` or `JSON.stringify`
   * is called.
   *
   * The callback receives the fully constructed error, including the data
   * property and any fields or methods returned by `properties`.
   *
   * @example Return an API-safe error representation
   * ```ts
   * toJSON: (error) => ({
   *   name: error.name,
   *   code: error.code,
   *   message: error.message,
   *   context: error.context,
   * })
   * ```
   */
  toJSON?(error: Error & Record<string, unknown>): unknown;
}

type ResolveTemplate<Config> = Config extends {
  data: { resolve: (...arguments_: infer _Arguments) => infer Resolved };
}
  ? Resolved
  : never;

type InjectedDefinitionKeys<Template> = {
  [Key in keyof Template]: Template[Key] extends TypeSlot<
    'definition',
    PropertyKey
  >
    ? Key
    : never;
}[keyof Template];

export type ConstructorInput<Config, Data> = Data extends
  | readonly unknown[]
  | ((...arguments_: never[]) => unknown)
  ? Data
  : Data extends object
    ? Omit<
        Data,
        Extract<InjectedDefinitionKeys<ResolveTemplate<Config>>, keyof Data>
      >
    : Data;

type ReplaceTuple<
  Values extends readonly unknown[],
  Definition,
  Data,
  Implementation,
> = {
  [Index in keyof Values]: ReplaceTemplate<
    Values[Index],
    Definition,
    Data,
    Implementation
  >;
};

/**
 * Built-in class instances that are never plain objects. Templates are not
 * expanded inside them, and they never receive definition fields.
 */
type OpaqueObject =
  | Date
  | RegExp
  | ReadonlyMap<unknown, unknown>
  | ReadonlySet<unknown>
  | WeakMap<object, unknown>
  | WeakSet<object>
  | PromiseLike<unknown>
  | ArrayBuffer
  | ArrayBufferView;

export type ReplaceTemplate<Type, Definition, Data, Implementation> =
  Type extends TypeSlot<'definition', infer Key>
    ? Key extends keyof Definition
      ? Definition[Key]
      : never
    : Type extends TypeSlot<'data'>
      ? Data
      : Type extends TypeSlot<'implementation'>
        ? Implementation
        : Type extends OpaqueObject
          ? Type
          : Type extends (...arguments_: infer Arguments) => infer Result
            ? (
                ...arguments_: ReplaceTuple<
                  Arguments,
                  Definition,
                  Data,
                  Implementation
                >
              ) => ReplaceTemplate<Result, Definition, Data, Implementation>
            : Type extends readonly unknown[]
              ? ReplaceTuple<Type, Definition, Data, Implementation>
              : Type extends object
                ? {
                    [Key in keyof Type]: ReplaceTemplate<
                      Type[Key],
                      Definition,
                      Data,
                      Implementation
                    >;
                  }
                : Type;

export type PropertiesTemplate<Config> = Config extends {
  properties: (...arguments_: infer _Arguments) => infer Properties;
}
  ? Properties
  : object;

export type DataPropertyTemplate<Config> = Config extends {
  data: { property: infer Property extends string };
}
  ? { [Key in Property]: DataSlot }
  : object;

/**
 * The error shape visible to a blueprint's `toJSON` callback.
 *
 * It contains native `Error` fields, the configured data property, and every
 * member returned by `properties`.
 */
export type BlueprintErrorTemplate<Config> = Error &
  DataPropertyTemplate<Config> &
  PropertiesTemplate<Config>;

type InstanceProperties<Config, Definition, Data, Implementation> =
  ReplaceTemplate<
    PropertiesTemplate<Config>,
    Definition,
    Data,
    Implementation
  > &
    ReplaceTemplate<
      DataPropertyTemplate<Config>,
      Definition,
      Data,
      Implementation
    > &
    Error &
    (Config extends {
      toJSON: (...arguments_: infer _Arguments) => infer Json;
    }
      ? {
          toJSON(): ReplaceTemplate<Json, Definition, Data, Implementation>;
        }
      : object);

type MessageTemplate<Config> = Config extends {
  message: (...arguments_: infer _Arguments) => infer Message;
}
  ? Message
  : string;

type ImplementationArgumentWithDefinition<Argument, Definition, Data> =
  Argument extends TypeSlot<'data'>
    ? Data
    : ReplaceTemplate<Argument, Definition, Data, never> extends infer Resolved
      ? Argument extends TypeSlot<string, unknown>
        ? Resolved
        : Resolved extends OpaqueObject | readonly unknown[]
          ? Resolved
          : Resolved extends (...arguments_: infer _Arguments) => unknown
            ? Resolved
            : Resolved extends object
              ? Omit<Definition, keyof Resolved> & Resolved
              : Resolved
      : never;

type ImplementationArgument<Config, Definition, Data> =
  MessageTemplate<Config> extends TypeSlot<
    'implementationArgument',
    infer Argument
  >
    ? ImplementationArgumentWithDefinition<Argument, Definition, Data>
    : never;

export type ImplementationCallback<Config, Definition, Data> = (
  argument: ImplementationArgument<Config, Definition, Data>,
) => string;

type PassedImplementationArgument<Config, Definition, Data> =
  MessageTemplate<Config> extends TypeSlot<
    'implementationArgument',
    infer Argument
  >
    ? Argument extends TypeSlot<'data'>
      ? Data
      : ReplaceTemplate<Argument, Definition, Data, never>
    : never;

export type PassedImplementationCallback<Config, Definition, Data> = (
  argument: PassedImplementationArgument<Config, Definition, Data>,
) => string;

/**
 * Input accepted by `invariant`: the constructor input, or a function that
 * returns it. When the constructor input can itself be a function, only the
 * wrapped form is accepted so a callback is never mistaken for a lazy input.
 */
export type InvariantInput<Input> = ExtendsNever<
  Extract<Input, (...arguments_: never[]) => unknown>,
  Input | (() => Input),
  () => Input
>;

export interface ErrorClassStatics {
  /**
   * Throws this error class when `condition` is falsy.
   *
   * A function can be supplied as `input` to avoid constructing error data
   * unless the invariant fails. TypeScript narrows `condition` after a
   * successful call.
   *
   * TypeScript only allows assertion calls through explicitly typed names, so
   * call this on a `class` declaration. For a class stored in a `const`, use
   * the standalone {@link invariant} function instead.
   *
   * @example
   * ```ts
   * MissingUserError.invariant(
   *   user,
   *   () => ({ userId }),
   *   { cause },
   * );
   *
   * user.id; // narrowed to the truthy branch
   * ```
   */
  invariant<Condition, Input>(
    this: new (input: Input, options?: ErrorOptions) => Error,
    condition: Condition,
    input: InvariantInput<Input>,
    options?: ErrorOptions,
  ): asserts condition;
}

/**
 * The instance type shared by every error in one family.
 *
 * Definition-derived fields use the schema's general output type, and the data
 * property is `unknown` because each concrete error types its own data.
 */
export type FamilyError<Schema extends ErrorSchema, Config> =
  InstanceProperties<
    Config,
    ConcreteDefinition<Schema>,
    unknown,
    (argument: never) => string
  >;

/**
 * The shared native `Error` base created for one blueprint.
 *
 * Use `factory.Error` for family-wide `instanceof` checks or as a public base
 * type for errors created by the same blueprint.
 */
export type FamilyErrorClass<Instance extends Error = Error> = (abstract new (
  ...arguments_: never[]
) => Instance) &
  ErrorClassStatics;

/** An extendable concrete error class produced by a configured factory. */
export interface ConcreteErrorClass<Input, Instance> extends ErrorClassStatics {
  /**
   * Creates an error from family-specific input.
   *
   * Pass native `ErrorOptions` as the second argument to preserve a `cause`.
   */
  new (input: Input, options?: ErrorOptions): Instance;
}

export type ImplementedErrorClass<Config, Definition, Input, Data> =
  ConcreteErrorClass<
    ConstructorInput<Config, Input>,
    InstanceProperties<
      Config,
      Definition,
      Data,
      PassedImplementationCallback<Config, Definition, Data>
    >
  >;

export type ExtendsNever<Value, OnTrue, OnFalse> = [Value] extends [never]
  ? OnTrue
  : OnFalse;

export type BuilderData<Data, InferredData> = ExtendsNever<Data, InferredData, Data>;

export type DefaultBuilderData<Data> = ExtendsNever<Data, unknown, Data>;

export type BuilderInput<Input, Data> = ExtendsNever<Input, Data, Input>;

export type Expand<Type> = Type extends (...arguments_: infer Arguments) => infer Result
  ? (...arguments_: Arguments) => Result
  : Type;

/** Options for a concrete error class created by `implement`. */
export interface ImplementOptions {
  /**
   * The class name, used for `error.name` and stack traces.
   *
   * Classes assigned to a variable have no name of their own, so set this
   * when you use `const NotFoundError = factory(...).implement(...)`. A named
   * subclass, such as `class NotFoundError extends ... {}`, uses its own name
   * instead.
   */
  name?: string;
}

/** Captures the final behavior for one concrete error class. */
export interface ImplementationBuilder<
  Config,
  Definition,
  Input = never,
  Data = never,
> {
  /**
   * Creates an extendable error class from a message implementation.
   *
   * The callback receives the single argument chosen by the blueprint's call
   * to `implementation(argument)`. When that argument is a plain object, the
   * concrete definition's fields are also available on it.
   *
   * @example
   * ```ts
   * // The blueprint's message calls `implementation({ context: data })`.
   * const MissingUserError = createRequestError({
   *   code: 'missingUser',
   * }).implement(
   *   ({ code, context }) => `${code}: ${context.userId} was not found`,
   *   { name: 'MissingUserError' },
   * );
   * ```
   */
  implement<InferredData = DefaultBuilderData<Data>>(
    implementation: Expand<ImplementationCallback<
      Config,
      Definition,
      BuilderData<Data, InferredData>
    >>,
    options?: ImplementOptions,
  ): ImplementedErrorClass<
    Config,
    Definition,
    BuilderInput<Input, BuilderData<Data, InferredData>>,
    BuilderData<Data, InferredData>
  >;
}

/** Configures one concrete error definition before creating its class. */
export interface ErrorDefinitionBuilder<
  Config,
  Definition,
> extends ImplementationBuilder<Config, Definition> {
  /**
   * Validates and optionally transforms resolved data with a Standard Schema or
   * a validation function.
   *
   * The input type becomes the concrete class's constructor input and the
   * output becomes the stored data and implementation value. A function throws
   * to reject the data. Validation must be synchronous. After this call, only
   * `implement` is available.
   *
   * @example
   * ```ts
   * const MissingUserError = createRequestError({ code: 'missingUser' })
   *   .defineContext(z.object({ userId: z.string() }))
   *   .implement(({ userId }) => `User ${userId} was not found`);
   *
   * new MissingUserError({ userId: 'user_123' });
   * ```
   */
  defineContext<const ContextSchema extends ErrorSchema>(
    context: ContextSchema,
  ): ImplementationBuilder<
    Config,
    Definition,
    ErrorSchemaInput<ContextSchema>,
    ErrorSchemaOutput<ContextSchema>
  >;
}

/**
 * A callable factory for creating related, strongly typed error classes.
 *
 * Call it with a concrete definition to receive a builder, or use `.Error` as
 * the common base class for every error produced by this factory.
 */
export type ErrorFamilyFactory<Schema extends ErrorSchema, Config> = {
  /**
   * Parses and captures a concrete definition. Definition-derived fields use
   * the schema's output type so transforms remain type-safe.
   *
   * @example
   * ```ts
   * const builder = createRequestError({
   *   code: 'missingUser',
   *   scope: 'request',
   * });
   * ```
   */
  <const Definition extends DefinitionInput<Schema>>(
    definition: ExactDefinition<DefinitionInput<Schema>, Definition>,
  ): ErrorDefinitionBuilder<Config, ConcreteDefinition<Schema>>;

  /**
   * The shared native `Error` base for every class created by this factory.
   *
   * @example
   * ```ts
   * error instanceof createRequestError.Error;
   * ```
   */
  Error: FamilyErrorClass<FamilyError<Schema, Config>>;

  /**
   * Checks whether `value` was created by any class in this family, narrowing
   * it to the fields every family error shares.
   *
   * This is an `instanceof factory.Error` check, so errors from another copy
   * of the factory, such as one loaded in a different realm, do not match.
   *
   * @example
   * ```ts
   * catch (error) {
   *   if (createRequestError.is(error)) {
   *     error.code; // string
   *   }
   * }
   * ```
   */
  is(value: unknown): value is FamilyError<Schema, Config>;
};
