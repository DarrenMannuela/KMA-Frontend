/** This tab's own random id, fresh per page load: presence reports where the
 *  tab is under it (utils/presence), and every API call carries it as
 *  X-Tab, so a change this tab saved isn't announced back to it as someone
 *  else's (utils/liveUpdates). A reload says goodbye as it goes, then says
 *  hello again under a new one. */
export const tabId = (() => {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return 'tab-' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
})()
