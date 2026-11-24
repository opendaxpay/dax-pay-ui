<script lang="ts" setup>
  import type { PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { amountText, statusLabel } from '../detailDictionaries';
  import DetailEmpty from './DetailEmpty.vue';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'PayMessageTab' });

  /** 支付详情 · 消息与回调(通道回调 / 商户通知 / 异常订单; 开源版无投诉工单域, 不含投诉分节) */
  const props = defineProps<{
    /** 是否可重发商户通知 */
    canResendNotice: boolean;
    detail: PayOrderView;
  }>();

  const emit = defineEmits<{ resendNotice: [id?: string] }>();

  // 分节权限(回调/通知/异常分别裁剪)
  function hasSection(key: string): boolean {
    return props.detail.permittedSections.includes(key);
  }

  const callbacks = computed(() => props.detail.callbacks ?? []);
  const notices = computed(() => props.detail.notices ?? []);
  const abnormalOrders = computed(() => props.detail.abnormalOrders ?? []);

  // 数量提示
  const callbackHint = computed(() => $t('payment.order.detail.msg.count', { count: callbacks.value.length }));
  const noticeHint = computed(() => $t('payment.order.detail.msg.count', { count: notices.value.length }));
  const abnormalHint = computed(() => $t('payment.order.detail.msg.count', { count: abnormalOrders.value.length }));

  // 通道回调类型(支付/退款/转账/分账)
  function callbackTypeLabel(type?: string): string {
    const text = statusLabel('payment.order.detail.msg.callbackType.', type);
    return `${text}${$t('payment.order.detail.msg.callbackSuffix')}`;
  }
</script>

<template>
  <div class="flex flex-col gap-6">
    <DetailSection
      v-if="hasSection('callback')"
      :title="$t('payment.order.detail.msg.callbackTitle')"
      :hint="callbackHint"
    >
      <div v-if="callbacks.length > 0" class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-gray-100 text-left text-xs text-muted-foreground dark:border-gray-500/30">
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.colType') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.colHandleStatus') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.colOutTradeNo') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.colReceiveTime') }}</th>
              <th class="py-2 font-medium">{{ $t('payment.order.detail.msg.colErrorMsg') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(callback, index) in callbacks"
              :key="callback.id ?? index"
              class="border-b border-gray-50 dark:border-gray-500/20"
            >
              <td class="py-2 pr-4">{{ callbackTypeLabel(callback.callbackType) }}</td>
              <td class="py-2 pr-4">
                <a-tag :color="callback.status === 'success' ? 'green' : 'red'">
                  {{ statusLabel('dict.callback_status.', callback.status) }}
                </a-tag>
              </td>
              <td class="py-2 pr-4 font-mono text-xs">{{ callback.outTradeNo || '-' }}</td>
              <td class="py-2 pr-4 tabular-nums">{{ formatDateTime(callback.createTime) || '-' }}</td>
              <td class="py-2 break-all">{{ callback.errorMsg || '-' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <DetailEmpty v-else :text="$t('payment.order.detail.msg.callbackEmpty')" />
    </DetailSection>

    <DetailSection v-if="hasSection('notice')" :title="$t('payment.order.detail.msg.noticeTitle')" :hint="noticeHint">
      <div v-if="notices.length > 0" class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-gray-100 text-left text-xs text-muted-foreground dark:border-gray-500/30">
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.noticeColTaskId') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.noticeColUrl') }}</th>
              <th class="py-2 pr-4 text-right font-medium">{{ $t('payment.order.detail.msg.noticeColSendCount') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.noticeColStatus') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.noticeColLatestTime') }}</th>
              <th class="py-2 font-medium">{{ $t('payment.order.detail.msg.noticeColAction') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(task, index) in notices"
              :key="task.id ?? index"
              class="border-b border-gray-50 dark:border-gray-500/20"
            >
              <td class="py-2 pr-4 font-mono text-xs">{{ task.id || '-' }}</td>
              <td class="py-2 pr-4 break-all font-mono text-xs">{{ task.url || '-' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums">{{ task.sendCount ?? 0 }}</td>
              <td class="py-2 pr-4">
                <a-tag :color="task.success ? 'green' : 'red'">
                  {{ task.success ? $t('common.success') : $t('common.fail') }}
                </a-tag>
              </td>
              <td class="py-2 pr-4 tabular-nums">{{ formatDateTime(task.latestTime ?? task.createTime) || '-' }}</td>
              <td class="py-2">
                <a-button
                  v-if="canResendNotice && !task.success"
                  type="link"
                  size="small"
                  class="px-0!"
                  @click="emit('resendNotice', task.id ?? undefined)"
                >
                  {{ $t('payment.order.detail.msg.resend') }}
                </a-button>
                <span v-else>-</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <DetailEmpty v-else :text="$t('payment.order.detail.msg.noticeEmpty')" />
    </DetailSection>

    <DetailSection
      v-if="hasSection('abnormal')"
      :title="$t('payment.order.detail.msg.abnormalTitle')"
      :hint="abnormalHint"
    >
      <div v-if="abnormalOrders.length > 0" class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-gray-100 text-left text-xs text-muted-foreground dark:border-gray-500/30">
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.abnormalColTradeNo') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.abnormalColBizOrderNo') }}</th>
              <th class="py-2 pr-4 text-right font-medium">{{ $t('payment.order.detail.msg.abnormalColAmount') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.abnormalColType') }}</th>
              <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.abnormalColHandleStatus') }}</th>
              <th class="py-2 font-medium">{{ $t('payment.order.detail.msg.abnormalColCreateTime') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(order, index) in abnormalOrders"
              :key="order.id ?? index"
              class="border-b border-gray-50 dark:border-gray-500/20"
            >
              <td class="py-2 pr-4 font-mono text-xs">{{ order.tradeNo || '-' }}</td>
              <td class="py-2 pr-4 font-mono text-xs">{{ order.bizOrderNo || '-' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums">¥{{ amountText(order.amount) }}</td>
              <td class="py-2 pr-4">{{ order.abnormalType || '-' }}</td>
              <td class="py-2 pr-4">{{
                statusLabel('payment.order.detail.abnormalHandleStatus.', order.handleStatus)
              }}</td>
              <td class="py-2 tabular-nums">{{ formatDateTime(order.createTime) || '-' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <DetailEmpty v-else :text="$t('payment.order.detail.msg.abnormalEmpty')" />
    </DetailSection>
  </div>
</template>
