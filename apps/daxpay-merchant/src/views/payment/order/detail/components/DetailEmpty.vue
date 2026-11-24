<script lang="ts" setup>
  defineOptions({ name: 'DetailEmpty' });

  /** 详情页空态: 一行灰字事实说明, 不使用插画 */
  defineProps<{
    /** 空态说明文案 */
    text: string;
  }>();
</script>

<template>
  <div class="py-3 text-xs text-muted-foreground">{{ text }}</div>
</template>
