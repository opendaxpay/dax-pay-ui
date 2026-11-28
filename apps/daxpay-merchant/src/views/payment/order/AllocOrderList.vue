<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { ALLOC_STATUS_TAG_COLOR, resolveTagColor } from '@daxpay/ui-biz/enums/payment';
  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';
  import { formatRatioPercent } from '@daxpay/ui-biz/utils/alloc-ratio';
  import { currencyLabel } from '@daxpay/ui-biz/utils/currency';
  import { formatFen as formatAmount } from '@daxpay/ui-biz/utils/pay-amount';

  import { AllocOrderApi, type AllocOrderQuery, type AllocOrderResult } from '#/api/payment/order/alloc-order.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  defineOptions({ name: 'AllocOrderList' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(200);

  const loading = ref(false);
  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();

  const queryForm = ref<AllocOrderQuery>({});

  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  const tableData = ref<AllocOrderResult[]>([]);

  const drawerVisible = ref(false);
  const drawerLoading = ref(false);
  const detail = ref<AllocOrderResult>({});
  const actionLoading = ref(false);

  // 分账状态
  const statusOptions = computed(() =>
    ['processing', 'success', 'partial', 'fail'].map((v) => ({
      label: $t(`payment.order.alloc.status.${v}`),
      value: v,
    })),
  );

  // 分账明细结果
  const detailResultLabel = (result?: string): string => {
    if (!result) return '-';
    return $t(`payment.order.alloc.detailResult.${result}`);
  };

  // 分账单类型(alloc-分账单 / finish-完结单)
  const allocTypeOptions = computed(() => [
    { label: $t('payment.order.alloc.typeAlloc'), value: 'alloc' },
    { label: $t('payment.order.alloc.typeFinish'), value: 'finish' },
  ]);

  // 分账单类型展示名(空值按分账单, 兼容存量单次分账数据)
  const allocTypeLabel = (allocType?: string): string => {
    if (allocType === 'finish') {
      return $t('payment.order.alloc.typeFinish');
    }
    return $t('payment.order.alloc.typeAlloc');
  };

  // 完结模式展示名(auto-分账即完结 / manual-需显式完结, 空值按 auto)
  const finishModeLabel = (finishMode?: string): string => {
    if (finishMode === 'manual') {
      return $t('payment.order.alloc.finishModeManual');
    }
    return $t('payment.order.alloc.finishModeAuto');
  };

  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'allocNo',
      // 平台分账单号
      name: $t('payment.order.field.allocNo'),
      placeholder: $t('payment.order.placeholder.allocNo'),
    },
    {
      type: 'string',
      field: 'bizAllocNo',
      // 商户分账单号
      name: $t('payment.order.field.bizAllocNo'),
      placeholder: $t('payment.order.placeholder.bizAllocNo'),
    },
    {
      type: 'string',
      field: 'tradeNo',
      // 原支付资金交易号
      name: $t('payment.order.field.tradeNo'),
      placeholder: $t('payment.order.placeholder.tradeNo'),
    },
    {
      type: 'list',
      field: 'status',
      // 分账状态
      name: $t('payment.order.alloc.statusLabel'),
      selectList: statusOptions.value,
    },
    {
      type: 'list',
      field: 'allocType',
      // 分账类型(分账单/完结单)
      name: $t('payment.order.alloc.typeLabel'),
      selectList: allocTypeOptions.value,
    },
    {
      type: 'date_time_range',
      field: 'createTime',
      // 创建时间
      name: $t('payment.order.field.createTime'),
      startField: 'createTimeStart',
      endField: 'createTimeEnd',
    },
  ]);

  function queryPage() {
    loading.value = true;
    return AllocOrderApi.page({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      ...queryForm.value,
    })
      .then((res) => {
        tableData.value = res.data?.records || [];
        pageConfig.value.total = Number(res.data?.total) || 0;
        loading.value = false;
      })
      .catch(() => {
        loading.value = false;
      });
  }

  function resetQuery() {
    queryForm.value = {};
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  function handlePageChange({ currentPage, pageSize }: { currentPage: number; pageSize: number }) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }

  // 金额分转元展示
  function statusColor(status?: string): string {
    return resolveTagColor(ALLOC_STATUS_TAG_COLOR, status);
  }

  // 详情抽屉：getById 后回填
  async function handleView(row: AllocOrderResult) {
    drawerVisible.value = true;
    drawerLoading.value = true;
    try {
      const { data } = await AllocOrderApi.getById(row.id!);
      detail.value = data || {};
    } finally {
      drawerLoading.value = false;
    }
  }

  // 同步分账状态
  function handleSync(row: AllocOrderResult) {
    confirm({
      title: $t('payment.order.action.syncConfirmTitle'),
      content: $t('payment.order.action.syncConfirmContent'),
      onOk() {
        actionLoading.value = true;
        return AllocOrderApi.sync(row.allocNo!)
          .then(() => {
            message.success($t('payment.order.action.syncSuccess'));
            queryPage();
          })
          .finally(() => {
            actionLoading.value = false;
          });
      },
    });
  }

  function handleDrawerClose() {
    drawerVisible.value = false;
    detail.value = {};
  }

  /**
   * 是否可发起完结(完结单不再提供入口)
   *
   * 仅多次分账(finishMode=manual)的分账单发起后原支付处于「已分账未完结」, 需要一张完结单解冻剩余资金;
   * finishMode=auto(含存量未回填)的分账单发起时已随单完结, 不再提供完结入口, 避免后端拒绝。
   */
  function canFinishAlloc(row: AllocOrderResult): boolean {
    return (
      hasPermission(PermCodes.Trade.Alloc.MANAGE) &&
      ['partial', 'success'].includes(row.status ?? '') &&
      row.allocType !== 'finish' &&
      row.finishMode === 'manual' &&
      !!row.tradeNo
    );
  }

  /**
   * 生成完结分账单号(幂等键, 与分账单共用商户维度)
   */
  function genFinishBizAllocNo(): string {
    const ts = Date.now();
    const rand = Math.floor(Math.random() * 9000) + 1000;
    return `FINISH${ts}${rand}`;
  }

  // 完结分账(解冻剩余冻结资金, 完结后不可再分账)
  function handleFinishAlloc(row: AllocOrderResult) {
    confirm({
      title: $t('payment.order.alloc.finishConfirmTitle'),
      content: $t('payment.order.alloc.finishConfirmContent'),
      onOk() {
        actionLoading.value = true;
        return AllocOrderApi.finish({
          bizAllocNo: genFinishBizAllocNo(),
          tradeNo: row.tradeNo,
          bizOrderNo: row.bizOrderNo,
          description: $t('payment.order.alloc.finishAction'),
        })
          .then(() => {
            message.success($t('payment.order.alloc.finishSuccess'));
            queryPage();
          })
          .finally(() => {
            actionLoading.value = false;
          });
      },
    });
  }

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    queryPage();
  });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <a-card>
      <BQuery :fields="queryFields" :query-params="queryForm" @query="queryPage" @reset="resetQuery" />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }" />
        <vxe-table ref="xTable" :row-config="{ keyField: 'id' }" :data="tableData" :loading="loading">
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <vxe-column field="allocNo" :title="$t('payment.order.field.allocNo')" :min-width="200" show-overflow />
          <vxe-column field="bizAllocNo" :title="$t('payment.order.field.bizAllocNo')" :min-width="180" show-overflow />
          <vxe-column field="tradeNo" :title="$t('payment.order.field.tradeNo')" :min-width="200" show-overflow />
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="100" align="right">
            <template #default="{ row }">
              {{ formatAmount(row.amount) }}
            </template>
          </vxe-column>
          <vxe-column field="status" :title="$t('payment.order.alloc.statusLabel')" :min-width="100" align="center">
            <template #default="{ row }">
              <a-tag :color="statusColor(row.status)">
                {{ $t(`payment.order.alloc.status.${row.status}`) }}
              </a-tag>
            </template>
          </vxe-column>
          <vxe-column field="allocType" :title="$t('payment.order.alloc.typeLabel')" :min-width="100" align="center">
            <template #default="{ row }">
              {{ allocTypeLabel(row.allocType) }}
            </template>
          </vxe-column>
          <vxe-column
            field="createTime"
            :title="$t('payment.order.field.createTime')"
            :min-width="160"
            formatter="formatDateTime"
          />
          <vxe-column :title="$t('common.operation')" :width="actionColumnWidth" fixed="right" :show-overflow="false">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <a-button type="link" size="small" @click="handleView(row)">
                  {{ $t('common.view') }}
                </a-button>
                <a-button
                  v-if="hasPermission(PermCodes.Trade.Alloc.MANAGE)"
                  type="link"
                  size="small"
                  :loading="actionLoading"
                  @click="handleSync(row)"
                >
                  {{ $t('payment.order.action.sync') }}
                </a-button>
                <!-- 完结分账(仅已成功/部分成功的分账单; 完结单不再提供入口) -->
                <a-button
                  v-if="canFinishAlloc(row)"
                  type="link"
                  size="small"
                  danger
                  :loading="actionLoading"
                  @click="handleFinishAlloc(row)"
                >
                  {{ $t('payment.order.alloc.finishAction') }}
                </a-button>
              </a-space>
            </template>
          </vxe-column>
        </vxe-table>
        <vxe-pager
          size="medium"
          :loading="loading"
          :current-page="pageConfig.currentPage"
          :page-size="pageConfig.pageSize"
          :total="pageConfig.total"
          @page-change="handlePageChange"
        />
      </a-card>
    </div>

    <a-drawer
      v-model:open="drawerVisible"
      :title="$t('payment.order.alloc.detail')"
      :default-size="720"
      @close="handleDrawerClose"
    >
      <a-spin :spinning="drawerLoading">
        <!-- 身份信息 -->
        <div class="mb-4 text-sm font-medium">{{ $t('payment.order.alloc.section.identity') }}</div>
        <a-descriptions :column="2" size="small" bordered class="mb-4">
          <a-descriptions-item :label="$t('payment.order.field.app')">
            {{ detail.appId || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.allocNo')">
            {{ detail.allocNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.bizAllocNo')">
            {{ detail.bizAllocNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.alloc.typeLabel')">
            <a-tag>{{ allocTypeLabel(detail.allocType) }}</a-tag>
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.alloc.finishModeLabel')">
            {{ finishModeLabel(detail.finishMode) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.title')">
            {{ detail.title || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.description')" :span="2">
            {{ detail.description || '-' }}
          </a-descriptions-item>
        </a-descriptions>

        <!-- 关联资金 -->
        <div class="mb-4 text-sm font-medium">{{ $t('payment.order.alloc.section.fund') }}</div>
        <a-descriptions :column="2" size="small" bordered class="mb-4">
          <a-descriptions-item :label="$t('payment.order.field.tradeNo')">
            {{ detail.tradeNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.bizOrderNo')">
            {{ detail.bizOrderNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.outOrderNo')">
            {{ detail.outOrderNo || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.outAllocNo')">
            {{ detail.outAllocNo || '-' }}
          </a-descriptions-item>
        </a-descriptions>

        <!-- 金额与状态 -->
        <div class="mb-4 text-sm font-medium">{{ $t('payment.order.alloc.section.amount') }}</div>
        <a-descriptions :column="2" size="small" bordered class="mb-4">
          <a-descriptions-item :label="$t('payment.order.alloc.statusLabel')">
            <a-tag :color="statusColor(detail.status)">
              {{ detail.status ? $t(`payment.order.alloc.status.${detail.status}`) : '-' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.currency')">
            {{ currencyLabel(detail.currency) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.amount')">
            {{ formatAmount(detail.amount) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.orderAmount')">
            {{ formatAmount(detail.orderAmount) }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.finishTime')">
            {{ formatDateTime(detail.finishTime) || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.createTime')">
            {{ formatDateTime(detail.createTime) || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.errorMsg')" :span="2">
            {{ detail.errorMsg || '-' }}
          </a-descriptions-item>
        </a-descriptions>

        <!-- 通道快照 -->
        <div class="mb-4 text-sm font-medium">{{ $t('payment.order.alloc.section.channel') }}</div>
        <a-descriptions :column="2" size="small" bordered class="mb-4">
          <a-descriptions-item :label="$t('payment.order.field.channel')">
            {{ detail.channel || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.product')">
            {{ detail.product || '-' }}
          </a-descriptions-item>
          <a-descriptions-item :label="$t('payment.order.field.channelMchNo')">
            {{ detail.channelMchNo || '-' }}
          </a-descriptions-item>
        </a-descriptions>

        <!-- 分账明细 -->
        <div class="mb-4 text-sm font-medium">{{ $t('payment.order.alloc.section.detail') }}</div>
        <vxe-table :data="detail.details || []" size="small" :row-config="{ keyField: 'receiverAccount' }">
          <vxe-column type="seq" :title="$t('common.seq')" width="50" align="center" />
          <vxe-column field="receiverType" :title="$t('payment.order.field.receiverType')" :min-width="120" />
          <vxe-column field="receiverAccount" :title="$t('payment.order.field.receiverAccount')" :min-width="160" />
          <vxe-column field="amount" :title="$t('payment.order.field.amount')" :min-width="90" align="right">
            <template #default="{ row }">{{ formatAmount(row.amount) }}</template>
          </vxe-column>
          <!-- 分账比例: 万分比转百分比展示, 手工指定金额的明细分空 -->
          <vxe-column field="ratio" :title="$t('payment.order.alloc.ratioLabel')" :width="90" align="center">
            <template #default="{ row }">{{ formatRatioPercent(row.ratio) }}</template>
          </vxe-column>
          <vxe-column
            field="result"
            :title="$t('payment.order.alloc.detailResultLabel')"
            :min-width="90"
            align="center"
          >
            <template #default="{ row }">
              <a-tag :color="statusColor(row.result)">{{ detailResultLabel(row.result) }}</a-tag>
            </template>
          </vxe-column>
          <vxe-column
            field="finishTime"
            :title="$t('payment.order.field.finishTime')"
            :min-width="160"
            formatter="formatDateTime"
          />
        </vxe-table>
      </a-spin>

      <template #footer>
        <a-button @click="handleDrawerClose">{{ $t('common.close') }}</a-button>
      </template>
    </a-drawer>
  </div>
</template>
