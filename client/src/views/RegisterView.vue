<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useCartStore } from '@/stores/cartStore'
import { useToast } from '@/composables/useToast'

const router = useRouter()
const auth = useAuthStore()
const cart = useCartStore()
const toast = useToast()

const name = ref('')
const email = ref('')
const password = ref('')
const phone = ref('')
const loading = ref(false)
const error = ref('')

async function handleRegister() {
  error.value = ''
  loading.value = true
  try {
    await auth.register(name.value, email.value, password.value, phone.value || undefined)

    await cart.mergeGuestCart()
    await cart.fetchCart()

    toast.success('Account created!')
    router.push('/')
  } catch (e) {
    const errData = e.response?.data
    if (errData?.code === 'EMAIL_TAKEN') {
      error.value = 'This email is already registered'
    } else if (errData?.errors && Array.isArray(errData.errors)) {
      error.value = errData.errors.map((item) => item.message || item.msg).join(', ')
    } else {
      error.value = errData?.error || 'Failed to create account. Please try again.'
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="max-w-md mx-auto py-16 px-4">
    <h1 class="font-serif text-3xl text-center mb-8">Create Account</h1>

    <form @submit.prevent="handleRegister" class="space-y-4">
      <div v-if="error" class="text-sm text-red mb-4">
        {{ error }}
      </div>

      <div>
        <label for="name" class="text-sm font-medium text-black mb-1.5 block">Name</label>
        <input
          id="name"
          v-model="name"
          type="text"
          required
          autocomplete="name"
          class="field"
          placeholder="Jane Doe"
        />
      </div>

      <div>
        <label for="email" class="text-sm font-medium text-black mb-1.5 block">Email</label>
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
        <label for="password" class="text-sm font-medium text-black mb-1.5 block">Password</label>
        <input
          id="password"
          v-model="password"
          type="password"
          required
          minlength="6"
          autocomplete="new-password"
          class="field"
          placeholder="At least 6 characters"
        />
      </div>

      <div>
        <label for="phone" class="text-sm font-medium text-black mb-1.5 block">
          Phone <span class="text-charcoal font-normal">(optional)</span>
        </label>
        <input
          id="phone"
          v-model="phone"
          type="tel"
          autocomplete="tel"
          class="field"
          placeholder="+1 (555) 000-0000"
        />
      </div>

      <button
        type="submit"
        :disabled="loading"
        class="w-full btn btn-secondary btn-large py-3"
      >
        {{ loading ? 'CREATING ACCOUNT...' : 'CREATE ACCOUNT' }}
      </button>
    </form>

    <p class="mt-6 text-center text-sm text-charcoal">
      Already have an account?
      <RouterLink to="/login" class="font-medium text-black underline ml-1 hover:text-charcoal transition-colors">
        Sign in
      </RouterLink>
    </p>
  </div>
</template>
