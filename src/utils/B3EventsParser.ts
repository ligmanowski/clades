// src/utils/B3EventsParser.ts
import * as XLSX from 'xlsx'

/* ---------------- types ---------------- */

export type B3Row = {
  movimentacao: string         // "Movimentação"
  data: string                 // ISO yyyy-MM-dd (UTC date-only)
  tipo: string                 // mirrors Movimentação (no separate column in this sheet)
  produto: string              // "Produto" (or "Código")
  instituicao: string          // "Instituição"
  quantidade: number           // equities: integer; FI: may be fractional
  precoUnitario: number        // coerced BRL (0 when "-", blank, or null)
  valorOperacao: number        // coerced BRL (0 when "-", blank, or null)
  rawTicker: string            // extracted ticker (trims trailing F)
}

export type ParseResult = {
  bonusRows: B3Row[]              // equity bonus (integer quantity)
  otherRows: B3Row[]              // other equity events (integer quantity)
  fixedIncomeRows: B3Row[]        // fixed income purchases (fractional allowed)
  fixedIncomeMaturityRows: B3Row[] // fixed income maturity/redemption events
  errors: string[]
}

/* ---------------- helpers ---------------- */

const normalize = (s: string) =>
  (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Money coercion for BRL: handles numbers or strings like "R$ 1.234,56" or "1234,56". */
const parseBrMoney = (v: string | number | null | undefined): number => {
  if (v == null) return 0
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0

  let t = v.trim()
  if (!t || t === '-') return 0

  // Remove currency and whitespace, unify separators
  t = t.replace(/R\$/gi, '').replace(/\s+/g, '')
  // For Brazilian format: thousands ".", decimal ","
  t = t.replace(/\./g, '').replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : 0
}

/** General decimal parser (quantity, etc.). */
const parseBrDecimal = (v: string | number | null | undefined): number => {
  if (v == null) return 0
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  const t = v.trim()
  if (!t || t === '-') return 0
  const cleaned = t.replace(/\./g, '').replace(',', '.')
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
}

const intPart = (n: number) => (Number.isFinite(n) ? (n >= 0 ? Math.floor(n) : Math.ceil(n)) : 0)

const toIsoDate = (raw: unknown): string => {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.toISOString().slice(0, 10)
  const s = String(raw ?? '').trim()
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s)
  if (!m) throw new Error(`Invalid date "${s}"`)
  const dd = Number(m[1])
  const mm = Number(m[2]) - 1
  const yyyy = Number(m[3])
  const d = new Date(Date.UTC(yyyy, mm, dd))
  return d.toISOString().slice(0, 10)
}

const extractTicker = (produto: string): string => {
  const up = (produto || '').toUpperCase()
  const m = up.match(/[A-Z]{4}\d{1,2}/)
  const candidate = m ? m[0] : up.replace(/[^A-Z0-9]/g, '')
  return candidate.endsWith('F') ? candidate.slice(0, -1) : candidate
}

/* -------- headers (Entrada/Saída, Data, Movimentação, Produto, Instituição, Quantidade, Preço unitário, Valor da Operação) -------- */

type HeaderMap = {
  entradaSaida?: number
  movimento: number
  data: number
  produto: number
  instituicao: number
  quantidade: number
  precoUnitario?: number
  valorOperacao?: number
}

const findIndex = (headers: string[], re: RegExp, mandatory = true): number | undefined => {
  for (let i = 0; i < headers.length; i++) {
    const h = headers[i]
    if (typeof h === 'string' && re.test(normalize(h))) return i
  }
  if (mandatory) throw new Error(`Header not found: ${re}`)
  return undefined
}

