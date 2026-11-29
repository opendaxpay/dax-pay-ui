<script lang="ts" setup>
  import type { MchNoticeTaskResult } from '#/api/payment/notice/mch-notice.api';
  import type { AbnormalOrderResult } from '#/api/payment/order/abnormal-order.api';
  import type { PayCallbackRecordResult } from '#/api/payment/record/callback-record.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import DetailSection from '#/components/detail/DetailSection.vue';

  import {
    abnormalTypeText,
    callbackStatusColorMap,
    callbackStatusText,
    callbackTypeText,
    formatMoney,
    formatPayloadText,
    formatTime,
    fundStatusText,
    noticeEventText,
  } from '../../constants';
  import DetailEmpty from '../DetailEmpty.vue';

  defineOptions({ name: 'PayMessageTab' });

  /**
   * 支付详情 · 消息与回调 Tab
   *
   * 通道回调(可查看报文) / 商户通知(可查看通知报文) / 异常订单;
   * 开源版无投诉工单域, 不设投诉分节(对照 plus 的裁剪口径)。
   */
  defineProps<{
    /** 异常订单 */
    abnormalOrders: AbnormalOrderResult[];
    /** 通道回调记录 */
    callbacks: PayCallbackRecordResult[];
    /** 商户通知任务 */
    notices: MchNoticeTaskResult[];
  }>();

  // 报文弹窗(回调与商户通知共用, 标题随来源切换)
  const payloadVisible = ref(false);
  const payloadTitle = ref('');
  const payloadText = ref('');

  const router = useRouter();

  // 新增异常类型走 abnormalOrder 词条(旧类型仍复用 detail.dict.abnormalType)
  const ABNORMAL_TYPE_KEY: Record<string, string> = {
    amount_mismatch: 'payment.order.abnormalOrder.typeAmountMismatch',
    success_conflict: 'payment.order.abnormalOrder.typeSuccessConflict',
  };

  /**
   * 异常单类型展示名(新增类型查 abnormalOrder 词条, 其余回落实体字典)
   */
  function abnormalTypeLabel(code?: string) {
    const key = code ? ABNORMAL_TYPE_KEY[code] : undefined;
    return key ? $t(key) : abnormalTypeText(code);
  }

  /**
   * 异常单处理状态颜色
   */
  function abnormalHandleColor(status?: string): string {
    if (status === 'pending') return 'orange';
    if (status === 'confirmed') return 'green';
    return 'default';
  }

  /**
   * 异常单处理状态文案
   */
  function abnormalHandleLabel(status?: string): string {
    if (status === 'pending') return $t('payment.order.abnormalOrder.statusPending');
    if (status === 'confirmed') return $t('payment.order.abnormalOrder.statusConfirmed');
    if (status === 'ignored') return $t('payment.order.abnormalOrder.statusIgnored');
    return status || '-';
  }

  /**
   * 跳异常订单列表并按资金交易号预填查询
   */
  function goHandleAbnormal(record: AbnormalOrderResult) {
    router.push({ path: '/trade/abnormal-order', query: record.tradeNo ? { tradeNo: record.tradeNo } : {} });
  }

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
    { key: 'operation', title: $t('common.operation'), width: 100 },
  ]);

  /** 异常单表格列(语言切换时随 $t 重算) */
  const abnormalColumns = computed(() => [
    {
      dataIndex: 'abnormalType',
      key: 'abnormalType',
      title: $t('payment.order.abnormalOrder.abnormalType'),
      width: 130,
    },
    { dataIndex: 'tradeStatus', key: 'tradeStatus', title: $t('payment.order.detail.column.tradeStatus'), width: 100 },
    {
      dataIndex: 'handleStatus',
      key: 'handleStatus',
      title: $t('payment.order.abnormalOrder.handleStatusLabel'),
      width: 110,
    },
    {
      align: 'right' as const,
      dataIndex: 'amount',
      key: 'amount',
      title: $t('payment.order.detail.column.amount'),
      width: 110,
    },
    { dataIndex: 'errorMsg', key: 'errorMsg', title: $t('payment.order.detail.column.remark'), ellipsis: true },
    { key: 'createTime', title: $t('payment.order.field.createTime'), width: 170 },
    { key: 'operation', title: $t('common.operation'), width: 90 },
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
    payloadTitle.value = $t('payment.order.detail.section.callbackPayload');
    payloadText.value =
      formatPayloadText(record.notifyInfo) || record.errorMsg || $t('payment.order.detail.empty.noPayload');
    payloadVisible.value = true;
  }

  /**
   * 查看商户通知报文(任务内容为注册时冻结的 JSON 快照, 直接展示)
   */
  function openNoticePayload(record: MchNoticeTaskResult) {
    payloadTitle.value = $t('payment.notice.mchNotice.content');
    payloadText.value = formatPayloadText(record.content) || $t('payment.order.detail.empty.noPayload');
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
      <DetailEmpty v-else :text="$t('payment.order.detail.empty.noCallback')" />
    </DetailSection>

    <DetailSection :title="$t('payment.order.detail.section.notices')">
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
            <a-button type="link" size="small" @click="openNoticePayload(record as MchNoticeTaskResult)">
              {{ $t('payment.order.detail.action.viewPayload') }}
            </a-button>
          </template>
        </template>
      </a-table>
      <DetailEmpty v-else :text="$t('payment.order.detail.empty.noNotice')" />
    </DetailSection>

    <DetailSection :title="$t('payment.order.detail.section.abnormals')">
      <a-table
        v-if="abnormalOrders.length > 0"
        :columns="abnormalColumns"
        :data-source="abnormalOrders"
        :pagination="false"
        row-key="id"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'abnormalType'">
            {{ abnormalTypeLabel((record as AbnormalOrderResult).abnormalType) }}
          </template>
          <template v-else-if="column.key === 'tradeStatus'">
            {{ fundStatusText((record as AbnormalOrderResult).tradeStatus) }}
          </template>
          <template v-else-if="column.key === 'handleStatus'">
            <a-tag :color="abnormalHandleColor((record as AbnormalOrderResult).handleStatus)">
              {{ abnormalHandleLabel((record as AbnormalOrderResult).handleStatus) }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'amount'">
            <span class="font-mono">{{ formatMoney((record as AbnormalOrderResult).amount) }}</span>
          </template>
          <template v-else-if="column.key === 'errorMsg'">
            {{
              (record as AbnormalOrderResult).handleRemark || (record as AbnormalOrderResult).callbackNotifyInfo || '-'
            }}
          </template>
          <template v-else-if="column.key === 'createTime'">
            <span class="font-mono text-xs">{{ formatTime((record as AbnormalOrderResult).createTime) }}</span>
          </template>
          <template v-else-if="column.key === 'operation'">
            <!-- 仅待处理异常单提供处置入口 -->
            <a-button
              v-if="(record as AbnormalOrderResult).handleStatus === 'pending'"
              type="link"
              size="small"
              @click="goHandleAbnormal(record as AbnormalOrderResult)"
            >
              {{ $t('payment.order.abnormalOrder.jumpHandle') }}
            </a-button>
          </template>
        </template>
      </a-table>
      <DetailEmpty v-else :text="$t('payment.order.detail.empty.noAbnormal')" />
    </DetailSection>

    <!-- 报文查看(通道回调 / 商户通知共用) -->
    <a-modal v-model:open="payloadVisible" :title="payloadTitle" :width="720" :footer="null">
      <pre class="max-h-[60vh] overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">{{
        payloadText
      }}</pre>
    </a-modal>
  </div>
</template>
