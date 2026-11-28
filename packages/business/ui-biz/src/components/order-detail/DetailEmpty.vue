<script lang="ts" setup>
  defineOptions({ name: 'DetailEmpty' });

  /**
   * 详情页空态(一行灰字写事实, 不用 a-empty 插画)
   */
  defineProps<{
    /** 空态文案(已国际化) */
    text: string;
  }>();
</script>

<template>
  <div class="py-3 text-xs text-muted-foreground">{{ text }}</div>
</template>