const resolveHeaders = (headerRow: string[]): HeaderMap => {
  const precoRe =
    /preco\s*unitario|preco\s*unit|preco\s*negociacao|preco\s*ajuste|preco|preco\s*\(r\$\)/
  const valorRe =
    /valor\s*da\s*operacao|valor\s*da\s*operação|valor\s*total|valor\s*liquido|valor\s*líquido/

  return {
    entradaSaida:  findIndex(headerRow, /entrada.*saida|entrada\/saida/, false),
    movimento:     findIndex(headerRow, /movimentacao/, true)!,
    data:          findIndex(headerRow, /data/, true)!,
    produto:       findIndex(headerRow, /produto|codigo/, true)!,
    instituicao:   findIndex(headerRow, /instituicao/, true)!,
    quantidade:    findIndex(headerRow, /quantidade/, true)!,
    precoUnitario: findIndex(headerRow, precoRe, false),
    valorOperacao: findIndex(headerRow, valorRe, false),
  }
}

/* -------- classification rules (as requested) -------- */

/** Returns true for fixed-income PURCHASE movements (aplicacao, compra / venda, compra).
 *  VENCIMENTO (maturity) is a redemption, not a purchase, so we exclude it here.
 */
const isFixedIncomePurchase = (mov: string): boolean => {
  const m = normalize(mov)
  return m === 'aplicacao' || m === 'compra / venda' || m === 'compra'
}

/** Returns true for fixed-income MATURITY/REDEMPTION movements. */
const isFixedIncomeMaturity = (mov: string): boolean => {
  const m = normalize(mov)
  return m === 'vencimento' || m.startsWith('resgate')
}

const isBonusMovement = (mov: string): boolean =>
  normalize(mov) === 'bonificacao em ativos'

/* ---------------- main parse ---------------- */

export async function parseB3EventsSheet(file: File): Promise<ParseResult> {
  const ab = await file.arrayBuffer()
  const wb = XLSX.read(ab, { type: 'array', cellDates: true })

  const sheetName =
    wb.SheetNames.find(n => normalize(n).includes('movimentacao')) ?? wb.SheetNames[0]
  const ws = wb.Sheets[sheetName]

  // IMPORTANT: read raw values (numbers, Date) to avoid formatted-string traps
    const rowsAny = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: true,
    defval: ''
    }) as unknown

  const rows = Array.isArray(rowsAny) ? (rowsAny as any[][]) : []
  if (rows.length < 2) throw new Error('Empty spreadsheet')

  const headerRow = rows[0].map(v => String(v ?? ''))
  const map = resolveHeaders(headerRow)

  const bonusRows: B3Row[] = []
  const otherRows: B3Row[] = []
  const fixedIncomeRows: B3Row[] = []
  const fixedIncomeMaturityRows: B3Row[] = []
  const errors: string[] = []

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] ?? []

    const atRaw = (i?: number): unknown =>
      i == null ? '' : (row[i] ?? '')

    const atStr = (i?: number): string =>
      String(atRaw(i) ?? '').trim()

    try {
      const entradaSaida = atStr(map.entradaSaida)
      const movimentacao = atStr(map.movimento)
      const rawDate = atRaw(map.data)
      const produto = atStr(map.produto)
      const instituicao = atStr(map.instituicao)

      const qParsed = parseBrDecimal(atRaw(map.quantidade) as any)
      const precoUnitario = map.precoUnitario != null ? parseBrMoney(atRaw(map.precoUnitario) as any) : 0
      const valorOperacao = map.valorOperacao != null ? parseBrMoney(atRaw(map.valorOperacao) as any) : 0

      // Fixed income classification: only purchases (credito) create new assets
      const isFixedIncomePurchaseRow = isFixedIncomePurchase(movimentacao)
      const isFixedIncomeMaturityRow = isFixedIncomeMaturity(movimentacao)
      const isCredit = normalize(entradaSaida) === 'credito'
      const bonus = isBonusMovement(movimentacao)

      // Skip options (PUTs/CALLs) - they are not fixed income
      const isOption = normalize(produto).includes('opcao')

      // For fixed income: only import purchase movements that are credits
      // Skip maturity/redemption rows (they have zero prices and don't create new assets)
      // Skip options (OPÇÃO-DE-COMPRA, OPÇÃO-DE-VENDA) - they are derivatives, not fixed income
      const includeAsFixedIncome = isFixedIncomePurchaseRow && isCredit && valorOperacao > 0 && !isOption

      // quantities: equities = integer; FI = may be fractional
      let quantidade = includeAsFixedIncome ? qParsed : intPart(qParsed)

      // fix "10,05" → "1005" on bonus with zero money; correct to 10
      if (!includeAsFixedIncome && bonus && quantidade === qParsed && qParsed >= 100 && precoUnitario === 0 && valorOperacao === 0) {
        quantidade = intPart(qParsed / 100)
      }

      const data = toIsoDate(rawDate)
      const rawTicker = extractTicker(produto)

      const built: B3Row = {
        movimentacao,
        data,
        tipo: movimentacao, // mirror Movimentação
        produto,
        instituicao,
        quantidade,
        precoUnitario,
        valorOperacao,
        rawTicker
      }

      if (includeAsFixedIncome) fixedIncomeRows.push(built)
      else if (isFixedIncomeMaturityRow) fixedIncomeMaturityRows.push(built)
      else if (bonus) bonusRows.push(built)
      else otherRows.push(built)
    } catch (e: any) {
      errors.push(`Row ${r + 1}: ${typeof e?.message === 'string' ? e.message : 'Unknown parse error'}`)
    }
  }

  return { bonusRows, otherRows, fixedIncomeRows, fixedIncomeMaturityRows, errors }
}

