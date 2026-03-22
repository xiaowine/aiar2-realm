<script setup lang="ts">
import { computed } from 'vue'
import type { SpeedSample } from '../types/aria2'

const props = defineProps<{
  samples: SpeedSample[]
}>()

const width = 900
const height = 260
const paddingX = 36
const paddingY = 20
const innerWidth = width - paddingX * 2
const innerHeight = height - paddingY * 2
const defaultPoints = 30

const chartSamples = computed<SpeedSample[]>(() => {
  if (props.samples.length >= 2) return props.samples
  return Array.from({ length: defaultPoints }, () => ({
    time: '',
    download: 0,
    upload: 0,
  }))
})

const hasSpeed = computed(() =>
  chartSamples.value.some((sample) => sample.download > 0 || sample.upload > 0),
)

const latestSample = computed(() => {
  if (props.samples.length > 0) {
    return props.samples[props.samples.length - 1]
  }
  return {
    time: '',
    download: 0,
    upload: 0,
  }
})

const maxY = computed(() => {
  const peak = chartSamples.value.reduce((max, item) => {
    return Math.max(max, item.download, item.upload)
  }, 0)
  return peak > 0 ? peak : 1
})

const gridLines = computed(() => 4)

function mapX(index: number, total: number): number {
  if (total <= 1) return paddingX
  return paddingX + (index / (total - 1)) * innerWidth
}

function mapY(value: number): number {
  return paddingY + innerHeight - (value / maxY.value) * innerHeight
}

function linePoints(kind: 'download' | 'upload'): string {
  const total = chartSamples.value.length
  return chartSamples.value
    .map((sample, index) => {
      const x = mapX(index, total)
      const y = mapY(sample[kind])
      return `${x},${y}`
    })
    .join(' ')
}

function formatSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 B/s'
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s']
  let value = bytesPerSec
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[index]}`
}
</script>

<template>
  <div class="speed-chart">
    <div class="speed-overlay">
      <span class="speed-chip download">下载 {{ formatSpeed(latestSample.download) }}</span>
      <span class="speed-chip upload">上传 {{ formatSpeed(latestSample.upload) }}</span>
    </div>
    <svg :viewBox="`0 0 ${width} ${height}`" role="img" aria-label="实时网速图">
      <g>
        <line
          v-for="index in gridLines"
          :key="index"
          class="speed-grid"
          :x1="paddingX"
          :x2="width - paddingX"
          :y1="paddingY + (innerHeight / gridLines) * (index - 1)"
          :y2="paddingY + (innerHeight / gridLines) * (index - 1)"
        />
      </g>
      <polyline
        class="speed-line-download"
        :class="{ 'speed-line-idle': !hasSpeed }"
        :points="linePoints('download')"
      />
      <polyline
        class="speed-line-upload"
        :class="{ 'speed-line-idle': !hasSpeed }"
        :points="linePoints('upload')"
      />
    </svg>
  </div>
</template>
