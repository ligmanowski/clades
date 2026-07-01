<template>
    <div class="p-4">
        <h2 class="text-xl font-bold mb-4">{{ $t('portfolio.current-portfolios') }}</h2>

        <div v-for="portfolio in portfolios" :key="portfolio.id" class="mb-4">
            <div class="p-4 border rounded shadow" :style="{
                backgroundColor: 'var(--surface-card)',
                color: 'var(--text-color)',
                borderColor: 'var(--surface-border)'
            }">
                <!-- Portfolio header -->
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2">
                        <p class="text-lg font-bold">{{ portfolio.name }}</p>
                        <Tag v-if="portfolio.isShared" severity="info" :value="$t('portfolio.shared')" class="text-xs" />
                        <span v-if="portfolio.isShared && portfolio.accessLevel === 'read'" class="text-xs text-muted-color">
                            ({{ $t('portfolio.read-only') }})
                        </span>
                    </div>
                    <!-- Action buttons (only for owned portfolios) -->
                    <div v-if="!portfolio.isShared" class="flex items-center gap-1">
                        <Button
                            icon="pi pi-cog"
                            text
                            rounded
                            severity="secondary"
                            v-tooltip="$t('portfolio.edit-tooltip')"
                            @click="openEditDialog(portfolio)"
                        />
                        <Button
                            icon="pi pi-share-alt"
                            text
                            rounded
                            severity="secondary"
                            v-tooltip="$t('portfolio.share-tooltip')"
                            @click="openShareDialog(portfolio)"
                        />
                    </div>
                </div>

                <!-- Rebalance Mode -->
                <div v-if="portfolioRebalanceModes[portfolio.id]" class="mt-2">
                    <Tag
                        :value="getRebalanceModeLabel(portfolioRebalanceModes[portfolio.id])"
                        :severity="getRebalanceModeSeverity(portfolioRebalanceModes[portfolio.id])"
                        v-tooltip="getRebalanceModeDescription(portfolioRebalanceModes[portfolio.id])"
                    />
                </div>

                <!-- Tags -->
                <div class="flex flex-wrap gap-2 mt-2">
                    <FinanceTag v-for="tag in getTagArray(portfolio.tags)" :key="tag" :label="tag" />
                </div>

                <!-- Shares table (only for owned portfolios) -->
                <div v-if="!portfolio.isShared && portfolioShares[portfolio.id]?.length > 0" class="mt-4">
                    <h4 class="text-sm font-semibold mb-2">{{ $t('portfolio.shares') }}</h4>
                    <DataTable :value="portfolioShares[portfolio.id]" size="small" class="text-sm">
                        <Column field="sharedWithEmail" :header="$t('portfolio.shared-with')" />
                        <Column field="accessLevel" :header="$t('portfolio.access-level')">
                            <template #body="{ data }">
                                <Tag :severity="data.accessLevel === 'write' ? 'success' : 'info'"
                                     :value="data.accessLevel === 'write' ? $t('portfolio.read-write') : $t('portfolio.read-only')" />
                            </template>
                        </Column>
                        <Column headerStyle="width: 3rem">
                            <template #body="{ data }">
                                <Button
                                    icon="pi pi-trash"
                                    text
                                    rounded
                                    severity="danger"
                                    size="small"
                                    v-tooltip="$t('portfolio.remove-share')"
                                    @click="confirmDeleteShare(data)"
                                />
                            </template>
                        </Column>
                    </DataTable>
                </div>
            </div>
        </div>

        <!-- Share Dialog -->
        <Dialog v-model:visible="shareDialogVisible" :header="$t('portfolio.share-portfolio')" modal class="w-full max-w-md">
            <div class="flex flex-col gap-4">
                <div>
                    <label class="block text-sm font-medium mb-1">{{ $t('portfolio.portfolio-name') }}</label>
                    <p class="font-semibold">{{ selectedPortfolio?.name }}</p>
                </div>
                <div>
                    <label class="block text-sm font-medium mb-1">{{ $t('portfolio.email') }}</label>
                    <InputText
                        v-model="shareEmail"
                        :placeholder="$t('portfolio.enter-email')"
                        class="w-full"
                        type="email"
                    />
                </div>
                <div>
                    <label class="block text-sm font-medium mb-1">{{ $t('portfolio.access-level') }}</label>
                    <Select
                        v-model="shareAccessLevel"
                        :options="accessLevelOptions"
                        optionLabel="label"
                        optionValue="value"
                        class="w-full"
                    />
                </div>
            </div>
            <template #footer>
                <Button :label="$t('common.cancel')" text @click="shareDialogVisible = false" />
                <Button :label="$t('portfolio.share')" icon="pi pi-share-alt" @click="submitShare" :loading="sharing" />
            </template>
        </Dialog>

        <!-- Edit Portfolio Dialog -->
        <Dialog v-model:visible="editDialogVisible" :header="$t('portfolio.edit-portfolio')" modal class="w-full max-w-md">
            <div class="flex flex-col gap-4">
                <div>
                    <label class="block text-sm font-medium mb-1">{{ $t('portfolio.name') }}</label>
                    <InputText v-model="editForm.name" class="w-full" />
                </div>
                <div>
                    <label class="block text-sm font-medium mb-1">{{ $t('portfolio.tags') }}</label>
                    <InputText
                        v-model="editForm.tags"
                        :placeholder="$t('portfolio.tags-placeholder')"
                        class="w-full"
                    />
                    <small class="text-muted-color">{{ $t('portfolio.tags-help') }}</small>
                </div>
                <div>
                    <label class="block text-sm font-medium mb-1">{{ $t('portfolio.rebalance-mode') }}</label>
                    <Select
                        v-model="editForm.rebalanceMode"
                        :options="rebalanceModeOptions"
                        optionLabel="label"
                        optionValue="value"
                        class="w-full"
                    />
                    <small class="text-muted-color">{{ $t(`portfolio.rebalance-mode-${editForm.rebalanceMode?.toLowerCase() || 'macroonly'}-help`) }}</small>
                </div>
            </div>
            <template #footer>
                <Button :label="$t('common.cancel')" text @click="editDialogVisible = false" />
                <Button :label="$t('common.save')" icon="pi pi-check" severity="success" @click="submitEdit" :loading="saving" />
            </template>
        </Dialog>

        <!-- Confirm Delete Dialog -->
        <ConfirmDialog />
        <Toast />
    </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import Button from 'primevue/button'
