<script lang="ts" setup>
  import type { DetailField } from '../types';

  import { computed, useSlots } from 'vue';

  defineOptions({ name: 'DetailSection' });

  /**
   * 页签内分组: 标题 + 数量提示 + 字段网格(传 fields)或自定义内容(默认插槽)
   *
   * 字段网格自动过滤空值; 仅传 fields 且过滤后无项时整个分组不渲染。
   */
  const props = defineProps<{
    /** 字段网格(与默认插槽二选一) */
    fields?: DetailField[];
    /** 标题旁的数量提示(如「2 条」) */
    hint?: string;
    /** 分组标题(不传则不渲染标题行) */
    title?: string;
  }>();

  const slots = useSlots();

  // 空值字段不渲染
  const visibleFields = computed(() => (props.fields ?? []).filter((field) => field.value));

  // 传了自定义内容或有可见字段才渲染
  const visible = computed(() => !!slots.default || visibleFields.value.length > 0);

  // 标题与数量提示都为空时不占标题行
  const hasHeader = computed(() => !!props.title || !!props.hint);
</script>

<template>
  <section v-if="visible">
    <div v-if="hasHeader || $slots.actions" class="mb-3 flex items-center gap-2">
      <span v-if="title" class="text-sm font-semibold leading-5">{{ title }}</span>
      <span v-if="hint" class="text-xs text-muted-foreground">{{ hint }}</span>
      <div v-if="$slots.actions" class="ml-auto flex flex-none items-center gap-2">
        <slot name="actions"></slot>
      </div>
    </div>
    <div v-if="visibleFields.length > 0" class="grid grid-cols-3 gap-x-8 gap-y-2.5">
      <div
        v-for="field in visibleFields"
        :key="field.label"
        class="flex min-w-0 items-baseline gap-2 leading-[21px]"
        :class="field.wide ? 'col-span-full' : ''"
      >
        <span class="w-[84px] flex-none text-xs text-muted-foreground">{{ field.label }}</span>
        <span class="min-w-0 break-all text-sm" :class="field.mono ? 'font-mono text-xs' : ''">
          {{ field.value }}
        </span>
      </div>
    </div>
    <slot></slot>
  </section>
</template>
