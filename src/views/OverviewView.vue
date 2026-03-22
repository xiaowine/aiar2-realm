<script setup lang="ts">
import { RouterLink } from 'vue-router'
import SpeedChart from '../components/SpeedChart.vue'
import { useAria2 } from '../services/useAria2'

const aria2 = useAria2()
</script>

<template>
  <div class="view-page">
    <section class="grid three">
      <RouterLink class="panel summary-card" to="/tasks/active">
        <h3>进行中</h3>
        <p>{{ aria2.activeTasks.value.length }}</p>
      </RouterLink>
      <RouterLink class="panel summary-card" to="/tasks/waiting">
        <h3>等待中</h3>
        <p>{{ aria2.waitingTasks.value.length }}</p>
      </RouterLink>
      <RouterLink class="panel summary-card" to="/tasks/stopped">
        <h3>已结束</h3>
        <p>{{ aria2.stoppedTasks.value.length }}</p>
      </RouterLink>
    </section>

    <section class="panel">
      <div class="panel-title">
        <h2>实时网速图</h2>
        <button :disabled="aria2.isRefreshing.value" @click="aria2.refreshTasks({ indicateConnecting: true })">
          {{ aria2.isRefreshing.value ? '刷新中...' : '立即刷新' }}
        </button>
      </div>
      <p class="meta">
        自动刷新间隔：{{ aria2.uiConfig.refreshInterval }}ms（网速图与自动刷新同步）
      </p>
      <p class="meta">
        当前速度：下载 {{ aria2.formatSpeed(aria2.currentDownloadSpeed.value) }} / 上传
        {{ aria2.formatSpeed(aria2.currentUploadSpeed.value) }}
      </p>
      <div class="speed-legend">
        <span><i class="dot download"></i>下载</span>
        <span><i class="dot upload"></i>上传</span>
      </div>
      <SpeedChart :samples="aria2.speedSamples.value" />
      <p v-if="aria2.errorMessage.value" class="error">{{ aria2.errorMessage.value }}</p>
    </section>

    <section class="panel">
      <div class="panel-title">
        <h2>进行中任务（前 5）</h2>
        <RouterLink class="text-link" to="/tasks/active">查看全部</RouterLink>
      </div>

      <ul v-if="aria2.activeTasks.value.length > 0" class="task-list">
        <li v-for="task in aria2.activeTasks.value.slice(0, 5)" :key="task.gid" class="task">
          <div class="task-head">
            <strong>{{ aria2.taskName(task) }}</strong>
            <span>{{ aria2.percent(task).toFixed(1) }}%</span>
          </div>
          <div class="progress">
            <div class="bar" :style="{ width: `${aria2.percent(task)}%` }"></div>
          </div>
          <p class="task-meta">
            {{ aria2.formatBytes(aria2.parseNumber(task.completedLength)) }} /
            {{ aria2.formatBytes(aria2.parseNumber(task.totalLength)) }} |
            {{ aria2.formatSpeed(task.downloadSpeed) }}
          </p>
        </li>
      </ul>
      <p v-else class="empty">暂无进行中任务。</p>
    </section>
  </div>
</template>
