<script setup lang="ts">
const { fetchMe } = useAuth()

onMounted(() => {
  void fetchMe()
})
</script>

<template>
  <div class="min-h-screen bg-slate-950 text-slate-100">
    <main class="mx-auto max-w-xl px-4 py-8">
      <slot />
    </main>
  </div>
</template>
