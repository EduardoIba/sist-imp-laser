import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url';
import { extractBudgetLines } from './budgetPdfParser.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function extractBudgetPdf(file) {
  const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
    .promise;
  const lines = [];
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
        row.items.push({ x, text: item.str });
      }
      lines.push(
        ...rows
          .sort((a, b) => b.y - a.y)
          .map((row) =>
            row.items
              .sort((a, b) => a.x - b.x)
              .map((item) => item.text)
              .join(' '),
          ),
      );
      page.cleanup();
    }
  } finally {
    await document.destroy();
  }
  return extractBudgetLines(lines);
}
