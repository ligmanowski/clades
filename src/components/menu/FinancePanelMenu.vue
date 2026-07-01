<script setup lang="ts">
import { useUserStore } from '@/stores/UserStore'

const userStore = useUserStore()

const logoff = () => {
  console.log('Logging out...')
  userStore.clearUser() // This will now log the user out and redirect to login
}
</script>

<template>
  <div v-if="userStore.username" class="sidebar">
    <div class="user-info">
      <p>Welcome, {{ userStore.username }}</p>
    </div>
    <ul class="menu">
      <li><router-link to="/">Home</router-link></li>
      <li><router-link to="/analytics">Analytics</router-link></li>
      <li><router-link to="/settings">Settings</router-link></li>
    </ul>
    <FinanceButton label="Logoff" icon="pi pi-sign-out" class="logout-btn" @click="logoff" />
  </div>
</template>

<style scoped>
.sidebar {
  width: 220px;
  height: 100vh;
  background: var(--surface-ground, #f4f4f4);
  padding: 20px;
  box-shadow: 2px 0 5px rgba(0, 0, 0, 0.1);
  position: fixed;
  left: 0;
  top: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.user-info {
  text-align: center;
  font-weight: bold;
}

.logout-container {
  margin-top: auto;
  padding: 10px;
}

.menu {
  list-style: none;
  padding: 0;
}

.menu li {
  padding: 10px 0;
  display: flex;
  align-items: center;
}

.menu a {
  text-decoration: none;
  color: #333;
  font-weight: bold;
  transition: color 0.3s;
  display: flex;
  align-items: center;
}

.menu a i {
  margin-right: 8px;
}

.menu a:hover {
  color: #007bff;
}
</style>
