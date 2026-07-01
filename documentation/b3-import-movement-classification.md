# B3 Import - Movement Classification & Duplicate Prevention

This document describes how the B3 spreadsheet import feature classifies different movement types ("Movimentacao") and which ones have duplicate prevention.

## Overview

The B3 import processes Excel files exported from B3 (Brazilian Stock Exchange) containing investment movements. The parser in `src/utils/B3EventsParser.ts` classifies rows into different categories based on the "Movimentacao" column.

## Movement Classification

### Fixed Income Purchases (`fixedIncomeRows`)

These movements create new fixed income assets in the portfolio.

| Movement Type | Description |
|--------------|-------------|
| `APLICACAO` | Application/Purchase (without accent) |
| `APLICACAO` | Application/Purchase (with accent) |
| `COMPRA / VENDA` | Buy/Sell operation |
| `Compra` | Purchase (typically Tesouro Direto) |

**Conditions:**
- Must be `Credito` (credit) in "Entrada/Saida" column
- Must have `valorOperacao > 0`

**Backend Handler:** `AddFixedIncomeHandler`
**Duplicate Prevention:** YES - checks BondCode + PortfolioId + Quantity + PurchasePrice + PurchaseDate

---

### Fixed Income Maturity (`fixedIncomeMaturityRows`)

These movements mark existing fixed income assets as matured/ended.

| Movement Type | Description |
|--------------|-------------|
| `VENCIMENTO` | Maturity |
| `RESGATE ANTECIPADO` | Early redemption |
| `RESGATE*` | Any movement starting with "resgate" |

**Backend Handler:** `MatureFixedIncomeHandler`
**Duplicate Prevention:** YES - finds and updates existing asset by BondCode

---

### Equity Bonus (`bonusRows`)

Stock bonus/split events that add shares to existing positions.

| Movement Type | Description |
|--------------|-------------|
| `Bonificacao em Ativos` | Asset bonus |

**Backend Handler:** `AddBrazilianStockLedgerHandler` with `eventType: 'BONUS'`
**Duplicate Prevention:** YES - checks PortfolioId + Ticker + Broker + EventType + Quantity + Price + Date

**Note:** The validator allows `PurchasePrice = 0` for BONUS event type.

---

### Dividends & Earnings (`otherRows` -> Earnings Handler)

These are routed through the transaction dispatcher to the earnings handler.

| Movement Type | Description |
|--------------|-------------|
| `Dividendo` | Dividends |
| `Rendimento` | Yield/Income |
| `Juros Sobre Capital Proprio` | Interest on equity (JSCP) |

**Backend Handler:** `AddEarningToPortfolioHandler`
**Duplicate Prevention:** YES - checks PortfolioId + AssetName + EventType + EventDate + TotalValue

---

### Other Events (`otherRows` -> Transaction Ledger)

All other movements are stored in the transaction ledger for record-keeping.

| Movement Type | Count (sample) | Description |
|--------------|----------------|-------------|
| `Transferencia - Liquidacao` | 390 | Transfer - Settlement |
| `Emprestimo` | 179 | Stock lending |
| `Transferencia` | 102 | Transfer |
| `Atualizacao` | 27 | Update |
| `Reembolso` | 23 | Reimbursement |
| `Direitos de Subscricao - Nao Exercido` | 21 | Subscription rights - Not exercised |
| `Direito de Subscricao` | 21 | Subscription rights |
| `Cessao de Direitos` | 10 | Rights assignment |
| `PAGAMENTO DE JUROS` | 5 | Interest payment |
| `Venda` | 2 | Sale |
| `Leilao de Fracao` | 4 | Fraction auction |
| `Fracao em Ativos` | 4 | Asset fraction |

**Backend Handler:** `TransactionLedger.SaveTransaction`
**Duplicate Prevention:** YES - checks PortfolioId + Product + OperationType + TransactionDate + OperationValue

---

## Duplicate Prevention Summary

| Category | Has Duplicate Check? | Safe to Re-import? |
|----------|---------------------|-------------------|
| Fixed Income Purchases | YES | YES |
| Fixed Income Maturity | YES | YES |
| Bonus (Bonificacao) | YES | YES |
| Dividends/Rendimento/JSCP | YES | YES |
| Other Events | YES | YES |

**All import categories now have duplicate prevention and are safe to re-import.**

---

## Technical Implementation

### Parser Classification Logic (`B3EventsParser.ts`)

```typescript
// Fixed income purchase detection
const isFixedIncomePurchase = (mov: string): boolean => {
  const m = normalize(mov)
  return m === 'aplicacao' || m === 'compra / venda' || m === 'compra'
}

// Fixed income maturity detection
const isFixedIncomeMaturity = (mov: string): boolean => {
  const m = normalize(mov)
  return m === 'vencimento' || m.startsWith('resgate')
}

// Bonus detection
const isBonusMovement = (mov: string): boolean =>
  normalize(mov) === 'bonificacao em ativos'
```

### Normalization Function

The `normalize()` function:
1. Applies NFD normalization (decomposes accented characters)
2. Removes combining characters (accents)
3. Converts to lowercase
4. Trims whitespace

This ensures `APLICACAO` and `APLICACAO` both normalize to `aplicacao`.

---

## Backend Handlers

### AddFixedIncomeHandler
- Location: `finance.portfolio.service/Application/Commands/AddFixedIncomeHandler.cs`
- Duplicate check: BondCode + PortfolioId + Quantity + PurchasePrice + PurchaseDate

### MatureFixedIncomeHandler
- Location: `finance.portfolio.service/Application/Commands/MatureFixedIncomeHandler.cs`
- Finds existing asset by BondCode (partial match) and sets status to "ENDED"

### AddBrazilianStockLedgerHandler
- Location: `finance.portfolio.service/Application/Commands/AddBrazilianStockLedgerHandler.cs`
- Duplicate check: PortfolioId + Name + Ticker + Broker + EventType + Exchange + Quantity + PurchasePrice + EventDate

### AddEarningToPortfolioHandler
- Location: `finance.portfolio.service/Application/Commands/AddEarningToPortfolioHandler.cs`
- Duplicate check: PortfolioId + AssetName + EventType + EventDate + TotalValue (with 0.01 tolerance)

### TransactionLedger.SaveTransaction
- Location: `finance.portfolio.service/Application/Commands/AddTransactionLedgerHandler.cs`
- Duplicate check: PortfolioId + Product + OperationType + TransactionDate + OperationValue (with 0.01 tolerance)

---

## Recommendations

1. **Re-imports are now safe:** All categories have duplicate prevention. The same file can be imported multiple times without creating duplicate records.

2. **Duplicate matching:** Duplicates are detected by matching key fields (portfolio, asset/product, date, value). Minor value differences (within 0.01) are tolerated to handle rounding variations.

---

## Related Files

- Parser: `src/utils/B3EventsParser.ts`
- Import View: `src/views/investing/Import.vue`
- Portfolio Service: `src/services/PortfolioService.ts`
- Backend Handlers: `finance.portfolio.service/Application/Commands/`

---

*Last updated: January 2026*
