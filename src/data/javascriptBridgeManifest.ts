/**
 * Host policy for the one-way synchronous MS -> JavaScript bridge.
 *
 * Default: workspace-direct. Any relative .js/.mjs file inside the active
 * workspace may expose its named synchronous function exports to MS.
 *
 * Published/classroom builds can opt into strict-manifest by setting
 * VITE_MS_JS_BRIDGE_POLICY=strict-manifest at build time. In that mode only
 * the host-owned export list below grants MS visibility. The workspace JSON
 * file is informational and never changes host policy.
 */
export type JavaScriptBridgePolicy = 'workspace-direct' | 'strict-manifest';

export const MS_JS_BRIDGE_POLICY: JavaScriptBridgePolicy =
  import.meta.env?.VITE_MS_JS_BRIDGE_POLICY === 'strict-manifest'
    ? 'strict-manifest'
    : 'workspace-direct';

/** Host-owned export list used only when MS_JS_BRIDGE_POLICY is strict-manifest. */
export const MS_VISIBLE_JAVASCRIPT_EXPORTS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'Learning Library/12 - JavaScript Programming/Modules and Exports.js': Object.freeze(['triple', 'squareViaCalculator']),
  'Learning Library/12 - JavaScript Programming/External Library Example.js': Object.freeze(['averageWithMathJs']),
  'Learning Library/13 - Challenges and Tests/07 - JavaScript/01 - Synchronous MS JS Bridge.js': Object.freeze(['add']),
  'Learning Library/13 - Challenges and Tests/07 - JavaScript/02 - Allowed JavaScript Package.js': Object.freeze(['addWithMathJs']),
});
