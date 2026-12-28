/** Browser microphone access for short recordings and explicit, one-shot dictation. */
interface SpeechEngine {
  lang: string
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onerror: (event: { error: string }) => void
  onend: () => void
  start: () => void
  abort: () => void
}

type SpeechConstructor = new () => SpeechEngine

/**
 * Locate the browser's own recognition engine without requesting microphone access.
 * @returns A constructor when the browser supports dictation.
 */
export function dictationEngine(): SpeechConstructor | undefined {
  const browser: Window & { SpeechRecognition?: SpeechConstructor; webkitSpeechRecognition?: SpeechConstructor } = window
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => { reject(reader.error ?? new Error('Could not read sound')) }
    reader.onload = () => {
      if (typeof reader.result !== 'string') reject(new Error('Empty recording'))
      else resolve(reader.result)
    }
    reader.readAsDataURL(blob)
  })
}

/**
 * Open the microphone only in response to a record action. Stop after eight seconds at most.
 * @param signal - Cancels the request even when permission is still pending.
 * @param started - Receives a callback to finish earlier.
 * @returns A browser-playable audio data URL after all tracks are released.
 */
export async function recordEffect(signal: AbortSignal, started: (finish: () => void) => void): Promise<string> {
  signal.throwIfAborted()
  const mimeType = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type))
  if (!mimeType) throw new Error('Audio type unavailable')
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  try {
    signal.throwIfAborted()
    const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 })
    const finish = () => { if (recorder.state !== 'inactive') recorder.stop() }
    let timeout: number | undefined
    try {
      const sound = await new Promise<Blob>((resolve, reject) => {
        const chunks: Blob[] = []
        recorder.ondataavailable = (event) => { chunks.push(event.data) }
        recorder.onerror = () => { reject(new Error('Recording failed')) }
        recorder.onstop = () => { resolve(new Blob(chunks, { type: mimeType })) }
        signal.addEventListener('abort', finish, { once: true })
        recorder.start()
        timeout = window.setTimeout(finish, 8000)
        started(finish)
      })
      signal.throwIfAborted()
      if (!sound.size) throw new Error('Empty recording')
      if (sound.size > 350 * 1024) throw new RangeError('Recording too large')
      return await dataUrl(sound)
    } finally {
      signal.removeEventListener('abort', finish)
      window.clearTimeout(timeout)
    }
  } finally {
    for (const track of stream.getTracks()) track.stop()
  }
}
