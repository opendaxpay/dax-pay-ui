<script lang="ts" setup>
  import { computed, useSlots } from 'vue';

  defineOptions({ name: 'DetailSection' });

  /**
   * 详情分组区块(标题 + 说明 + 右侧插槽 + 内容)
   *
   * 统一各 Tab 内分组标题的字号/间距, 避免每个 Tab 各写一套标题样式;
   * 页签内只有单一分组时可不传标题(标题与页签名重复), 仅保留数量提示。
   */
  const props = withDefaults(
    defineProps<{
      /** 标题右侧说明(数量/口径提示) */
      hint?: string;
      /** 分组标题(单分组页签可省略, 避免与页签名重复) */
      title?: string;
    }>(),
    {
      hint: '',
      title: '',
    },
  );

  const slots = useSlots();

  /** 标题行(标题/说明/右侧插槽任一存在时渲染) */
  const hasHeader = computed(() => !!props.title || !!props.hint || !!slots.extra || !!slots.actions);
</script>

<template>
  <div class="mt-5 first:mt-0">
    <div v-if="hasHeader" class="mb-3 flex flex-wrap items-center gap-2">
      <h3 v-if="title" class="text-sm font-semibold text-foreground">{{ title }}</h3>
      <span v-if="hint" class="text-xs text-muted-foreground">{{ hint }}</span>
      <div v-if="slots.extra || slots.actions" class="ml-auto flex flex-none items-center gap-2">
        <slot name="extra"></slot>
        <slot name="actions"></slot>
      </div>
    </div>
    <slot></slot>
  </div>
</template>
