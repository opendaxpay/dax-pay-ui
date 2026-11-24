<script lang="ts" setup>
  import type { DescItem } from '../types';

  import { computed } from 'vue';

  import { isBlankValue } from '../constants';

  defineOptions({ name: 'DescGrid' });

  /**
   * 详情字段网格(标签 + 值)
   *
   * 替代 a-descriptions 的「字段墙」: 按 1/2/3 列自适应, 标签弱化、单号等宽,
   * 字段多时也保持可扫读; 值与标签分离便于长单号换行。
   * 空值项不渲染, 过滤后没有有值项则整体不渲染。
   */
  const props = withDefaults(
    defineProps<{
      /** 列数(默认 3 列) */
      columns?: number;
      /** 字段项 */
      items: DescItem[];
    }>(),
    {
      columns: 3,
    },
  );

  /** 列数对应的网格类(静态字面量, 保证 Tailwind 可扫描生成) */
  const gridClassMap: Record<number, string> = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
  };

  /** 跨列类(静态字面量, 保证 Tailwind 可扫描生成) */
  const spanClassMap: Record<number, string> = {
    1: '',
    2: 'md:col-span-2',
    3: 'md:col-span-2 xl:col-span-3',
  };

  /** 有值的字段项(空值项不渲染) */
  const visibleItems = computed(() => props.items.filter((item) => !isBlankValue(item.value)));
</script>

<template>
  <div v-if="visibleItems.length > 0" class="grid gap-x-6 gap-y-2.5" :class="gridClassMap[columns] ?? gridClassMap[3]">
    <div
      v-for="(item, index) in visibleItems"
      :key="`${item.label}-${index}`"
      class="flex min-w-0 items-baseline gap-2 text-sm"
      :class="spanClassMap[item.span ?? 1]"
    >
      <span class="w-[84px] flex-none text-xs text-muted-foreground">{{ item.label }}</span>
      <span class="min-w-0 break-all" :class="item.mono ? 'font-mono text-xs' : 'text-sm'">
        {{ item.value }}
      </span>
    </div>
  </div>
</template>
