import { formatMinorMoney } from '@racketpal/shared'

export function useMoney() {
  return {
    format(amountMinor: number, currency = 'INR', locale = 'en-IN') {
      return formatMinorMoney(amountMinor, currency, locale)
    },
  }
}
