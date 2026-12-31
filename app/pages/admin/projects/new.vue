<template>
  <div>
    <h1 class="p-heading-2 page-title">Nový projekt</h1>

    <p v-if="cannotCreateProjects">
      Nové projekty může vytvářet jen vlastník webu.
      <NuxtLink to="/admin/projects">Zpět na projekty</NuxtLink>
    </p>

    <form v-else class="project-form" @submit.prevent="onSubmit">
      <div class="p-form-group">
        <label :for="nameId">Název projektu</label>
        <input
          :id="nameId"
          v-model="form.name"
          type="text"
          required
          :class="{ 'input-error': errors.name }"
        />
        <span v-if="errors.name" class="error-text">{{ errors.name }}</span>
      </div>

      <div class="p-cluster form-actions">
        <NuxtLink to="/admin/projects" class="p-button p-button-secondary">
          Zrušit
        </NuxtLink>
        <button
          type="submit"
          class="p-button p-button-brand"
          :disabled="isSubmitting"
        >
          {{ isSubmitting ? "Vytvářím..." : "Vytvořit projekt" }}
        </button>
      </div>
    </form>

    <div v-if="submitError" class="submit-error">
      {{ submitError }}
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useSiteAccess } from "~/composables/useSiteAccess"
import { ProjectFormSchema } from "~~/shared/types/projects"

definePageMeta({
  pageName: "Nový projekt",
})

useHead({
  title: "Nový projekt | Admin",
})

const { cannotCreateProjects } = useSiteAccess()
const nameId = useId()
const router = useRouter()

const form = reactive({
  name: "",
})

const errors = reactive({
  name: "",
})

const isSubmitting = ref(false)
const submitError = ref("")

async function onSubmit() {
  errors.name = ""
  submitError.value = ""

  const result = ProjectFormSchema.safeParse(form)
  if (!result.success) {
    for (const issue of result.error.issues) {
      if (issue.path[0] === "name") {
        errors.name = issue.message
      }
    }
    return
  }

  isSubmitting.value = true

  try {
    const response = await $fetch("/api/projects", {
      method: "POST",
      body: result.data,
    })

    router.push(`/admin/projects/${response.id}`)
  } catch (err) {
    submitError.value = "Nastala chyba při vytváření projektu"
    console.error(err)
  } finally {
    isSubmitting.value = false
  }
}
</script>

<style scoped>
.page-title {
  margin-bottom: var(--space-6);
}

.project-form {
  max-width: var(--size-content-2);
}

.input-error {
  border-color: var(--negative-color);
}

.error-text {
  color: var(--negative-color);
  font-size: var(--font-size--1);
}

.form-actions {
  justify-content: space-between;
  margin-top: var(--space-6);
}

.submit-error {
  margin-top: var(--space-4);
  padding: var(--space-3);
  background-color: var(--error-alert-bg-color);
  color: var(--error-alert-color);
  border-radius: var(--radius-2);
}
</style>
