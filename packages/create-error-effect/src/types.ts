import type {
  BuilderData,
  BuilderInput,
  ConcreteDefinition,
  ConcreteErrorClass,
  ConstructorInput,
  DataPropertyTemplate,
  DefaultBuilderData,
  DefinitionInput,
  ExactDefinition,
  Expand,
  FamilyErrorClass,
  ImplementationCallback,
  ImplementOptions,
  PassedImplementationCallback,
  PropertiesTemplate,
  ReplaceTemplate,
  TypeSlot,
} from '@jfdevelops/create-error/internal';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { Effect, Pipeable } from 'effect';

type IsUnion<Type, Member = Type> = Member extends unknown
  ? [Type] extends [Member]
    ? false
    : true
  : never;

/** Resolves to `never` unless `Tag` is one exact, non-empty string. */
type LiteralTag<Tag extends string> = [Tag] extends ['']
  ? never
  : true extends IsUnion<Tag>
    ? never
    : {} extends Record<Tag, unknown>
      ? never
      : Tag;

/** The fields an adapter adds to the error read by `toJSON`. */
export type TagSlot = {
  readonly _tag: string & TypeSlot<'definition', '_tag'>;
};

/** A tagged native error that can be yielded as a failed Effect. */
export interface TaggedYieldableError<Tag extends string>
  extends Error,
    Pipeable.Pipeable {
  readonly _tag: Tag;
  readonly [Effect.TypeId]: Effect.Variance<never, this, never>;
  [Symbol.iterator](): Effect.EffectIterator<Effect.Effect<never, this, never>>;
}

type JsonMethod<
  Config,
  Definition,
  Data,
  Implementation,
  Tag extends string,
> = Config extends {
  toJSON: (...arguments_: infer _Arguments) => infer Json;
}
  ? {
      toJSON(): ReplaceTemplate<
        Json,
        Definition & { readonly _tag: Tag },
        Data,
        Implementation
      >;
    }
  : { toJSON(): unknown };

/** The instance type of one concrete tagged error. */
export type ErrorInstance<
  Config,
  Definition,
  Data,
  Implementation,
  Tag extends string,
> = ReplaceTemplate<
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
  TaggedYieldableError<Tag> &
  JsonMethod<Config, Definition, Data, Implementation, Tag>;

/** The instance type shared by every error in one family. */
export type FamilyError<Schema extends StandardSchemaV1, Config> =
  ErrorInstance<
    Config,
    ConcreteDefinition<Schema>,
    unknown,
    (argument: never) => string,
    string
  >;

export type ImplementedErrorClass<
  Config,
  Definition,
  Input,
  Data,
  Tag extends string,
> = ConcreteErrorClass<
  ConstructorInput<Config, Input>,
  ErrorInstance<
    Config,
    Definition,
    Data,
    PassedImplementationCallback<Config, Definition, Data>,
    Tag
  >
>;

/** Captures the final behavior for one concrete error class. */
export interface ImplementationBuilder<
  Config,
  Definition,
  Tag extends string,
  Input = never,
  Data = never,
> {
  /** Creates an extendable error class from a message implementation. */
  implement<InferredData = DefaultBuilderData<Data>>(
    implementation: Expand<
      ImplementationCallback<
        Config,
        Definition,
        BuilderData<Data, InferredData>
      >
    >,
    options?: ImplementOptions,
  ): ImplementedErrorClass<
    Config,
    Definition,
    BuilderInput<Input, BuilderData<Data, InferredData>>,
    BuilderData<Data, InferredData>,
    Tag
  >;
}

/** Configures one concrete error definition before creating its class. */
export interface ErrorDefinitionBuilder<
  Config,
  Definition,
  Tag extends string,
> extends ImplementationBuilder<Config, Definition, Tag> {
  /**
   * Validates and optionally transforms resolved data with a Standard Schema.
   */
  defineContext<const ContextSchema extends StandardSchemaV1>(
    context: ContextSchema,
  ): ImplementationBuilder<
    Config,
    Definition,
    Tag,
    StandardSchemaV1.InferInput<ContextSchema>,
    StandardSchemaV1.InferOutput<ContextSchema>
  >;
}

type TaggedDefinition<Schema extends StandardSchemaV1> =
  DefinitionInput<Schema> & { readonly _tag: string };

/** A callable factory for creating related, strongly typed Effect errors. */
export type ErrorFamilyFactory<Schema extends StandardSchemaV1, Config> = {
  /**
   * Captures one concrete definition and its tag.
   *
   * `_tag` must be one exact string. It is removed before the definition
   * schema runs, so the schema must not declare it.
   */
  <const Definition extends TaggedDefinition<Schema>>(
    definition: ExactDefinition<TaggedDefinition<Schema>, Definition> & {
      readonly _tag: LiteralTag<Definition['_tag']>;
    },
  ): ErrorDefinitionBuilder<
    Config,
    ConcreteDefinition<Schema>,
    Definition['_tag']
  >;

  /** The shared base class for every error created by this factory. */
  Error: FamilyErrorClass<FamilyError<Schema, Config>>;

  /** Checks whether `value` was created by any class in this family. */
  is(value: unknown): value is FamilyError<Schema, Config>;
};
