/** Render the model's effect layers directly to mono PCM, without an audio device. */
const RATE = 24_000
type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth' | 'noise'

function numberInRange(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !(value >= min && value <= max)) throw new Error('Invalid sound parameter')
  return value
}

function waveform(value: unknown): Wave {
  if (value === 'sine' || value === 'triangle' || value === 'square' || value === 'sawtooth' || value === 'noise') return value
  throw new Error('Unsupported wave')
}

// Smooth the discontinuities of the square and sawtooth waves (polyBLEP).
function edge(phase: number, step: number) {
  if (phase < step) return -((phase / step - 1) ** 2)
  if (phase > 1 - step) return ((phase - 1) / step + 1) ** 2
  return 0
}

function sample(wave: Wave, phase: number, step: number, previous: number) {
  switch (wave) {
    case 'sine': return Math.sin(2 * Math.PI * phase)
    case 'triangle': return 1 - 4 * Math.abs(phase - .5)
    case 'square': return (phase < .5 ? 1 : -1) + edge(phase, step) - edge((phase + .5) % 1, step)
    case 'sawtooth': return 2 * phase - 1 - edge(phase, step)
    case 'noise': return previous + (1 - Math.exp(-2 * Math.PI * step)) * (Math.random() * 2 - 1 - previous)
  }
}

function mix(buffer: Float32Array, layer: unknown) {
  if (!Array.isArray(layer) || layer.length !== 6) throw new Error('Invalid sound layer')
  const wave = waveform(layer[0])
  const start = numberInRange(layer[1], 0, 3000)
  const duration = numberInRange(layer[2], 10, 3000 - start)
  const from = numberInRange(layer[3], 20, 10_000)
  const to = numberInRange(layer[4], 20, 10_000)
  const volume = numberInRange(layer[5], 0, 1)
  const offset = Math.round(start * RATE / 1000)
  const end = Math.round((start + duration) * RATE / 1000)
  const length = end - offset
  const attack = Math.min(length * .12, RATE * .004)
  const release = Math.min(length * .35, RATE * .08)
  let phase = 0
  let step = from / RATE
  let value = 0
  const sweep = (to / from) ** (1 / (length - 1))
  for (let i = 0; i < length; i++) {
    value = sample(wave, phase, step, value)
    const envelope = Math.min(1, i / attack, (length - 1 - i) / release)
    buffer[offset + i] = (buffer[offset + i] ?? 0) + value * volume * envelope
    phase = (phase + step) % 1
    step *= sweep
  }
  return end
}

function encodeWav(samples: Float32Array) {
  let peak = 0
  for (const value of samples) peak = Math.max(peak, Math.abs(value))
  if (peak < 1 / 32767) throw new Error('Silent effect')
  const gain = 32767 * Math.min(1, .8 / peak)
  const bytes = new Uint8Array(44 + 2 * samples.length)
  const view = new DataView(bytes.buffer)
  const text = new TextEncoder()
  bytes.set(text.encode('RIFF'), 0)
  view.setUint32(4, bytes.length - 8, true)
  bytes.set(text.encode('WAVEfmt '), 8)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  bytes.set(text.encode('data'), 36)
  view.setUint32(40, bytes.length - 44, true)
  for (const [i, value] of samples.entries()) view.setInt16(44 + i * 2, Math.round(gain * value), true)
  const chunks: string[] = []
  for (let i = 0; i < bytes.length; i += 0x8000) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)))
  return 'data:audio/wav;base64,' + btoa(chunks.join(''))
}

/**
 * Generate a short effect with independent waveforms, pitch sweeps and envelopes.
 * @param source - JSON layers of [wave, startMs, durationMs, startHz, endHz, volume].
 * @returns A single bounded, locally playable WAV data URL.
 */
export function synthesizeEffect(source: string): string {
  const layers: unknown = JSON.parse(source)
  if (!Array.isArray(layers) || !layers.length || layers.length > 24) throw new Error('Invalid sound')
  const samples = new Float32Array(3 * RATE)
  let length = 0
  for (const layer of layers) length = Math.max(length, mix(samples, layer))
  return encodeWav(samples.subarray(0, length))
}
