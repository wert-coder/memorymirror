/**
 * Keep other open tabs in step without a reload.
 *
 * The library is local to the browser, so a second tab can otherwise keep a
 * stale face gallery after consent is withdrawn in the first. BroadcastChannel
 * is same-origin only and never sends library data — just a "something
 * changed" signal. Tabs that miss it (or browsers without support) refresh
 * when they become visible again.
 */
const CHANNEL_NAME = 'memorymirror:library'

const SOURCE =
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

interface DataChangedMessage {
  type: 'data-changed'
  source: string
}

function createChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null
  try {
    return new BroadcastChannel(CHANNEL_NAME)
  } catch {
    return null
  }
}

let sender: BroadcastChannel | null | undefined

function getSender(): BroadcastChannel | null {
  if (sender === undefined) sender = createChannel()
  return sender
}

/** Tell any other open tab that people, faces, memories, or settings changed. */
export function notifyDataChanged(): void {
  const channel = getSender()
  if (!channel) return
  try {
    channel.postMessage({ type: 'data-changed', source: SOURCE } satisfies DataChangedMessage)
  } catch {
    // A channel can be closed by the browser when the page is being torn down.
    sender = null
  }
}

/** Run `onChange` when another tab reports a library change. */
export function subscribeToDataChanges(onChange: () => void): () => void {
  const channel = createChannel()
  if (!channel) return () => undefined

  const onMessage = (event: MessageEvent<unknown>) => {
    const message = event.data as Partial<DataChangedMessage> | null
    if (!message || message.type !== 'data-changed' || message.source === SOURCE) return
    onChange()
  }

  channel.addEventListener('message', onMessage)
  return () => {
    channel.removeEventListener('message', onMessage)
    channel.close()
  }
}
