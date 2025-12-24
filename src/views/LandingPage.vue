<script setup lang="ts">
import { useRouter } from 'vue-router';

const router = useRouter();

function goToEditor() {
  router.push('/editor');
}
</script>

<template>
  <div class="landing">
    <h1 class="landing__title">Dialog Editor</h1>

    <nav class="landing__nav">
      <button class="landing__btn landing__btn--primary" @click="goToEditor">
        Editor
      </button>
      <button class="landing__btn landing__btn--disabled" disabled>
        Tutorials
        <span class="landing__badge">Coming Soon</span>
      </button>
      <button class="landing__btn landing__btn--disabled" disabled>
        Load
      </button>
    </nav>
  </div>
</template>

<style scoped>
.landing {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100vh;
  background: #1e1e1e;
}

.landing__title {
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

.landing__nav {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 200px;
}

.landing__btn {
  padding: 14px 28px;
  font-size: 16px;
  font-weight: 500;
  border-radius: 6px;
  border: 1px solid #444;
  transition: all 0.15s ease;
  position: relative;
}

.landing__btn--primary {
  background: #3b82f6;
  border-color: #2563eb;
  color: #fff;
}

.landing__btn--primary:hover {
  background: #2563eb;
}

.landing__btn--disabled {
  background: #333;
  color: #666;
  cursor: not-allowed;
}

.landing__badge {
  display: inline-block;
  margin-left: 8px;
  padding: 2px 8px;
  font-size: 11px;
  background: #444;
  border-radius: 10px;
  color: #888;
}
</style>
