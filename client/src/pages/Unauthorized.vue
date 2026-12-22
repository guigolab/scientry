<template>
    <div class="layout va-gutter-5">
        <div class="row justify-center align-center">
            <div class="flex">
                <h1 class="va-h1">
                    Your are not authorized!
                </h1>
                <p>
                    You are not authorized to access this page.
                </p>
            </div>
        </div>
        <div class="row justify-center align-center">
            <div class="flex">
                <Button @click="goToHome" label="Go to Home" />
            </div>
            <div class="flex">
                <Button @click="goToLogin" outlined label="Go to Login" />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import Button from 'primevue/button'

const router = useRouter()

const goToHome = () => {
    router.push('/')
}

const goToLogin = () => {
    router.push('/login')
}
</script>
<style scoped>
.layout {
    height: 100vh;
}
</style>