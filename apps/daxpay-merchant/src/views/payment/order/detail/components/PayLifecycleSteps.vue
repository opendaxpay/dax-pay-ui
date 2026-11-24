<script lang="ts" setup>
  import type { LifecycleStep, PayOrderView } from '../types';

  import type { RefundOrderResult } from '#/api/payment/order/refund-order.api';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { latestByTime, statusLabel, statusText, sumAmount } from '../detailDictionaries';
  import LifecycleSteps from './LifecycleSteps.vue';

  defineOptions({ name: 'PayLifecycleSteps' });

  /**
   * 支付详情生命周期步骤条
   *
   * 聚合订单、交易、回调、通知、退款五个来源, 渲染在头部卡第三段;
   * 未发生的节点给出事实说明(未支付 / 未收到 / 未配置 / 未退款), 不写占位符。
   */
  const props = defineProps<{ detail: PayOrderView }>();

  /** 退款单时间(完成时间优先, 缺省用创建时间) */
  function pickRefundTime(row: RefundOrderResult): null | string | undefined {
    return row.finishTime ?? row.createTime;
  }

  const steps = computed<LifecycleStep[]>(() => {
    const d = props.detail;
    // 支付回调(优先取成功记录, 都未成功则取最近一条)
    const payCallbacks = (d.callbacks ?? []).filter((row) => row.callbackType === 'pay');
    const callback =
      payCallbacks.find((row) => row.status === 'success') ?? latestByTime(payCallbacks, (row) => row.createTime);
    // 商户通知(取最近一次)
    const notice = latestByTime(d.notices, (row) => row.latestTime ?? row.createTime);
    // 退款: 成功退款决定节点是否完成与名称; 尚无成功退款时取最近一笔说明进度
    const successRefunds = (d.refunds ?? []).filter((row) => row.status === 'success');
    const latestSuccessRefund = latestByTime(successRefunds, pickRefundTime);
    const latestRefund = latestByTime(d.refunds, pickRefundTime);
    const hasSuccessRefund = successRefunds.length > 0;
    const refunded = sumAmount(successRefunds, (row) => row.amount);
    const amount = d.amount ?? 0;
    const payFailed = d.status === 'failed';
    const payDone = !!d.payTime || d.fundStatus === 'success';
    const callbackDone = callback?.status === 'success';
    const noticeDone = notice?.success === true;
    return [
      {
        name: $t('payment.order.detail.steps.created'),
        done: !!d.createTime,
        time: d.createTime ?? undefined,
      },
      {
        name: $t('payment.order.detail.steps.paid'),
        done: payDone,
        error: payFailed,
        time: d.payTime ?? undefined,
        idle: payDone
          ? undefined
          : payFailed
            ? $t('payment.order.bizStatus.failed')
            : d.status === 'paying'
              ? $t('payment.order.bizStatus.paying')
              : $t('payment.order.detail.steps.idleUnpaid'),
      },
      {
        name: $t('payment.order.detail.steps.callback'),
        done: callbackDone,
        time: callback?.createTime ?? undefined,
        idle: callbackDone
          ? undefined
          : callback
            ? statusLabel('dict.callback_status.', callback.status)
            : $t('payment.order.detail.steps.idleNotReceived'),
      },
      {
        name: $t('payment.order.detail.steps.notice'),
        done: noticeDone,
        time: notice?.latestTime ?? notice?.createTime ?? undefined,
        idle: noticeDone
          ? undefined
          : notice
            ? $t('common.fail')
            : d.notifyUrl
              ? $t('payment.order.detail.steps.idleNotNotified')
              : $t('payment.order.detail.steps.idleNotConfigured'),
      },
      {
        name: hasSuccessRefund
          ? amount > 0 && refunded >= amount
            ? $t('payment.order.detail.tag.refundFull')
            : $t('payment.order.detail.tag.refundPartial')
          : $t('payment.order.detail.steps.refund'),
        done: hasSuccessRefund,
        error: !hasSuccessRefund && latestRefund?.status === 'fail',
        time: hasSuccessRefund
          ? latestSuccessRefund
            ? (pickRefundTime(latestSuccessRefund) ?? undefined)
            : undefined
          : undefined,
        idle: hasSuccessRefund
          ? undefined
          : latestRefund
            ? statusText('payment.order.refund.status.', latestRefund.status)
            : $t('payment.order.detail.steps.idleNotRefunded'),
      },
    ];
  });
</script>

<template>
  <LifecycleSteps :steps="steps" />
</template>
