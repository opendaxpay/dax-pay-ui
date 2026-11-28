<script lang="ts" setup>
  import type { DescItem } from './types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { useClipboard } from '@vueuse/core';

  import { useMessage } from '../../hooks/useMessage';
  import { isBlankValue } from './utils';

  defineOptions({ name: 'DescGrid' });

  /**
   * 详情字段网格(标签 + 值)
   *
   * 替代 a-descriptions 的「字段墙」: 按 1/2/3 列自适应, 标签弱化、单号等宽,
   * 字段多时也保持可扫读; 值与标签分离便于长单号换行。
   * 空值项不渲染, 过滤后没有有值项则整体不渲染。
   * 单号/编码类字段标 copyable 后, 值右侧渲染复制入口, 避免手工选中长串。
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

  const { message } = useMessage();
  const { copy } = useClipboard();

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

  /**
   * 字段跨列数(span 优先; 旧调用方的 wide 等价整行)
   */
  function spanOf(item: DescItem): number {
    if (item.span) {
      return item.span;
    }
    return item.wide ? props.columns : 1;
  }

  /**
   * 复制字段值并轻提示
   */
  async function handleCopy(value?: string) {
    if (!value) {
      return;
    }
    await copy(value);
    message.success($t('common.copySuccess'));
  }
</script>

<template>
  <div v-if="visibleItems.length > 0" class="grid gap-x-6 gap-y-2.5" :class="gridClassMap[columns] ?? gridClassMap[3]">
    <div
      v-for="(item, index) in visibleItems"
      :key="`${item.label}-${index}`"
      class="flex min-w-0 items-baseline gap-2 text-sm"
      :class="spanClassMap[spanOf(item)] ?? ''"
    >
      <span class="w-[84px] flex-none text-xs text-muted-foreground">{{ item.label }}</span>
      <span class="min-w-0 break-all" :class="item.mono ? 'font-mono text-xs' : 'text-sm'">
        {{ item.value }}
      </span>
      <a-tooltip v-if="item.copyable" :title="$t('common.copy')">
        <a-button
          type="text"
          size="small"
          class="h-auto flex-none px-1!"
          :aria-label="$t('common.copy')"
          @click="handleCopy(item.value)"
        >
          <IconifyIcon icon="ant-design:copy-outlined" class="text-xs text-muted-foreground" />
        </a-button>
      </a-tooltip>
    </div>
  </div>
</template>
