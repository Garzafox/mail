/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as attachmentFiles from "../attachmentFiles.js";
import type * as auth from "../auth.js";
import type * as authRateLimit from "../authRateLimit.js";
import type * as crons from "../crons.js";
import type * as compose from "../compose.js";
import type * as delivery from "../delivery.js";
import type * as hello from "../hello.js";
import type * as http from "../http.js";
import type * as inbound from "../inbound.js";
import type * as ingest from "../ingest.js";
import type * as lib_flags from "../lib/flags.js";
import type * as lib_functions from "../lib/functions.js";
import type * as lib_publicAllowlist from "../lib/publicAllowlist.js";
import type * as lib_wideEvent from "../lib/wideEvent.js";
import type * as mail from "../mail.js";
import type * as mailCleanup from "../mailCleanup.js";
import type * as rules_greetingRules from "../rules/greetingRules.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  attachmentFiles: typeof attachmentFiles;
  auth: typeof auth;
  authRateLimit: typeof authRateLimit;
  crons: typeof crons;
  compose: typeof compose;
  delivery: typeof delivery;
  hello: typeof hello;
  http: typeof http;
  inbound: typeof inbound;
  ingest: typeof ingest;
  "lib/flags": typeof lib_flags;
  "lib/functions": typeof lib_functions;
  "lib/publicAllowlist": typeof lib_publicAllowlist;
  "lib/wideEvent": typeof lib_wideEvent;
  mail: typeof mail;
  mailCleanup: typeof mailCleanup;
  "rules/greetingRules": typeof rules_greetingRules;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
};
