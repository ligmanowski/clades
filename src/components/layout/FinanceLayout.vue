<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/UserStore'
import FinanceButton from '@/components/button/FinanceButton.vue'

// Initialize user store to access user session and router
const userStore = useUserStore()
const router = useRouter()
const isMenuOpen = ref(false)

// Handle Logoff
const logoff = () => {
  console.log('Logging out...')

  // Clear user session using userStore
  userStore.clearUser() // This clears the user session and token

  // Check if the user session is cleared and route to login page
  if (!userStore.username && !userStore.authToken) {
    console.log('Session cleared, redirecting to /login...')
    router.replace('/login').catch((err) => console.error('Navigation error:', err)) // Navigate to login
  }
}

// Toggle menu visibility
const toggleMenu = () => {
  isMenuOpen.value = !isMenuOpen.value
}

// Watch for changes in user session
watch(
  () => userStore.authToken,
  (newToken) => {
    if (!newToken) {
      console.log('Token is missing, redirecting to login...')
      router.push('/login') // Redirect to login if session is invalid
    }
  },
)
</script>

<template>
  <!-- Only display menu if user is authenticated -->
  <div v-if="userStore.username && userStore.authToken" class="sidebar">
    <div class="user-info">
      <p>
        Welcome, <strong>{{ userStore.username }}</strong>
      </p>
    </div>

    <ul class="menu">
      <li>
        <router-link to="/"> <i class="pi pi-home"></i> Home </router-link>
      </li>
      <li>
        <router-link to="/analytics"> <i class="pi pi-chart-bar"></i> Analytics </router-link>
      </li>
      <li>
        <router-link to="/settings"> <i class="pi pi-cog"></i> Settings </router-link>
      </li>
      <li class="menu-divider"></li>
      <li>
        <FinanceButton
          :label="'Logoff'"
          :icon="'pi pi-sign-out'"
          class="logout-btn"
          @click="logoff"
        />
      </li>
    </ul>
  </div>
  <!-- Render Login view if not authenticated -->
  <div v-else>
    <router-view />
  </div>
</template>

<style scoped>
/* Sidebar Defaults */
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
  transition: transform 0.3s ease-in-out;
}

/* Hide sidebar by default on small screens */
@media (max-width: 768px) {
  .sidebar {
    transform: translateX(-250px);
  }
  .sidebar.open {
    transform: translateX(0);
  }
}

/* Mobile Menu Button */
.mobile-menu-button {
  display: none;
  position: absolute;
  top: 15px;
  left: 15px;
  z-index: 1000;
}

@media (max-width: 768px) {
  .mobile-menu-button {
    display: block;
  }
}

/* User Info */
.user-info {
  text-align: center;
  font-size: 1rem;
  font-weight: bold;
  padding-bottom: 15px;
}

/* Menu */
.menu {
  list-style: none;
  padding: 0;
  flex-grow: 1; /* Pushes menu items down */
  display: flex;
  flex-direction: column;
}

/* Menu Items */
.menu li {
  padding: 10px 0;
}

.menu a {
  text-decoration: none;
  color: #333;
  font-weight: bold;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: color 0.3s;
}

.menu a:hover {
  color: #007bff;
}

/* PrimeIcons Styling */
.menu i {
  font-size: 1rem;
}

/* Divider for Logoff Button */
.menu-divider {
  border-top: 1px solid #ddd;
  margin: 10px 0;
}

/* Logoff Button */
.logout-btn {
  width: 100%;
  margin-top: 10px;
  background-color: #dc3545 !important; /* Red color for Logoff */
  color: white !important;
  text-align: center;
}
</style>
