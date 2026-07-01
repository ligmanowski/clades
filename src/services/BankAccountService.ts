// src/services/BankAccountService.ts
import AxiosInstance from './AxiosInstance'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('farm')
const ROOT = urls.serviceRoot

export interface BankAccount {
  id: string
  accountName: string
  bankName: string
  bankBranch: string
  account: string
  description: string
  closedAccount: string
}

export const BankAccountService = {
  async queryBankAccounts(): Promise<BankAccount[]> {
    const response = await AxiosInstance.post<BankAccount[]>(
      `${ROOT}/bankaccount/query`,
      {}
    )
    return response.data
  }
}
