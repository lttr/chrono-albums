---
paths:
  - "**/*.vue"
---

# Vue conventions

- Block order is `<template>`, `<script setup lang="ts">`, `<style scoped>`. Type props with a destructured `defineProps<...>()`.
- Style with `@lttr/puleo` classes and custom properties before writing custom CSS; `/styleguide` shows them. Check the existing components in `app/components/` first.
- Import project components explicitly.
- Data fetching in pages goes through `useFetch` / `useAsyncData`; `$fetch` only in event handlers.
- UI texts are Czech.
- `vp check` doesn't see `<template>`. Run `vp run lint:vue` after template changes.
