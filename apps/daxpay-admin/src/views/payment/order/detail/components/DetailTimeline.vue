<script lang="ts" setup>
  import type { TimelineEvent } from '../types';

  import { $t } from '@vben/locales';

  import { formatTime } from '../constants';
  import DetailEmpty from './DetailEmpty.vue';

  defineOptions({ name: 'DetailTimeline' });

  /**
   * 最近动态时间线(订单/交易/退款/回调/通知多源事件, 按时间倒序由调用方排好)
   *
   * 可点击事件通过 select 事件交回父页处理(切 Tab 或跳退款详情),
   * 避免时间线只做只读展示、闭环仍要回列表页找。
   */
  defineProps<{
    /** 事件列表(已按时间倒序) */
    events: TimelineEvent[];
  }>();

  const emit = defineEmits<{
    /** 点击可跳转事件 */
    select: [event: TimelineEvent];
  }>();

  /**
   * 事件链接文案(退款事件默认跳退款详情)
   */
  function linkText(event: TimelineEvent): string {
    if (event.linkText) {
      return event.linkText;
    }
    return event.refundId ? $t('payment.order.detail.link.refundDetail') : $t('payment.order.detail.link.view');
  }

  /**
   * 点击事件链接
   */
  function handleSelect(event: TimelineEvent) {
    emit('select', event);
  }
</script>

<template>
  <a-timeline v-if="events.length > 0" class="pt-1">
    <a-timeline-item v-for="event in events" :key="event.key" :color="event.color || 'blue'">
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span class="font-mono text-xs text-muted-foreground">{{ formatTime(event.time) }}</span>
        <span class="text-sm">{{ event.title }}</span>
        <a-button
          v-if="event.tab || event.refundId"
          type="link"
          size="small"
          class="px-0!"
          @click="handleSelect(event)"
        >
          {{ linkText(event) }}
        </a-button>
      </div>
      <div v-if="event.sub" class="mt-0.5 text-xs text-muted-foreground">{{ event.sub }}</div>
    </a-timeline-item>
  </a-timeline>
  <DetailEmpty v-else :text="$t('payment.order.detail.empty.noEvents')" />
</template>
