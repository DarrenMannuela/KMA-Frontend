/** A message on screen waits while the mouse is over it. After a tap a phone
 *  sends the same "mouse is over it", and never that it left: the message
 *  that came up under the finger (after Urungkan) stayed for good, over the
 *  buttons below it. A finger's are kept from the messages. */
export function installToastTouch() {
  let finger = false
  document.addEventListener('pointerover', e => { finger = e.pointerType !== 'mouse' }, true)
  document.addEventListener('mouseover', e => {
    if (finger && e.target instanceof Element && e.target.closest('.kma-toaster')) e.stopPropagation()
  }, true)
}
