<script setup>
import { useToast } from '@/composables/useToast'

const { toasts, remove } = useToast()

const typeClasses = {
  success: 'bg-green text-white',
  error: 'bg-sale-red text-white',
  warning: 'bg-yellow-500 text-white',
  info: 'bg-primary text-white',
}
</script>

<template>
  <Teleport to="body">
    <div class="fixed top-20 right-4 z-[100] space-y-2 max-w-sm">
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          :class="typeClasses[toast.type] || typeClasses.info"
          class="px-4 py-3 rounded-lg shadow-lg text-sm flex items-center gap-2 cursor-pointer"
          @click="remove(toast.id)"
        >
          <span class="flex-1">{{ toast.message }}</span>
          <button class="opacity-70 hover:opacity-100 text-lg leading-none">&times;</button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-enter-active { animation: slideIn 0.3s var(--ease-snappy); }
.toast-leave-active { animation: slideOut 0.2s ease-in forwards; }
@keyframes slideIn { from { transform: translateX(100%); opacity: 0; } }
@keyframes slideOut { to { transform: translateX(100%); opacity: 0; } }
</style>
