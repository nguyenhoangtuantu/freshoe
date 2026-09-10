<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useCartStore } from '@/stores/cartStore'

/**
 * allbirds' header is a floating white pill inset from the viewport edges
 * (top-5 / inset-x-5, rounded-xl, shadow) that overlays the page content —
 * hero imagery runs underneath it. The wrapper is zero-height so the pill
 * takes no space in the document flow, and sticky keeps it pinned on scroll.
 */
const router = useRouter()
const auth = useAuthStore()
const cart = useCartStore()

const mobileMenuOpen = ref(false)
const userMenuOpen = ref(false)
const hoveredNav = ref('')

const navLinks = [
  { label: 'New Arrivals', to: '/collection', key: 'new-arrivals' },
  { label: 'Shop All', to: '/collection', key: 'shop-all' },
  { label: 'Men', to: '/collection/mens', key: 'men' },
  { label: 'Women', to: '/collection/womens', key: 'women' },
]

function closeMenus(e) {
  if (!e.target.closest('[data-user-menu]')) userMenuOpen.value = false
}

async function handleLogout() {
  await auth.logout()
  await cart.loadCart()
  userMenuOpen.value = false
  mobileMenuOpen.value = false
  router.push('/')
}

onMounted(() => document.addEventListener('click', closeMenus))
onUnmounted(() => document.removeEventListener('click', closeMenus))
</script>

