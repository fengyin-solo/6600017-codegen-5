<template>
  <div class="flex h-screen">
    <!-- Sidebar -->
    <div class="w-80 bg-gray-900 p-4 flex flex-col gap-4 overflow-y-auto">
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

      <hr class="border-gray-700" />

      <!-- Observation Plan Generator -->
      <div class="bg-gradient-to-br from-indigo-950/50 to-gray-800/50 rounded-xl p-4 border border-indigo-800/40">
        <div class="flex items-center gap-2 mb-3">
          <span class="text-2xl">🌌</span>
          <h2 class="text-lg font-bold text-indigo-300">观测计划生成</h2>
        </div>

        <div class="space-y-3">
          <div>
            <label class="text-gray-400 text-xs flex justify-between">
              <span>观测时长</span>
              <span class="text-indigo-300">{{ store.planDurationHours }} 小时</span>
            </label>
            <input type="range" v-model.number="store.planDurationHours" min="1" max="8" step="0.5" class="w-full" />
          </div>

          <div>
            <label class="text-gray-400 text-xs flex justify-between">
              <span>最低仰角</span>
              <span class="text-indigo-300">{{ store.planMinAltitude }}°</span>
            </label>
            <input type="range" v-model.number="store.planMinAltitude" min="5" max="45" step="1" class="w-full" />
          </div>

          <div>
            <label class="text-gray-400 text-xs flex justify-between">
              <span>最暗星等</span>
              <span class="text-indigo-300">{{ store.planMaxMagnitude.toFixed(1) }}m</span>
            </label>
            <input type="range" v-model.number="store.planMaxMagnitude" min="1" max="6" step="0.1" class="w-full" />
          </div>

          <button
            @click="generatePlan"
            class="w-full mt-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-semibold py-2.5 px-4 rounded-lg transition-all duration-200 shadow-lg shadow-indigo-900/50 active:scale-[0.98]">
            🔭 自动生成观测计划
          </button>
        </div>

        <!-- Plan Summary -->
        <div v-if="store.observationPlan" class="mt-4 space-y-3">
          <div class="bg-gray-800/80 rounded-lg p-3 border border-indigo-700/30">
            <h4 class="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">计划概览</h4>
            <div class="grid grid-cols-2 gap-2 text-sm">
              <div class="bg-gray-900/60 rounded p-2">
                <div class="text-xs text-gray-500">总目标数</div>
                <div class="text-lg font-bold text-blue-300">{{ store.observationPlan.summary.totalTargets }}</div>
              </div>
              <div class="bg-gray-900/60 rounded p-2">
                <div class="text-xs text-gray-500">可见目标</div>
                <div class="text-lg font-bold text-emerald-300">{{ store.observationPlan.summary.visibleTargets }}</div>
              </div>
              <div class="bg-gray-900/60 rounded p-2 col-span-2">
                <div class="text-xs text-gray-500">观测时段</div>
                <div class="text-sm font-bold text-amber-300">{{ store.observationPlan.summary.bestWindow }}</div>
              </div>
            </div>
            <p class="mt-2 text-xs text-gray-400 leading-relaxed">
              💡 {{ store.observationPlan.summary.recommendation }}
            </p>
          </div>

          <!-- Schedule List -->
          <div class="space-y-2 max-h-96 overflow-y-auto pr-1">
            <h4 class="text-xs font-semibold text-gray-400 uppercase tracking-wider sticky top-0 bg-gradient-to-r from-indigo-950/90 to-gray-800/90 backdrop-blur py-1">
              观测时间表（点击跳转）
            </h4>
            <div
              v-for="item in store.observationPlan.schedule"
              :key="item.index"
              @click="focusTarget(item)"
              class="bg-gray-800/80 hover:bg-gray-700/80 rounded-lg p-3 cursor-pointer transition-all duration-200 border border-transparent hover:border-indigo-500/50 group">
              <div class="flex items-start justify-between mb-1">
                <div class="flex items-center gap-2">
                  <span class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-indigo-600/80 text-white text-xs font-bold">
                    {{ item.index + 1 }}
                  </span>
                  <div>
                    <div class="font-semibold text-sm text-white group-hover:text-indigo-200">
                      {{ item.target.type === 'constellation' ? (item.target.nameCn || item.target.name) : item.target.name }}
                      <span v-if="item.target.type === 'constellation'" class="text-xs text-gray-500 ml-1">{{ item.target.name }}</span>
                    </div>
                    <div class="text-xs text-gray-400">
                      <span v-if="item.target.type === 'star'" class="mr-2">⭐ mag {{ item.target.mag }}</span>
                      <span v-else class="mr-2">✨ 星座</span>
                      <span>中天 {{ item.target.transitAlt.toFixed(0) }}°</span>
                    </div>
                  </div>
                </div>
                <div class="text-right">
                  <div class="text-xs text-gray-400">{{ item.durationStr }}</div>
                  <div class="text-xs text-amber-400 font-mono">{{ item.startTimeStr }}-{{ item.endTimeStr }}</div>
                </div>
              </div>
              <div class="flex items-center gap-3 mt-2 text-xs text-gray-400 pl-8">
                <span>📍 {{ item.azStart }} {{ item.altStart }}°</span>
                <span :class="item.target.score >= 70 ? 'text-emerald-400' : item.target.score >= 40 ? 'text-amber-400' : 'text-gray-500'">
                  评分 {{ item.target.score.toFixed(0) }}
                </span>
              </div>
              <div v-if="item.tips.length" class="mt-2 pl-8 space-y-0.5">
                <div v-for="(tip, i) in item.tips" :key="i" class="text-xs text-indigo-300/80 flex items-start gap-1">
                  <span>·</span><span>{{ tip }}</span>
                </div>
              </div>
            </div>
            <div v-if="store.observationPlan.schedule.length === 0" class="text-center py-6 text-gray-500 text-sm">
              当前条件下无合适观测目标
            </div>
          </div>

          <!-- Target Rankings -->
          <details class="text-xs">
            <summary class="cursor-pointer text-gray-400 hover:text-gray-300 py-1 select-none">
              查看全部候选目标评分
            </summary>
            <div class="mt-2 space-y-1 max-h-40 overflow-y-auto">
              <div
                v-for="t in store.observationPlan.targets.slice(0, 15)"
                :key="t.id"
                class="flex items-center justify-between bg-gray-900/60 rounded px-2 py-1.5">
                <div>
                  <span class="text-gray-300">{{ t.type === 'constellation' ? (t.nameCn || t.name) : t.name }}</span>
                  <span class="text-gray-600 ml-1">{{ t.type === 'star' ? '星' : '座' }}</span>
                </div>
                <div class="flex items-center gap-2">
                  <div class="w-16 h-1.5 bg-gray-700 rounded-full overflow-hidden">
                    <div
                      class="h-full rounded-full transition-all"
                      :class="t.score >= 70 ? 'bg-emerald-500' : t.score >= 40 ? 'bg-amber-500' : 'bg-gray-500'"
                      :style="{ width: t.score + '%' }" />
                  </div>
                  <span class="text-gray-500 w-7 text-right">{{ t.score.toFixed(0) }}</span>
                </div>
              </div>
            </div>
          </details>
        </div>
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
import { ref } from 'vue'
import { useSkyStore } from './store/sky'
import StarCanvas from './components/StarCanvas.vue'
import type { ObservationScheduleItem } from './types'

const store = useSkyStore()
const dateStr = ref(new Date().toISOString().slice(0, 16))
function updateDate() { store.viewDate = new Date(dateStr.value) }

function generatePlan() {
  store.generateObservationPlan()
}

function focusTarget(item: ObservationScheduleItem) {
  store.focusScheduleTarget(item)
  const pad = (n: number) => n.toString().padStart(2, '0')
  const d = item.startTime
  dateStr.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>
