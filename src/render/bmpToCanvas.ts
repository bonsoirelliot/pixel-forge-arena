/** Decode uncompressed 32-bit BMP (assets from Material Maker / similar packs). */
export function bmpBufferToCanvas(buffer: ArrayBuffer): HTMLCanvasElement {
  const view = new DataView(buffer);

  if (view.getUint16(0, false) !== 0x424d) {
    throw new Error('Not a BMP file');
  }

  const dataOffset = view.getUint32(10, true);
  const width = view.getInt32(18, true);
  const height = Math.abs(view.getInt32(22, true));
  const bitsPerPixel = view.getUint16(28, true);

  if (bitsPerPixel !== 32) {
    throw new Error(`Unsupported BMP bit depth: ${bitsPerPixel}`);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const imageData = ctx.createImageData(width, height);
  const rowBytes = width * 4;

  for (let y = 0; y < height; y += 1) {
    const srcRow = height - 1 - y;

    for (let x = 0; x < width; x += 1) {
      const srcIndex = dataOffset + srcRow * rowBytes + x * 4;
      const dstIndex = (y * width + x) * 4;

      imageData.data[dstIndex] = view.getUint8(srcIndex + 2);
      imageData.data[dstIndex + 1] = view.getUint8(srcIndex + 1);
      imageData.data[dstIndex + 2] = view.getUint8(srcIndex);
      imageData.data[dstIndex + 3] = view.getUint8(srcIndex + 3);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}
