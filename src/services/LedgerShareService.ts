import AxiosInstance from './AxiosInstance';
import { apiUrls } from '@/config/apiBase';

const urls = apiUrls('homebudget');
const API_BASE = urls.v1;

/* ------------------------- Types ------------------------- */

export interface ShareLedgerRequest {
  ledgerId: string;
  sharedWithEmail: string;
  accessLevel: 'read' | 'write';
}

export interface ShareLedgerResponse {
  success: boolean;
  message: string;
  shareId?: string;
}

export interface LedgerShareDto {
  id: string;
  ledgerId: string;
  sharedWithEmail: string;
  sharedWithUserLogin?: string;
  accessLevel: 'read' | 'write';
  createdAt: string;
}

export interface QueryLedgerSharesResponse {
  success: boolean;
  message?: string;
  shares: LedgerShareDto[];
}

export interface DeleteLedgerShareResponse {
  success: boolean;
  message: string;
}

/* ------------------------- Utils ------------------------- */

const ensureGuid = (id: string, label: string) => {
  if (!id || !/^[0-9a-fA-F-]{36}$/.test(id)) {
    throw new Error(`${label} is missing or not a GUID`);
  }
};

/* ------------------------- Service ------------------------- */

export const LedgerShareService = {
  async shareLedger(request: ShareLedgerRequest): Promise<ShareLedgerResponse> {
    ensureGuid(request.ledgerId, 'LedgerId');

    if (!request.sharedWithEmail?.trim()) {
      throw new Error('Email is required');
    }

    const body = {
      ledgerId: request.ledgerId,
      sharedWithEmail: request.sharedWithEmail.trim().toLowerCase(),
      accessLevel: request.accessLevel,
    };

    try {
      const res = await AxiosInstance.post(`${API_BASE}/ledger/share/post`, body, {
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      });
      return res.data as ShareLedgerResponse;
    } catch (e: any) {
      console.error('[LedgerShareService] shareLedger error:', e);
      const errorMessage = e?.response?.data?.message || e?.message || 'Failed to share budget';
      return { success: false, message: errorMessage };
    }
  },

  async getLedgerShares(ledgerId: string): Promise<QueryLedgerSharesResponse> {
    ensureGuid(ledgerId, 'LedgerId');

    try {
      const res = await AxiosInstance.get(`${API_BASE}/ledger/share/get`, {
        params: { LedgerId: ledgerId },
        headers: { Accept: 'application/json' },
      });
      return res.data as QueryLedgerSharesResponse;
    } catch (e: any) {
      console.error('[LedgerShareService] getLedgerShares error:', e);
      const errorMessage = e?.response?.data?.message || e?.message || 'Failed to get shares';
      return { success: false, message: errorMessage, shares: [] };
    }
  },

  async deleteShare(shareId: string): Promise<DeleteLedgerShareResponse> {
    ensureGuid(shareId, 'ShareId');

    try {
      const res = await AxiosInstance.delete(`${API_BASE}/ledger/share/delete`, {
        params: { ShareId: shareId },
        headers: { Accept: 'application/json' },
      });
      return res.data as DeleteLedgerShareResponse;
    } catch (e: any) {
      console.error('[LedgerShareService] deleteShare error:', e);
      const errorMessage = e?.response?.data?.message || e?.message || 'Failed to delete share';
      return { success: false, message: errorMessage };
    }
  },
};
