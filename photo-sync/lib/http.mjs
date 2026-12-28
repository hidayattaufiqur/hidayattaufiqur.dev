import net from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'

// smolpanda often needs more than Node's default 250 ms to open a connection to Google.
net.setDefaultAutoSelectFamilyAttemptTimeout(3000)

export async function request(url, { label, attempts = 3, timeout = 60_000, ...options }) {
  for (let attempt = 1; ; attempt++) {
    let failure
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(timeout) })
      if (response.ok)
        return Buffer.from(await response.arrayBuffer())
      failure = new Error(`${label}: HTTP ${response.status}`)
      if (response.status !== 429 && response.status < 500)
        throw Object.assign(failure, { final: true })
    }
    catch (error) {
      if (error.final)
        throw error
      failure = new Error(`${label}: ${error.cause?.code ?? error.message}`)
    }
    if (attempt === attempts)
      throw failure
    await sleep(1000 * attempt)
  }
}
