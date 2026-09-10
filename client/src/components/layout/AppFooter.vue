<script setup>
import { ref } from 'vue'
import { useToast } from '@/composables/useToast'

/**
 * allbirds' footer: solid #212121 field, mono uppercase column headings,
 * 12px links on a 12px grid gap, and a pill newsletter input with the
 * submit button tucked inside its right edge. Columns collapse into
 * plus/minus accordions below md.
 */
const toast = useToast()
const email = ref('')
const openMenu = ref('')

const menus = [
  {
    key: 'help',
    title: 'Help',
    links: [
      { label: 'help@freshshoe.com', to: '/order-lookup' },
      { label: 'FAQ/Contact Us', to: '/order-lookup' },
      { label: 'Returns/Exchanges', to: '/order-lookup' },
      { label: 'Order Lookup', to: '/order-lookup' },
    ],
  },
  {
    key: 'shop',
    title: 'Shop',
    links: [
      { label: "Men's Shoes", to: '/collection/mens' },
      { label: "Women's Shoes", to: '/collection/womens' },
      { label: 'New Arrivals', to: '/collection' },
      { label: 'Shop All', to: '/collection' },
    ],
  },
  {
    key: 'about',
    title: 'About',
    links: [
      { label: 'Our Story', to: '/' },
      { label: 'Sustainability', to: '/' },
      { label: 'Materials', to: '/' },
      { label: 'Carbon Footprint', to: '/' },
    ],
  },
  {
    key: 'account',
    title: 'Account',
    links: [
      { label: 'Sign In', to: '/login' },
      { label: 'Create Account', to: '/register' },
      { label: 'My Orders', to: '/orders' },
      { label: 'Profile', to: '/profile' },
    ],
  },
]

const socials = [
  {
    label: 'Instagram',
    path: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0 5.838a4.162 4.162 0 100 8.324 4.162 4.162 0 000-8.324zm0 6.862a2.7 2.7 0 110-5.4 2.7 2.7 0 010 5.4zm5.338-7.045a.972.972 0 11-1.944 0 .972.972 0 011.944 0z',
  },
  {
    label: 'Facebook',
    path: 'M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z',
  },
  {
    label: 'YouTube',
    path: 'M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z',
  },
]

function subscribe() {
  if (!email.value.trim()) return
  toast.success('Thanks for subscribing.')
  email.value = ''
}
</script>

<template>
  <footer class="bg-black px-5 py-[3.125rem] text-white md:px-10 md:pt-20 md:pb-5">
    <div class="mb-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
      <!-- Newsletter -->
      <div class="col-span-1">
        <p class="mb-8 font-mono text-xs tracking-widest uppercase max-md:text-center">
          Subscribe to our emails
        </p>
        <form class="flex flex-col gap-2" @submit.prevent="subscribe">
          <div class="relative flex w-full md:max-w-[24rem]">
            <input
              v-model="email"
              type="email"
              required
              placeholder="Email Address"
              aria-label="Email Address"
              class="h-full w-full rounded-full border border-white bg-white px-3 py-2.5 pr-20 font-sans text-base font-normal text-black transition-all placeholder:text-light-charcoal focus:outline-none"
            />
            <button
              type="submit"
              class="btn btn-outline-black absolute top-1/2 right-1 z-[var(--z-content)] -translate-y-1/2 border-transparent font-bold text-black uppercase select-none active:opacity-85"
            >
              Sign Up
            </button>
          </div>
        </form>
      </div>

      <!-- Menu columns -->
      <div class="col-span-1 md:grid md:grid-cols-4">
        <div
          v-for="menu in menus"
          :key="menu.key"
          class="col-span-1 border-neutral-600 max-md:border-b"
        >
          <button
            type="button"
            class="flex w-full cursor-pointer items-center justify-between py-4 text-left text-lg md:hidden"
            :aria-expanded="openMenu === menu.key"
            @click="openMenu = openMenu === menu.key ? '' : menu.key"
          >
            <span class="block w-full font-mono text-xs tracking-wider uppercase">{{ menu.title }}</span>
            <span class="leading-none">{{ openMenu === menu.key ? '−' : '+' }}</span>
          </button>

          <p class="mb-8 hidden font-mono text-xs tracking-wider uppercase md:block">
            {{ menu.title }}
          </p>

          <div
            class="pb-8 md:block md:py-0"
            :class="openMenu === menu.key ? 'block' : 'hidden'"
          >
            <ul class="grid gap-3">
              <li v-for="link in menu.links" :key="link.label">
                <RouterLink :to="link.to" class="text-xs hover:underline">
                  {{ link.label }}
                </RouterLink>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <!-- Social + legal -->
    <div class="flex flex-col gap-6 border-t border-neutral-600 pt-6 md:flex-row md:items-center md:justify-between">
      <div class="flex justify-center gap-3 md:justify-start">
        <a
          v-for="s in socials"
          :key="s.label"
          href="#"
          :aria-label="s.label"
          class="btn btn-icon-white size-9"
          @click.prevent
        >
          <svg class="size-4" viewBox="0 0 24 24" fill="currentColor">
            <path :d="s.path" />
          </svg>
        </a>
      </div>

      <p class="text-center text-xs text-neutral-400 md:text-right">
        © 2026 FreshShoe. Academic project for educational purposes only.
      </p>
    </div>
  </footer>
</template>
