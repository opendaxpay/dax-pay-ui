<script lang="ts" setup>
  import type { TimelineEvent } from './types';

  import DetailEmpty from './DetailEmpty.vue';
  import { formatTime } from './utils';

  defineOptions({ name: 'DetailTimeline' });

  /**
   * 最近动态时间线(订单/交易/退款/回调/通知多源事件, 按时间倒序由调用方排好)
   *
   * 可点击事件通过 select 事件交回父页处理(切 Tab 或跳退款详情),
   * 避免时间线只做只读展示、闭环仍要回列表页找。
   * 链接与空态文案由调用方传入(两端词条体系不同, 组件不绑定具体 i18n key)。
   */
  const props = withDefaults(
    defineProps<{
      /** 空态文案(调用方国际化; 为空时不渲染空态行) */
      emptyText?: string;
      /** 事件列表(已按时间倒序) */
      events: TimelineEvent[];
      /** 退款事件默认链接文案 */
      refundLinkText?: string;
      /** 普通事件默认链接文案 */
      viewLinkText?: string;
    }>(),
    {
      emptyText: '',
      refundLinkText: '',
      viewLinkText: '',
    },
  );

  const emit = defineEmits<{
    /** 点击可跳转事件 */
    select: [event: TimelineEvent];
  }>();

  /**
   * 事件链接文案(事件自带优先, 其次按退款/普通事件取默认文案; 都为空则不渲染链接)
   */
  function linkText(event: TimelineEvent): string {
    if (event.linkText) {
      return event.linkText;
    }
    return event.refundId ? props.refundLinkText : props.viewLinkText;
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
          v-if="(event.tab || event.refundId) && linkText(event)"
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
  <DetailEmpty v-else-if="emptyText" :text="emptyText" />
</template>