import Column from 'primevue/column'
import ConfirmDialog from 'primevue/confirmdialog'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import Toast from 'primevue/toast'

import FinanceTag from '@/components/tags/FinanceTag.vue'
import { PortfolioService, type PortfolioInformation } from '@/services/PortfolioService'
import { PortfolioShareService, type PortfolioShareDto } from '@/services/PortfolioShareService'
import { AllocationService, type MacroAllocation } from '@/services/AllocationService'

const { t } = useI18n()
const confirm = useConfirm()
const toast = useToast()

const props = defineProps<{
    portfolios: PortfolioInformation[]
}>()

// Inject reload function from parent
const reloadPortfolios = inject<() => Promise<void>>('reloadPortfolios')

// Share dialog state
const shareDialogVisible = ref(false)
const selectedPortfolio = ref<PortfolioInformation | null>(null)
const shareEmail = ref('')
const shareAccessLevel = ref<'read' | 'write'>('read')
const sharing = ref(false)

// Shares data per portfolio
const portfolioShares = ref<Record<string, PortfolioShareDto[]>>({})

// Rebalance mode per portfolio
const portfolioRebalanceModes = ref<Record<string, string>>({})

// Edit dialog state
const editDialogVisible = ref(false)
const editingPortfolio = ref<PortfolioInformation | null>(null)
const editForm = ref({ name: '', tags: '', rebalanceMode: 'MacroOnly' as 'AssetAllocation' | 'SectorAllocation' | 'MacroOnly' })
const saving = ref(false)
const loadingAllocation = ref(false)

