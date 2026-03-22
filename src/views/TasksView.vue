<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAria2 } from '../services/useAria2'
import type { Aria2Task, TaskRouteStatus } from '../types/aria2'

type SortField = 'default' | 'name' | 'size' | 'progress' | 'speed'
type SortDirection = 'asc' | 'desc'

const route = useRoute()
const aria2 = useAria2()

const page = ref(1)
const pageSize = 10
const sortField = ref<SortField>('default')
const sortDirection = ref<SortDirection>('desc')

const status = computed<TaskRouteStatus>(() => {
  const raw = route.params.status
  if (raw === 'all' || raw === 'waiting' || raw === 'stopped') return raw
  return 'active'
})

const title = computed(() => {
  if (status.value === 'all') return '全部任务'
  if (status.value === 'waiting') return '等待中任务'
  if (status.value === 'stopped') return '已结束任务'
  return '进行中任务'
})

const currentTasks = computed<Aria2Task[]>(() => {
  if (status.value === 'all') {
    return [...aria2.activeTasks.value, ...aria2.waitingTasks.value, ...aria2.stoppedTasks.value]
  }
  if (status.value === 'waiting') return aria2.waitingTasks.value
  if (status.value === 'stopped') return aria2.stoppedTasks.value
  return aria2.activeTasks.value
})

function compareValue(task: Aria2Task, field: SortField): string | number {
  if (field === 'name') return aria2.taskName(task).toLowerCase()
  if (field === 'size') return aria2.parseNumber(task.totalLength)
  if (field === 'progress') return aria2.percent(task)
  if (field === 'speed') return aria2.parseNumber(task.downloadSpeed)
  return 0
}

const sortedTasks = computed(() => {
  const list = [...currentTasks.value]
  if (sortField.value === 'default') return list

  return list.sort((a, b) => {
    const left = compareValue(a, sortField.value)
    const right = compareValue(b, sortField.value)

    if (typeof left === 'string' && typeof right === 'string') {
      const compare = left.localeCompare(right, 'zh-Hans-CN')
      return sortDirection.value === 'asc' ? compare : -compare
    }

    const compare = Number(left) - Number(right)
    return sortDirection.value === 'asc' ? compare : -compare
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(sortedTasks.value.length / pageSize)))

const pagedTasks = computed(() => {
  const start = (page.value - 1) * pageSize
  const end = start + pageSize
  return sortedTasks.value.slice(start, end)
})

watch([status, sortField, sortDirection], () => {
  page.value = 1
})

watch(totalPages, (newTotal) => {
  if (page.value > newTotal) page.value = newTotal
})

function prevPage(): void {
  if (page.value > 1) page.value -= 1
}

function nextPage(): void {
  if (page.value < totalPages.value) page.value += 1
}

function toggleDirection(): void {
  sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc'
}

function isActive(task: Aria2Task): boolean {
  return task.status === 'active'
}

function showProgress(task: Aria2Task): boolean {
  return task.status === 'active' || task.status === 'paused'
}

function isWaiting(task: Aria2Task): boolean {
  return task.status === 'waiting' || task.status === 'paused'
}

function statusText(task: Aria2Task): string {
  if (task.status === 'active') return '进行中'
  if (task.status === 'waiting') return '等待中'
  if (task.status === 'paused') return '已暂停'
  if (task.status === 'complete') return '已完成'
  if (task.status === 'error') return '失败'
  if (task.status === 'removed') return '已移除'
  return task.status
}

async function doPause(gid: string): Promise<void> {
  await aria2.pauseTask(gid)
}

async function doResume(gid: string): Promise<void> {
  await aria2.resumeTask(gid)
}

async function doRemove(task: Aria2Task): Promise<void> {
  await aria2.removeTask(task)
}
</script>

<template>
  <div class="view-page">
    <section class="panel">
      <div class="panel-title">
        <h2>任务列表</h2>
        <button :disabled="aria2.isRefreshing.value" @click="aria2.refreshTasks({ indicateConnecting: true })">
          {{ aria2.isRefreshing.value ? '刷新中...' : '刷新' }}
        </button>
      </div>

      <div class="sub-nav">
        <RouterLink to="/tasks/all">全部</RouterLink>
        <RouterLink to="/tasks/active">进行中</RouterLink>
        <RouterLink to="/tasks/waiting">等待中</RouterLink>
        <RouterLink to="/tasks/stopped">已结束</RouterLink>
      </div>
    </section>

    <section class="panel">
      <div class="panel-title">
        <h2>{{ title }}</h2>
        <button
          v-if="(status === 'stopped' || status === 'all') && aria2.stoppedTasks.value.length > 0"
          class="danger"
          @click="aria2.clearStopped()"
        >
          清空已结束记录
        </button>
      </div>

      <div class="row sort-toolbar">
        <label class="inline">
          排序字段
          <select v-model="sortField">
            <option value="default">默认顺序</option>
            <option value="name">文件名</option>
            <option value="size">总大小</option>
            <option value="progress">完成进度</option>
            <option value="speed">下载速度</option>
          </select>
        </label>
        <button class="ghost" @click="toggleDirection">
          {{ sortDirection === 'asc' ? '升序' : '降序' }}
        </button>
      </div>

      <TransitionGroup v-if="pagedTasks.length > 0" name="task-item" tag="ul" class="task-list task-list-spaced">
        <li v-for="task in pagedTasks" :key="task.gid" class="task">
          <div class="task-head">
            <strong>{{ aria2.taskName(task) }}</strong>
            <span :class="['status', task.status]">{{ statusText(task) }}</span>
          </div>

          <div v-if="showProgress(task)" class="progress">
            <div class="bar" :style="{ width: `${aria2.percent(task)}%` }"></div>
          </div>

          <p class="task-meta">
            {{ aria2.formatBytes(aria2.parseNumber(task.completedLength)) }} /
            {{ aria2.formatBytes(aria2.parseNumber(task.totalLength)) }}
            <span v-if="isActive(task)"> | {{ aria2.formatSpeed(task.downloadSpeed) }}</span>
            <span v-if="task.errorMessage"> | {{ task.errorMessage }}</span>
          </p>

          <div class="row">
            <button v-if="isActive(task)" @click="doPause(task.gid)">暂停</button>
            <button v-if="isWaiting(task)" @click="doResume(task.gid)">开始</button>
            <button class="danger" @click="doRemove(task)">删除</button>
          </div>
        </li>
      </TransitionGroup>
      <p v-else class="empty">当前分类暂无任务。</p>

      <div class="pagination">
        <button :disabled="page <= 1" @click="prevPage">上一页</button>
        <span>第 {{ page }} 页 / 共 {{ totalPages }} 页</span>
        <button :disabled="page >= totalPages" @click="nextPage">下一页</button>
      </div>

      <p v-if="aria2.errorMessage.value" class="error">{{ aria2.errorMessage.value }}</p>
    </section>
  </div>
</template>
