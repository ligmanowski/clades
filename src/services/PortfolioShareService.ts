// src/services/PortfolioShareService.ts
import AxiosInstance from './AxiosInstance';
import UserService from '@/services/UserService';
import { apiUrls } from '@/config/apiBase';

const urls = apiUrls('portfolio');
const ROOT = urls.serviceRoot;

/* ------------------------- Types ------------------------- */

export interface SharePortfolioRequest {
  portfolioId: string;
  sharedWithEmail: string;
  accessLevel: 'read' | 'write';
}

export interface SharePortfolioResponse {
  success: boolean;
  message: string;
  shareId?: string;
}

export interface PortfolioShareDto {
  id: string;
  portfolioId: string;
  sharedWithUserId: string;
  sharedWithEmail: string;
  accessLevel: 'read' | 'write';
  createdAt: string;
}

export interface QueryPortfolioSharesResponse {
  success: boolean;
  message?: string;
  shares: PortfolioShareDto[];
}

export interface DeleteShareResponse {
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

export const PortfolioShareService = {
  /**
   * Share a portfolio with another user
   * POST .../portfolio/share
   */
  async sharePortfolio(request: SharePortfolioRequest): Promise<SharePortfolioResponse> {
    ensureGuid(request.portfolioId, 'PortfolioId');

    if (!request.sharedWithEmail?.trim()) {
      throw new Error('Email is required');
    }

    const body = {
      portfolioId: request.portfolioId,
      sharedWithEmail: request.sharedWithEmail.trim().toLowerCase(),
      accessLevel: request.accessLevel,
      requestingUserId: UserService.ownerId,
    };

    try {
      const res = await AxiosInstance.post(`${ROOT}/share`, body, {
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      });
      return res.data as SharePortfolioResponse;
    } catch (e: any) {
      console.error('[PortfolioShareService] sharePortfolio error:', e);
      const errorMessage = e?.response?.data?.message || e?.message || 'Failed to share portfolio';
      return { success: false, message: errorMessage };
    }
  },

  /**
   * Get all shares for a portfolio
   * GET .../portfolio/share/{portfolioId}
   */
  async getPortfolioShares(portfolioId: string): Promise<QueryPortfolioSharesResponse> {
    ensureGuid(portfolioId, 'PortfolioId');

    try {
      const res = await AxiosInstance.get(`${ROOT}/share/${portfolioId}`, {
        params: { requestingUserId: UserService.ownerId },
        headers: { Accept: 'application/json' },
      });
      return res.data as QueryPortfolioSharesResponse;
    } catch (e: any) {
      console.error('[PortfolioShareService] getPortfolioShares error:', e);
      const errorMessage = e?.response?.data?.message || e?.message || 'Failed to get shares';
      return { success: false, message: errorMessage, shares: [] };
    }
  },

  /**
   * Delete a portfolio share
   * DELETE .../portfolio/share/{shareId}
   */
  async deleteShare(shareId: string): Promise<DeleteShareResponse> {
    ensureGuid(shareId, 'ShareId');

    try {
      const res = await AxiosInstance.delete(`${ROOT}/share/${shareId}`, {
        params: { requestingUserId: UserService.ownerId },
        headers: { Accept: 'application/json' },
      });
      return res.data as DeleteShareResponse;
    } catch (e: any) {
      console.error('[PortfolioShareService] deleteShare error:', e);
      const errorMessage = e?.response?.data?.message || e?.message || 'Failed to delete share';
      return { success: false, message: errorMessage };
    }
  },
};
