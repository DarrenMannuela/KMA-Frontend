// Big enough to read a signature and a DO's lines, about 400 KB.
const MAX_SIDE = 2000
const QUALITY = 0.82

/** A photo made small enough to send from a phone on mobile data: at most
 *  2000px on its long side, as a JPEG. Drawing it again also leaves out what
 *  a phone writes into the file, like where it was taken. Rejects when the
 *  browser can't read it as a picture. */
export async function shrinkPhoto(file: File): Promise<File> {
  // from-image: a photo taken upright stays upright.
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    // A PNG's see-through parts turn white, not black.
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', QUALITY))
    if (!blob) throw new Error('no picture')
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
  } finally {
    image.close()
  }
}
