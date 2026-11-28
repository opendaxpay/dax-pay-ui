<script lang="ts" setup>
  defineOptions({ name: 'DetailSection' });

  /**
   * 详情分组区块(标题 + 说明 + 右侧插槽 + 内容)
   *
   * 统一各 Tab 内分组标题的字号/间距, 避免每个 Tab 各写一套标题样式。
   */
  withDefaults(
    defineProps<{
      /** 标题右侧说明(数量/口径提示) */
      hint?: string;
      /** 分组标题 */
      title: string;
    }>(),
    {
      hint: '',
    },
  );
</script>

<template>
  <div class="mt-5 first:mt-0">
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <h3 class="text-sm font-semibold text-foreground">{{ title }}</h3>
      <span v-if="hint" class="text-xs text-muted-foreground">{{ hint }}</span>
      <div v-if="$slots.extra" class="ml-auto">
        <slot name="extra"></slot>
      </div>
    </div>
    <slot></slot>
  </div>
</template>
