// src/utils/B3ImportParser.ts
import * as XLSX from 'xlsx'

const SHEET_TRADES = 'Negociação'
const SHEET_TRADES_ASCII = 'Negociacao'
const BR_EXCHANGE = 'BVMF'

/* -------------------- number helpers -------------------- */

const parseDecimalBR = (raw: any): number => {
  if (raw == null) return 0
  const s = String(raw).trim()
  if (!s || s === '-') return 0
  const n = Number(s.replace(/R\$\s?/g, '').replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

const parseQuantityBR = (raw: any): number => {
  if (raw == null) return 0
  const s = String(raw).trim()
  if (!s || s === '-') return 0
  const n = Number(s.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

const mapTradeType = (s: any): 'BUY' | 'SELL' | '' => {
  const t = String(s ?? '').trim().toLowerCase()
  if (t === 'compra' || t === 'c') return 'BUY'
  if (t === 'venda' || t === 'v') return 'SELL'
  return ''
}

/* -------------------- date helpers (SIMPLE) -------------------- */

/** Expect "DD/MM/YYYY" (from "Data do Negócio"). Convert to UTC noon. */
function toIsoNoonUtcFromDDMMYYYY(raw: any): string | null {
  const s = String(raw ?? '').trim()
  if (!s) return null
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!m) return null
  const dd = Number(m[1])
  const mm = Number(m[2])
  const yyyy = Number(m[3])
  const d = new Date(Date.UTC(yyyy, mm - 1, dd, 12, 0, 0, 0)) // NOON UTC
  return Number.isFinite(d.getTime()) ? d.toISOString() : null
}

const stripF = (ticker?: string) =>
  (ticker || '').endsWith('F') ? (ticker as string).slice(0, -1) : (ticker || '')

/* -------------------- cell helpers -------------------- */

function readCell(ws: XLSX.WorkSheet, r: number, c: number) {
  const ref = XLSX.utils.encode_cell({ r, c })
  const cell = ws[ref] as XLSX.CellObject | undefined
  return { raw: cell?.v, text: typeof cell?.w === 'string' ? cell!.w : undefined }
}

function coercePriceBR(cell: { raw: any; text?: string }): number {
  if (cell.text != null && cell.text !== '') return round2(parseDecimalBR(cell.text))
  if (typeof cell.raw === 'number') {
    const n = cell.raw
    if (!Number.isInteger(n)) return round2(n)
    if (Math.abs(n) >= 100 && Math.abs(n) < 1_000_000) return round2(n / 100) // centavos → reais
    return round2(n)
  }
  return round2(parseDecimalBR(cell.raw))
}

function coerceQuantityBR(cell: { raw: any; text?: string }): number {
  if (cell.text != null && cell.text !== '') return parseQuantityBR(cell.text)
  if (typeof cell.raw === 'number') return cell.raw
  return parseQuantityBR(cell.raw)
}

const round2 = (n: number) => Number((Math.round(n * 100) / 100).toFixed(2))

/* -------------------- header detection (focused) -------------------- */

const norm = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

type HeaderMap = {
  date?: number
  type?: number
  broker?: number
  ticker?: number
  qty?: number
  unitPrice?: number
  totalValue?: number
}

function looksLikeDateHeader(s: string) {
  const n = norm(s)
  return (
    n.includes('data do negocio') ||
    n.includes('data do negócio') ||
    (n.includes('data') && (n.includes('negociacao') || n.includes('negociação')))
  )
}

function detectHeaders(ws: XLSX.WorkSheet, headerRow: number): HeaderMap {
  const map: HeaderMap = {}
  for (let c = 0; c < 30; c++) {
    const hcell = readCell(ws, headerRow, c)
    const v = hcell.text ?? hcell.raw
    if (v == null) continue
    const s = String(v)

    // Date: strongly prefer "Data do Negócio"
    if (!map.date && looksLikeDateHeader(s)) map.date = c

    const n = norm(s)
    if (!map.type && (n.includes('tipo') || n === 'c/v' || n.includes('compra') || n.includes('venda'))) map.type = c
    if (!map.broker && (n.includes('corretor') || n.includes('corretora') || n.includes('instituicao') || n.includes('instituição') || n.includes('fonte'))) map.broker = c
    if (!map.ticker && (n.includes('codigo') || n.includes('código') || n.includes('ativo') || n.includes('ticker'))) map.ticker = c
    if (!map.qty && (n.includes('quantidade') || n.includes('qtd') || n.includes('qtde'))) map.qty = c
    if (!map.unitPrice && (n.includes('preco medio') || n.includes('preço médio') || n.includes('preco unit') || n.includes('preço unit'))) map.unitPrice = c
    if (!map.totalValue && (n.includes('valor da operacao') || n.includes('valor da operação') || n.includes('valor total') || n.includes('valor liquido') || n.includes('valor líquido'))) map.totalValue = c
  }
  return map
}

/** Find header row — prefer the one that contains "Data do Negócio". */
function findHeaderRow(ws: XLSX.WorkSheet, range: XLSX.Range): number {
  for (let r = range.s.r; r <= Math.min(range.s.r + 20, range.e.r); r++) {
    for (let c = 0; c < 20; c++) {
      const cell = readCell(ws, r, c)
      const v = cell.text ?? cell.raw
      if (v == null) continue
      if (looksLikeDateHeader(String(v))) return r
    }
  }
  return range.s.r // fallback
}

/* -------------------- main parser -------------------- */

export async function parseB3TradesToBrazilianStockRequests(file: File) {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array', cellDates: true })

  const ws =
    wb.Sheets[SHEET_TRADES] ||
    wb.Sheets[SHEET_TRADES_ASCII] ||
    wb.Sheets[wb.SheetNames[0]]

  if (!ws) throw new Error(`Worksheet "${SHEET_TRADES}" not found.`)

  const ref = ws['!ref']
  if (!ref) throw new Error('Sheet has no data.')

  const range = XLSX.utils.decode_range(ref)

  const headerRow = findHeaderRow(ws, range)
  const headers = detectHeaders(ws, headerRow)

  // minimal fallbacks
  if (headers.date == null) headers.date = 0
  if (headers.type == null) headers.type = 1
  if (headers.broker == null) headers.broker = 4
  if (headers.ticker == null) headers.ticker = 5
  if (headers.qty == null) headers.qty = 6
  if (headers.unitPrice == null && headers.totalValue == null) headers.unitPrice = 7

  const rows: Array<{
    portfolioId: string
    name: string
    ticker: string
    broker?: string | null
    exchange?: string | null
    eventDate: string
    purchasePrice: number
    quantity: number
    eventType: string
  }> = []

  for (let r = headerRow + 1; r <= range.e.r; r++) {
    const dateCell   = readCell(ws, r, headers.date!)
    const typeCell   = readCell(ws, r, headers.type!)
    const brokerCell = readCell(ws, r, headers.broker!)
    const tickerCell = readCell(ws, r, headers.ticker!)
    const qtyCell    = readCell(ws, r, headers.qty!)
    const unitCell   = headers.unitPrice != null ? readCell(ws, r, headers.unitPrice) : undefined
    const totalCell  = headers.totalValue != null ? readCell(ws, r, headers.totalValue) : undefined

    // stop on clearly blank lines
    const allBlank =
      (dateCell.text ?? dateCell.raw ?? '') === '' &&
      (typeCell.text ?? typeCell.raw ?? '') === '' &&
      (tickerCell.text ?? tickerCell.raw ?? '') === '' &&
      (qtyCell.text ?? qtyCell.raw ?? '') === ''
    if (allBlank) continue

    const tickerRaw = stripF(String(tickerCell.text ?? tickerCell.raw ?? '').trim())
    const eventType = mapTradeType(typeCell.text ?? typeCell.raw)
    if (!tickerRaw || !eventType) continue

    // ---- SIMPLE DATE: expect "DD/MM/YYYY" from the formatted text ----
    const dateText = String(dateCell.text ?? dateCell.raw ?? '').trim()
    const isoDate = toIsoNoonUtcFromDDMMYYYY(dateText)
    if (!isoDate) {
      // If we can't parse, skip to avoid "1970-01-01"
      console.warn('[B3ImportParser] Skipping row due to invalid date:', dateText)
      continue
    }

    const quantity = coerceQuantityBR(qtyCell)
    if (!Number.isFinite(quantity) || quantity <= 0) continue

    let unitPrice = unitCell ? coercePriceBR(unitCell) : NaN
    if ((!Number.isFinite(unitPrice) || unitPrice <= 0 || unitPrice >= 1000) && totalCell) {
      const total = coercePriceBR(totalCell)
      if (Number.isFinite(total) && total > 0) {
        const candidate = round2(total / quantity)
        if (candidate > 0 && candidate < 1000) unitPrice = candidate
      }
    }
    if (Number.isFinite(unitPrice) && Number.isInteger(unitPrice) && unitPrice >= 100 && unitPrice < 1_000_000) {
      unitPrice = round2(unitPrice / 100)
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) continue

    rows.push({
      portfolioId: '',
      name: tickerRaw,
      ticker: tickerRaw,
      broker: brokerCell.text ? String(brokerCell.text).trim() : (brokerCell.raw ? String(brokerCell.raw).trim() : null),
      exchange: BR_EXCHANGE,
      eventDate: isoDate, // <— always UTC noon, consistent
      purchasePrice: unitPrice,
      quantity,
      eventType
    })
  }

  return rows
}
