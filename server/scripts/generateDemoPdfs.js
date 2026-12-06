import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const demoRoot = path.resolve(__dirname, '../../demo-documents');

function writeTextPdf(targetPath, { title, subtitle, lines }) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 54 });
    const stream = fs.createWriteStream(targetPath);

    doc.pipe(stream);

    doc.font('Helvetica-Bold').fontSize(17).text(title, { align: 'left' });
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(10).fillColor('#444444').text(subtitle);
    doc.moveDown(1);

    doc.font('Helvetica').fontSize(11).fillColor('#111111');
    for (const line of lines) {
      doc.text(line, { lineGap: 4 });
    }

    doc.end();
    stream.on('finish', () => resolve(targetPath));
    stream.on('error', reject);
  });
}

export async function generateAllDemoPdfs(outputBase = demoRoot) {
  const caseBDir = path.join(outputBase, 'case-b');
  const caseCDir = path.join(outputBase, 'case-c');

  const files = [
    {
      path: path.join(caseBDir, 'purchase-order.pdf'),
      title: 'PURCHASE ORDER — PO-2026-409',
      subtitle: 'DuesDesk Synthetic B2B Demo Pack · Case B',
      lines: [
        'Document Type: Purchase Order',
        'PO Number: PO-2026-409',
        'Issue Date: 2026-11-02',
        'Buyer: Kaveri Precision Castings Pvt. Ltd.',
        'Buyer Contact Email: procurement@kaveriprecision.example',
        'Buyer Phone: +91 98765 43210',
        'Supplier: Vindhya Alloy Forgings Pvt. Ltd.',
        'Line Item: 100 pcs CNC-machined alloy housings @ INR 2,000.00',
        'PO Total Amount: INR 2,00,000.00',
        'Payment Terms: Net 24 days from invoice date',
      ],
    },
    {
      path: path.join(caseBDir, 'invoice.pdf'),
      title: 'GST TAX INVOICE — INV-2026-0814',
      subtitle: 'DuesDesk Synthetic B2B Demo Pack · Case B',
      lines: [
        'Document Type: GST Tax Invoice',
        'Invoice Number: INV-2026-0814',
        'Purchase Order Ref: PO-2026-409',
        'Invoice Date: 2026-11-06',
        'Due Date: 2026-11-30',
        'Supplier: Vindhya Alloy Forgings Pvt. Ltd.',
        'Buyer: Kaveri Precision Castings Pvt. Ltd.',
        'Accounts Contact: accounts@vindhyaalloy.example | Phone: +91 98220 11223',
        'Bank Account No: 50100234987612 | IFSC: HDFC0001234',
        'Description: 100 pcs CNC-machined alloy housings',
        'Invoice Total Amount: INR 2,00,000.00',
      ],
    },
    {
      path: path.join(caseBDir, 'delivery-challan.pdf'),
      title: 'DELIVERY CHALLAN / GATE POD — LR-8821',
      subtitle: 'DuesDesk Synthetic B2B Demo Pack · Case B',
      lines: [
        'Document Type: Delivery Challan',
        'Challan Number: LR-8821',
        'Linked Invoice: INV-2026-0814',
        'Delivery Date: 2026-11-07',
        'Carrier: Deccan Freight Logistics',
        'Buyer: Kaveri Precision Castings Pvt. Ltd.',
        'Supplier: Vindhya Alloy Forgings Pvt. Ltd.',
        'Gate Verification Remark: 90 of 100 units received in good condition; 10 units short.',
        'Accepted Delivery Amount: INR 1,80,000.00',
      ],
    },
    {
      path: path.join(caseBDir, 'payment-proof.pdf'),
      title: 'NEFT PAYMENT ADVICE — UTR-904821',
      subtitle: 'DuesDesk Synthetic B2B Demo Pack · Case B',
      lines: [
        'Document Type: Payment Proof',
        'Payment Reference: UTR-904821',
        'Linked Invoice: INV-2026-0814',
        'Payment Date: 2026-11-25',
        'Channel: HDFC NEFT Remittance',
        'Payer Account No: 50100998877665 | IFSC: HDFC0000456',
        'Paid Amount: INR 50,000.00',
        'Remitter Note: Partial remittance against INV-2026-0814',
      ],
    },
    {
      path: path.join(caseCDir, 'invoice.pdf'),
      title: 'GST TAX INVOICE — INV-2026-0592',
      subtitle: 'DuesDesk Synthetic B2B Demo Pack · Case C (Incomplete Evidence)',
      lines: [
        'Document Type: GST Tax Invoice',
        'Invoice Number: INV-2026-0592',
        'Purchase Order Ref: PO-MTR-208',
        'Invoice Date: 2026-11-18',
        'Due Date: [Not specified]',
        'Payment Terms: As mutually discussed',
        'Supplier: Konkan Fasteners LLP',
        'Buyer: Malabar Timber & Packaging Co.',
        'Buyer Email: finance@malabartimber.example | Phone: +91 98111 22334',
        'Invoice Total Amount: INR 1,45,000.00',
      ],
    },
  ];

  const generated = [];
  for (const spec of files) {
    await writeTextPdf(spec.path, spec);
    generated.push(spec.path);
  }
  return generated;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  generateAllDemoPdfs()
    .then((paths) => {
      console.log(`Generated ${paths.length} synthetic demo PDFs.`);
    })
    .catch((err) => {
      console.error('Failed to generate demo PDFs:', err);
      process.exit(1);
    });
}