// Rebalance mode options
const rebalanceModeOptions = [
    { label: t('rebalance.mode-macro-only'), value: 'MacroOnly' },
    { label: t('rebalance.mode-sector-allocation'), value: 'SectorAllocation' },
    { label: t('rebalance.mode-asset-allocation'), value: 'AssetAllocation' }
]

// Access level options
const accessLevelOptions = [
    { label: t('portfolio.read-only'), value: 'read' },
    { label: t('portfolio.read-write'), value: 'write' }
]

function getTagArray(tags?: string): string[] {
    return (tags ?? '')
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0)
}

function getRebalanceModeLabel(mode: string): string {
    const modeKey = mode?.toLowerCase() || 'macroonly'
    return t(`rebalance.mode-${modeKey === 'macroonly' ? 'macro-only' : modeKey === 'sectorallocation' ? 'sector-allocation' : 'asset-allocation'}`)
}

function getRebalanceModeSeverity(mode: string): string {
    switch (mode?.toLowerCase()) {
        case 'assetallocation': return 'success'
        case 'sectorallocation': return 'warn'
        case 'macroonly':
        default: return 'info'
    }
}

function getRebalanceModeDescription(mode: string): string {
    const modeKey = mode?.toLowerCase() || 'macroonly'
    return t(`portfolio.rebalance-mode-${modeKey}-help`)
}

function openShareDialog(portfolio: PortfolioInformation) {
    selectedPortfolio.value = portfolio
    shareEmail.value = ''
    shareAccessLevel.value = 'read'
    shareDialogVisible.value = true
}

async function openEditDialog(portfolio: PortfolioInformation) {
    editingPortfolio.value = portfolio
    editForm.value = {
        name: portfolio.name,
        tags: portfolio.tags || '',
        rebalanceMode: 'MacroOnly'
    }
    editDialogVisible.value = true

    // Load current rebalance mode from allocation settings
    loadingAllocation.value = true
    try {
        const allocation = await AllocationService.getAllocation(portfolio.id)
        if (allocation?.macroAllocation?.rebalanceMode) {
            editForm.value.rebalanceMode = allocation.macroAllocation.rebalanceMode
        }
    } catch (e) {
        console.error('Failed to load allocation settings:', e)
    } finally {
        loadingAllocation.value = false
    }
}

async function submitEdit() {
    if (!editingPortfolio.value || !editForm.value.name.trim()) {
        toast.add({ severity: 'warn', summary: t('common.warning'), detail: t('portfolio.name-required'), life: 3000 })
        return
    }

    saving.value = true
    try {
        // Update portfolio name and tags
        await PortfolioService.updatePortfolio({
            portfolioId: editingPortfolio.value.id,
            name: editForm.value.name.trim(),
            tags: editForm.value.tags.trim()
        })

        // Update rebalance mode in allocation settings
        const existingAllocation = await AllocationService.getAllocation(editingPortfolio.value.id)
        if (existingAllocation?.macroAllocation) {
            await AllocationService.saveAllocation({
                ...existingAllocation.macroAllocation,
                rebalanceMode: editForm.value.rebalanceMode
            })
        }

        toast.add({ severity: 'success', summary: t('common.success'), detail: t('portfolio.edit-success'), life: 3000 })
        editDialogVisible.value = false

        // Trigger reload of portfolios from parent
        if (reloadPortfolios) {
            await reloadPortfolios()
        }
    } catch (e: any) {
        toast.add({ severity: 'error', summary: t('common.error'), detail: e.message || t('portfolio.edit-error'), life: 4000 })
    } finally {
        saving.value = false
    }
}

