<script lang="ts" setup>
  import type { DetailField, PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { amountText, capabilityText, dateTimeText, statusLabel } from '../detailDictionaries';
  import DetailEmpty from './DetailEmpty.vue';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'PayOverviewTab' });

  /**
   * 支付详情 · 概览(关键信息 + 最近动态)
   *
   * 关键信息只放头部/左栏/步骤条没有的摘要字段。
   */
  const props = defineProps<{ detail: PayOrderView }>();

  const emit = defineEmits<{
    viewRefund: [id?: string];
    viewTab: [tab: string];
  }>();

  // 关键信息(订单标题 / 支付能力 / 订单过期时间 / 门店与码牌), 空值行不渲染
  const keyFields = computed<DetailField[]>(() => {
    const d = props.detail;
    return [
      { label: $t('payment.order.detail.overview.title'), value: d.title || undefined },
      { label: $t('payment.order.detail.overview.capability'), value: capabilityText(d.capability) },
      { label: $t('payment.order.detail.overview.expiredTime'), value: dateTimeText(d.expiredTime), mono: true },
      {
        label: $t('payment.order.detail.overview.storeQrcode'),
        value: [d.storeNo, d.qrCode].filter(Boolean).join(' / ') || undefined,
        mono: true,
      },
    ];
  });

  interface TimelineEvent {
    time?: string;
    title: string;
    desc?: string;
    /** 关联跳转: 退款详情 */
    refundId?: string;
    /** 关联跳转: 详情页 Tab */
    tab?: string;
    /** 视觉强调 */
    key?: boolean;
    warn?: boolean;
  }

  // 最近动态(聚合退款/通知/回调/支付/创建五类事件, 时间倒序)
  const timeline = computed<TimelineEvent[]>(() => {
    const d = props.detail;
    const events: TimelineEvent[] = [];
    for (const refund of d.refunds ?? []) {
      events.push({
        time: refund.finishTime ?? refund.createTime ?? undefined,
        title: $t('payment.order.detail.overview.refundEvent', {
          status: statusLabel('payment.order.refund.status.', refund.status),
          no: refund.refundNo || '-',
          amount: amountText(refund.amount) ?? '-',
        }),
        desc: refund.reason
          ? $t('payment.order.detail.overview.refundReasonDesc', { reason: refund.reason })
          : undefined,
        refundId: refund.id ?? undefined,
        warn: true,
      });
    }
    for (const notice of d.notices ?? []) {
      events.push({
        time: notice.latestTime ?? notice.createTime ?? undefined,
        title: $t(
          notice.success ? 'payment.order.detail.overview.noticeSuccess' : 'payment.order.detail.overview.noticeFail',
          { count: notice.sendCount ?? 1 },
        ),
        desc: notice.url ?? undefined,
        tab: 'msg',
        key: !!notice.success,
      });
    }
    for (const callback of d.callbacks ?? []) {
      events.push({
        time: callback.createTime ?? undefined,
        title: $t('payment.order.detail.overview.callbackEvent', {
          status: statusLabel('dict.callback_status.', callback.status),
        }),
        desc: callback.errorMsg ?? undefined,
        tab: 'msg',
        key: callback.status === 'success',
      });
    }
    if (d.payTime) {
      events.push({
        time: d.payTime,
        title: $t('payment.order.detail.overview.payEvent', {
          amount: amountText(d.postedAmount ?? d.amount) ?? '-',
        }),
        desc: d.outOrderNo ? $t('payment.order.detail.overview.channelOrderNoDesc', { no: d.outOrderNo }) : undefined,
        tab: 'fund',
        key: true,
      });
    }
    if (d.createTime) {
      events.push({
        time: d.createTime,
        title: $t('payment.order.detail.overview.createEvent'),
        desc: d.expiredTime
          ? $t('payment.order.detail.overview.validityUntil', { time: formatDateTime(d.expiredTime) })
          : undefined,
      });
    }
    return events.toSorted((a, b) => (b.time ?? '').localeCompare(a.time ?? ''));
  });
</script>

<template>
  <div class="flex flex-col gap-6">
    <DetailSection :title="$t('payment.order.detail.overview.keyInfo')" :fields="keyFields" />

    <DetailSection :title="$t('payment.order.detail.overview.recent')">
      <a-timeline v-if="timeline.length > 0">
        <a-timeline-item
          v-for="(event, index) in timeline"
          :key="`${event.time}-${index}`"
          :color="event.warn ? 'orange' : event.key ? 'blue' : 'gray'"
        >
          <div class="flex flex-wrap items-center gap-x-2">
            <span class="font-mono text-xs text-muted-foreground">{{ formatDateTime(event.time) || '-' }}</span>
            <span class="text-sm">{{ event.title }}</span>
            <a-button
              v-if="event.refundId"
              type="link"
              size="small"
              class="px-0!"
              @click="emit('viewRefund', event.refundId)"
            >
              {{ $t('payment.order.detail.overview.viewRefund') }}
            </a-button>
            <a-button v-else-if="event.tab" type="link" size="small" class="px-0!" @click="emit('viewTab', event.tab)">
              {{ $t('payment.order.detail.overview.viewDetail') }}
            </a-button>
          </div>
          <div v-if="event.desc" class="mt-0.5 break-all text-xs text-muted-foreground">{{ event.desc }}</div>
        </a-timeline-item>
      </a-timeline>
      <DetailEmpty v-else :text="$t('payment.order.detail.overview.empty')" />
    </DetailSection>
  </div>
</template>
