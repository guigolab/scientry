<script setup lang="ts">
import Toast from 'primevue/toast'
import ModelFormSidebar from './components/ModelFormSidebar.vue'
</script>

<template>
  <Toast />
  <router-view />
  <ModelFormSidebar />
</template>

<style lang="scss">
@import 'scss/main.scss';

#app {
  font-family: 'Source Sans Pro', Avenir, Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  color: #1e293b;
}

html {
  background-color: #f4f7fa;
}

body {
  margin: 0;
  background-color: #f4f7fa;
}


/* PrimeVue OverlayPanel z-index override if needed */
.p-overlaypanel {
  z-index: 101 !important;
}

.nav-h {
  height: 85px;
}

.row-equal .flex {
  .p-card {
    height: 100%;
  }
}

.flex-grow {
  flex-grow: 1;
}
</style>
