/**
 * Auto-height for the isolated preview iframe.
 *
 * Inside an iframe, `vh` (Tailwind `min-h-screen`, `h-screen`) is measured
 * against the iframe itself, so growing the iframe grows the content, which
 * reports a taller height again — a resize loop (iframe-resizer's content
 * guidelines warn about exactly this). The signature is the same positive
 * increment repeating frame-to-frame; after three rapid identical steps,
 * growth is frozen until the content shrinks. A same-height report (the
 * observer also fires on width changes) leaves the state untouched, and equal
 * steps spaced out in time (a user adding rows) are real growth.
 */

export interface IframeHeightState {
  /** Height last applied to the iframe. */
  applied: number
  /** Height last reported by the iframe (tracked even while frozen). */
  reported: number
  delta: number
  streak: number
  /** Time of the last height change, ms. */
  at: number
}

export const INITIAL_HEIGHT_STATE: IframeHeightState = { applied: 0, reported: 0, delta: 0, streak: 0, at: 0 }

const LOOP_STREAK = 3
// ponytail: a fixed window; a vh loop reposts within a frame or two. Tune if a
// slow device ever lets a real loop through.
const LOOP_WINDOW_MS = 250

export function nextIframeHeight(state: IframeHeightState, reported: number, now = Date.now()): IframeHeightState {
  const delta = reported - state.reported
  if (delta === 0) return state
  const rapid = now - state.at <= LOOP_WINDOW_MS
  const streak = delta > 0 ? (rapid && delta === state.delta ? state.streak + 1 : 1) : 0
  const frozen = delta > 0 && streak >= LOOP_STREAK
  return { applied: frozen ? state.applied : reported, reported, delta, streak, at: now }
}
