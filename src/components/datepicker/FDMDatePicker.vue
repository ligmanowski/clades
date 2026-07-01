<template>
    <div class="card flex justify-center">
        <DatePicker v-bind="$attrs" v-on="$attrs" class="fdm-date-picker">
            <template #date="slotProps">
                <strong v-if="slotProps.date.day > 10 && slotProps.date.day < 15" style="text-decoration: line-through">
                    {{ slotProps.date.day }}
                </strong>
                <template v-else>
                    {{ slotProps.date.day }}
                </template>
            </template>
        </DatePicker>
    </div>
</template>

<script lang="ts">
import DatePicker from 'primevue/datepicker';
import { defineComponent } from 'vue';

export default defineComponent({
    name: 'FDMDatePicker',
    components: {
        DatePicker,
    },
});
</script>

<style scoped>
.fdm-date-picker {
    /* Add your custom styles here */
}
</style>
