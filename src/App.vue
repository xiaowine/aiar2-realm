<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, RouterView } from 'vue-router'
import { useAria2 } from './services/useAria2'

interface ToastState {
  show: boolean
  type: 'success' | 'error'
  message: string
}

const aria2 = useAria2()
aria2.init()

const showAddDialog = ref(false)
const downloadInput = ref('')
const toast = ref<ToastState>({
  show: false,
  type: 'success',
  message: '',
})
let toastTimer: ReturnType<typeof setTimeout> | null = null

const settingsStatusClass = computed(() => `settings-${aria2.connectionState.value}`)

function showToast(type: 'success' | 'error', message: string): void {
  if (toastTimer) {
    clearTimeout(toastTimer)
    toastTimer = null
  }
  toast.value = {
    show: true,
    type,
    message,
  }
  toastTimer = setTimeout(() => {
    toast.value.show = false
  }, 2200)
}

function openAddDialog(): void {
  showAddDialog.value = true
}

function closeAddDialog(): void {
  showAddDialog.value = false
}

async function submitDownload(): Promise<void> {
  const input = downloadInput.value
  if (!input.trim()) {
    showToast('error', '请输入至少一个下载链接。')
    return
  }

  downloadInput.value = ''
  showAddDialog.value = false

  const count = await aria2.addDownloads(input)
  if (count && count > 0) {
    showToast('success', `已提交 ${count} 个任务。`)
  } else {
    showToast('error', aria2.errorMessage.value || '任务提交失败。')
  }
}
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div>
        <h1>aria2 下载面板</h1>
        <p>多页面管理 + 全局快速下载</p>
      </div>
      <div class="topbar-actions">
        <button @click="openAddDialog">新建下载</button>
      </div>
    </header>

    <nav class="main-nav">
      <RouterLink to="/overview">概况</RouterLink>
      <RouterLink to="/tasks/all">任务</RouterLink>
      <RouterLink to="/settings" :class="['settings-entry', settingsStatusClass]">
        设置
      </RouterLink>
    </nav>

    <main class="page-wrap">
      <RouterView v-slot="{ Component, route }">
        <Transition name="route-fade" mode="out-in">
          <component :is="Component" :key="route.fullPath" />
        </Transition>
      </RouterView>
    </main>

    <Transition name="dialog-fade">
      <div v-if="showAddDialog" class="dialog-backdrop" @click.self="closeAddDialog">
        <section class="dialog">
          <div class="panel-title">
            <h2>新建下载任务</h2>
            <button class="ghost" @click="closeAddDialog">关闭</button>
          </div>

          <p class="meta">支持 HTTP/HTTPS/磁力链接，每行一个。</p>
          <textarea
            v-model="downloadInput"
            placeholder="https://example.com/file.iso&#10;magnet:?xt=urn:btih:..."
          />

          <div class="row">
            <button :disabled="aria2.isSubmitting.value" @click="submitDownload">
              {{ aria2.isSubmitting.value ? '提交中...' : '添加下载' }}
            </button>
            <button class="ghost" @click="downloadInput = ''">清空</button>
          </div>
        </section>
      </div>
    </Transition>

    <Transition name="toast-fade">
      <aside v-if="toast.show" :class="['toast', toast.type]">
        {{ toast.message }}
      </aside>
    </Transition>
  </div>
</template>
