import type { StandardSchemaV1 } from '@standard-schema/spec';

import type {
  BlueprintContext,
  BlueprintErrorTemplate,
  CreateErrorConfig,
} from './types.js';

type ErrorConfigBody<
  Schema extends StandardSchemaV1,
  DataConfig extends CreateErrorConfig<Schema>['data'],
  MessageCallback extends CreateErrorConfig<Schema>['message'],
> = {
  data: DataConfig;
  message: MessageCallback;
};

export type ErrorConfigWithProperties<
  Schema extends StandardSchemaV1,
  DataConfig extends CreateErrorConfig<Schema>['data'],
  MessageCallback extends CreateErrorConfig<Schema>['message'],
  Properties extends object,
> = ErrorConfigBody<Schema, DataConfig, MessageCallback> & {
  properties(context: BlueprintContext<Schema>): Properties;
};

export type ErrorConfigWithoutProperties<
  Schema extends StandardSchemaV1,
  DataConfig extends CreateErrorConfig<Schema>['data'],
  MessageCallback extends CreateErrorConfig<Schema>['message'],
> = ErrorConfigBody<Schema, DataConfig, MessageCallback> & {
  properties?: never;
};

export type ExactCreateErrorConfig<
  Schema extends StandardSchemaV1,
  Config extends object,
> = {
  definition: Schema;
} & Config &
  (StandardSchemaV1.InferOutput<Schema> extends object
    ? unknown
    : { definition: never });

export type SerializedCreateErrorConfig<
  Schema extends StandardSchemaV1,
  Config extends object,
  Json,
  ErrorFields = object,
> = ExactCreateErrorConfig<
  Schema,
  Config & {
    toJSON(error: BlueprintErrorTemplate<NoInfer<Config>> & ErrorFields): Json;
  }
>;
