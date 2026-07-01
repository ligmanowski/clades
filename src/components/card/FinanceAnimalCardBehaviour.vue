<template>
    <div class="flex gap-4 flex-wrap justify-center">
        <FinanceAnimalCard v-for="animal in animals" :key="animal.id" :name="animal.name" :icon="animal.icon"
            :description="animal.description" :class="{
                'ring-2 ring-primary ring-offset-2': selectedAnimal?.id === animal.id
            }" @click="selectAnimal(animal)" />
    </div>
</template>

<script setup lang="ts">
import { defineEmits, defineProps, ref } from 'vue';
import FinanceAnimalCard from './FinanceAnimalCard.vue';

const props = defineProps<{
    animals: {
        id: number
        name: string
        icon: string
        description: string
        // and all allocations...
    }[]
}>()

const emit = defineEmits(['selected'])

const selectedAnimal = ref<typeof props.animals[0] | null>(null)

const selectAnimal = (animal: any) => {
    selectedAnimal.value = animal
    emit('selected', animal)
}
</script>
