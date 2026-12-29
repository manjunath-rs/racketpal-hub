<script setup lang="ts">
const { initTheme } = useTheme()

onMounted(() => {
  initTheme()
})
</script>

<template>
  <CourtBackground />
  <div class="court-texture-grain" aria-hidden="true" />
  <div class="relative z-10">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <AuthLoginModal />
  </div>
</template>
