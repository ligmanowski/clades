/*
****************** BEGIN Models ******************
TODO: Organizar isso em uma estrutura de pastas diferente
*/
export interface Budget {
    id: string;
    name: string;
    icon: string;
    isShared?: boolean;
    accessLevel?: string;
    ownerEmail?: string;
}


export interface Category {
    id: string;
    name: string;
    targetAllocation: number;
    groupName: string;
}

export interface UpdateCategoryRequest {
    categoryId: string;
    name: string;
    targetAllocation: number;
    categoryGroup: string;
}

export interface Entry {
    id: string;
    name: string;
    amount: number;
    tags: string[] | null;
    categoryGroupName: string;
    categoryName: string;
    ledgerId: string;
    categoryId: string;

    category: Category; //used by the create.vue

    dayOfMonth: number;
    parentEntryId?: string;

    //Used by the EntryTable for display purposes
    childEntries?: Entry[];
}

export interface CreateBudgetRequest {
    name: string;
    icon: string;
}

export interface CreateCategoryRequest {
    name: string;
    targetAllocation: number;
    categoryGroup: "Income" | "Need" | "Want" | "Saving";
    ledgerId: string;
}

export interface CreateEntryRequest {
    name: string;
    amount: number;
    ledgerId: string;
    categoryId: string;
    monthBase12: number;
    year: number;
    category: Category; //used by the create.vue
    tags?: string[];
    dayOfMonth?: number;
    parentEntryId?: string;
}

export interface UpdateEntryRequest {
    id: string
    name: string;
    amount: number;
    categoryId: string;
    tags: string[];
    dayOfMonth: number;
}

export interface GetMonthlyResultResponse {
    year: number;
    monthBase12: number;
    entries: Entry[];
}

/*
****************** END  Models ******************
TODO: Organizar isso em uma estrutura de pastas diferente
*/

import AxiosInstance from './AxiosInstance';
import { apiUrls } from '@/config/apiBase';

const urls = apiUrls('homebudget');
const API_BASE = urls.v1;


