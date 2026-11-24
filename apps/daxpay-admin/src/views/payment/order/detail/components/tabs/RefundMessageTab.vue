<script lang="ts" setup>
  import type { MchNoticeTaskResult } from '#/api/payment/notice/mch-notice.api';
  import type { PayCallbackRecordResult } from '#/api/payment/record/callback-record.api';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import {
    callbackStatusColorMap,
    callbackStatusText,
    callbackTypeText,
    formatTime,
    noticeEventText,
  } from '../../constants';
  import DetailEmpty from '../DetailEmpty.vue';
  import DetailSection from '../DetailSection.vue';

  defineOptions({ name: 'RefundMessageTab' });

  /**
   * 退款详情 · 消息与回调 Tab
   *
   * 通道回调(退款结果回调, 可查看报文) + 商户通知(可重发);
   * 开源版无投诉工单域, 不设投诉分节。回调记录由后端聚合端点按退款单号关联下发。
   */
  defineProps<{
    /** 通道回调记录 */
    callbacks: PayCallbackRecordResult[];
    /** 是否可重发商户通知(通知管理权限) */
    canResend: boolean;
    /** 商户通知任务 */
    notices: MchNoticeTaskResult[];
  }>();

  const emit = defineEmits<{
    /** 重发商户通知 */
    resend: [notice: MchNoticeTaskResult];
  }>();

  // 回调报文弹窗
  const payloadVisible = ref(false);
  const payloadText = ref('');

  /** 回调表格列(语言切换时随 $t 重算) */
  const callbackColumns = computed(() => [
    { dataIndex: 'callbackType', key: 'callbackType', title: $t('payment.order.detail.column.type'), width: 90 },
    { dataIndex: 'status', key: 'status', title: $t('payment.record.callbackRecord.status'), width: 120 },
    { dataIndex: 'errorMsg', key: 'errorMsg', title: $t('payment.order.field.errorMsg'), ellipsis: true },
    { key: 'createTime', title: $t('payment.order.detail.column.receiveTime'), width: 170 },
    { key: 'operation', title: $t('common.operation'), width: 100 },
  ]);

  /** 通知表格列(语言切换时随 $t 重算) */
  const noticeColumns = computed(() => [
    { dataIndex: 'event', key: 'event', title: $t('payment.notice.mchNotice.event'), width: 140 },
    { align: 'center' as const, key: 'sendCount', title: $t('payment.notice.mchNotice.sendCount'), width: 100 },
    { dataIndex: 'success', key: 'success', title: $t('payment.order.detail.column.status'), width: 90 },
    { key: 'latestTime', title: $t('payment.notice.mchNotice.latestTime'), width: 170 },
    { key: 'operation', title: $t('common.operation'), width: 80 },
  ]);

  /**
   * 回调状态标签颜色
   */
  function callbackColor(status?: string): string {
    return status ? (callbackStatusColorMap[status] ?? 'default') : 'default';
  }

  /**
   * 查看回调报文
   */
  function openPayload(record: PayCallbackRecordResult) {
    payloadText.value = record.notifyInfo || record.errorMsg || $t('payment.order.detail.empty.noPayload');
    payloadVisible.value = true;
  }
</script>

<template>
  <div>
    <DetailSection
      :title="$t('payment.order.detail.section.callbacks')"
      :hint="$t('payment.order.detail.count', { count: callbacks.length })"
    >
      <a-table
        v-if="callbacks.length > 0"
        :columns="callbackColumns"
        :data-source="callbacks"
        :pagination="false"
        row-key="id"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'callbackType'">
            {{ callbackTypeText((record as PayCallbackRecordResult).callbackType) }}
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="callbackColor((record as PayCallbackRecordResult).status)">
              {{ callbackStatusText((record as PayCallbackRecordResult).status) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'errorMsg'">
            {{ (record as PayCallbackRecordResult).errorMsg || '-' }}
          </template>
          <template v-else-if="column.key === 'createTime'">
            <span class="font-mono text-xs">{{ formatTime((record as PayCallbackRecordResult).createTime) }}</span>
          </template>
          <template v-else-if="column.key === 'operation'">
            <a-button type="link" size="small" @click="openPayload(record as PayCallbackRecordResult)">
              {{ $t('payment.order.detail.action.viewPayload') }}
            </a-button>
          </template>
        </template>
      </a-table>
      <DetailEmpty v-else :text="$t('payment.order.detail.empty.noRefundCallback')" />
    </DetailSection>

    <DetailSection
      :title="$t('payment.order.detail.section.notices')"
      :hint="$t('payment.order.detail.count', { count: notices.length })"
    >
      <a-table
        v-if="notices.length > 0"
        :columns="noticeColumns"
        :data-source="notices"
        :pagination="false"
        row-key="id"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'event'">
            {{ noticeEventText((record as MchNoticeTaskResult).event) }}
          </template>
          <template v-else-if="column.key === 'sendCount'">
            {{ (record as MchNoticeTaskResult).sendCount ?? 0 }}
          </template>
          <template v-else-if="column.key === 'success'">
            <a-tag :color="(record as MchNoticeTaskResult).success ? 'green' : 'red'">
              {{ (record as MchNoticeTaskResult).success ? $t('common.success') : $t('common.fail') }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'latestTime'">
            <span class="font-mono text-xs">
              {{ formatTime((record as MchNoticeTaskResult).latestTime || (record as MchNoticeTaskResult).createTime) }}
            </span>
          </template>
          <template v-else-if="column.key === 'operation'">
            <a-button v-if="canResend" type="link" size="small" @click="emit('resend', record as MchNoticeTaskResult)">
              {{ $t('payment.notice.mchNotice.resend') }}
            </a-button>
            <span v-else>-</span>
          </template>
        </template>
      </a-table>
      <DetailEmpty v-else :text="$t('payment.order.detail.empty.noRefundNotice')" />
    </DetailSection>

    <!-- 回调报文查看 -->
    <a-modal
      v-model:open="payloadVisible"
      :title="$t('payment.order.detail.section.callbackPayload')"
      :width="720"
      :footer="null"
    >
      <pre class="max-h-[60vh] overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">{{
        payloadText
      }}</pre>
    </a-modal>
  </div>
</template>
