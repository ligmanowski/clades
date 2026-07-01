import { Entry } from "@/services/BudgetService";

export class EntryHelper {
    /**
     * Adjusts parent entry amounts by subtracting the sum of their children's amounts.
     * Mutates the provided entries array.
     */
    static applyParentChildAmountAdjustments(entries: Entry[]): void {
        if (!entries || entries.length === 0) return;

        const childrenByParent: Record<string, Entry[]> = {};

        // Group children by parentEntryId
        for (const entry of entries) {
            if (entry.parentEntryId) {
                if (!childrenByParent[entry.parentEntryId]) {
                    childrenByParent[entry.parentEntryId] = [];
                }
                childrenByParent[entry.parentEntryId].push(entry);
            }
        }

        // Adjust parent amounts
        for (const entry of entries) {
            const children = childrenByParent[entry.id];
            if (children && children.length > 0) {
                const totalChildrenAmount = children.reduce(
                    (sum, child) => sum + child.amount,
                    0
                );
                entry.amount = entry.amount - totalChildrenAmount;
            }
        }
    }
}
