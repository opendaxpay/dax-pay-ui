<script lang="ts" setup>
  import type { LifecycleNote, LifecycleStep, PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { latestByTime, moneyText, sumAmount } from '../detailDictionaries';
  import LifecycleSteps from './LifecycleSteps.vue';

  defineOptions({ name: 'PayLifecycleSteps' });

  /**
   * 支付详情生命周期步骤条
   *
   * 聚合订单、交易、回调确认、通知四个环节, 渲染在头部卡第三段;
   * 回调节点表达「支付结果的确认方式」(异步确认/已忽略/回调异常/同步确认/等待回调), 不再只表达有没有收到回调;
   * 退款是支付成功后的可选分支(0~N 笔), 以支付成功节点副行文字表达, 不作为主流程节点。
   */
  const props = defineProps<{ detail: PayOrderView }>();

  const emit = defineEmits<{
    /** 点击副行补充项(退款状态) */
    selectNote: [note: LifecycleNote];
  }>();

  /** 退款副行: 成功退款结果 + 失败/进行中退款可并存, 点击统一进资金与退款 Tab */
  function buildRefundNotes(d: PayOrderView): LifecycleNote[] | undefined {
    const notes: LifecycleNote[] = [];
    const refunds = d.refunds ?? [];
    const successRefunds = refunds.filter((row) => row.status === 'success');
    const refunded = sumAmount(successRefunds, (row) => row.amount);
    const amount = d.amount ?? 0;
    if (successRefunds.length > 0) {
      const full = amount > 0 && refunded >= amount;
      notes.push({
        tab: 'fund',
        text: full
          ? $t('payment.order.detail.steps.refundedFull')
          : $t('payment.order.detail.steps.refundedPartial', { amount: moneyText(refunded) ?? '' }),
        tone: full ? 'muted' : 'warning',
      });
    }
    if (refunds.some((row) => row.status === 'fail')) {
      notes.push({ tab: 'fund', text: $t('payment.order.refund.status.fail'), tone: 'danger' });
    }
    if (refunds.some((row) => row.status === 'progress')) {
      notes.push({ tab: 'fund', text: $t('payment.order.refund.status.progress'), tone: 'info' });
    }
    return notes.length > 0 ? notes : undefined;
  }

  /**
   * 回调节点: 表达「支付结果的确认方式」而不是「有没有收到回调」
   *
   * 成功回调 → 异步确认; 仅忽略记录 → 已忽略(同步已确认);
   * 异常/失败/未找到/关闭 → 回调异常(红叉); 无回调但已成功 → 同步确认(不适用态); 其余 → 等待回调。
   */
  function buildCallbackStep(d: PayOrderView): LifecycleStep {
    const payCallbacks = (d.callbacks ?? []).filter((row) => row.callbackType === 'pay');
    const name = $t('payment.order.detail.steps.callbackConfirm');
    const success = latestByTime(
      payCallbacks.filter((row) => row.status === 'success'),
      (row) => row.createTime,
    );
    if (success) {
      return {
        done: true,
        name,
        notes: [{ text: $t('payment.order.detail.steps.callbackAsync'), tone: 'muted' }],
        time: success.createTime ?? undefined,
      };
    }
    const abnormal = latestByTime(
      payCallbacks.filter((row) => ['close', 'exception', 'fail', 'not_found'].includes(row.status ?? '')),
      (row) => row.createTime,
    );
    if (abnormal) {
      return {
        done: false,
        error: true,
        name,
        notes: [{ text: $t('payment.order.detail.steps.callbackException'), tone: 'danger' }],
        time: abnormal.createTime ?? undefined,
      };
    }
    const ignored = latestByTime(
      payCallbacks.filter((row) => row.status === 'ignore'),
      (row) => row.createTime,
    );
    if (ignored) {
      return {
        done: true,
        name,
        notes: [{ text: $t('payment.order.detail.steps.callbackIgnored'), tone: 'muted' }],
        time: ignored.createTime ?? undefined,
      };
    }
    const payDone = !!d.payTime || d.fundStatus === 'success';
    if (payDone) {
      // 无任何回调但支付已成功: 结果由同步返回或主动查单确认, 回调链路不适用
      return { done: false, na: true, name, idle: $t('payment.order.detail.steps.callbackSyncOnly') };
    }
    if (['cancel', 'closed', 'expired'].includes(d.status ?? '')) {
      // 订单已关闭/超时: 不会再有支付回调, 回调链路同样不适用
      return { done: false, na: true, name, idle: $t('payment.order.detail.steps.callbackNotNeeded') };
    }
    return {
      done: false,
      name,
      idle: $t(
        d.status === 'failed'
          ? 'payment.order.detail.steps.idleNotReceived'
          : 'payment.order.detail.steps.callbackWaiting',
      ),
    };
  }

  const steps = computed<LifecycleStep[]>(() => {
    const d = props.detail;
    const notice = latestByTime(d.notices, (row) => row.latestTime ?? row.createTime);
    const noticeDone = notice?.success === true;
    const payFailed = d.status === 'failed';
    const payDone = !!d.payTime || d.fundStatus === 'success';
    // 支付关闭/超时: 流程终止(灰实心圆 + 横线), 时间取订单关闭时间, 后续节点转不适用
    const payClosed = !payDone && ['closed', 'expired'].includes(d.status ?? '');
    return [
      {
        done: !!d.createTime,
        name: $t('payment.order.detail.steps.created'),
        time: d.createTime ?? undefined,
      },
      {
        closed: payClosed,
        done: payDone,
        error: payFailed,
        name: payDone
          ? $t('payment.order.detail.steps.paid')
          : payFailed
            ? $t('payment.order.bizStatus.failed')
            : payClosed
              ? $t(
                  d.status === 'expired'
                    ? 'payment.order.detail.steps.payExpired'
                    : 'payment.order.detail.steps.payClosed',
                )
              : d.status === 'paying'
                ? $t('payment.order.bizStatus.paying')
                : $t('payment.order.detail.steps.idleUnpaid'),
        notes: buildRefundNotes(d),
        time: d.payTime ?? (payClosed ? d.closeTime : undefined),
      },
      buildCallbackStep(d),
      {
        done: noticeDone,
        name: $t('payment.order.detail.steps.notice'),
        na: !notice && (!d.notifyUrl || payClosed),
        idle: noticeDone
          ? undefined
          : notice
            ? $t('common.fail')
            : d.notifyUrl
              ? $t('payment.order.detail.steps.idleNotNotified')
              : $t('payment.order.detail.steps.idleNotConfigured'),
        time: notice?.latestTime ?? notice?.createTime ?? undefined,
      },
    ];
  });
</script>

<template>
  <LifecycleSteps :steps="steps" @select-note="emit('selectNote', $event)" />
</template>
