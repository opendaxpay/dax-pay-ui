<script lang="ts" setup>
  /**
   * 交易类状态标签(资金状态 / 业务状态列共用): 存在待处理异常单时升级为「警示单标签」
   *
   * 常态渲染普通 a-tag; 传入 abnormalType(后端仅在异常单待处理时下发)时, 状态与警示合成同一个标签:
   * 警示图标 + 状态文字 + 红色虚线框(虚线 = 该状态待核实), 不再在旁边并排挂第二个「异常」标签, 处置完成后标识随之消失。
   * 悬停显示异常类型与处理状态; action 插槽可选(如运营端「去处置」入口), 组件本身不感知路由。
   * 异常类型文案查 payment.order.abnormalOrder.type* 词条, 未知类型回退原始编码。
   */
  import { computed } from 'vue';

  import { IconifyIcon } from '@vben/icons';
  import { $t } from '@vben/locales';

  defineOptions({ name: 'TradeStatusTag' });

  const props = withDefaults(
    defineProps<{
      /** 待处理异常单类型码; 传入即渲染为警示单标签 */
      abnormalType?: string;
      /** 标签颜色(antd 预设色, 调用方按状态码解析; 异常态固定为 red, 不读取该值) */
      color?: string;
      /** 状态展示名(调用方已翻译) */
      label: string;
    }>(),
    {
      // 显式 undefined 默认值: 不传即常态标签
      abnormalType: undefined,
      color: 'default',
    },
  );

  defineSlots<{
    /** 悬停提示内的动作入口(如运营端「去处置」); 不传则提示只显示异常类型与处理状态 */
    action?: () => unknown;
  }>();

  // 异常单类型 → 词条(类型码由后端下发, 文案随语言切换)
  const ABNORMAL_TYPE_KEY: Record<string, string> = {
    // 关单后收款
    close_paid: 'payment.order.abnormalOrder.typeClosePaid',
    // 失败后收款
    fail_paid: 'payment.order.abnormalOrder.typeFailPaid',
    // 撤销后收款
    cancel_paid: 'payment.order.abnormalOrder.typeCancelPaid',
    // 金额不一致
    amount_mismatch: 'payment.order.abnormalOrder.typeAmountMismatch',
    // 成功后状态冲突
    success_conflict: 'payment.order.abnormalOrder.typeSuccessConflict',
  };

  /**
   * 悬停提示首行: 异常单类型展示名(未知类型回退原始编码)
   */
  const abnormalTypeLabel = computed(() => {
    const key = props.abnormalType ? ABNORMAL_TYPE_KEY[props.abnormalType] : undefined;
    return key ? $t(key) : props.abnormalType || '-';
  });
</script>

<template>
  <a-tag v-if="!abnormalType" :color="color">{{ label }}</a-tag>
  <a-tooltip v-else>
    <template #title>
      <div>{{ abnormalTypeLabel }}</div>
      <div>
        <!-- 处理状态: 待处理 -->
        <span>{{ $t('payment.order.abnormalOrder.statusPending') }}</span>
        <template v-if="$slots.action">
          <span>&nbsp;·&nbsp;</span>
          <span class="trade-status-tag__action"><slot name="action"></slot></span>
        </template>
      </div>
    </template>
    <a-tag class="trade-status-tag--abnormal" color="red" variant="outlined">
      <template #icon>
        <IconifyIcon icon="ant-design:exclamation-circle-filled" />
      </template>
      {{ label }}
    </a-tag>
  </a-tooltip>
</template>

<style scoped>
  /* 警示单标签: 虚线框 = 该状态待核实; scoped 选择器特异性高于 antd cssinjs 的 .ant-tag, 无需 !important */
  .trade-status-tag--abnormal {
    border-style: dashed;
    cursor: help;
  }

  /* 悬停提示是深色底: 动作入口继承提示文字色 + 下划线(调用方传入的链接自带主题色, 深底上对比度不足) */
  .trade-status-tag__action :deep(a) {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .trade-status-tag__action :deep(a:hover) {
    opacity: 0.75;
  }
</style>