/* -------- Fixed-income DTO (frontend mirror of backend) -------- */

export interface AddFixedIncomeRequest {
  portfolioId: string
  bondType: string
  bondCode: string
  purchaseDate: string
  maturityDate: string | null
  purchasePrice: number
  nominalValue: number
  interestRate: number
  issuer: string
  currency: string
  portfolioCurrency: string
  index: string
  quantity: number
  totalInvested: number
  currentValue: number
  status: string
  redemptionDate: string | null
  fees: number
  brokerage: string | null
  taxWithheld: number
  hasCoupons: boolean
  couponPaymentSchedule: string | null
  couponValue: number | null
  totalCoupons: number | null
  nextCouponPaymentDate: string | null
}

/* helpers for mapper */
const extractYearFromProduto = (produto: string): number | null => {
  const ys = (produto.match(/\b(20\d{2})\b/g) || []).map(Number)
  return ys.length ? ys[ys.length - 1] : null
}

const detectIndex = (produto: string): string => {
  const p = normalize(produto)
  if (p.includes('selic')) return 'SELIC'
  if (p.includes('ipca')) return 'IPCA'
  if (p.includes('prefix')) return 'PREFIXADO'
  return 'CDI'
}

const detectBondTypeAndCode = (produto: string): { bondType: string; bondCode: string } => {
  const p = produto.trim()
  const pn = normalize(produto)

  if (pn.includes('tesouro')) {
    let type = 'TESOURO'
    if (pn.includes('selic')) type = 'TESOURO SELIC'
    else if (pn.includes('ipca')) type = 'TESOURO IPCA+'
    else if (pn.includes('prefix')) type = 'TESOURO PREFIXADO'
    const y = extractYearFromProduto(produto)
    const code = y ? `${type.replace(/\s+/g, '-')}-${y}` : type.replace(/\s+/g, '-')
    return { bondType: type, bondCode: code }
  }

  // Accept forms like "LCA - 25F08539417" (without a trailing "-")
  const m = /^(LCA|LCI|CDB)\s*-\s*([A-Z0-9]+)/i.exec(p)
  if (m) return { bondType: m[1].toUpperCase(), bondCode: m[2].toUpperCase() }

  if (/debent|^cri|^cra/i.test(p)) {
    const t = (p.split(' ')[0] || 'FIXED').toUpperCase()
    return { bondType: t, bondCode: p.replace(/\s+/g, '-').toUpperCase().slice(0, 40) }
  }

  return { bondType: 'FIXED', bondCode: p.replace(/\s+/g, '-').toUpperCase().slice(0, 40) }
}

