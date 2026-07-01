// src/services/FarmAreaTypeService.ts
import AxiosInstance from './AxiosInstance'
import { apiUrls } from '@/config/apiBase'

const urls = apiUrls('farm')
const ROOT = urls.serviceRoot

export interface FarmAreaType {
  id: string
  name: string
  description: string
}

export const FarmAreaTypeService = {
  async queryFarmAreaTypes(): Promise<FarmAreaType[]> {
    const response = await AxiosInstance.post<FarmAreaType[]>(
      `${ROOT}/farmareatype/query`,
      {}
    )
    return response.data
  }
}
