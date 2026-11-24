<script lang="ts" setup>
  import type { DetailField, RefundOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { statusLabel } from '../detailDictionaries';
  import DetailEmpty from './DetailEmpty.vue';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'RefundOverviewTab' });

  /**
   * 退款详情 · 概览(关键信息 + 退款动态)
   *
   * 关键信息只放头部(单号/状态/金额/退款类型)、左栏(金额/原支付/通道)、步骤条(发起与完成时间)没有的字段。
   */
  const props = defineProps<{ detail: RefundOrderView }>();

  const emit = defineEmits<{ viewTab: [tab: string] }>();

  // 关键信息, 空值行不渲染
  const keyFields = computed<DetailField[]>(() => {
    const d = props.detail;
    return [
      { label: $t('payment.order.detail.overview.title'), value: d.title || undefined },
      { label: $t('payment.order.field.reason'), value: d.reason || undefined },
      { label: $t('payment.order.field.storeNo'), value: d.storeNo || undefined, mono: true },
    ];
  });

  interface TimelineEvent {
    time?: string;
    title: string;
    desc?: string;
    /** 关联跳转: 详情页 Tab */
    tab?: string;
    /** 视觉强调 */
    key?: boolean;
    warn?: boolean;
  }

  // 退款动态(退款成功/通知/发起/异常, 时间倒序)
  const timeline = computed<TimelineEvent[]>(() => {
    const d = props.detail;
    const events: TimelineEvent[] = [];
    if (d.finishTime) {
      events.push({
        time: d.finishTime,
        title:
          d.status === 'success' && d.outRefundNo
            ? $t('payment.order.detail.overview.refundSuccessEvent', { no: d.outRefundNo })
            : $t('payment.order.detail.overview.refundEndEvent', {
                status: statusLabel('payment.order.refund.status.', d.status),
              }),
        warn: d.status === 'success',
      });
    }
    for (const notice of d.notices ?? []) {
      events.push({
        time: notice.latestTime ?? notice.createTime ?? undefined,
        title: $t(
          notice.success
            ? 'payment.order.detail.overview.refundNoticeSuccess'
            : 'payment.order.detail.overview.refundNoticeFail',
        ),
        desc: $t('payment.order.detail.overview.deliveryTimes', { count: notice.sendCount ?? 1 }),
        tab: 'msg',
        key: !!notice.success,
      });
    }
    if (d.createTime) {
      events.push({
        time: d.createTime,
        title: $t('payment.order.detail.overview.refundCreateEvent'),
        desc: d.reason ? $t('payment.order.detail.overview.refundReasonDesc', { reason: d.reason }) : undefined,
      });
    }
    if (d.errorMsg) {
      events.push({
        time: d.finishTime ?? d.createTime ?? undefined,
        title: $t('payment.order.detail.overview.abnormalEvent', { msg: d.errorMsg }),
        warn: true,
      });
    }
    return events.toSorted((a, b) => (b.time ?? '').localeCompare(a.time ?? ''));
  });
</script>

<template>
  <div class="flex flex-col gap-6">
    <DetailSection :title="$t('payment.order.detail.overview.keyInfo')" :fields="keyFields" />

    <DetailSection :title="$t('payment.order.detail.overview.refundRecent')">
      <a-timeline v-if="timeline.length > 0">
        <a-timeline-item
          v-for="(event, index) in timeline"
          :key="`${event.time}-${index}`"
          :color="event.warn ? 'orange' : event.key ? 'blue' : 'gray'"
        >
          <div class="flex flex-wrap items-center gap-x-2">
            <span class="font-mono text-xs text-muted-foreground">{{ formatDateTime(event.time) || '-' }}</span>
            <span class="text-sm">{{ event.title }}</span>
            <a-button v-if="event.tab" type="link" size="small" class="px-0!" @click="emit('viewTab', event.tab)">
              {{ $t('payment.order.detail.overview.viewNotice') }}
            </a-button>
          </div>
          <div v-if="event.desc" class="mt-0.5 break-all text-xs text-muted-foreground">{{ event.desc }}</div>
        </a-timeline-item>
      </a-timeline>
      <DetailEmpty v-else :text="$t('payment.order.detail.overview.empty')" />
    </DetailSection>
  </div>
</template>
