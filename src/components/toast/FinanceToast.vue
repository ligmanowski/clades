<template>
    <!-- We still use the PrimeVue Toast internally -->
    <Toast ref="toastRef" />
</template>

<script lang="ts">
import Toast from 'primevue/toast'
import { defineComponent, ref } from 'vue'

export default defineComponent({
    name: 'FinanceToast',
    components: { Toast },

    setup(_, { expose }) {
        const toastRef = ref<any>(null)

        // 1) ADD a custom "add" function that delegates to the PrimeVue Toast
        function add(message: any) {
            toastRef.value?.add(message)
        }

        // 2) ADD a custom "clear" function that delegates to the PrimeVue Toast
        function clear() {
            toastRef.value?.clear()
        }

        // 3) Expose BOTH functions so parent/child can call them
        expose({ add, clear })

        return { toastRef }
    }
})
</script>
