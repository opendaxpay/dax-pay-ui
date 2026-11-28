<script lang="ts" setup>
  import type { DescItem, TimelineEvent } from '../../types';

  import { $t } from '@vben/locales';

  import DescGrid from '#/components/detail/DescGrid.vue';
  import DetailSection from '#/components/detail/DetailSection.vue';

  import { hasVisibleItem } from '../../constants';
  import DetailTimeline from '../DetailTimeline.vue';

  defineOptions({ name: 'PayOverviewTab' });

  /**
   * 支付 / 退款详情 · 概览 Tab
   *
   * 关键信息(头部与左栏没有覆盖的字段) + 最近动态(订单/交易/退款/回调/通知等事件, 时间倒序)。
   */
  defineProps<{
    /** 最近动态(已按时间倒序) */
    events: TimelineEvent[];
    /** 关键信息字段 */
    keyInfo: DescItem[];
  }>();

  const emit = defineEmits<{
    /** 点击动态事件(切 Tab 或跳退款详情) */
    select: [event: TimelineEvent];
  }>();
</script>

<template>
  <div>
    <DetailSection v-if="hasVisibleItem(keyInfo)" :title="$t('payment.order.detail.section.keyInfo')">
      <DescGrid :items="keyInfo" />
    </DetailSection>
    <DetailSection :title="$t('payment.order.detail.section.recent')">
      <DetailTimeline :events="events" @select="emit('select', $event)" />
    </DetailSection>
  </div>
</template>
