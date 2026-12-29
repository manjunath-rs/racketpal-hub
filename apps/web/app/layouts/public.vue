<script setup lang="ts">
const { fetchMe } = useAuth()

onMounted(() => {
  void fetchMe()
})
</script>

<template>
  <div class="min-h-screen text-slate-900 dark:text-slate-100">
    <div class="mx-auto flex max-w-xl justify-end px-4 pt-4">
      <ThemeToggle />
    </div>
    <main class="mx-auto max-w-xl px-4 pb-10 pt-4">
      <slot />
    </main>
  </div>
</template>
