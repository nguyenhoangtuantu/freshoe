<script setup>
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useCartStore } from '@/stores/cartStore'
import { useToast } from '@/composables/useToast'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const cart = useCartStore()
const toast = useToast()

const email = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')

async function handleLogin() {
  error.value = ''
  loading.value = true
  try {
    await auth.login(email.value, password.value)

    await cart.mergeGuestCart()
    await cart.fetchCart()

    toast.success('Signed in.')

    const redirect = route.query.redirect || '/'
    router.push(redirect)
  } catch (e) {
    const errData = e.response?.data
    if (errData?.code === 'EMAIL_NOT_FOUND') {
      error.value = 'No account found with this email'
    } else if (errData?.code === 'WRONG_PASSWORD') {
      error.value = 'Incorrect password'
    } else if (errData?.code === 'BAD_CREDENTIALS') {
      error.value = 'Invalid email or password'
    } else if (errData?.errors && Array.isArray(errData.errors)) {
      error.value = errData.errors.map((item) => item.message || item.msg).join(', ')
    } else {
      error.value = errData?.error || 'Failed to sign in. Please try again.'
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="page mx-auto max-w-md pb-16">
    <div class="rounded-[var(--radius)] bg-white p-8">
      <p class="mb-2 text-center font-mono text-xs tracking-widest text-light-charcoal uppercase">Account</p>
      <h1 class="mb-8 text-center font-serif text-2xl md:text-3xl">Sign In</h1>

      <form class="grid gap-4" @submit.prevent="handleLogin">
        <p v-if="error" class="rounded-xl bg-red/10 p-3 text-sm text-red">{{ error }}</p>

        <div>
          <label for="email" class="mb-1.5 block text-xs tracking-wide text-light-charcoal">Email</label>
          <input
            id="email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            class="field"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label for="password" class="mb-1.5 block text-xs tracking-wide text-light-charcoal">Password</label>
          <input
            id="password"
            v-model="password"
            type="password"
            required
            autocomplete="current-password"
            class="field"
            placeholder="••••••••"
          />
        </div>

        <button type="submit" :disabled="loading" class="btn btn-secondary btn-large mt-2 w-full">
          {{ loading ? 'Signing in…' : 'Sign In' }}
        </button>
      </form>
    </div>

    <p class="mt-6 text-center text-xs tracking-wide text-light-charcoal">
      Don't have an account?
      <RouterLink to="/register" class="ml-1 font-medium text-black underline hover:no-underline">
        Create account
      </RouterLink>
    </p>
    <p class="mt-2 text-center text-xs tracking-wide text-light-charcoal">
      Ordered as a guest?
      <RouterLink to="/order-lookup" class="ml-1 font-medium text-black underline hover:no-underline">
        Track your order
      </RouterLink>
    </p>
  </div>
</template>