// Fallback add-years helper so Maturity > Purchase when year is not present in "Produto"
const addYearsUtc = (isoDate: string, years: number): string => {
  const d = new Date(isoDate)
  const y = d.getUTCFullYear() + years
  return new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate())).toISOString()
}

/** Build backend DTO for a fixed-income purchase row */
export function toFixedIncomeRequest(portfolioId: string, row: B3Row): AddFixedIncomeRequest {
  const purchaseIso = `${row.data}T00:00:00Z`
  const purchaseYear = Number(row.data.slice(0, 4)) || new Date(purchaseIso).getUTCFullYear()
  const maturityYear = extractYearFromProduto(row.produto)

  // If "Produto" has no year (common for CDB/LCI/LCA), set maturity to null
  // User should manually set the maturity date later via the Edit button
  const maturityIso: string | null = maturityYear
    ? new Date(Date.UTC(maturityYear, 11, 31)).toISOString()
    : null

  // --- Robust unit-price choice (kept as-is, now fed by correct parsing) ---
  const unitFromSheet = Number(row.precoUnitario) || 0
  const unitFromTotal =
    row.valorOperacao > 0 && row.quantidade > 0 ? row.valorOperacao / row.quantidade : 0

  let unit = 0
  if (unitFromSheet > 0 && unitFromTotal > 0) {
    const ratio = unitFromSheet / unitFromTotal
    // If the two candidates differ a LOT (Excel dropped comma), trust Valor/Quantidade
    unit = (ratio > 20 || ratio < 0.05) ? unitFromTotal : unitFromSheet
  } else {
    unit = unitFromSheet || unitFromTotal || 0.1 // tiny positive fallback
  }

  const total = row.valorOperacao > 0 ? row.valorOperacao : unit * row.quantidade

  const idx = detectIndex(row.produto)
  const { bondType, bondCode } = detectBondTypeAndCode(row.produto)

  const hasCoupons = normalize(row.produto).includes('juros semestrais')
  const totalCoupons = hasCoupons ? Math.max(0, (maturityYear ?? purchaseYear) - purchaseYear) * 2 : 0

  // Default interest rate based on index type:
  // - CDI: 100% (meaning 100% of CDI rate)
  // - SELIC: 100% (meaning 100% of SELIC rate)
  // - IPCA/PREFIXADO: 0% (fixed rate bonds - rate is embedded in purchase price)
  const defaultInterestRate = (idx === 'CDI' || idx === 'SELIC') ? 100 : 0

  return {
    portfolioId,
    bondType,
    bondCode,
    purchaseDate: purchaseIso,
    maturityDate: maturityIso,
    purchasePrice: unit,
    nominalValue: unit,
    interestRate: defaultInterestRate,
    issuer: row.instituicao || 'Issuer',
    currency: 'BRL',
    portfolioCurrency: 'BRL',
    index: idx,
    quantity: Number(row.quantidade) || 0,
    totalInvested: total,
    currentValue: total,
    status: 'Active',
    redemptionDate: null,
    fees: 0,
    brokerage: row.instituicao || null,
    taxWithheld: 0,
    hasCoupons,
    couponPaymentSchedule: hasCoupons ? 'SEMIANNUAL' : null,
    couponValue: null,
    totalCoupons: hasCoupons ? totalCoupons : null,
    nextCouponPaymentDate: null,
  }
}

/* -------- Fixed-income maturity DTO -------- */

export interface MatureFixedIncomeRequest {
  portfolioId: string
  bondCode: string
  redemptionDate: string | null
}

/** Build backend DTO for a fixed-income maturity/redemption event */
export function toMatureFixedIncomeRequest(portfolioId: string, row: B3Row): MatureFixedIncomeRequest {
  const { bondCode } = detectBondTypeAndCode(row.produto)
  const redemptionIso = row.data ? `${row.data}T00:00:00Z` : null

  return {
    portfolioId,
    bondCode,
    redemptionDate: redemptionIso,
  }
}
