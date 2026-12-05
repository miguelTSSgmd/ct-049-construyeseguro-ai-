<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { Check, ChevronDown } from 'lucide-vue-next';
import type { CountryCode } from '@/src/types/floorplan';

const props = defineProps<{
  modelValue: CountryCode;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: CountryCode): void;
}>();

interface CountryOption {
  code: CountryCode;
  name: string;
}

const countries: CountryOption[] = [
  { code: 'PE', name: 'Perú' },
  { code: 'CO', name: 'Colombia' },
];

const open = ref(false);
const rootRef = ref<HTMLDivElement | null>(null);

const selectedCountry = computed(
  () => countries.find((c) => c.code === props.modelValue) ?? countries[0]
);

function selectCountry(code: CountryCode) {
  emit('update:modelValue', code);
  open.value = false;
}

function handleClickOutside(e: MouseEvent) {
  if (rootRef.value && !rootRef.value.contains(e.target as Node)) {
    open.value = false;
  }
}

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    open.value = false;
  }
}

onMounted(() => {
  document.addEventListener('mousedown', handleClickOutside);
  document.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  document.removeEventListener('mousedown', handleClickOutside);
  document.removeEventListener('keydown', handleKeyDown);
});
</script>

<template>
  <div ref="rootRef" class="relative shrink-0">
    <button
      type="button"
      aria-haspopup="listbox"
      :aria-expanded="open"
      aria-label="Seleccionar país"
      @click="open = !open"
      class="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
    >
      <!-- Bandera de Perú -->
      <svg
        v-if="selectedCountry.code === 'PE'"
        viewBox="0 0 24 16"
        class="w-5 h-3.5 rounded-[2px] border border-slate-200 shrink-0"
        aria-hidden="true"
      >
        <rect x="0" y="0" width="8" height="16" fill="#D91023" />
        <rect x="8" y="0" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" y="0" width="8" height="16" fill="#D91023" />
      </svg>
      <!-- Bandera de Colombia -->
      <svg
        v-else
        viewBox="0 0 24 16"
        class="w-5 h-3.5 rounded-[2px] border border-slate-200 shrink-0"
        aria-hidden="true"
      >
        <rect x="0" y="0" width="24" height="8" fill="#FCD116" />
        <rect x="0" y="8" width="24" height="4" fill="#003893" />
        <rect x="0" y="12" width="24" height="4" fill="#CE1126" />
      </svg>

      <span>{{ selectedCountry.name }}</span>
      <ChevronDown
        class="w-3.5 h-3.5 text-slate-400 transition-transform duration-150"
        :class="open ? 'rotate-180' : ''"
      />
    </button>

    <div
      v-if="open"
      role="listbox"
      :aria-activedescendant="`country-${selectedCountry.code}`"
      class="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-50"
    >
      <button
        v-for="item in countries"
        :key="item.code"
        :id="`country-${item.code}`"
        type="button"
        role="option"
        :aria-selected="item.code === selectedCountry.code"
        @click="selectCountry(item.code)"
        :class="[
          'w-full flex items-center justify-between gap-2.5 px-3 py-2 text-xs text-left transition-colors',
          item.code === selectedCountry.code
            ? 'bg-blue-50/70 text-blue-700 font-medium'
            : 'text-slate-700 hover:bg-slate-50',
        ]"
      >
        <span class="flex items-center gap-2.5">
          <svg
            v-if="item.code === 'PE'"
            viewBox="0 0 24 16"
            class="w-5 h-3.5 rounded-[2px] border border-slate-200 shrink-0"
            aria-hidden="true"
          >
            <rect x="0" y="0" width="8" height="16" fill="#D91023" />
            <rect x="8" y="0" width="8" height="16" fill="#FFFFFF" />
            <rect x="16" y="0" width="8" height="16" fill="#D91023" />
          </svg>
          <svg
            v-else
            viewBox="0 0 24 16"
            class="w-5 h-3.5 rounded-[2px] border border-slate-200 shrink-0"
            aria-hidden="true"
          >
            <rect x="0" y="0" width="24" height="8" fill="#FCD116" />
            <rect x="0" y="8" width="24" height="4" fill="#003893" />
            <rect x="0" y="12" width="24" height="4" fill="#CE1126" />
          </svg>
          <span>{{ item.name }}</span>
        </span>
        <Check v-if="item.code === selectedCountry.code" class="w-3.5 h-3.5 text-blue-600 shrink-0" />
      </button>
    </div>
  </div>
</template>
