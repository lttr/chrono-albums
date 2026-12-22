export default defineNuxtConfig({
  components: { dirs: [] },
  imports: { scan: false },
  runtimeConfig: {
    auth: {
      secret: "",
      google: {
        clientId: "",
        clientSecret: "",
      },
    },
    public: {
      authUrl: "",
      mockAuth: false,
    },
  },
})
