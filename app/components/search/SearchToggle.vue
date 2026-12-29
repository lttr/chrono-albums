<template>
  <button
    type="button"
    class="p-button-secondary toggle"
    :aria-expanded="open"
    @click="$emit('toggle')"
  >
    <Icon :name="open ? 'uil-times' : 'uil-search'" aria-hidden="true" />
    {{ open ? "Zavřít hledání" : "Hledat" }}
  </button>
</template>

<script setup lang="ts">
defineProps<{ open: boolean }>()
defineEmits<{ toggle: [] }>()
</script>

<style scoped>
.toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--font-size--1);
}
</style>
