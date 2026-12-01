<script lang="ts" setup>
  import type { PayOrderView } from '../types';

  import type { AbnormalOrderResult } from '#/api/payment/order/abnormal-order.api';

  import { computed } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { amountText, moneyText, statusLabel } from '../detailDictionaries';
  import DetailEmpty from './DetailEmpty.vue';

  defineOptions({ name: 'PayComplaintTab' });

  /**
   * 支付详情 · 投诉与异常 Tab
   *
   * 投诉工单 + 异常订单合并为处置类工单页签(与左侧菜单「投诉与异常」分组对齐);
   * 两个分节按 permittedSections 裁剪, 单边权限只渲染对应子节; 两边都空时只渲染一行总空态。
   */
  const props = defineProps<{
    detail: PayOrderView;
  }>();

  const router = useRouter();

  const abnormalOrders = computed(() => props.detail.abnormalOrders ?? []);
  const complaints = computed(() => props.detail.complaints ?? []);

  /** 分节可见性(后端按权限裁剪 permittedSections, 无权限分节不下发数据) */
  function hasSection(key: string): boolean {
    return props.detail.permittedSections.includes(key);
  }

  /** 合并空态文案(单边权限回退各自空态) */
  const emptyText = computed(() => {
    if (hasSection('complaint') && hasSection('abnormal')) {
      return $t('payment.order.detail.msg.complaintAbnormalEmpty');
    }
    return hasSection('complaint')
      ? $t('payment.order.detail.msg.complaintEmpty')
      : $t('payment.order.detail.msg.abnormalEmpty');
  });

  // 异常单处理状态颜色(待处理=橙, 已确认成功=绿, 已忽略=默认灰)
  function abnormalHandleStatusColor(status?: string): string {
    if (status === 'pending') return 'orange';
    if (status === 'confirmed') return 'green';
    return 'default';
  }

  // 异常单处理状态文案
  function abnormalHandleStatusLabel(status?: string): string {
    if (status === 'pending') return $t('payment.order.abnormalOrder.statusPending');
    if (status === 'confirmed') return $t('payment.order.abnormalOrder.statusConfirmed');
    if (status === 'ignored') return $t('payment.order.abnormalOrder.statusIgnored');
    return status || '-';
  }

  /**
   * 去处置: 跳异常订单列表并按交易号预填查询(商户端只读, 实际处置在运营端)
   */
  function goHandle(record: AbnormalOrderResult) {
    router.push({ path: '/trade/abnormal-order', query: record.tradeNo ? { tradeNo: record.tradeNo } : {} });
  }

  // 投诉状态颜色(待处理=橙, 处理中=蓝, 已完结=绿)
  function complaintStatusColor(status?: string): string {
    if (status === 'pending') return 'orange';
    if (status === 'processing') return 'blue';
    if (status === 'finished') return 'green';
    return 'default';
  }

  // 投诉状态文案(复用投诉列表页状态词典)
  function complaintStatusLabel(status?: string): string {
    return statusLabel('payment.order.complaint.status.', status);
  }

  /**
   * 查看全部投诉: 跳投诉工单列表并按当前订单资金交易号预填查询
   */
  function goComplaintList() {
    const tradeNo = props.detail.tradeNo;
    router.push({ path: '/trade/complaint', query: tradeNo ? { tradeNo } : {} });
  }
</script>

<template>
  <div>
    <template v-if="complaints.length + abnormalOrders.length > 0">
      <!-- 投诉工单(只读, 查看全部跳投诉列表并按本单交易号预填) -->
      <div v-if="hasSection('complaint')" class="mb-4 last:mb-0">
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <h4 class="text-xs font-medium text-foreground">{{ $t('payment.order.detail.msg.complaintTitle') }}</h4>
          <span class="text-xs text-muted-foreground">
            {{ $t('payment.order.detail.msg.count', { count: complaints.length }) }}
          </span>
          <div v-if="complaints.length > 0" class="ml-auto">
            <a-button type="link" size="small" class="px-0!" @click="goComplaintList">
              {{ $t('payment.order.detail.msg.complaintViewAll') }}
            </a-button>
          </div>
        </div>
        <div v-if="complaints.length > 0" class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-gray-100 text-left text-xs text-muted-foreground dark:border-gray-500/30">
                <th class="py-2 pr-4 font-medium">{{ $t('payment.order.complaint.field.complaintNo') }}</th>
                <th class="py-2 pr-4 text-right font-medium">{{ $t('payment.order.detail.msg.abnormalColAmount') }}</th>
                <th class="py-2 pr-4 font-medium">{{ $t('payment.order.complaint.field.complaintReason') }}</th>
                <th class="py-2 pr-4 font-medium">{{ $t('payment.order.complaint.field.status') }}</th>
                <th class="py-2 font-medium">{{ $t('payment.order.detail.msg.abnormalColCreateTime') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(complaint, index) in complaints"
                :key="complaint.id ?? index"
                class="border-b border-gray-50 dark:border-gray-500/20"
              >
                <td class="py-2 pr-4 font-mono text-xs">{{ complaint.complaintNo || '-' }}</td>
                <td class="py-2 pr-4 text-right tabular-nums">{{ moneyText(complaint.amount) || '-' }}</td>
                <td class="py-2 pr-4 break-all">{{ complaint.complaintReason || '-' }}</td>
                <td class="py-2 pr-4">
                  <a-tag :color="complaintStatusColor(complaint.status)">
                    {{ complaintStatusLabel(complaint.status) }}
                  </a-tag>
                </td>
                <td class="py-2 tabular-nums">{{ formatDateTime(complaint.createTime) || '-' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- 异常订单(商户端只读, 处置动作在运营端) -->
      <div v-if="hasSection('abnormal')" class="mb-4 last:mb-0">
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <h4 class="text-xs font-medium text-foreground">{{ $t('payment.order.detail.msg.abnormalTitle') }}</h4>
          <span class="text-xs text-muted-foreground">
            {{ $t('payment.order.detail.msg.count', { count: abnormalOrders.length }) }}
          </span>
        </div>
        <div v-if="abnormalOrders.length > 0" class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-gray-100 text-left text-xs text-muted-foreground dark:border-gray-500/30">
                <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.abnormalColTradeNo') }}</th>
                <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.abnormalColBizOrderNo') }}</th>
                <th class="py-2 pr-4 text-right font-medium">{{ $t('payment.order.detail.msg.abnormalColAmount') }}</th>
                <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.abnormalColType') }}</th>
                <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.abnormalColHandleStatus') }}</th>
                <th class="py-2 pr-4 font-medium">{{ $t('payment.order.detail.msg.abnormalColCreateTime') }}</th>
                <th class="py-2 font-medium">{{ $t('payment.order.detail.msg.noticeColAction') }}</th>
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
                <td class="py-2 pr-4">
                  <a-tag :color="abnormalHandleStatusColor(order.handleStatus)">
                    {{ abnormalHandleStatusLabel(order.handleStatus) }}
                  </a-tag>
                </td>
                <td class="py-2 pr-4 tabular-nums">{{ formatDateTime(order.createTime) || '-' }}</td>
                <td class="py-2">
                  <!-- 仅待处理可跳转处置(商户端只读, 处置动作在运营端) -->
                  <a-button
                    v-if="order.handleStatus === 'pending'"
                    type="link"
                    size="small"
                    class="px-0!"
                    @click="goHandle(order)"
                  >
                    {{ $t('payment.order.abnormalOrder.jumpHandle') }}
                  </a-button>
                  <span v-else>-</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
    <DetailEmpty v-else :text="emptyText" />
  </div>
</template>
