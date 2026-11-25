<script lang="ts" setup>
  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  /**
   * 上下文作用域提示条
   *
   * 台账页从商户/门店/应用上下文带参进入时, 顶部告知当前锁定的主体, 并提供「查看全部」退出出口;
   * 正文文案由各页通过默认插槽传入(不在此统一改写, 各页的正文名词与补充说明不同),
   * 尾部链接只负责触发退出事件; 点击后的去向由页面决定(通常是打开不带上下文的新页签, 当前页签原样保留)。
   */
  interface Props {
    /** 尾部退出链接文案(缺省走词条「查看全部」) */
    actionText?: string;
  }

  const props = defineProps<Props>();

  const emit = defineEmits<{
    showAll: [];
  }>();

  // 缺省文案用 computed 取词条: 写进 props 默认值会在语言切换后停留在旧语言
  const resolvedActionText = computed(
    () => props.actionText || $t('components.contextScope.showAll'),
  );

  /**
   * 触发退出事件(去向由页面决定, 组件本身不含退出逻辑)
   */
  function handleShowAll() {
    emit('showAll');
  }
</script>

<template>
  <div>
    <a-alert show-icon type="info">
      <template #message>
        <slot></slot>
        <a @click="handleShowAll">{{ resolvedActionText }}</a>
      </template>
    </a-alert>
  </div>
</template>
