<script setup lang="ts">
import { computed } from 'vue'
import { useAria2 } from '../services/useAria2'

const aria2 = useAria2()

const endpoint = computed({
  get: () => aria2.rpcConfig.endpoint,
  set: (value: string) => aria2.setEndpoint(value),
})

const secret = computed({
  get: () => aria2.rpcConfig.secret,
  set: (value: string) => aria2.setSecret(value),
})

const autoRefresh = computed({
  get: () => aria2.uiConfig.autoRefresh,
  set: (value: boolean) => aria2.setAutoRefresh(value),
})

const refreshInterval = computed({
  get: () => aria2.uiConfig.refreshInterval,
  set: (value: number) => aria2.setRefreshInterval(value),
})
</script>

<template>
  <div class="view-page">
    <section class="panel">
      <div class="panel-title">
        <h2>RPC 设置</h2>
      </div>

      <div class="grid two">
        <label>
          <span>RPC 地址</span>
          <input v-model.trim="endpoint" placeholder="http://192.168.1.6:6800/jsonrpc" />
        </label>

        <label>
          <span>密钥 Token</span>
          <input v-model.trim="secret" placeholder="P3TERX" type="password" />
        </label>
      </div>

      <div class="row">
        <label class="check">
          <input v-model="autoRefresh" type="checkbox" />
          自动刷新
        </label>

        <label class="inline">
          刷新间隔(ms)
          <input v-model.number="refreshInterval" min="1000" step="500" type="number" />
        </label>
      </div>

      <div class="panel status-panel">
        <p class="meta">连接状态：{{ aria2.connectionText.value }}</p>
        <p class="meta">aria2 版本：{{ aria2.serverVersion.value }}</p>
      </div>

      <div class="row">
        <button :disabled="aria2.isRefreshing.value" @click="aria2.refreshTasks({ indicateConnecting: true })">
          {{ aria2.isRefreshing.value ? '检测中...' : '检测连接' }}
        </button>
      </div>

      <p class="meta">设置会自动保存到浏览器本地。</p>
      <p v-if="aria2.errorMessage.value" class="error">{{ aria2.errorMessage.value }}</p>
    </section>
  </div>
</template>
