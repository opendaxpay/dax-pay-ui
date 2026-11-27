<script lang="ts" setup>
  import type { LifecycleStep, RefundOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { latestByTime } from '../detailDictionaries';
  import LifecycleSteps from './LifecycleSteps.vue';

  defineOptions({ name: 'RefundLifecycleSteps' });

  /**
   * 退款详情生命周期步骤条
   *
   * 发起退款 → 提交通道 → 通道受理 → 退款成功 → 商户通知, 渲染在头部卡第三段;
   * 中间环节无独立时间字段, 完成情况由退款单状态推导, 未完成节点写事实说明(不写占位符)。
   */
  const props = defineProps<{ detail: RefundOrderView }>();

  const steps = computed<LifecycleStep[]>(() => {
    const d = props.detail;
    const status = d.status;
    const isSuccess = status === 'success';
    const isProgress = status === 'progress';
    const isFail = status === 'fail';
    const isClose = status === 'close';
    const notice = latestByTime(d.notices, (row) => row.latestTime ?? row.createTime);
    const noticeDone = notice?.success === true;
    // 结果节点名称随状态变化: 失败/关闭直接写结果, 避免「退款成功 + 红叉」的自相矛盾
    const resultName = isFail
      ? $t('payment.order.refund.status.fail')
      : isClose
        ? $t('payment.order.refund.status.close')
        : $t('payment.order.detail.steps.refundSuccess');
    return [
      {
        name: $t('payment.order.detail.steps.refundCreated'),
        done: !!d.createTime,
        time: d.createTime ?? undefined,
      },
      {
        name: $t('payment.order.detail.steps.submitChannel'),
        done: isSuccess || isProgress,
      },
      {
        name: $t('payment.order.detail.steps.channelAccepted'),
        done: isSuccess,
        idle: isProgress ? $t('payment.order.detail.steps.idleProcessing') : undefined,
      },
      {
        name: resultName,
        done: isSuccess,
        error: isFail,
        time: isSuccess ? (d.finishTime ?? undefined) : undefined,
        idle: isProgress ? $t('payment.order.detail.steps.idleProcessing') : undefined,
      },
      {
        name: $t('payment.order.detail.steps.notice'),
        done: noticeDone,
        na: !notice && !d.notifyUrl,
        time: notice?.latestTime ?? notice?.createTime ?? undefined,
        idle: noticeDone
          ? undefined
          : notice
            ? $t('common.fail')
            : d.notifyUrl
              ? $t('payment.order.detail.steps.idleNotNotified')
              : $t('payment.order.detail.steps.idleNotConfigured'),
      },
    ];
  });
</script>

<template>
  <LifecycleSteps :steps="steps" />
</template>
