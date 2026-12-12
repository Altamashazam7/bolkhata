import { jsPDF } from 'jspdf'
import { formatBalance } from '../amounts.js'

const devanagariFontUrl = new URL('./fonts/NotoSansDevanagari.ttf', import.meta.url)
const bengaliFontUrl = new URL('./fonts/NotoSansBengali.ttf', import.meta.url)

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
})

function formatPdfDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    throw new Error('Cannot export a ledger transaction with an invalid date.')
  }
  return dateFormatter.format(date)
}

function formatPdfAmount(amount) {
  return `Rs. ${amount.toLocaleString('en-IN')}`
}

function getFilename(customerName) {
  const safeName = [...customerName]
    .filter((character) =>
      character.charCodeAt(0) >= 32 && !'<>:"/\\|?*'.includes(character),
    )
    .join('')
    .trim()
    .replace(/\s+/g, '-')

  return `${safeName || 'customer'}-ledger.pdf`
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }

  return btoa(binary)
}

async function addCustomerNameFont(pdf, fontUrl, fontFile, fontName) {
  const response = await fetch(fontUrl)
  if (!response.ok) {
    throw new Error(`Could not load the ${fontName} PDF font.`)
  }

  const fontBase64 = arrayBufferToBase64(await response.arrayBuffer())
  pdf.addFileToVFS(fontFile, fontBase64)
  pdf.addFont(fontFile, fontName, 'normal')
}

export async function createLedgerPdf({
  customerName,
  currentBalance,
  transactions,
  generatedAt = new Date(),
}) {
  const pdf = new jsPDF()
  const usesBengali = /[\u0980-\u09ff]/.test(customerName)
  const usesDevanagari = /[\u0900-\u097f]/.test(customerName)
  let customerNameFont = 'helvetica'
  let hasDevanagariFont = false

  if (usesBengali) {
    await addCustomerNameFont(pdf, bengaliFontUrl, 'NotoSansBengali.ttf', 'NotoSansBengali')
    customerNameFont = 'NotoSansBengali'
  } else if (usesDevanagari) {
    await addCustomerNameFont(
      pdf,
      devanagariFontUrl,
      'NotoSansDevanagari.ttf',
      'NotoSansDevanagari',
    )
    customerNameFont = 'NotoSansDevanagari'
    hasDevanagariFont = true
  }

  if (!hasDevanagariFont) {
    await addCustomerNameFont(
      pdf,
      devanagariFontUrl,
      'NotoSansDevanagari.ttf',
      'NotoSansDevanagari',
    )
  }

  const margin = 14
  const pageHeight = pdf.internal.pageSize.getHeight()
  const contentWidth = pdf.internal.pageSize.getWidth() - margin * 2
  let cursorY = 20

  function writeLine(
    text,
    {
      fontName = 'helvetica',
      fontSize = 10,
      bold = false,
      color = [47, 62, 52],
    } = {},
  ) {
    pdf.setFont(fontName, bold && fontName === 'helvetica' ? 'bold' : 'normal')
    pdf.setFontSize(fontSize)
    pdf.setTextColor(...color)
    const lines = pdf.splitTextToSize(text, contentWidth)
    const lineHeight = fontSize * 0.45

    if (cursorY + lines.length * lineHeight > pageHeight - margin) {
      pdf.addPage()
      cursorY = margin
    }

    pdf.text(lines, margin, cursorY)
    cursorY += lines.length * lineHeight + 2
  }

  const loans = transactions.reduce(
    (total, transaction) =>
      total + (transaction.transactionType === 'loan' ? transaction.amount : 0),
    0,
  )
  const repayments = transactions.reduce(
    (total, transaction) =>
      total + (transaction.transactionType === 'repayment' ? transaction.amount : 0),
    0,
  )

  writeLine('BolKhata Ledger', { fontSize: 18, bold: true, color: [29, 97, 63] })
  writeLine(`Customer: ${customerName}`, {
    fontName: customerNameFont,
    fontSize: 12,
    bold: true,
  })
  writeLine(`Current balance: ${formatBalance(currentBalance)}`, {
    fontName: 'NotoSansDevanagari',
    fontSize: 12,
    bold: true,
  })
  writeLine(`Generated: ${formatPdfDate(generatedAt)}`, { color: [100, 116, 106] })

  cursorY += 3
  writeLine('Summary', { fontSize: 12, bold: true, color: [29, 97, 63] })
  writeLine(`Total udhaar: ${formatPdfAmount(loans)}`)
  writeLine(`Total jama: ${formatPdfAmount(repayments)}`)
  writeLine(`Transactions: ${transactions.length}`)

  cursorY += 3
  writeLine('Transactions', { fontSize: 12, bold: true, color: [29, 97, 63] })

  const orderedTransactions = [...transactions].sort((first, second) =>
    first.createdAt - second.createdAt,
  )

  if (!orderedTransactions.length) {
    writeLine('No transactions recorded.')
  } else {
    for (const transaction of orderedTransactions) {
      const type = transaction.transactionType === 'loan' ? 'Udhaar' : 'Jama'
      writeLine(
        `${formatPdfDate(transaction.createdAt)} | ${type} | ${formatPdfAmount(transaction.amount)}`,
      )
    }
  }

  return pdf
}

export async function exportLedgerPdf(
  ledger,
  savePdf = (pdf, filename) => pdf.save(filename),
) {
  const pdf = await createLedgerPdf(ledger)
  savePdf(pdf, getFilename(ledger.customerName))
}
