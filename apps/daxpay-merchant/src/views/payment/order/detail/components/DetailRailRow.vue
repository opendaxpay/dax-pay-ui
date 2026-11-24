<script lang="ts" setup>
  import { computed } from 'vue';

  defineOptions({ name: 'DetailRailRow' });

  /**
   * 左栏键值行
   *
   * 值为空时整行不渲染; 等宽长值(超过 24 字符, 如 28 位通道订单号)
   * 自动改为标签在上、值在下, 不与标签同行硬折。
   */
  const props = defineProps<{
    label: string;
    /** 值为可点击链接(如回跳原支付详情) */
    link?: boolean;
    /** 值为编号/金额, 使用等宽字体 */
    mono?: boolean;
    /** 值后的小字备注(如「2 笔 · 39.1%」) */
    note?: string;
    /** 强调值(如可退余额) */
    strong?: boolean;
    value?: string;
    /** 值的附加样式类(如金额的语义色, 须为静态类名) */
    valueClass?: string;
  }>();

  const emit = defineEmits<{ click: [] }>();

  // 等宽长值上下两行展示
  const stack = computed(() => !!props.mono && (props.value?.length ?? 0) > 24);

  // 链接行用 a 标签承载, 其余用 span
  const valueTag = computed(() => (props.link ? 'a' : 'span'));

  // 同行布局下值的字体: 强调值 14px 半粗, 其余 13px; 等宽值加等宽字体, 链接行加链接色
  const valueClasses = computed(() => [
    props.mono ? 'font-mono' : '',
    props.strong ? 'text-sm font-semibold' : 'text-[13px]',
    props.link ? 'vben-link' : '',
    props.valueClass ?? '',
  ]);

  /** 链接行点击 */
  function handleClick() {
    if (props.link) {
      emit('click');
    }
  }
</script>

<template>
  <div v-if="stack" class="text-xs leading-6">
    <div class="text-muted-foreground">{{ label }}</div>
    <component
      :is="valueTag"
      class="mt-0.5 block break-all text-left font-mono text-xs leading-5 text-foreground"
      :class="[link ? 'vben-link' : '', valueClass]"
      @click="handleClick"
    >
      {{ value }}
    </component>
  </div>
  <div v-else-if="value" class="flex items-baseline justify-between gap-2 text-xs leading-6">
    <span class="flex-none text-muted-foreground">{{ label }}</span>
    <component :is="valueTag" class="min-w-0 text-right text-foreground" :class="valueClasses" @click="handleClick">
      {{ value }}
      <span v-if="note" class="ml-1.5 text-xs font-normal text-muted-foreground">{{ note }}</span>
    </component>
  </div>
</template>
