import type { ScriptInput, ScriptOutcome } from '../domain/script'
import { createScriptSandbox } from './script-api'

type WorkerScope = Record<string, unknown> & {
  onmessage: ((event: MessageEvent<ScriptInput>) => void) | null
  postMessage: (message: ScriptOutcome) => void
}

const scope = self as unknown as WorkerScope

const REMOVED_GLOBALS = [
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'WebSocketStream',
  'WebTransport',
  'RTCPeerConnection',
  'EventSource',
  'importScripts',
  'indexedDB',
  'caches',
  'navigator',
  'Worker',
  'SharedWorker',
  'BroadcastChannel',
]

const CODE_LOADING = /\bimport\s*[(.]/

function strip(name: string) {
  let target: object | null = scope
  while (target) {
    if (Object.prototype.hasOwnProperty.call(target, name)) {
      try {
        Reflect.deleteProperty(target, name)
      } catch {
        try {
          scope[name] = undefined
        } catch {
          return
        }
      }
      return
    }
    target = Object.getPrototypeOf(target) as object | null
  }
}

for (const name of REMOVED_GLOBALS) strip(name)

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...args: unknown[]) => Promise<unknown>

const COMPILER_PROTOTYPES = [
  Function.prototype,
  Object.getPrototypeOf(async function () {}),
  Object.getPrototypeOf(function* () {}),
  Object.getPrototypeOf(async function* () {}),
]

function freezeProperty(target: object, name: string, value: unknown): boolean {
  try {
    Reflect.defineProperty(target, name, { value, writable: false, configurable: false })
    return true
  } catch {
    return false
  }
}

function sealCompilers() {
  const blocked = () => {
    throw new Error('dynamic code evaluation is disabled in scripts')
  }
  for (const prototype of COMPILER_PROTOTYPES) {
    freezeProperty(prototype, 'constructor', blocked)
  }
  strip('eval')
  strip('Function')
}

scope.onmessage = async (event: MessageEvent<ScriptInput>) => {
  const input = event.data
  const sandbox = createScriptSandbox(input)

  const reply = (error: string | null) =>
    scope.postMessage({
      logs: sandbox.logs,
      variables: sandbox.variables(),
      error,
      timedOut: false,
      request: sandbox.patch(),
    })

  if (CODE_LOADING.test(input.code)) {
    reply('dynamic import is disabled in scripts')
    return
  }

  let run: (...args: unknown[]) => Promise<unknown>
  try {
    run = new AsyncFunction('af', 'pm', 'postman', 'require', 'console', input.code)
  } catch (error) {
    reply(error instanceof Error ? error.message : String(error))
    return
  }

  sealCompilers()

  try {
    await run(sandbox.af, sandbox.pm, sandbox.postman, sandbox.require, sandbox.console)
    reply(null)
  } catch (error) {
    reply(error instanceof Error ? error.message : String(error))
  }
}
