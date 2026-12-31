<template>
  <div class="login-page">
    <div class="login-card">
      <h1 class="login-title">Přihlášení</h1>
      <p class="login-subtitle">Pro správu alb se přihlaste</p>

      <p v-if="errorMessage" class="login-error" role="alert">
        {{ errorMessage }}
      </p>

      <GoogleSignInButton @click="signInWithGoogle">
        Přihlásit se přes Google
      </GoogleSignInButton>
    </div>
  </div>
</template>

<script lang="ts" setup>
import GoogleSignInButton from "~~/layers/auth/app/components/GoogleSignInButton.vue"
import { useAuth } from "~~/layers/auth/app/composables/useAuth"

definePageMeta({
  layout: "default",
})

const route = useRoute()
const errorMessage = computed(() => {
  if (!route.query.error) {
    return ""
  }
  return route.query.error === "not_invited"
    ? "Tento účet nemá přístup. Požádejte vlastníka projektu o pozvánku."
    : "Přihlášení se nezdařilo. Zkuste to znovu."
})

const { signInWithGoogle } = await useAuth()
</script>

<style scoped>
.login-page {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 60vh;
}

.login-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-6);
  background: var(--surface-0);
  border: var(--border-1);
  border-radius: var(--radius-2);
  max-width: 400px;
  width: 100%;
}

.login-title {
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-6);
  margin: 0;
}

.login-subtitle {
  color: var(--text-color-2);
  margin: 0;
  text-align: center;
}

.login-error {
  color: var(--negative-color);
  margin: 0;
  text-align: center;
}
</style>
