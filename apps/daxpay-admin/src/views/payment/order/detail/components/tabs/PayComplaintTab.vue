<script lang="ts" setup>
  import type { AbnormalOrderResult } from '#/api/payment/order/abnormal-order.api';
  import type { ComplaintResult } from '#/api/payment/order/complaint.api';

  import { computed } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { useOrderLabels } from '#/views/payment/order/composables/useOrderLabels';

  import { abnormalTypeText, formatMoney, formatTime, fundStatusText } from '../../constants';
  import DetailEmpty from '../DetailEmpty.vue';

  defineOptions({ name: 'PayComplaintTab' });

  /**
   * 支付详情 · 投诉与异常 Tab
   *
   * 投诉工单 + 异常订单合并为处置类工单页签(与左侧菜单「投诉与异常」分组对齐);
   * 两个分节按 permittedSections 裁剪, 单边权限只渲染对应子节; 两边都空时只渲染一行总空态。
   */
  const props = defineProps<{
    /** 异常订单 */
    abnormalOrders: AbnormalOrderResult[];
    /** 投诉工单(随详情聚合下发, 最多 50 条) */
    complaints: ComplaintResult[];
    /** 有权限的聚合区块(后端按权限裁剪后下发) */
    sections: string[];
    /** 资金交易号(跳投诉/异常列表预填查询) */
    tradeNo?: string;
  }>();

  const router = useRouter();
  // 投诉类型展示名(微信 problem_type 英文枚举走 10 语翻译, 支付宝中文标签原样展示)
  const { complaintTypeLabel } = useOrderLabels();

  /** 分节可见性(后端按权限裁剪 permittedSections, 无权限分节不下发数据) */
  function hasSection(key: string): boolean {
    return props.sections.includes(key);
  }

  /** 合并空态文案(单边权限回退各自空态) */
  const emptyText = computed(() => {
    if (hasSection('complaint') && hasSection('abnormal')) {
      return $t('payment.order.detail.empty.noComplaintAbnormal');
    }
    return hasSection('complaint')
      ? $t('payment.order.detail.empty.noComplaint')
      : $t('payment.order.detail.empty.noAbnormal');
  });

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

  /**
   * 投诉单状态颜色(与投诉列表页一致: 待处理=warning 处理中=processing 已完结=success)
   */
  function complaintStatusColor(status?: string): string {
    if (status === 'pending') return 'warning';
    if (status === 'finished') return 'success';
    return 'processing';
  }

  /**
   * 投诉单状态文案(复用投诉列表页词条)
   */
  function complaintStatusLabel(status?: string): string {
    if (status === 'pending') return $t('payment.order.complaint.status.pending');
    if (status === 'processing') return $t('payment.order.complaint.status.processing');
    if (status === 'finished') return $t('payment.order.complaint.status.finished');
    return status || '-';
  }

  /**
   * 查看全部投诉: 跳投诉列表并按资金交易号预填查询
   */
  function goComplaintList() {
    router.push({ path: '/trade/complaint', query: props.tradeNo ? { tradeNo: props.tradeNo } : {} });
  }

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
    { key: 'createTime', title: $t('payment.order.field.createTime'), width: 170 },
    { key: 'operation', title: $t('common.operation'), width: 90 },
  ]);

  /** 投诉工单表格列(只读, 语言切换时随 $t 重算) */
  const complaintColumns = computed(() => [
    {
      dataIndex: 'complaintNo',
      key: 'complaintNo',
      title: $t('payment.order.complaint.field.complaintNo'),
      width: 210,
      ellipsis: true,
    },
    {
      dataIndex: 'complaintType',
      key: 'complaintType',
      title: $t('payment.order.complaint.field.complaintType'),
      ellipsis: true,
    },
    { dataIndex: 'status', key: 'status', title: $t('payment.order.complaint.field.status'), width: 110 },
    { key: 'createTime', title: $t('payment.order.field.createTime'), width: 170 },
  ]);
</script>

<template>
  <div>
    <template v-if="complaints.length + abnormalOrders.length > 0">
      <!-- 投诉工单(只读, 处置入口在投诉列表) -->
      <div v-if="hasSection('complaint')" class="mb-4 last:mb-0">
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <h4 class="text-xs font-medium text-foreground">{{ $t('payment.order.detail.section.complaints') }}</h4>
          <span class="text-xs text-muted-foreground">
            {{ $t('payment.order.detail.count', { count: complaints.length }) }}
          </span>
          <div v-if="complaints.length > 0" class="ml-auto">
            <a-button type="link" size="small" @click="goComplaintList">
              {{ $t('payment.order.detail.link.viewAllComplaints') }}
            </a-button>
          </div>
        </div>
        <a-table
          v-if="complaints.length > 0"
          :columns="complaintColumns"
          :data-source="complaints"
          :pagination="false"
          row-key="id"
          size="small"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'complaintNo'">
              <span class="font-mono text-xs">{{ (record as ComplaintResult).complaintNo || '-' }}</span>
            </template>
            <template v-else-if="column.key === 'complaintType'">
              {{ complaintTypeLabel((record as ComplaintResult).complaintType) }}
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="complaintStatusColor((record as ComplaintResult).status)">
                {{ complaintStatusLabel((record as ComplaintResult).status) }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'createTime'">
              <span class="font-mono text-xs">{{ formatTime((record as ComplaintResult).createTime) }}</span>
            </template>
          </template>
        </a-table>
      </div>

      <!-- 异常订单(只读, 处置入口在异常订单列表) -->
      <div v-if="hasSection('abnormal')" class="mb-4 last:mb-0">
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <h4 class="text-xs font-medium text-foreground">{{ $t('payment.order.detail.section.abnormals') }}</h4>
          <span class="text-xs text-muted-foreground">
            {{ $t('payment.order.detail.count', { count: abnormalOrders.length }) }}
          </span>
        </div>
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
      </div>
    </template>
    <DetailEmpty v-else :text="emptyText" />
  </div>
</template>
