<script setup lang="ts">
import { useRouter } from 'vue-router';

const router = useRouter();

function goToPlugins() {
  router.push('/me/plugins');
}

function goToEditor() {
  router.push('/editor');
}
</script>

<template>
  <div class="hub">
    <h1 class="hub__title">M</h1>

    <nav class="hub__nav">
      <button class="hub__btn hub__btn--primary" @click="goToPlugins">
        Plugins
      </button>
      <button class="hub__btn hub__btn--secondary" @click="goToEditor">
        Dialog Editor
      </button>
    </nav>
  </div>
</template>

<style scoped>
.hub {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100vh;
  background: #1e1e1e;
}

.hub__title {
  font-size: 48px;
  font-weight: 700;
  color: #fff;
  margin-bottom: 48px;
  animation: fadeIn 0.8s ease-out;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(-20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.hub__nav {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 200px;
}

.hub__btn {
  padding: 14px 28px;
  font-size: 16px;
  font-weight: 500;
  border-radius: 6px;
  border: 1px solid #444;
  transition: all 0.15s ease;
  cursor: pointer;
}

.hub__btn--primary {
  background: #3b82f6;
  border-color: #2563eb;
  color: #fff;
}

.hub__btn--primary:hover {
  background: #2563eb;
}

.hub__btn--secondary {
  background: #333;
  border-color: #444;
  color: #fff;
}

.hub__btn--secondary:hover {
  background: #444;
}
</style>
