<script lang="ts" setup>
  import type { RailRow } from '../types';

  import { computed } from 'vue';

  import { isBlankValue } from '../constants';

  defineOptions({ name: 'DetailRailGroup' });

  /**
   * 左栏分组(标题 + 键值行; 同一张卡内多个分组以细线分隔)
   *
   * 行样式与原型 .kv 一致: 标签在左、值右对齐; 等宽长编号(超过 24 字符)改为标签在上、值在下各占一行, 不硬折行;
   * 空值行不渲染, 整组没有有值行则整组不渲染(首个可见分组不带顶部分隔线与内边距)。
   */
  const props = defineProps<{
    /** 键值行 */
    rows: RailRow[];
    /** 分组标题 */
    title: string;
  }>();

  const emit = defineEmits<{
    /** 点击可点击的行 */
    select: [row: RailRow];
  }>();

  /** 等宽值的上下两行判定长度(超过则标签与值各占一行) */
  const STACK_LENGTH = 24;

  /** 有值的行(空值行不渲染) */
  const visibleRows = computed(() => props.rows.filter((row) => !isBlankValue(row.value)));

  /** 行容器样式(静态字面量, 保证 Tailwind 可扫描生成) */
  const rowClassMap: Record<'normal' | 'stacked', string> = {
    normal: 'flex items-baseline justify-between gap-2',
    stacked: 'block',
  };

  /** 值样式(静态字面量, 保证 Tailwind 可扫描生成) */
  const valueClassMap: Record<'danger' | 'mono' | 'normal' | 'stacked' | 'strong', string> = {
    danger: 'min-w-0 text-right font-mono text-[13px] text-red-600 dark:text-red-400',
    mono: 'min-w-0 text-right font-mono text-[13px] text-foreground',
    normal: 'min-w-0 text-right text-[13px] text-foreground',
    stacked: 'mt-0.5 block break-all text-left font-mono text-xs leading-5 text-foreground',
    strong: 'min-w-0 text-right font-mono text-sm font-semibold text-foreground',
  };

  /** 可点击值(链接按钮)样式(静态字面量, 保证 Tailwind 可扫描生成) */
  const linkClassMap: Record<'normal' | 'stacked', string> = {
    normal: 'h-auto p-0! font-mono text-[13px]',
    stacked: 'mt-0.5 block h-auto break-all p-0! text-left font-mono text-xs leading-5',
  };

  /**
   * 是否上下两行展示(等宽且超过判定长度)
   */
  function isStacked(row: RailRow): boolean {
    return !!row.mono && (row.value ?? '').length > STACK_LENGTH;
  }

  /**
   * 值样式
   */
  function valueClass(row: RailRow): string {
    if (isStacked(row)) {
      return valueClassMap.stacked;
    }
    if (row.danger) {
      return valueClassMap.danger;
    }
    if (row.strong) {
      return valueClassMap.strong;
    }
    return row.mono ? valueClassMap.mono : valueClassMap.normal;
  }
</script>

<template>
  <div
    v-if="visibleRows.length > 0"
    class="border-t border-gray-100 pb-3.5 pt-3.5 first:border-t-0 first:pt-0 dark:border-gray-500/30"
  >
    <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">{{ title }}</h3>
    <div
      v-for="row in visibleRows"
      :key="row.key"
      class="text-xs leading-6"
      :class="isStacked(row) ? rowClassMap.stacked : rowClassMap.normal"
    >
      <span class="flex-none text-muted-foreground">{{ row.label }}</span>
      <a-button
        v-if="row.link"
        type="link"
        size="small"
        :class="isStacked(row) ? linkClassMap.stacked : linkClassMap.normal"
        @click="emit('select', row)"
      >
        {{ row.value }}
      </a-button>
      <span v-else :class="valueClass(row)">
        {{ row.value }}
        <span v-if="row.note" class="ml-1.5 text-xs font-normal text-muted-foreground">{{ row.note }}</span>
      </span>
    </div>
    <slot></slot>
  </div>
</template>
