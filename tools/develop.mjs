// Turns a picture into a file for an album. Runs in the page of the game, for tools/photos.mjs and tools/screens.mjs.

/**
 * Returns the new picture as webp, or nothing when it looks like the one from `before`: graphics cards round a little
 * differently each time, and git should only show pictures with a real change. `source` is a canvas or an image.
 */
export async function develop(source, W, H, before, quality = 0.78) {
  const paper = () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    return { canvas, pen: canvas.getContext('2d', { willReadFrequently: true }) };
  };
  // Drawn big and made smaller: that is sharper than drawing it small.
  const { canvas, pen } = paper();
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(source, 0, 0, W, H);
  const address = canvas.toDataURL('image/webp', quality);

  /** The average colours of a picture in squares of `size` pixels. */
  const squares = (data, size) => {
    const wide = Math.ceil(W / size),
      sums = new Float32Array(wide * Math.ceil(H / size) * 3);
    for (let i = 0; i < W * H; i++) {
      const at = (Math.floor(Math.floor(i / W) / size) * wide + Math.floor((i % W) / size)) * 3;
      for (let k = 0; k < 3; k++) sums[at + k] += data[i * 4 + k] / size ** 2;
    }
    return sums;
  };
  const read = async (url) => {
    const { pen } = paper();
    pen.drawImage(await picture(url), 0, 0);
    return pen.getImageData(0, 0, W, H).data;
  };
  if (before) {
    const [old, now] = [await read(`data:image/webp;base64,${before}`), await read(address)];
    // Small squares find a detail that changed, big ones a little more or less light. Noise reaches 10 and 1.3.
    const differs = ([size, most]) => {
      const a = squares(old, size),
        b = squares(now, size);
      return a.some((v, i) => Math.abs(v - b[i]) > most);
    };
    if (
      ![
        [8, 13],
        [40, 2.2],
      ].some(differs)
    )
      return;
  }
  return address.split(',')[1];
}

/** An image that is ready to be drawn. */
export async function picture(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