<template>
  <header
    class="sticky top-2.5 z-[var(--z-header)] mx-2.5 h-0 lg:top-5 lg:mx-5"
    data-header
  >
    <div class="mx-auto max-w-[2560px] rounded-xl bg-white px-2.5 shadow-[0_1px_3px_0_rgb(0_0_0/0.1),0_1px_2px_-1px_rgb(0_0_0/0.1)] lg:px-5">
      <!-- ===== MOBILE BAR (h-10) ===== -->
      <div class="relative flex h-10 items-center justify-between lg:hidden">
        <button
          type="button"
          class="relative inline-flex cursor-pointer items-center justify-center rounded-md p-1"
          :aria-expanded="mobileMenuOpen"
          aria-label="Open main menu"
          @click="mobileMenuOpen = !mobileMenuOpen"
        >
          <svg v-if="!mobileMenuOpen" class="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.25">
            <path stroke-linecap="round" d="M3 7h18M3 12h18M3 17h18" />
          </svg>
          <svg v-else class="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.25">
            <path stroke-linecap="round" d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <div class="absolute inset-0 mx-auto flex items-center justify-center">
          <RouterLink to="/" title="FreshShoe" class="flex items-center justify-center">
            <span class="text-[17px] leading-none font-medium tracking-[-0.01em] lowercase">freshshoe</span>
          </RouterLink>
        </div>

        <div class="flex items-center gap-2">
          <RouterLink to="/collection" aria-label="Search" class="p-1">
            <svg class="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.25">
              <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-4.5-4.5m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </RouterLink>
          <RouterLink to="/cart" aria-label="View Cart" class="relative p-1">
            <svg class="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.25">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16 10V7a4 4 0 00-8 0v3M5 9h14l1 12H4L5 9z" />
            </svg>
            <span
              class="absolute top-2.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-black text-[9px] leading-none font-medium text-white transition-opacity duration-100"
              :class="cart.itemCount > 0 ? 'opacity-100' : 'pointer-events-none opacity-0'"
            >
              {{ cart.itemCount > 9 ? '9+' : cart.itemCount }}
            </span>
          </RouterLink>
        </div>
      </div>

      <!-- ===== DESKTOP BAR (h-12) ===== -->
      <div class="relative hidden h-12 items-center justify-between lg:flex">
        <div class="flex flex-1 shrink-0 items-center">
          <RouterLink to="/" title="FreshShoe" class="flex items-center justify-center">
            <span class="text-[21px] leading-none font-medium tracking-[-0.01em] lowercase">freshshoe</span>
          </RouterLink>
        </div>

        <nav class="flex flex-1 justify-center gap-8">
          <RouterLink
            v-for="link in navLinks"
            :key="link.key"
            :to="link.to"
            class="cursor-pointer items-center text-xs font-medium tracking-wider text-black uppercase [transition:opacity_0.2s_var(--ease-sine-in-out)]"
            :class="hoveredNav && hoveredNav !== link.key ? 'opacity-40' : 'opacity-100'"
            @mouseenter="hoveredNav = link.key"
            @mouseleave="hoveredNav = ''"
          >
            {{ link.label }}
          </RouterLink>
        </nav>

        <div class="flex flex-1 items-center justify-end gap-4">
          <RouterLink
            to="/collection"
            aria-label="Search"
            class="[transition:opacity_0.2s_var(--ease-sine-in-out)] hover:opacity-60"
          >
            <svg class="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.25">
              <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-4.5-4.5m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </RouterLink>

          <div v-if="auth.isLoggedIn" class="relative" data-user-menu>
            <button
              type="button"
              aria-label="Account"
              :aria-expanded="userMenuOpen"
              class="flex cursor-pointer items-center [transition:opacity_0.2s_var(--ease-sine-in-out)] hover:opacity-60"
              @click="userMenuOpen = !userMenuOpen"
            >
              <svg class="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.25">
                <path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </button>

            <div
              v-if="userMenuOpen"
              class="absolute top-full right-0 mt-3 w-56 overflow-hidden rounded-xl bg-white py-2 shadow-lg"
            >
              <p class="truncate border-b border-stroke px-4 pt-1 pb-2 text-xs text-light-charcoal">
                {{ auth.user?.email }}
              </p>
              <RouterLink
                to="/profile"
                class="block px-4 py-2.5 text-xs font-medium tracking-wider uppercase transition-colors hover:bg-natural-white-25"
                @click="userMenuOpen = false"
              >
                Account
              </RouterLink>
              <RouterLink
                to="/orders"
                class="block px-4 py-2.5 text-xs font-medium tracking-wider uppercase transition-colors hover:bg-natural-white-25"
                @click="userMenuOpen = false"
              >
                My Orders
              </RouterLink>
              <RouterLink
                v-if="auth.isAdmin"
                to="/admin"
                class="block px-4 py-2.5 text-xs font-medium tracking-wider text-red uppercase transition-colors hover:bg-natural-white-25"
                @click="userMenuOpen = false"
              >
                Admin
              </RouterLink>
              <button
                type="button"
                class="block w-full cursor-pointer px-4 py-2.5 text-left text-xs font-medium tracking-wider uppercase transition-colors hover:bg-natural-white-25"
                @click="handleLogout"
              >
                Sign Out
              </button>
            </div>
          </div>

          <RouterLink
            v-else
            to="/login"
            class="text-xs font-medium tracking-wider text-black uppercase [transition:opacity_0.2s_var(--ease-sine-in-out)] hover:opacity-60"
          >
            Sign In
          </RouterLink>

          <RouterLink to="/cart" aria-label="View Cart" class="relative flex items-center">
            <svg class="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.25">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16 10V7a4 4 0 00-8 0v3M5 9h14l1 12H4L5 9z" />
            </svg>
            <span
              class="absolute top-2.5 -right-0.5 flex size-3.5 items-center justify-center rounded-full bg-black text-[9px] leading-none font-medium text-white transition-opacity duration-100"
              :class="cart.itemCount > 0 ? 'opacity-100' : 'pointer-events-none opacity-0'"
            >
              {{ cart.itemCount > 9 ? '9+' : cart.itemCount }}
            </span>
          </RouterLink>
        </div>
      </div>

      <!-- ===== MOBILE MENU ===== -->
      <div v-if="mobileMenuOpen" class="border-t border-stroke py-3 lg:hidden">
        <RouterLink
          v-for="link in navLinks"
          :key="link.key"
          :to="link.to"
          class="block py-2.5 text-xs font-medium tracking-wider uppercase"
          @click="mobileMenuOpen = false"
        >
          {{ link.label }}
        </RouterLink>

        <div class="mt-2 border-t border-stroke pt-3">
          <template v-if="auth.isLoggedIn">
            <p class="truncate pb-2 text-xs text-light-charcoal">{{ auth.user?.email }}</p>
            <RouterLink to="/profile" class="block py-2 text-xs font-medium tracking-wider uppercase" @click="mobileMenuOpen = false">
              Account
            </RouterLink>
            <RouterLink to="/orders" class="block py-2 text-xs font-medium tracking-wider uppercase" @click="mobileMenuOpen = false">
              My Orders
            </RouterLink>
            <RouterLink v-if="auth.isAdmin" to="/admin" class="block py-2 text-xs font-medium tracking-wider text-red uppercase" @click="mobileMenuOpen = false">
              Admin
            </RouterLink>
            <button type="button" class="block w-full cursor-pointer py-2 text-left text-xs font-medium tracking-wider uppercase" @click="handleLogout">
              Sign Out
            </button>
          </template>
          <template v-else>
            <RouterLink to="/login" class="block py-2 text-xs font-medium tracking-wider uppercase" @click="mobileMenuOpen = false">
              Sign In
            </RouterLink>
            <RouterLink to="/order-lookup" class="block py-2 text-xs tracking-wider text-light-charcoal uppercase" @click="mobileMenuOpen = false">
              Order Lookup
            </RouterLink>
          </template>
        </div>
      </div>
    </div>
  </header>
</template>
