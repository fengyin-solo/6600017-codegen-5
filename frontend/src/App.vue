<template>
  <div class="flex h-screen">
    <!-- Sidebar -->
    <div class="w-72 bg-gray-900 p-4 flex flex-col gap-4 overflow-y-auto">
      <h1 class="text-xl font-bold text-blue-400">天文星图渲染器</h1>

      <!-- Search -->
      <div>
        <input v-model="store.searchQuery" placeholder="搜索天体..." class="w-full bg-gray-800 rounded px-3 py-2 text-sm" />
        <div v-if="store.filteredStars.length" class="mt-1">
          <div v-for="s in store.filteredStars" :key="s.name"
            @click="store.selectedStar = s"
            class="bg-gray-800 p-2 rounded mt-1 cursor-pointer hover:bg-gray-700 text-sm">
            {{ s.name }} <span class="text-gray-400">mag {{ s.mag }}</span>
          </div>
        </div>
      </div>

      <!-- Time Travel -->
      <div>
        <label class="text-gray-400 text-xs">时间旅行</label>
        <input type="datetime-local" v-model="dateStr" @input="updateDate"
          class="w-full bg-gray-800 rounded px-3 py-2 text-sm" />
      </div>

      <!-- Location -->
      <div>
        <label class="text-gray-400 text-xs">纬度: {{ store.latitude.toFixed(1) }}°</label>
        <input type="range" v-model.number="store.latitude" min="-90" max="90" step="0.1" class="w-full" />
      </div>

      <!-- Zoom -->
      <div>
        <label class="text-gray-400 text-xs">缩放: {{ store.zoom.toFixed(1) }}x</label>
        <input type="range" v-model.number="store.zoom" min="0.3" max="3" step="0.1" class="w-full" />
      </div>

      <!-- Toggles -->
      <div class="flex flex-col gap-2">
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" v-model="store.showLabels" /> 星名标签
        </label>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" v-model="store.showConstLines" /> 星座连线
        </label>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" v-model="store.showGrid" /> 坐标网格
        </label>
      </div>

      <!-- Star Info -->
      <div v-if="store.selectedStar" class="bg-gray-800 rounded-xl p-3">
        <h3 class="text-amber-400 font-bold">{{ store.selectedStar.name }}</h3>
        <div class="text-xs text-gray-300 mt-2 space-y-1">
          <p>赤经: {{ store.selectedStar.ra.toFixed(2) }}h</p>
          <p>赤纬: {{ store.selectedStar.dec.toFixed(2) }}°</p>
          <p>视星等: {{ store.selectedStar.mag }}</p>
          <p>光谱型: {{ store.selectedStar.spectral }}</p>
        </div>
      </div>

      <!-- Constellation list -->
      <div class="text-xs">
        <h4 class="text-gray-400 mb-1">可见星座</h4>
        <div v-for="c in store.CONSTELLATIONS" :key="c.name" class="py-1 text-gray-300">
          {{ c.nameCn }} <span class="text-gray-500">({{ c.name }})</span>
        </div>
      </div>

      <!-- Observation Plan -->
      <div class="border-t border-gray-700 pt-3">
        <button @click="store.generateObservationPlan"
          class="w-full bg-indigo-600 hover:bg-indigo-500 text-white text-sm py-2 px-3 rounded-lg font-medium transition">
          生成观测计划
        </button>

        <div v-if="store.observationPlan" class="mt-3 space-y-2">
          <div class="flex items-center justify-between text-xs text-gray-400">
            <span>{{ formatDate(store.observationPlan.anchorDate) }} · 纬度 {{ store.observationPlan.latitude.toFixed(1) }}°</span>
            <span>{{ store.observationPlan.targets.length }} 个目标</span>
          </div>

          <div class="relative ml-2 border-l-2 border-indigo-600 pl-3 space-y-2">
            <div v-for="(target, idx) in store.observationPlan.targets" :key="target.star.name"
              class="relative cursor-pointer rounded-lg p-2 transition"
              :class="store.selectedStar?.name === target.star.name ? 'bg-indigo-900/60 ring-1 ring-indigo-400' : 'bg-gray-800/50 hover:bg-gray-700/50'"
              @click="selectAndJump(target)">
              <div class="absolute -left-[17px] top-2.5 w-3 h-3 rounded-full border-2"
                :class="idx === 0 ? 'bg-indigo-400 border-indigo-400' : 'bg-gray-900 border-indigo-600'" />
              <div class="flex items-center justify-between">
                <span class="text-sm font-medium text-white">{{ target.star.name }}</span>
                <span class="text-xs text-gray-400">mag {{ target.star.mag }}</span>
              </div>
              <div v-if="target.constellationCn" class="text-xs text-indigo-300 mt-0.5">
                {{ target.constellationCn }}
              </div>
              <div class="text-xs text-gray-400 mt-1 flex gap-3">
                <span>升起 {{ formatTimestamp(target.riseTime) }}</span>
              </div>
              <div class="text-xs text-gray-400 flex gap-3">
                <span>中天 {{ formatTimestamp(target.transitTime) }}</span>
              </div>
              <div class="text-xs text-gray-400 flex gap-3">
                <span>落下 {{ formatTimestamp(target.setTime) }}</span>
              </div>
              <div class="mt-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                <div class="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full"
                  :style="{ width: Math.min(100, target.maxAlt / 90 * 100) + '%' }" />
              </div>
              <div class="text-xs text-gray-500 mt-0.5">最高 {{ target.maxAlt.toFixed(0) }}°</div>
            </div>
          </div>
        </div>
      </div>

      <div class="text-xs text-gray-500 mt-auto">
        LST: {{ store.localSiderealTime.toFixed(2) }}h
      </div>
    </div>

    <!-- Sky Canvas -->
    <div class="flex-1 relative">
      <StarCanvas />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useSkyStore } from './store/sky'
import StarCanvas from './components/StarCanvas.vue'
import type { ObservationTarget } from './types'

const store = useSkyStore()
const dateStr = ref(toDatetimeLocal(new Date()))

function toDatetimeLocal(d: Date): string {
  const tz = d.getTimezoneOffset() * 60 * 1000
  return new Date(d.getTime() - tz).toISOString().slice(0, 16)
}

function fromDatetimeLocal(s: string): Date {
  return new Date(s)
}

function updateDate() {
  store.viewDate = fromDatetimeLocal(dateStr.value)
}

watch(
  () => store.viewDate,
  (d) => {
    const expected = toDatetimeLocal(d)
    if (dateStr.value !== expected) {
      dateStr.value = expected
    }
  }
)

function formatTimestamp(ts: number): string {
  if (ts < 0) return '--:--'
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function selectAndJump(target: ObservationTarget) {
  store.selectedStar = target.star
  if (target.transitTime > 0) {
    store.jumpToObservation(target.transitTime)
  }
}
</script>
