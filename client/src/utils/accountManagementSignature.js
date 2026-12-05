const SIGNATURE_BOX = {
  left: 0.13,
  top: 0.285,
  right: 0.87,
  bottom: 0.385
};
const NORMALIZED_PAGE_WIDTH = 900;

export const hasVisibleSignatureInk = (imageData, width, height) => {
  const left = Math.floor(width * SIGNATURE_BOX.left);
  const top = Math.floor(height * SIGNATURE_BOX.top);
  const right = Math.ceil(width * SIGNATURE_BOX.right);
  const bottom = Math.ceil(height * SIGNATURE_BOX.bottom);
  const cropWidth = right - left;
  const cropHeight = bottom - top;
  if (cropWidth <= 0 || cropHeight <= 0 || imageData.length < width * height * 4) return false;

  const histogram = new Uint32Array(256);
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const offset = (y * width + x) * 4;
      if (imageData[offset + 3] < 128) continue;
      const luminance = Math.round(
        imageData[offset] * 0.299
        + imageData[offset + 1] * 0.587
        + imageData[offset + 2] * 0.114
      );
      histogram[luminance] += 1;
    }
  }

  const pixelCount = cropWidth * cropHeight;
  let cumulativePixels = 0;
  let medianLuminance = 255;
  for (let luminance = 0; luminance < histogram.length; luminance += 1) {
    cumulativePixels += histogram[luminance];
    if (cumulativePixels >= pixelCount / 2) {
      medianLuminance = luminance;
      break;
    }
  }
  const inkThreshold = Math.max(60, Math.min(190, medianLuminance * 0.82));
  const horizontalBins = new Uint32Array(5);
  let inkPixels = 0;

  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const offset = (y * width + x) * 4;
      if (imageData[offset + 3] < 128) continue;
      const luminance = imageData[offset] * 0.299
        + imageData[offset + 1] * 0.587
        + imageData[offset + 2] * 0.114;
      if (luminance < inkThreshold) {
        inkPixels += 1;
        const bin = Math.min(4, Math.floor(((x - left) / cropWidth) * 5));
        horizontalBins[bin] += 1;
      }
    }
  }

  const minimumPixelsPerBin = Math.max(8, Math.floor(cropHeight * 0.015));
  const occupiedBins = horizontalBins.filter((count) => count >= minimumPixelsPerBin).length;
  return inkPixels >= pixelCount * 0.0025 && occupiedBins >= 2;
};

const renderPdfLastPage = async (file) => {
  const [pdfjs, workerAsset] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerAsset.default;
  const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pdf = await loadingTask.promise;

  try {
    const page = await pdf.getPage(pdf.numPages);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Could not prepare the PDF scan canvas.');
    await page.render({ canvasContext: context, viewport }).promise;
    return canvas;
  } finally {
    await loadingTask.destroy();
  }
};

const normalizePortraitPage = (source) => {
  const rotated = source.width > source.height;
  const portraitWidth = rotated ? source.height : source.width;
  const portraitHeight = rotated ? source.width : source.height;
  const pageRatio = portraitWidth / portraitHeight;
  if (pageRatio < 0.55 || pageRatio > 0.85) {
    throw new Error('Please upload a clear, full-page portrait scan of the agreement.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = NORMALIZED_PAGE_WIDTH;
  canvas.height = Math.round(NORMALIZED_PAGE_WIDTH / pageRatio);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not prepare the agreement scan.');

  if (rotated) {
    context.translate(canvas.width, 0);
    context.rotate(Math.PI / 2);
    context.drawImage(source, 0, 0, canvas.height, canvas.width);
  } else {
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
};

export const inspectAccountManagementAgreement = async (file, expectedFormNumber) => {
  let source;
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    source = await renderPdfLastPage(file);
  } else {
    const bitmap = await createImageBitmap(file);
    source = document.createElement('canvas');
    source.width = bitmap.width;
    source.height = bitmap.height;
    const context = source.getContext('2d');
    if (!context) {
      bitmap.close();
      throw new Error('Could not read the uploaded agreement image.');
    }
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
  }

  const pageCanvas = normalizePortraitPage(source);
  const context = pageCanvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Could not inspect the agreement signature box.');
  const imageData = context.getImageData(0, 0, pageCanvas.width, pageCanvas.height);
  const { default: jsQR } = await import('jsqr');
  const qrCode = jsQR(imageData.data, pageCanvas.width, pageCanvas.height, {
    inversionAttempts: 'attemptBoth'
  });

  return {
    signatureFound: hasVisibleSignatureInk(imageData.data, pageCanvas.width, pageCanvas.height),
    scannedFormNumber: qrCode?.data || '',
    formNumberMatches: qrCode?.data === expectedFormNumber
  };
};
