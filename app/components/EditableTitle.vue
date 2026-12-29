<template>
  <form
    v-if="isEditing"
    class="p-cluster title-form"
    @submit.prevent="onSubmit"
  >
    <input
      ref="input"
      v-model="draft"
      type="text"
      class="title-input"
      required
      :minlength
      :maxlength
      :aria-label="label"
      :disabled="isSaving"
      @keydown.esc="stopEditing"
    />
    <button type="submit" class="p-button p-button-small" :disabled="isSaving">
      Uložit
    </button>
    <button
      type="button"
      class="p-button p-button-small p-button-secondary"
      :disabled="isSaving"
      @click="stopEditing"
    >
      Zrušit
    </button>
    <p v-if="error" class="title-error" role="alert">{{ error }}</p>
  </form>
  <div v-else class="p-cluster title-row">
    <h1 class="p-heading-2">{{ title }}</h1>
    <button
      v-if="editable"
      ref="editButton"
      type="button"
      class="edit-button"
      aria-label="Přejmenovat"
      title="Přejmenovat"
      @click="startEditing"
    >
      <Icon name="uil:pen" aria-hidden="true" />
    </button>
  </div>
</template>

<script lang="ts" setup>
const {
  title,
  save,
  editable = true,
} = defineProps<{
  title: string
  /** Accessible name of the input */
  label: string
  minlength: number
  maxlength: number
  /** Store the new title; when it rejects, the form stays open. */
  save: (title: string) => Promise<unknown>
  editable?: boolean
}>()

const input = useTemplateRef("input")
const editButton = useTemplateRef("editButton")

const isEditing = ref(false)
const isSaving = ref(false)
const draft = ref("")
const error = ref("")
const { polite } = useAnnouncer()

async function startEditing() {
  draft.value = title
  error.value = ""
  isEditing.value = true
  await nextTick()
  input.value?.select()
}

async function stopEditing() {
  if (isSaving.value) {
    return
  }
  isEditing.value = false
  await nextTick()
  editButton.value?.focus()
}

async function onSubmit() {
  const newTitle = draft.value.trim()
  if (newTitle === title) {
    await stopEditing()
    return
  }

  error.value = ""
  isSaving.value = true
  try {
    await save(newTitle)
    polite("Přejmenováno")
  } catch (err) {
    console.error(err)
    error.value = "Přejmenování se nezdařilo."
    return
  } finally {
    isSaving.value = false
  }
  await stopEditing()
}
</script>

<style scoped>
.title-row {
  gap: var(--space-2);
}

.title-form {
  flex: 1;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.title-input {
  flex: 1 1 16rem;
  width: auto;
  max-width: 32rem;
}

.title-error {
  flex-basis: 100%;
  margin: 0;
  color: var(--negative-color);
  font-size: var(--font-size--1);
}

.edit-button {
  display: inline-flex;
  width: auto;
  min-width: 0;
  padding: var(--space-1);
  border: none;
  background: none;
  color: var(--text-color-2);
  cursor: pointer;
}

.edit-button:hover {
  color: var(--brand-color);
}
</style>