export const BudgetService = {
    async listBudgets(): Promise<Budget[]> {
        try {
            const response = await AxiosInstance.get<Budget[]>(`${API_BASE}/ledger/get`);
            return response.data;
        } catch (error) {
            console.error('Error fetching budget:', error);
            throw error;
        }
    },

    async createBudget(newBudget: CreateBudgetRequest): Promise<Budget> {
        try {
            const response = await AxiosInstance.post<Budget>(`${API_BASE}/ledger/post`, newBudget);
            return response.data;
        } catch (error) {
            console.error('Error posting budget:', error);
            throw error;
        }
    },

    async getCategories(ledgerId: string): Promise<Category[]> {
        try {
            const response = await AxiosInstance.get<Category[]>(`${API_BASE}/category/get`, {
                params: {
                    LedgerId: ledgerId
                }
            });
            return response.data;
        } catch (error) {
            console.error('Error fetching categories:', error);
            throw error;
        }
    },

    async updateCategory(category: UpdateCategoryRequest): Promise<Category> {
        try {
            const response = await AxiosInstance.put<Category>(`${API_BASE}/category/put`, category);
            return response.data;
        } catch (error) {
            console.error('Error updating category:', error);
            throw error;
        }
    },

    async getEntries(ledgerId: string, month: number, year: number): Promise<Entry[]> {
        try {
            //C# DateTime month is 1 based, so we need to add 1 to the month
            month = month + 1;
            month = month > 12 ? 1 : month;

            const response = await AxiosInstance.get<Entry[]>(`${API_BASE}/entry/get`, {
                params: {
                    LedgerId: ledgerId,
                    MonthBase12: month,
                    Year: year
                }
            });
            return response.data;
        } catch (error) {
            console.error('Error fetching entries:', error);
            throw error;
        }
    },

    async createCategory(newCategory: CreateCategoryRequest): Promise<Category> {
        try {
            const response = await AxiosInstance.post<Category>(`${API_BASE}/category/post`, newCategory);
            return response.data;
        } catch (error) {
            console.error('Error posting category:', error);
            throw error;
        }
    },

    async deleteCategory(categoryId: string): Promise<void> {
        try {
            await AxiosInstance.delete(`${API_BASE}/category/delete`, {
                params: {
                    CategoryId: categoryId
                }
            });
        } catch (error) {
            console.error('Error deleting category:', error);
            throw error;
        }
    },

    /**
     * Bulk upsert/delete categories in one request.
     * Expected payload: { ledgerId: string, categories: Array<{id?, name, targetAllocation, groupName}>, deletedIds: string[] }
     */
    async bulkUpsertCategories(ledgerId: string, categories: any[], deletedIds: string[] = []): Promise<void> {
        try {
            await AxiosInstance.post(`${API_BASE}/category/bulk`, {
                ledgerId,
                categories,
                deletedIds
            });
        } catch (error) {
            console.error('Error bulk saving categories:', error);
            throw error;
        }
    },

    async createEntry(newEntry: CreateEntryRequest): Promise<Entry> {
        if(!newEntry.monthBase12)
            newEntry.monthBase12 = new Date().getMonth() + 1;
        if(!newEntry.year)
            newEntry.year = new Date().getFullYear();
        try {
            const response = await AxiosInstance.post<Entry>(`${API_BASE}/entry/post`, newEntry);
            return response.data;
        } catch (error) {
            console.error('Error posting entry:', error);
            throw error;
        }
    },

    async deleteEntry(entryId: string): Promise<void> {
        try {
            await AxiosInstance.delete(`${API_BASE}/entry/delete`, {
                params: {
                    Id: entryId
                }
            });
        } catch (error) {
            console.error('Error deleting entry:', error);
            throw error;
        }
    },

    async deleteEntrySeries(entryId: string, fromMonth: number, fromYear: number): Promise<{ deletedCount: number }> {
        try {
            const response = await AxiosInstance.delete<{ deletedCount: number }>(`${API_BASE}/entry/recurring-series`, {
                params: { EntryId: entryId, FromMonth: fromMonth, FromYear: fromYear }
            });
            return response.data;
        } catch (error) {
            console.error('Error deleting entry series:', error);
            throw error;
        }
    },

    async createRecurringEntries(templateEntryId: string, startDate: Date, endDate: Date, createChildEntriesIfPresent: boolean = false): Promise<void> {
        try {
            await AxiosInstance.post(`${API_BASE}/entry/recurring`, {
                    TemplateEntryId: templateEntryId,
                    StartDate: startDate,
                    EndDate: endDate,
                    CreateChildEntriesIfPresent: createChildEntriesIfPresent
            });
        } catch (error) {
            console.error('Error creating recurring entries:', error);
            throw error;
        }
    },

        async updateEntry(entry: UpdateEntryRequest): Promise<Entry> {

        try {
            const response = await AxiosInstance.put<Entry>(`${API_BASE}/entry/put`, entry);
            return response.data;
        } catch (error) {
            console.error('Error updating entry:', error);
            throw error;
        }
    },

    /**
     * Move an entry from one budget to another.
     * Frontend-orchestrated: creates in target, then deletes from source.
     */
    async moveEntry(params: {
        entry: Entry
        targetLedgerId: string
        targetCategoryId: string
        month: number
        year: number
    }): Promise<{ success: boolean; message: string }> {
        const { entry, targetLedgerId, targetCategoryId, month, year } = params
        // Step 1: Create entry in target budget
        await this.createEntry({
            name: entry.name,
            amount: entry.amount,
            ledgerId: targetLedgerId,
            categoryId: targetCategoryId,
            monthBase12: month,
            year,
            category: { id: targetCategoryId, name: '', targetAllocation: 0, groupName: '' },
            tags: entry.tags || [],
            dayOfMonth: entry.dayOfMonth,
        })
        // Step 2: Delete entry from source budget
        await this.deleteEntry(entry.id)
        return { success: true, message: 'Entry moved successfully' }
    },
};
