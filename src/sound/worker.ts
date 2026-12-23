import { renderNote } from './synth'

const port = self as unknown as { onmessage: (e: MessageEvent<[string, number][]>) => void; postMessage(m: unknown, t: Transferable[]): void }
port.onmessage = (e) => {
  for (const [inst, root] of e.data) {
    const data = renderNote(inst, root)
    port.postMessage({ inst, root, data }, [data.buffer])
  }
}
