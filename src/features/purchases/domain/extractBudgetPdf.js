import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPositionedBudgetLines } from './budgetPdfParser.js';

export async function extractBudgetPdf(file) {
  if (typeof window !== 'undefined') {
    const { default: workerUrl } = await import('pdfjs-dist/legacy/build/pdf.worker.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  }
  const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
    .promise;
  const pages = [];
  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const rows = [];
      for (const item of content.items) {
        if (!item.str?.trim() || !item.transform) continue;
        const x = item.transform[4];
        const y = item.transform[5];
        let row = rows.find((candidate) => Math.abs(candidate.y - y) < 2.5);
        if (!row) {
          row = { y, items: [] };
          rows.push(row);
        }
        row.items.push({ x, y, height: item.height, end: x + item.width, text: item.str.trim() });
      }
      pages.push(rows.sort((a, b) => b.y - a.y).map((row) => row.items.sort((a, b) => a.x - b.x)));
      page.cleanup();
    }
  } finally {
    await document.destroy();
  }
  return extractPositionedBudgetLines(pages);
}
