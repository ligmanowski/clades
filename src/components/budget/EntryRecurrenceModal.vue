<script lang="ts" setup>
import { BudgetService } from '@/services/BudgetService';
import Checkbox from 'primevue/checkbox';
import { useToast } from 'primevue/usetoast';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const props = defineProps({
  modelValue: { type: Boolean, required: true },
  entry: { type: Object as () => any, required: false },
  ledgerId: { type: String, required: false }
});
const emit = defineEmits(['update:modelValue', 'scheduled']);

const visible = ref<boolean>(props.modelValue);
watch(() => props.modelValue, (v) => (visible.value = v));
watch(visible, (v) => emit('update:modelValue', v));

const start = ref<Date | null>(null);
const end = ref<Date | null>(null);
const includeChildEntries = ref(false);
const isSaving = ref(false);
const toast = useToast();

// Check if entry has child entries
const hasChildEntries = computed(() => {
  return props.entry?.childEntries && props.entry.childEntries.length > 0;
});

const minDate = new Date();
function addMonths(date: Date, months: number) {
  const d = new Date(date.getTime());
  d.setMonth(d.getMonth() + months);
  return d;
}
const maxDate = addMonths(new Date(), 48);

watch(visible, (v) => {
  if (v) {
    start.value = new Date();
    end.value = addMonths(new Date(), 48);
    includeChildEntries.value = false; // Reset checkbox when opening dialog
  }
});

async function onSave() {

  console.info('Scheduling recurrence from', start.value, 'to', end.value, 'include children:', includeChildEntries.value);

  if (!start.value || !end.value) return;
  if (start.value > end.value) {
    toast.add({
      severity: 'warn',
      summary: t('home-budget.recurrence-modal.toasts.invalid-range'),
      detail: t('home-budget.recurrence-modal.toasts.invalid-range-detail'),
      life: 3000
    });
    return;
  }

  const payload = {
    entryId: props.entry?.id ?? null,
    ledgerId: props.ledgerId ?? null,
    start: start.value,
    end: end.value,
    createChildEntriesIfPresent: includeChildEntries.value
  };

  // Call backend to create recurring entries
  isSaving.value = true;
  try {
    if (!payload.entryId) {
      throw new Error('No item id provided to create recurrence');
    }
    await BudgetService.createRecurringEntries(
      payload.entryId,
      payload.start as Date,
      payload.end as Date,
      payload.createChildEntriesIfPresent
    );

    const detailMessage = payload.createChildEntriesIfPresent
      ? t('home-budget.recurrence-modal.toasts.items-with-children')
      : t('home-budget.recurrence-modal.toasts.items-created');

    toast.add({
      severity: 'success',
      summary: t('home-budget.recurrence-modal.toasts.scheduled'),
      detail: detailMessage,
      life: 3000
    });
    emit('scheduled', payload);
    visible.value = false;
  } catch (err: any) {
    console.error('Error scheduling recurrence:', err);
    toast.add({
      severity: 'error',
      summary: t('home-budget.recurrence-modal.toasts.error'),
      detail: err?.message || t('home-budget.recurrence-modal.toasts.error-detail'),
      life: 4000
    });
  } finally {
    isSaving.value = false;
  }
}
</script>

<template>
  <Dialog v-model:visible="visible"  modal :style="{ width: '95vw', maxWidth: '450px' }">
    <template #header>
      <div class="flex items-center gap-2">
        <i class="pi pi-calendar text-2xl"></i>
        <div>
          <div class="font-semibold">{{ t('home-budget.recurrence-modal.title', { name: entry?.name || '' }) }}</div>
          <div class="text-sm text-muted-color">{{ t('home-budget.recurrence-modal.subtitle') }}</div>
        </div>
      </div>
    </template>

    <div class="grid grid-cols-1 gap-3">
      <div class="flex items-center gap-2">
        <i class="pi pi-info-circle"></i>
        <span class="font-medium">{{ t('home-budget.recurrence-modal.choose-period') }}</span>
      </div>

      <div>
        <label class="block text-sm text-muted-color mb-1">{{ t('home-budget.recurrence-modal.start') }}</label>
        <DatePicker v-model="start" :minDate="minDate" :maxDate="maxDate" view="month" dateFormat="mm/yy" showIcon />
      </div>

      <div>
        <label class="block text-sm text-muted-color mb-1">{{ t('home-budget.recurrence-modal.end') }}</label>
        <DatePicker v-model="end" :minDate="minDate" :maxDate="maxDate" view="month" dateFormat="mm/yy" showIcon />
      </div>

      <!-- Checkbox for child entries -->
      <div v-if="hasChildEntries" class="flex items-start gap-3 p-3 bg-blue-50 border border-blue-200 rounded">
        <Checkbox 
          v-model="includeChildEntries" 
          inputId="includeChildren" 
          :binary="true"
        />
        <label for="includeChildren" class="flex-1 cursor-pointer">
          <div class="font-semibold text-sm">{{ t('home-budget.recurrence-modal.include-children') }}</div>
          <div class="text-xs text-muted-color mt-1">
            {{ t('home-budget.recurrence-modal.children-detail', { count: entry?.childEntries?.length || 0 }) }}
          </div>
        </label>
      </div>

      <div class="flex justify-end gap-2 mt-3">
        <Button :label="t('home-budget.recurrence-modal.cancel')" variant="text" @click="visible = false" />
        <Button :label="t('home-budget.recurrence-modal.save')" :disabled="!start || !end || isSaving" :loading="isSaving" @click="onSave" />
      </div>
    </div>
  </Dialog>
</template>

<style scoped>
/* small styles if needed */
</style>