async function submitShare() {
    if (!selectedPortfolio.value || !shareEmail.value.trim()) {
        toast.add({ severity: 'warn', summary: t('common.warning'), detail: t('portfolio.email-required'), life: 3000 })
        return
    }

    sharing.value = true
    try {
        const result = await PortfolioShareService.sharePortfolio({
            portfolioId: selectedPortfolio.value.id,
            sharedWithEmail: shareEmail.value.trim(),
            accessLevel: shareAccessLevel.value
        })

        if (result.success) {
            toast.add({ severity: 'success', summary: t('common.success'), detail: t('portfolio.share-success'), life: 3000 })
            shareDialogVisible.value = false
            // Reload shares for this portfolio
            await loadSharesForPortfolio(selectedPortfolio.value.id)
        } else {
            toast.add({ severity: 'error', summary: t('common.error'), detail: result.message, life: 4000 })
        }
    } catch (e: any) {
        toast.add({ severity: 'error', summary: t('common.error'), detail: e.message || t('portfolio.share-error'), life: 4000 })
    } finally {
        sharing.value = false
    }
}

function confirmDeleteShare(share: PortfolioShareDto) {
    confirm.require({
        message: t('portfolio.confirm-remove-share', { email: share.sharedWithEmail }),
        header: t('portfolio.remove-share'),
        icon: 'pi pi-exclamation-triangle',
        acceptClass: 'p-button-danger',
        accept: () => deleteShare(share),
        reject: () => {}
    })
}

async function deleteShare(share: PortfolioShareDto) {
    try {
        const result = await PortfolioShareService.deleteShare(share.id)
        if (result.success) {
            toast.add({ severity: 'success', summary: t('common.success'), detail: t('portfolio.share-removed'), life: 3000 })
            await loadSharesForPortfolio(share.portfolioId)
        } else {
            toast.add({ severity: 'error', summary: t('common.error'), detail: result.message, life: 4000 })
        }
    } catch (e: any) {
        toast.add({ severity: 'error', summary: t('common.error'), detail: e.message || t('portfolio.delete-share-error'), life: 4000 })
    }
}

async function loadSharesForPortfolio(portfolioId: string) {
    try {
        const result = await PortfolioShareService.getPortfolioShares(portfolioId)
        if (result.success) {
            portfolioShares.value[portfolioId] = result.shares
        }
    } catch (e) {
        console.error('Failed to load shares for portfolio:', portfolioId, e)
    }
}

async function loadRebalanceModeForPortfolio(portfolioId: string) {
    try {
        const allocation = await AllocationService.getAllocation(portfolioId)
        if (allocation?.macroAllocation?.rebalanceMode) {
            portfolioRebalanceModes.value[portfolioId] = allocation.macroAllocation.rebalanceMode
        } else {
            portfolioRebalanceModes.value[portfolioId] = 'MacroOnly' // Default
        }
    } catch (e) {
        console.error('Failed to load rebalance mode for portfolio:', portfolioId, e)
        portfolioRebalanceModes.value[portfolioId] = 'MacroOnly' // Default on error
    }
}

async function loadAllShares() {
    // Load shares only for owned portfolios
    const ownedPortfolios = props.portfolios.filter(p => !p.isShared)
    for (const portfolio of ownedPortfolios) {
        await loadSharesForPortfolio(portfolio.id)
    }
}

async function loadAllRebalanceModes() {
    // Load rebalance mode for all portfolios (owned and shared)
    for (const portfolio of props.portfolios) {
        await loadRebalanceModeForPortfolio(portfolio.id)
    }
}

// Watch for portfolio changes and load shares + rebalance modes
watch(() => props.portfolios, () => {
    loadAllShares()
    loadAllRebalanceModes()
}, { immediate: true })

onMounted(() => {
    loadAllShares()
    loadAllRebalanceModes()
})
</script>

<style scoped>
.text-muted-color { @apply text-gray-500 dark:text-gray-400; }
</style>
