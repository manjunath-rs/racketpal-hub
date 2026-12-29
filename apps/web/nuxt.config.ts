import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  components: [
    { path: '~/components/common', pathPrefix: false },
    '~/components',
  ],
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  runtimeConfig: {
    public: {
      appUrl: process.env.NUXT_PUBLIC_APP_URL || 'http://localhost:3000',
      apiBaseUrl: process.env.NUXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1',
      vapidPublicKey: process.env.NUXT_PUBLIC_VAPID_PUBLIC_KEY || '',
    },
  },
  app: {
    head: {
      title: 'RacketPalHub — Badminton Groups, Waitlists & Payments',
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Exo+2:ital,wght@0,700;0,800;1,700;1,800;1,900&display=swap',
        },
      ],
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content:
            'Organize badminton sessions with friends, automate fixed-cap waitlists, expand courts, and verify payments effortlessly.',
        },
        { name: 'theme-color', content: '#060d14' },
      ],
      script: [
        {
          innerHTML: `(function(){try{var t=localStorage.getItem('racketpal_theme');var m=t==='light'?'light':'dark';var r=document.documentElement;r.classList.toggle('dark',m==='dark');r.dataset.theme=m;r.style.colorScheme=m;}catch(e){document.documentElement.classList.add('dark');document.documentElement.dataset.theme='dark';}})();`,
        },
      ],
    },
  },
})
