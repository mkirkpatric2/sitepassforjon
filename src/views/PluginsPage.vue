<script setup lang="ts">
import { useRouter } from 'vue-router';

const router = useRouter();

function goBack() {
  router.push('/me');
}
</script>

<template>
  <div class="plugins">
    <div class="plugins__container">
      <button class="plugins__back" @click="goBack">&larr; Back</button>

      <h1 class="plugins__title">Browser Extensions</h1>

      <div class="plugins__card">
        <div class="plugins__name">Netflix auto skip recap and skip intro</div>
        <div class="plugins__desc">Automatically skips recaps and intros on Netflix.</div>
        <a href="/downloads/0aef6f9ba6c6421ebf64-1.0.0.xpi" class="plugins__download">
          Download for Firefox
        </a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.plugins {
  min-height: 100vh;
  background: #1e1e1e;
  padding: 2rem;
}

.plugins__container {
  max-width: 600px;
  margin: 0 auto;
}

.plugins__back {
  background: none;
  border: none;
  color: #888;
  font-size: 14px;
  cursor: pointer;
  margin-bottom: 1.5rem;
  padding: 0;
}

.plugins__back:hover {
  color: #fff;
}

.plugins__title {
  font-size: 32px;
  font-weight: 600;
  color: #fff;
  margin-bottom: 1.5rem;
}

.plugins__card {
  background: #2a2a2a;
  border: 1px solid #444;
  border-radius: 8px;
  padding: 1.5rem;
  margin-bottom: 1rem;
}

.plugins__name {
  font-size: 1.1rem;
  font-weight: 500;
  color: #fff;
  margin-bottom: 0.5rem;
}

.plugins__desc {
  color: #888;
  font-size: 0.9rem;
  margin-bottom: 1rem;
}

.plugins__download {
  display: inline-block;
  background: #3b82f6;
  color: #fff;
  padding: 0.5rem 1rem;
  border-radius: 4px;
  text-decoration: none;
  font-size: 0.9rem;
}

.plugins__download:hover {
  background: #2563eb;
}
</style>
