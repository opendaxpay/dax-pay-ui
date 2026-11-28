<script lang="ts" setup>
  import type { DescItem } from './types';

  import { computed, useSlots } from 'vue';

  import DescGrid from './DescGrid.vue';
  import { isBlankValue } from './utils';

  defineOptions({ name: 'DetailSection' });

  /**
   * 详情分组区块(标题 + 说明 + 右侧插槽 + 内容)
   *
   * 统一各 Tab 内分组标题的字号/间距, 避免每个 Tab 各写一套标题样式;
   * 传 fields 时内置字段网格(响应式 1/2/3 列), 传默认插槽时渲染自定义内容;
   * 两者都没有可见内容时整组不渲染。
   */
  const props = withDefaults(
    defineProps<{
      /** 网格列数(默认 3 列) */
      columns?: number;
      /** 字段网格(与默认插槽二选一) */
      fields?: DescItem[];
      /** 标题右侧说明(数量/口径提示) */
      hint?: string;
      /** 分组标题(不传则只渲染内容) */
      title?: string;
    }>(),
    {
      columns: 3,
      fields: () => [],
      hint: '',
      title: '',
    },
  );

  const slots = useSlots();

  /** 有值的字段项(空值项不渲染) */
  const visibleFields = computed(() => props.fields.filter((field) => !isBlankValue(field.value)));

  /** 有自定义内容或有可见字段才渲染 */
  const visible = computed(() => !!slots.default || visibleFields.value.length > 0);

  /** 标题行(标题/说明/右侧操作任一存在时渲染) */
  const hasHeader = computed(() => !!props.title || !!props.hint || !!slots.extra || !!slots.actions);
</script>

<template>
  <section v-if="visible" class="mt-5 first:mt-0">
    <div v-if="hasHeader" class="mb-3 flex flex-wrap items-center gap-2">
      <h3 v-if="title" class="text-sm font-semibold text-foreground">{{ title }}</h3>
      <span v-if="hint" class="text-xs text-muted-foreground">{{ hint }}</span>
      <div v-if="slots.extra || slots.actions" class="ml-auto flex flex-none items-center gap-2">
        <slot name="extra"></slot>
        <slot name="actions"></slot>
      </div>
    </div>
    <DescGrid v-if="visibleFields.length > 0" :columns="columns" :items="visibleFields" />
    <slot></slot>
  </section>
</template>
