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
import type * as compose from "../compose.js";
import type * as crons from "../crons.js";
import type * as delivery from "../delivery.js";
import type * as e2eSeed from "../e2eSeed.js";
import type * as hello from "../hello.js";
import type * as http from "../http.js";
import type * as inbound from "../inbound.js";
import type * as inboundFixtures from "../inboundFixtures.js";
import type * as ingest from "../ingest.js";
import type * as lib_allowedAccount from "../lib/allowedAccount.js";
import type * as lib_authOptions from "../lib/authOptions.js";
import type * as lib_brand from "../lib/brand.js";
import type * as lib_env from "../lib/env.js";
import type * as lib_fakeLogin from "../lib/fakeLogin.js";
import type * as lib_flags from "../lib/flags.js";
import type * as lib_functions from "../lib/functions.js";
import type * as lib_mailLimits from "../lib/mailLimits.js";
import type * as lib_personalData from "../lib/personalData.js";
import type * as lib_publicAllowlist from "../lib/publicAllowlist.js";
import type * as lib_resendApi from "../lib/resendApi.js";
import type * as lib_resendSend from "../lib/resendSend.js";
import type * as lib_schemaFields from "../lib/schemaFields.js";
import type * as lib_tableOwners from "../lib/tableOwners.js";
import type * as lib_threadId from "../lib/threadId.js";
import type * as lib_time from "../lib/time.js";
import type * as lib_wideEvent from "../lib/wideEvent.js";
import type * as mail from "../mail.js";
import type * as mailCleanup from "../mailCleanup.js";
import type * as mailFixtures from "../mailFixtures.js";
import type * as rules_attachmentResponse from "../rules/attachmentResponse.js";
import type * as rules_authRateLimit from "../rules/authRateLimit.js";
import type * as rules_compose from "../rules/compose.js";
import type * as rules_delivery from "../rules/delivery.js";
import type * as rules_fakeLogin from "../rules/fakeLogin.js";
import type * as rules_folders from "../rules/folders.js";
import type * as rules_greetingRules from "../rules/greetingRules.js";
import type * as rules_mailBodies from "../rules/mailBodies.js";
import type * as rules_resendPayload from "../rules/resendPayload.js";
import type * as rules_sendQuota from "../rules/sendQuota.js";
import type * as rules_signIn from "../rules/signIn.js";
import type * as rules_svixSignature from "../rules/svixSignature.js";
import type * as rules_threading from "../rules/threading.js";
import type * as rules_uploadType from "../rules/uploadType.js";
import type * as writes_attachments from "../writes/attachments.js";
import type * as writes_authRateLimits from "../writes/authRateLimits.js";
import type * as writes_greetings from "../writes/greetings.js";
import type * as writes_messages from "../writes/messages.js";
import type * as writes_sendLimits from "../writes/sendLimits.js";
import type * as writes_threads from "../writes/threads.js";
import type * as writes_webhookLog from "../writes/webhookLog.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  attachmentFiles: typeof attachmentFiles;
  auth: typeof auth;
  authRateLimit: typeof authRateLimit;
  compose: typeof compose;
  crons: typeof crons;
  delivery: typeof delivery;
  e2eSeed: typeof e2eSeed;
  hello: typeof hello;
  http: typeof http;
  inbound: typeof inbound;
  inboundFixtures: typeof inboundFixtures;
  ingest: typeof ingest;
  "lib/allowedAccount": typeof lib_allowedAccount;
  "lib/authOptions": typeof lib_authOptions;
  "lib/brand": typeof lib_brand;
  "lib/env": typeof lib_env;
  "lib/fakeLogin": typeof lib_fakeLogin;
  "lib/flags": typeof lib_flags;
  "lib/functions": typeof lib_functions;
  "lib/mailLimits": typeof lib_mailLimits;
  "lib/personalData": typeof lib_personalData;
  "lib/publicAllowlist": typeof lib_publicAllowlist;
  "lib/resendApi": typeof lib_resendApi;
  "lib/resendSend": typeof lib_resendSend;
  "lib/schemaFields": typeof lib_schemaFields;
  "lib/tableOwners": typeof lib_tableOwners;
  "lib/threadId": typeof lib_threadId;
  "lib/time": typeof lib_time;
  "lib/wideEvent": typeof lib_wideEvent;
  mail: typeof mail;
  mailCleanup: typeof mailCleanup;
  mailFixtures: typeof mailFixtures;
  "rules/attachmentResponse": typeof rules_attachmentResponse;
  "rules/authRateLimit": typeof rules_authRateLimit;
  "rules/compose": typeof rules_compose;
  "rules/delivery": typeof rules_delivery;
  "rules/fakeLogin": typeof rules_fakeLogin;
  "rules/folders": typeof rules_folders;
  "rules/greetingRules": typeof rules_greetingRules;
  "rules/mailBodies": typeof rules_mailBodies;
  "rules/resendPayload": typeof rules_resendPayload;
  "rules/sendQuota": typeof rules_sendQuota;
  "rules/signIn": typeof rules_signIn;
  "rules/svixSignature": typeof rules_svixSignature;
  "rules/threading": typeof rules_threading;
  "rules/uploadType": typeof rules_uploadType;
  "writes/attachments": typeof writes_attachments;
  "writes/authRateLimits": typeof writes_authRateLimits;
  "writes/greetings": typeof writes_greetings;
  "writes/messages": typeof writes_messages;
  "writes/sendLimits": typeof writes_sendLimits;
  "writes/threads": typeof writes_threads;
  "writes/webhookLog": typeof writes_webhookLog;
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
